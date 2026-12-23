import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { db, organizations, tenantInvitations, tenantMemberships, users } from '@learnsphere/db';
import {
  AcceptInvitationSchema,
  ApiErrorResponseSchema,
  BulkMemberImportRequestSchema,
  BulkMemberImportResultSchema,
  CreateOrganizationSchema,
  InviteMemberSchema,
  MemberResponseSchema,
  ORGANIZATION_TYPE_CONFIGS,
  type OrganizationFeatures,
  OrganizationResponseSchema,
  type OrganizationType,
  type OrganizationVisibility,
  UpdateMemberRoleSchema,
  UpdateOrganizationSchema,
  UserOrganizationResponseSchema,
  toCsv,
} from '@learnsphere/shared';
import { and, desc, eq, gt, inArray, sql } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { rateLimitConfig } from '../../../config.js';
import { requireAuth } from '../../../hooks/auth-context.js';
import { verifyTenantContext } from '../../../hooks/tenant-context.js';
import { auth } from '../../../plugins/auth.js';
import { emailService } from '../../notifications/services/email-service.js';
import {
  canAssignRole,
  canInviteMembers,
  canManageOrganization,
  canUpdateMemberRole,
  canViewMembers,
} from '../policies/tenancy.js';
import { logAuditEvent } from '../services/audit.js';

export const tenancyRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  /**
   * 1. Create Organization (Tenant)
   */
  app.post(
    '/organizations',
    {
      preHandler: [requireAuth],
      schema: {
        summary: 'Create a new organization',
        tags: ['Tenancy'],
        body: CreateOrganizationSchema,
        response: {
          201: OrganizationResponseSchema,
          401: ApiErrorResponseSchema,
          409: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const user = request.user;
      if (!user) {
        return reply.status(401).send({
          code: 'UNAUTHORIZED',
          message: 'Authentication required',
        });
      }

      const {
        name,
        slug,
        organizationType = 'ONLINE_ACADEMY',
        logo,
        description,
        visibility,
        isDiscoverable,
        membershipPolicy = 'REQUEST_APPROVAL',
        defaultLanguage = 'en',
        timezone = 'UTC',
        dateFormat = 'YYYY-MM-DD',
        primaryColor,
      } = request.body;

      // Determine visibility and discoverability in sync:
      let resolvedVisibility: 'PUBLIC' | 'UNLISTED' | 'PRIVATE' = 'PUBLIC';
      if (visibility) {
        resolvedVisibility = visibility;
      } else if (isDiscoverable === false) {
        resolvedVisibility = 'PRIVATE';
      }
      const resolvedDiscoverable =
        isDiscoverable !== undefined ? isDiscoverable : resolvedVisibility === 'PUBLIC';

      // Default features from organization type config if available
      const typeConfig = ORGANIZATION_TYPE_CONFIGS[organizationType];
      const initialFeatures = typeConfig?.defaultFeatures ?? {
        quizzes: true,
        assignments: true,
        resources: true,
        selfEnrollment: true,
        progressTracking: true,
      };

      // Check slug uniqueness
      const [existingSlug] = await db
        .select()
        .from(organizations)
        .where(eq(organizations.slug, slug))
        .limit(1);

      if (existingSlug) {
        return reply.status(409).send({
          code: 'SLUG_ALREADY_EXISTS',
          message: `The organization slug "${slug}" is already taken.`,
        });
      }

      const orgId = randomUUID();
      const membershipId = randomUUID();

      // Transaction: create organization + assign creator as OWNER atomically
      let newOrg: typeof organizations.$inferSelect;
      try {
        newOrg = await db.transaction(async (tx) => {
          const [org] = await tx
            .insert(organizations)
            .values({
              id: orgId,
              name,
              slug,
              organizationType,
              logo: logo || null,
              description: description || null,
              status: 'ACTIVE',
              visibility: resolvedVisibility,
              isDiscoverable: resolvedDiscoverable,
              membershipPolicy,
              defaultLanguage,
              timezone,
              dateFormat,
              primaryColor: primaryColor || null,
              features: initialFeatures,
            })
            .returning();

          await tx.insert(tenantMemberships).values({
            id: membershipId,
            organizationId: orgId,
            userId: user.id,
            role: 'OWNER',
            status: 'ACTIVE',
          });

          return org;
        });
      } catch (err: unknown) {
        const dbErr = err as { code?: string };
        if (dbErr.code === '23505') {
          return reply.status(409).send({
            code: 'SLUG_ALREADY_EXISTS',
            message: `The organization slug "${slug}" is already taken.`,
          });
        }
        throw err;
      }

      await logAuditEvent({
        tenantId: orgId,
        actorUserId: user.id,
        action: 'ORG_CREATED',
        entityType: 'ORGANIZATION',
        entityId: orgId,
        metadata: { name, slug, organizationType },
      });

      return reply.status(201).send({
        id: newOrg.id,
        name: newOrg.name,
        slug: newOrg.slug,
        organizationType: (newOrg.organizationType || 'ONLINE_ACADEMY') as OrganizationType,
        logo: newOrg.logo,
        description: newOrg.description,
        status: newOrg.status as 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED',
        visibility: (newOrg.visibility || (newOrg.isDiscoverable ? 'PUBLIC' : 'PRIVATE')) as OrganizationVisibility,
        isDiscoverable: newOrg.isDiscoverable,
        membershipPolicy: newOrg.membershipPolicy as
          | 'INVITE_ONLY'
          | 'REQUEST_APPROVAL'
          | 'OPEN_JOIN',
        defaultLanguage: newOrg.defaultLanguage || 'en',
        timezone: newOrg.timezone || 'UTC',
        dateFormat: newOrg.dateFormat || 'YYYY-MM-DD',
        primaryColor: newOrg.primaryColor,
        features: (newOrg.features as OrganizationFeatures | null) || initialFeatures,
        createdAt: newOrg.createdAt.toISOString(),
      });
    },
  );

  /**
   * 2. List User's Organizations (for Switcher)
   */
  app.get(
    '/users/me/organizations',
    {
      preHandler: [requireAuth],
      schema: {
        summary: 'Get all organizations the current user belongs to',
        tags: ['Tenancy'],
        response: {
          200: z.array(UserOrganizationResponseSchema),
          401: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const user = request.user;
      if (!user) {
        return reply.status(401).send({
          code: 'UNAUTHORIZED',
          message: 'Authentication required',
        });
      }

      const results = await db
        .select({
          id: tenantMemberships.id,
          organizationId: organizations.id,
          organizationName: organizations.name,
          organizationSlug: organizations.slug,
          organizationType: organizations.organizationType,
          logo: organizations.logo,
          description: organizations.description,
          role: tenantMemberships.role,
          status: tenantMemberships.status,
        })
        .from(tenantMemberships)
        .innerJoin(organizations, eq(tenantMemberships.organizationId, organizations.id))
        .where(
          and(
            eq(tenantMemberships.userId, user.id),
            eq(tenantMemberships.status, 'ACTIVE'),
            eq(organizations.status, 'ACTIVE'),
          ),
        );

      return reply.status(200).send(
        results.map((r) => ({
          id: r.id,
          organizationId: r.organizationId,
          organizationName: r.organizationName,
          organizationSlug: r.organizationSlug,
          organizationType: (r.organizationType || 'ONLINE_ACADEMY') as OrganizationType,
          logo: r.logo,
          description: r.description,
          role: r.role as 'OWNER' | 'ADMIN' | 'INSTRUCTOR' | 'STUDENT',
          status: r.status as 'ACTIVE' | 'SUSPENDED',
        })),
      );
    },
  );

  /**
   * 3. Get Tenant Profile by Slug
   */
  app.get(
    '/t/:tenantSlug',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'Get active tenant profile',
        tags: ['Tenancy'],
        params: z.object({ tenantSlug: z.string() }),
        response: {
          200: OrganizationResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenant = request.tenant;
      if (!tenant) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      return reply.status(200).send({
        id: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
        organizationType: (tenant.organizationType || 'ONLINE_ACADEMY') as OrganizationType,
        logo: tenant.logo,
        description: tenant.description,
        status: tenant.status as 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED',
        visibility: (tenant.visibility || (tenant.isDiscoverable ? 'PUBLIC' : 'PRIVATE')) as OrganizationVisibility,
        isDiscoverable: tenant.isDiscoverable,
        membershipPolicy: tenant.membershipPolicy as
          | 'INVITE_ONLY'
          | 'REQUEST_APPROVAL'
          | 'OPEN_JOIN',
        defaultLanguage: tenant.defaultLanguage || 'en',
        timezone: tenant.timezone || 'UTC',
        dateFormat: tenant.dateFormat || 'YYYY-MM-DD',
        primaryColor: tenant.primaryColor,
        features: (tenant.features as OrganizationFeatures | null) || {
          quizzes: true,
          assignments: true,
          resources: true,
          selfEnrollment: true,
          progressTracking: true,
        },
        createdAt: tenant.createdAt.toISOString(),
      });
    },
  );

  /**
   * Update Tenant Settings & Branding (Owner only)
   */
  app.patch(
    '/t/:tenantSlug/settings',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'Update organization settings and branding',
        tags: ['Tenancy'],
        params: z.object({ tenantSlug: z.string() }),
        body: UpdateOrganizationSchema,
        response: {
          200: OrganizationResponseSchema,
          400: ApiErrorResponseSchema,
          401: ApiErrorResponseSchema,
          403: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;
      const user = request.user;

      if (!tenant || !membership) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      if (!canManageOrganization(membership)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'Only the organization owner can update organization settings.',
        });
      }

      const {
        name,
        organizationType,
        logo,
        description,
        visibility,
        isDiscoverable,
        membershipPolicy,
        defaultLanguage,
        timezone,
        dateFormat,
        primaryColor,
        features,
      } = request.body;
      const updateData: Partial<typeof organizations.$inferInsert> = {
        updatedAt: new Date(),
      };

      if (name !== undefined) updateData.name = name;
      if (organizationType !== undefined) updateData.organizationType = organizationType;
      if (logo !== undefined) updateData.logo = logo || null;
      if (description !== undefined) updateData.description = description || null;
      if (visibility !== undefined) {
        updateData.visibility = visibility;
        updateData.isDiscoverable = visibility === 'PUBLIC';
      } else if (isDiscoverable !== undefined) {
        updateData.isDiscoverable = isDiscoverable;
        updateData.visibility = isDiscoverable ? 'PUBLIC' : 'PRIVATE';
      }
      if (membershipPolicy !== undefined) updateData.membershipPolicy = membershipPolicy;
      if (defaultLanguage !== undefined) updateData.defaultLanguage = defaultLanguage;
      if (timezone !== undefined) updateData.timezone = timezone;
      if (dateFormat !== undefined) updateData.dateFormat = dateFormat;
      if (primaryColor !== undefined) updateData.primaryColor = primaryColor || null;
      if (features !== undefined) {
        const existingFeatures = (tenant.features as Record<string, boolean>) || {
          quizzes: true,
          assignments: true,
          resources: true,
          selfEnrollment: true,
          progressTracking: true,
        };
        updateData.features = {
          quizzes: features.quizzes ?? existingFeatures.quizzes ?? true,
          assignments: features.assignments ?? existingFeatures.assignments ?? true,
          resources: features.resources ?? existingFeatures.resources ?? true,
          selfEnrollment: features.selfEnrollment ?? existingFeatures.selfEnrollment ?? true,
          progressTracking: features.progressTracking ?? existingFeatures.progressTracking ?? true,
        };
      }

      const [updated] = await db
        .update(organizations)
        .set(updateData)
        .where(eq(organizations.id, tenant.id))
        .returning();

      if (!updated) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      await logAuditEvent({
        tenantId: tenant.id,
        actorUserId: user?.id || membership.userId,
        action: 'ORGANIZATION_UPDATED',
        entityType: 'ORGANIZATION',
        entityId: tenant.id,
        metadata: { changed: Object.keys(updateData) },
      });

      return reply.status(200).send({
        id: updated.id,
        name: updated.name,
        slug: updated.slug,
        organizationType: (updated.organizationType || 'ONLINE_ACADEMY') as OrganizationType,
        logo: updated.logo,
        description: updated.description,
        status: updated.status as 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED',
        visibility: (updated.visibility || (updated.isDiscoverable ? 'PUBLIC' : 'PRIVATE')) as OrganizationVisibility,
        isDiscoverable: updated.isDiscoverable,
        membershipPolicy: updated.membershipPolicy as
          | 'INVITE_ONLY'
          | 'REQUEST_APPROVAL'
          | 'OPEN_JOIN',
        defaultLanguage: updated.defaultLanguage || 'en',
        timezone: updated.timezone || 'UTC',
        dateFormat: updated.dateFormat || 'YYYY-MM-DD',
        primaryColor: updated.primaryColor,
        features: (updated.features as OrganizationFeatures | null) || {
          quizzes: true,
          assignments: true,
          resources: true,
          selfEnrollment: true,
          progressTracking: true,
        },
        createdAt: updated.createdAt.toISOString(),
      });
    },
  );

  /**
   * 4. List Tenant Members
   */
  app.get(
    '/t/:tenantSlug/members',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'List tenant members',
        tags: ['Tenancy'],
        params: z.object({ tenantSlug: z.string() }),
        response: {
          200: z.array(MemberResponseSchema),
          403: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;

      if (!tenant || !membership) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      if (!canViewMembers(membership)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to view members in this organization.',
        });
      }

      const results = await db
        .select({
          id: tenantMemberships.id,
          organizationId: tenantMemberships.organizationId,
          userId: tenantMemberships.userId,
          name: users.name,
          email: users.email,
          role: tenantMemberships.role,
          status: tenantMemberships.status,
          createdAt: tenantMemberships.createdAt,
        })
        .from(tenantMemberships)
        .innerJoin(users, eq(tenantMemberships.userId, users.id))
        .where(
          and(
            eq(tenantMemberships.organizationId, tenant.id),
            eq(tenantMemberships.status, 'ACTIVE'),
          ),
        );

      return reply.status(200).send(
        results.map((m) => ({
          id: m.id,
          organizationId: m.organizationId,
          userId: m.userId,
          name: m.name,
          email: m.email,
          role: m.role as 'OWNER' | 'ADMIN' | 'INSTRUCTOR' | 'STUDENT',
          status: m.status as 'ACTIVE' | 'SUSPENDED',
          createdAt: m.createdAt.toISOString(),
        })),
      );
    },
  );

  /**
   * 4b. Update Member Role (Promote / Demote)
   */
  app.patch(
    '/t/:tenantSlug/members/:memberId',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'Update member role in the organization',
        tags: ['Tenancy'],
        params: z.object({
          tenantSlug: z.string(),
          memberId: z.string(),
        }),
        body: UpdateMemberRoleSchema,
        response: {
          200: MemberResponseSchema,
          401: ApiErrorResponseSchema,
          403: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;
      const user = request.user;
      const { memberId } = request.params as { tenantSlug: string; memberId: string };
      const { role: newRole } = request.body;

      if (!tenant || !membership || !user) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      // Fetch target membership within this organization
      const [targetMember] = await db
        .select({
          id: tenantMemberships.id,
          organizationId: tenantMemberships.organizationId,
          userId: tenantMemberships.userId,
          role: tenantMemberships.role,
          status: tenantMemberships.status,
          name: users.name,
          email: users.email,
          createdAt: tenantMemberships.createdAt,
          updatedAt: tenantMemberships.updatedAt,
        })
        .from(tenantMemberships)
        .innerJoin(users, eq(tenantMemberships.userId, users.id))
        .where(
          and(
            eq(tenantMemberships.id, memberId),
            eq(tenantMemberships.organizationId, tenant.id),
          ),
        )
        .limit(1);

      // IDOR Defense: If target member does not exist in this tenant, return 404
      if (!targetMember) {
        return reply.status(404).send({
          code: 'MEMBER_NOT_FOUND',
          message: 'Member not found in this organization.',
        });
      }

      // Evaluate role change policy (prevents self-demotion, owner demotion, admin privilege escalation)
      if (!canUpdateMemberRole(membership, targetMember, newRole)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to update this member role.',
        });
      }

      const [updated] = await db
        .update(tenantMemberships)
        .set({
          role: newRole,
          updatedAt: new Date(),
        })
        .where(eq(tenantMemberships.id, targetMember.id))
        .returning();

      await logAuditEvent({
        tenantId: tenant.id,
        actorUserId: user.id,
        action: 'MEMBER_ROLE_UPDATED',
        entityType: 'MEMBERSHIP',
        entityId: targetMember.id,
        metadata: {
          targetUserId: targetMember.userId,
          previousRole: targetMember.role,
          newRole,
        },
      });

      return reply.status(200).send({
        id: updated.id,
        organizationId: updated.organizationId,
        userId: updated.userId,
        name: targetMember.name,
        email: targetMember.email,
        role: updated.role as 'OWNER' | 'ADMIN' | 'INSTRUCTOR' | 'STUDENT',
        status: updated.status as 'ACTIVE' | 'SUSPENDED',
        createdAt: updated.createdAt.toISOString(),
      });
    },
  );

  /**
   * 5. Invite Member to Tenant
   */
  app.post(
    '/t/:tenantSlug/members/invite',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'Invite a new member to the organization',
        tags: ['Tenancy'],
        params: z.object({ tenantSlug: z.string() }),
        body: InviteMemberSchema,
        response: {
          201: z.object({
            id: z.string(),
            email: z.string(),
            role: z.string(),
            token: z.string(),
            expiresAt: z.string(),
          }),
          401: ApiErrorResponseSchema,
          403: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
          409: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;
      const user = request.user;
      const { email, role } = request.body;

      if (!tenant || !membership || !user) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      if (!canInviteMembers(membership)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'Only Organization Owners and Admins can invite members.',
        });
      }

      // Check if user is already an active member
      const [existingMember] = await db
        .select()
        .from(tenantMemberships)
        .innerJoin(users, eq(tenantMemberships.userId, users.id))
        .where(
          and(
            eq(tenantMemberships.organizationId, tenant.id),
            eq(users.email, email.toLowerCase()),
            eq(tenantMemberships.status, 'ACTIVE'),
          ),
        )
        .limit(1);

      if (existingMember) {
        return reply.status(409).send({
          code: 'MEMBER_ALREADY_EXISTS',
          message: `User with email "${email}" is already a member of this organization.`,
        });
      }

      // Check if there is already an active pending invitation for this email (SEC-003)
      const [existingPending] = await db
        .select()
        .from(tenantInvitations)
        .where(
          and(
            eq(tenantInvitations.organizationId, tenant.id),
            eq(tenantInvitations.email, email.toLowerCase()),
            eq(tenantInvitations.status, 'PENDING'),
            gt(tenantInvitations.expiresAt, new Date()),
          ),
        )
        .limit(1);

      if (existingPending) {
        return reply.status(409).send({
          code: 'INVITATION_ALREADY_PENDING',
          message: `A pending invitation has already been sent to "${email}".`,
        });
      }

      // Generate secure invitation token
      const rawToken = randomBytes(32).toString('hex');
      const tokenHash = createHash('sha256').update(rawToken).digest('hex');
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

      const inviteId = randomUUID();

      const [invitation] = await db
        .insert(tenantInvitations)
        .values({
          id: inviteId,
          organizationId: tenant.id,
          email: email.toLowerCase(),
          role,
          status: 'PENDING',
          tokenHash,
          invitedByUserId: user.id,
          expiresAt,
        })
        .returning();

      await logAuditEvent({
        tenantId: tenant.id,
        actorUserId: user.id,
        action: 'MEMBER_INVITED',
        entityType: 'INVITATION',
        entityId: inviteId,
        metadata: { email, role },
      });

      return reply.status(201).send({
        id: invitation.id,
        email: invitation.email,
        role: invitation.role,
        token: rawToken,
        expiresAt: invitation.expiresAt.toISOString(),
      });
    },
  );

  /**
   * 6. Accept Invitation
   */
  app.post(
    '/invitations/accept',
    {
      preHandler: [requireAuth],
      config: {
        rateLimit: {
          max: rateLimitConfig.authMax,
          timeWindow: rateLimitConfig.authWindowMs,
        },
      },
      schema: {
        summary: 'Accept an invitation and join organization',
        tags: ['Tenancy'],
        body: AcceptInvitationSchema,
        response: {
          200: z.object({
            message: z.string(),
            organizationId: z.string(),
            role: z.string(),
          }),
          400: ApiErrorResponseSchema,
          401: ApiErrorResponseSchema,
          403: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const user = request.user;
      if (!user) {
        return reply.status(401).send({
          code: 'UNAUTHORIZED',
          message: 'Authentication required',
        });
      }

      const { token } = request.body;
      const tokenHash = createHash('sha256').update(token).digest('hex');

      // 1. Query invitation
      const [invitation] = await db
        .select()
        .from(tenantInvitations)
        .where(
          and(
            eq(tenantInvitations.tokenHash, tokenHash),
            eq(tenantInvitations.status, 'PENDING'),
            gt(tenantInvitations.expiresAt, new Date()),
          ),
        )
        .limit(1);

      if (!invitation) {
        return reply.status(400).send({
          code: 'INVALID_OR_EXPIRED_INVITATION',
          message: 'The invitation token is invalid or has expired.',
        });
      }

      // 2. Invariant: Invited email must match authenticated user's email
      if (invitation.email.toLowerCase() !== user.email.toLowerCase()) {
        return reply.status(403).send({
          code: 'INVITATION_EMAIL_MISMATCH',
          message: 'This invitation was addressed to a different email address.',
        });
      }

      // 3. Atomically upsert membership and mark invitation as accepted
      await db.transaction(async (tx) => {
        const membershipId = randomUUID();
        await tx
          .insert(tenantMemberships)
          .values({
            id: membershipId,
            organizationId: invitation.organizationId,
            userId: user.id,
            role: invitation.role,
            status: 'ACTIVE',
          })
          .onConflictDoUpdate({
            target: [tenantMemberships.organizationId, tenantMemberships.userId],
            set: {
              role: invitation.role,
              status: 'ACTIVE',
              updatedAt: new Date(),
            },
          });

        await tx
          .update(tenantInvitations)
          .set({ status: 'ACCEPTED' })
          .where(eq(tenantInvitations.id, invitation.id));
      });

      await logAuditEvent({
        tenantId: invitation.organizationId,
        actorUserId: user.id,
        action: 'INVITATION_ACCEPTED',
        entityType: 'INVITATION',
        entityId: invitation.id,
        metadata: { role: invitation.role },
      });

      return reply.status(200).send({
        message: 'Invitation accepted successfully.',
        organizationId: invitation.organizationId,
        role: invitation.role,
      });
    },
  );

  /**
   * 7. Bulk Import Members (Students / Instructors / Admins)
   */
  app.post(
    '/t/:tenantSlug/members/bulk-import',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'Bulk create/provision organization members from parsed CSV rows',
        tags: ['Tenancy'],
        params: z.object({ tenantSlug: z.string() }),
        body: BulkMemberImportRequestSchema,
        response: {
          200: BulkMemberImportResultSchema,
          400: ApiErrorResponseSchema,
          403: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;
      const actor = request.user;

      if (!tenant || !membership || !actor) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      if (!canInviteMembers(membership)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'Only Owners and Admins can bulk-import members.',
        });
      }

      const { rows, sendWelcomeEmail } = request.body;
      const failedRows: Array<{ rowNumber: number; email: string; reason: string }> = [];
      const seenEmails = new Set<string>();
      const validRows: Array<{
        rowNumber: number;
        name: string;
        email: string;
        role: 'STUDENT' | 'INSTRUCTOR' | 'ADMIN';
      }> = [];

      rows.forEach((row, index) => {
        const rowNumber = index + 1;
        const normalizedEmail = row.email.trim().toLowerCase();

        if (seenEmails.has(normalizedEmail)) {
          failedRows.push({
            rowNumber,
            email: normalizedEmail,
            reason: 'Duplicate email in import batch.',
          });
          return;
        }

        if (!canAssignRole(membership, row.role)) {
          failedRows.push({
            rowNumber,
            email: normalizedEmail,
            reason: `Your role (${membership.role}) cannot assign role ${row.role}.`,
          });
          return;
        }

        seenEmails.add(normalizedEmail);
        validRows.push({
          rowNumber,
          name: row.name.trim(),
          email: normalizedEmail,
          role: row.role,
        });
      });

      if (validRows.length === 0) {
        return reply.status(200).send({
          totalRows: rows.length,
          createdUsersCount: 0,
          addedMembershipsCount: 0,
          skippedExistingCount: 0,
          failedRows,
        });
      }

      const newlyCreatedUsers: Array<{ email: string; name: string }> = [];
      const existingUsersAdded: Array<{ email: string; name: string; role: string }> = [];
      let skippedExistingCount = 0;

      await db.transaction(async (tx) => {
        const emails = validRows.map((r) => r.email);
        const existingUsers = await tx.select().from(users).where(inArray(users.email, emails));

        const userByEmail = new Map(existingUsers.map((u) => [u.email.toLowerCase(), u]));

        const toInsertUsers = validRows
          .filter((r) => !userByEmail.has(r.email))
          .map((r) => ({
            id: randomUUID(),
            name: r.name,
            email: r.email,
            emailVerified: false,
            platformRole: 'USER',
          }));

        if (toInsertUsers.length > 0) {
          const inserted = await tx.insert(users).values(toInsertUsers).returning();
          for (const u of inserted) {
            userByEmail.set(u.email.toLowerCase(), u);
            newlyCreatedUsers.push({ email: u.email, name: u.name });
          }
        }

        const allUserIds = validRows
          .map((r) => userByEmail.get(r.email)?.id)
          .filter((id): id is string => Boolean(id));

        const existingMemberships =
          allUserIds.length > 0
            ? await tx
                .select()
                .from(tenantMemberships)
                .where(
                  and(
                    eq(tenantMemberships.organizationId, tenant.id),
                    inArray(tenantMemberships.userId, allUserIds),
                  ),
                )
            : [];

        const membershipByUserId = new Map(existingMemberships.map((m) => [m.userId, m]));

        const membershipsToUpsert: Array<{
          id: string;
          organizationId: string;
          userId: string;
          role: string;
          status: string;
        }> = [];

        for (const row of validRows) {
          const targetUser = userByEmail.get(row.email);
          if (!targetUser) continue;

          const existingMember = membershipByUserId.get(targetUser.id);
          if (existingMember && existingMember.status === 'ACTIVE') {
            skippedExistingCount++;
            continue;
          }

          membershipsToUpsert.push({
            id: existingMember?.id || randomUUID(),
            organizationId: tenant.id,
            userId: targetUser.id,
            role: row.role,
            status: 'ACTIVE',
          });

          if (!newlyCreatedUsers.some((nu) => nu.email === row.email)) {
            existingUsersAdded.push({ email: row.email, name: row.name, role: row.role });
          }
        }

        if (membershipsToUpsert.length > 0) {
          await tx
            .insert(tenantMemberships)
            .values(membershipsToUpsert)
            .onConflictDoUpdate({
              target: [tenantMemberships.organizationId, tenantMemberships.userId],
              set: {
                role: sql`excluded.role`,
                status: 'ACTIVE',
                updatedAt: new Date(),
              },
            });
        }
      });

      const addedMembershipsCount = validRows.length - skippedExistingCount;

      await logAuditEvent({
        tenantId: tenant.id,
        actorUserId: actor.id,
        action: 'MEMBERS_BULK_IMPORTED',
        entityType: 'ORGANIZATION',
        entityId: tenant.id,
        metadata: {
          totalRows: rows.length,
          createdUsersCount: newlyCreatedUsers.length,
          addedMembershipsCount,
          skippedExistingCount,
          failedCount: failedRows.length,
        },
      });

      if (sendWelcomeEmail) {
        const clientUrl = process.env.CLIENT_URL || 'http://localhost:3000';
        for (const nu of newlyCreatedUsers) {
          try {
            await auth.api.requestPasswordReset({
              body: {
                email: nu.email,
                redirectTo: `${clientUrl}/reset-password`,
              },
            });
          } catch (err) {
            request.log.warn({ err, email: nu.email }, 'Failed to send setup email for bulk user');
          }
        }

        for (const eu of existingUsersAdded) {
          try {
            const { html, text } = emailService.buildNotificationEmail({
              userName: eu.name,
              title: `Added to ${tenant.name}`,
              message: `You have been added to ${tenant.name} as a ${eu.role}. Sign in to start learning.`,
              actionUrl: `${clientUrl}/t/${tenant.slug}/dashboard`,
              actionLabel: 'Open Workspace',
            });
            await emailService.sendEmail({
              to: eu.email,
              subject: `You were added to ${tenant.name} on LearnSphere`,
              html,
              text,
              logger: request.log,
            });
          } catch (err) {
            request.log.warn({ err, email: eu.email }, 'Failed to send welcome email for existing user');
          }
        }
      }

      return reply.status(200).send({
        totalRows: rows.length,
        createdUsersCount: newlyCreatedUsers.length,
        addedMembershipsCount,
        skippedExistingCount,
        failedRows,
      });
    },
  );

  /**
   * 8. Export Organization Member Roster as CSV
   */
  app.get(
    '/t/:tenantSlug/members/export',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'Export organization member roster with registration and join timestamps as CSV',
        tags: ['Tenancy'],
        params: z.object({ tenantSlug: z.string() }),
      },
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;

      if (!tenant || !membership) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      if (!canViewMembers(membership)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to export the member roster.',
        });
      }

      const rows = await db
        .select({
          name: users.name,
          email: users.email,
          role: tenantMemberships.role,
          status: tenantMemberships.status,
          emailVerified: users.emailVerified,
          registeredAt: users.createdAt,
          joinedAt: tenantMemberships.createdAt,
        })
        .from(tenantMemberships)
        .innerJoin(users, eq(tenantMemberships.userId, users.id))
        .where(eq(tenantMemberships.organizationId, tenant.id))
        .orderBy(desc(tenantMemberships.createdAt));

      const csvContent = toCsv(
        ['Name', 'Email', 'Role', 'Status', 'Email Verified', 'Registered At', 'Joined At'],
        rows.map((r) => [
          r.name,
          r.email,
          r.role,
          r.status,
          r.emailVerified ? 'Yes' : 'No',
          r.registeredAt.toISOString(),
          r.joinedAt.toISOString(),
        ]),
      );

      reply.header('Content-Type', 'text/csv; charset=utf-8');
      reply.header('Content-Disposition', `attachment; filename="${tenant.slug}-members.csv"`);
      return reply.status(200).send(csvContent);
    },
  );
};
