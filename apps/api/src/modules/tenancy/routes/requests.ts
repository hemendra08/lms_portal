import { randomUUID } from 'node:crypto';
import {
  db,
  organizations,
  tenantMembershipRequests,
  tenantMemberships,
  users,
} from '@learnsphere/db';
import {
  ApiErrorResponseSchema,
  ApproveMembershipRequestSchema,
  CreateMembershipRequestSchema,
  ListTenantMembershipRequestsQuerySchema,
  RejectMembershipRequestSchema,
  TenantMembershipRequestItemSchema,
  UserMembershipRequestResponseSchema,
} from '@learnsphere/shared';
import { and, desc, eq, inArray } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { requireAuth } from '../../../hooks/auth-context.js';
import { verifyTenantContext } from '../../../hooks/tenant-context.js';
import { rateLimitConfig } from '../../../config.js';
import {
  notifyMembershipDecision,
  notifyMembershipRequestSubmitted,
} from '../../notifications/services/notification-service.js';
import { canAssignRole, canReviewMembershipRequests } from '../policies/tenancy.js';
import { logAuditEvent } from '../services/audit.js';

export const membershipRequestRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  /**
   * 1. Submit Membership Request (Applicant)
   */
  app.post(
    '/organizations/:organizationId/requests',
    {
      preHandler: [requireAuth],
      config: {
        rateLimit: {
          max: rateLimitConfig.authMax,
          timeWindow: rateLimitConfig.authWindowMs,
        },
      },
      schema: {
        summary: 'Submit a request to join an organization',
        tags: ['Membership Requests'],
        params: z.object({ organizationId: z.string() }),
        body: CreateMembershipRequestSchema,
        response: {
          201: z.object({
            message: z.string(),
            request: UserMembershipRequestResponseSchema.optional(),
            organizationId: z.string(),
            role: z.string().optional(),
          }),
          400: ApiErrorResponseSchema,
          401: ApiErrorResponseSchema,
          403: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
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

      const { organizationId } = request.params;
      const { message } = request.body;

      // 1. Verify organization exists and is active
      const [org] = await db
        .select()
        .from(organizations)
        .where(eq(organizations.id, organizationId))
        .limit(1);

      if (!org || org.status !== 'ACTIVE' || org.visibility === 'PRIVATE') {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found or currently unavailable',
        });
      }

      // 2. Check join policy
      if (org.membershipPolicy === 'INVITE_ONLY') {
        return reply.status(403).send({
          code: 'ORGANIZATION_INVITE_ONLY',
          message:
            'This organization is invite-only and does not accept public membership requests.',
        });
      }

      // 3. Verify user does not already hold an active or suspended membership
      const [existingMember] = await db
        .select()
        .from(tenantMemberships)
        .where(
          and(
            eq(tenantMemberships.organizationId, org.id),
            eq(tenantMemberships.userId, user.id),
          ),
        )
        .limit(1);

      if (existingMember?.status === 'ACTIVE') {
        return reply.status(409).send({
          code: 'ALREADY_MEMBER',
          message: 'You are already an active member of this organization.',
        });
      }

      if (existingMember?.status === 'SUSPENDED') {
        return reply.status(403).send({
          code: 'MEMBERSHIP_SUSPENDED',
          message: 'Your membership in this organization has been suspended.',
        });
      }

      // 4. Verify no existing pending request exists for this user
      const [existingPending] = await db
        .select()
        .from(tenantMembershipRequests)
        .where(
          and(
            eq(tenantMembershipRequests.organizationId, org.id),
            eq(tenantMembershipRequests.userId, user.id),
            eq(tenantMembershipRequests.status, 'PENDING'),
          ),
        )
        .limit(1);

      if (existingPending) {
        return reply.status(409).send({
          code: 'REQUEST_ALREADY_PENDING',
          message: 'You already have a pending membership request for this organization.',
        });
      }

      // 5. Handle OPEN_JOIN: Automatically approve and create membership
      if (org.membershipPolicy === 'OPEN_JOIN') {
        const requestId = randomUUID();
        const membershipId = randomUUID();

        await db.transaction(async (tx) => {
          await tx.insert(tenantMembershipRequests).values({
            id: requestId,
            organizationId: org.id,
            userId: user.id,
            status: 'APPROVED',
            message: message || null,
            appliedRole: 'STUDENT',
            reviewedAt: new Date(),
            reviewNotes: 'Auto-approved via OPEN_JOIN policy',
          });

          await tx
            .insert(tenantMemberships)
            .values({
              id: membershipId,
              organizationId: org.id,
              userId: user.id,
              role: 'STUDENT',
              status: 'ACTIVE',
            })
            .onConflictDoUpdate({
              target: [tenantMemberships.organizationId, tenantMemberships.userId],
              set: {
                role: 'STUDENT',
                status: 'ACTIVE',
                updatedAt: new Date(),
              },
            });
        });

        await logAuditEvent({
          tenantId: org.id,
          actorUserId: user.id,
          action: 'MEMBERSHIP_OPEN_JOINED',
          entityType: 'MEMBERSHIP_REQUEST',
          entityId: requestId,
          metadata: { organizationId: org.id, role: 'STUDENT' },
        });

        return reply.status(201).send({
          message: 'Successfully joined organization.',
          organizationId: org.id,
          role: 'STUDENT',
        });
      }

      // 6. Handle REQUEST_APPROVAL: Insert pending request
      const requestId = randomUUID();
      let createdRequest: typeof tenantMembershipRequests.$inferSelect;

      try {
        const [inserted] = await db
          .insert(tenantMembershipRequests)
          .values({
            id: requestId,
            organizationId: org.id,
            userId: user.id,
            status: 'PENDING',
            message: message || null,
            appliedRole: 'STUDENT',
          })
          .returning();
        createdRequest = inserted;
      } catch (err: unknown) {
        const dbErr = err as { code?: string };
        if (dbErr.code === '23505') {
          return reply.status(409).send({
            code: 'REQUEST_ALREADY_PENDING',
            message: 'You already have a pending membership request for this organization.',
          });
        }
        throw err;
      }

      await logAuditEvent({
        tenantId: org.id,
        actorUserId: user.id,
        action: 'MEMBERSHIP_REQUEST_CREATED',
        entityType: 'MEMBERSHIP_REQUEST',
        entityId: requestId,
        metadata: { organizationId: org.id, organizationSlug: org.slug },
      });

      // Notify tenant admins/owners
      try {
        const admins = await db
          .select({ userId: tenantMemberships.userId })
          .from(tenantMemberships)
          .where(
            and(
              eq(tenantMemberships.organizationId, org.id),
              inArray(tenantMemberships.role, ['OWNER', 'ADMIN']),
              eq(tenantMemberships.status, 'ACTIVE'),
            ),
          );

        if (admins.length > 0) {
          await notifyMembershipRequestSubmitted({
            approverUserIds: admins.map((a) => a.userId),
            applicantName: user.name || 'A user',
            orgName: org.name,
            orgSlug: org.slug,
            tenantId: org.id,
            logger: request.log,
          });
        }
      } catch (notifyErr) {
        request.log.warn({ err: notifyErr }, 'Failed to notify admins of join request');
      }

      return reply.status(201).send({
        message: 'Membership request submitted successfully.',
        organizationId: org.id,
        request: {
          id: createdRequest.id,
          organizationId: org.id,
          organizationName: org.name,
          organizationSlug: org.slug,
          organizationLogo: org.logo,
          organizationDescription: org.description,
          status: createdRequest.status as 'PENDING',
          message: createdRequest.message,
          appliedRole: createdRequest.appliedRole,
          reviewedAt: null,
          reviewNotes: null,
          createdAt: createdRequest.createdAt.toISOString(),
        },
      });
    },
  );

  /**
   * 2. List Caller's Submitted Membership Requests
   */
  app.get(
    '/users/me/membership-requests',
    {
      preHandler: [requireAuth],
      schema: {
        summary: "Get current user's submitted membership requests",
        tags: ['Membership Requests'],
        response: {
          200: z.array(UserMembershipRequestResponseSchema),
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
          id: tenantMembershipRequests.id,
          organizationId: organizations.id,
          organizationName: organizations.name,
          organizationSlug: organizations.slug,
          organizationLogo: organizations.logo,
          organizationDescription: organizations.description,
          status: tenantMembershipRequests.status,
          message: tenantMembershipRequests.message,
          appliedRole: tenantMembershipRequests.appliedRole,
          reviewedAt: tenantMembershipRequests.reviewedAt,
          reviewNotes: tenantMembershipRequests.reviewNotes,
          createdAt: tenantMembershipRequests.createdAt,
        })
        .from(tenantMembershipRequests)
        .innerJoin(organizations, eq(tenantMembershipRequests.organizationId, organizations.id))
        .where(eq(tenantMembershipRequests.userId, user.id))
        .orderBy(desc(tenantMembershipRequests.createdAt));

      return reply.status(200).send(
        results.map((r) => ({
          id: r.id,
          organizationId: r.organizationId,
          organizationName: r.organizationName,
          organizationSlug: r.organizationSlug,
          organizationLogo: r.organizationLogo,
          organizationDescription: r.organizationDescription,
          status: r.status as 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED',
          message: r.message,
          appliedRole: r.appliedRole,
          reviewedAt: r.reviewedAt?.toISOString() || null,
          reviewNotes: r.reviewNotes,
          createdAt: r.createdAt.toISOString(),
        })),
      );
    },
  );

  /**
   * 3. Cancel Pending Request (Applicant)
   */
  app.post(
    '/users/me/membership-requests/:requestId/cancel',
    {
      preHandler: [requireAuth],
      schema: {
        summary: 'Cancel a pending membership request',
        tags: ['Membership Requests'],
        params: z.object({ requestId: z.string() }),
        response: {
          200: z.object({
            message: z.string(),
            requestId: z.string(),
            status: z.literal('CANCELLED'),
          }),
          401: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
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

      const { requestId } = request.params as { tenantSlug: string; requestId: string };

      // Atomic conditional update
      const [updated] = await db
        .update(tenantMembershipRequests)
        .set({
          status: 'CANCELLED',
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(tenantMembershipRequests.id, requestId),
            eq(tenantMembershipRequests.userId, user.id),
            eq(tenantMembershipRequests.status, 'PENDING'),
          ),
        )
        .returning();

      if (!updated) {
        // Find if request exists to distinguish 404 from 409
        const [existing] = await db
          .select()
          .from(tenantMembershipRequests)
          .where(
            and(
              eq(tenantMembershipRequests.id, requestId),
              eq(tenantMembershipRequests.userId, user.id),
            ),
          )
          .limit(1);

        if (!existing) {
          return reply.status(404).send({
            code: 'REQUEST_NOT_FOUND',
            message: 'Membership request not found',
          });
        }

        return reply.status(409).send({
          code: 'REQUEST_ALREADY_PROCESSED',
          message: `Request is already ${existing.status.toLowerCase()} and cannot be cancelled.`,
        });
      }

      await logAuditEvent({
        tenantId: updated.organizationId,
        actorUserId: user.id,
        action: 'MEMBERSHIP_REQUEST_CANCELLED',
        entityType: 'MEMBERSHIP_REQUEST',
        entityId: updated.id,
      });

      return reply.status(200).send({
        message: 'Membership request cancelled successfully.',
        requestId: updated.id,
        status: 'CANCELLED',
      });
    },
  );

  /**
   * 4. List Tenant Membership Requests (Admin Queue)
   */
  app.get(
    '/t/:tenantSlug/membership-requests',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'List membership requests for tenant',
        tags: ['Membership Requests'],
        params: z.object({ tenantSlug: z.string() }),
        querystring: ListTenantMembershipRequestsQuerySchema,
        response: {
          200: z.array(TenantMembershipRequestItemSchema),
          401: ApiErrorResponseSchema,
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

      if (!canReviewMembershipRequests(membership)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'Only Organization Owners and Admins can review membership requests.',
        });
      }

      const { status = 'PENDING' } = request.query;

      const conditions = [eq(tenantMembershipRequests.organizationId, tenant.id)];
      if (status !== 'ALL') {
        conditions.push(eq(tenantMembershipRequests.status, status));
      }

      const results = await db
        .select({
          id: tenantMembershipRequests.id,
          organizationId: tenantMembershipRequests.organizationId,
          userId: tenantMembershipRequests.userId,
          userName: users.name,
          userEmail: users.email,
          status: tenantMembershipRequests.status,
          message: tenantMembershipRequests.message,
          appliedRole: tenantMembershipRequests.appliedRole,
          reviewedByUserId: tenantMembershipRequests.reviewedByUserId,
          reviewedAt: tenantMembershipRequests.reviewedAt,
          reviewNotes: tenantMembershipRequests.reviewNotes,
          createdAt: tenantMembershipRequests.createdAt,
        })
        .from(tenantMembershipRequests)
        .innerJoin(users, eq(tenantMembershipRequests.userId, users.id))
        .where(and(...conditions))
        .orderBy(desc(tenantMembershipRequests.createdAt));

      return reply.status(200).send(
        results.map((r) => ({
          id: r.id,
          organizationId: r.organizationId,
          userId: r.userId,
          userName: r.userName,
          userEmail: r.userEmail,
          status: r.status as 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED',
          message: r.message,
          appliedRole: r.appliedRole,
          reviewedByUserId: r.reviewedByUserId,
          reviewedByName: null,
          reviewedAt: r.reviewedAt?.toISOString() || null,
          reviewNotes: r.reviewNotes,
          createdAt: r.createdAt.toISOString(),
        })),
      );
    },
  );

  /**
   * 5. Approve Membership Request (Admin)
   */
  app.post(
    '/t/:tenantSlug/membership-requests/:requestId/approve',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'Approve a membership request and assign role',
        tags: ['Membership Requests'],
        params: z.object({ tenantSlug: z.string(), requestId: z.string() }),
        body: ApproveMembershipRequestSchema,
        response: {
          200: z.object({
            message: z.string(),
            requestId: z.string(),
            role: z.string(),
            status: z.literal('APPROVED'),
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

      if (!tenant || !membership || !user) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      if (!canReviewMembershipRequests(membership)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'Only Organization Owners and Admins can approve membership requests.',
        });
      }

      const { requestId } = request.params as { tenantSlug: string; requestId: string };
      const { role, reviewNotes } = request.body;

      // Role escalation guard: Only Owner can assign ADMIN
      if (!canAssignRole(membership, role)) {
        return reply.status(403).send({
          code: 'FORBIDDEN_ROLE_ASSIGNMENT',
          message: 'Only the Organization Owner can grant the Admin role to new members.',
        });
      }

      // Concurrency-safe atomic transaction
      const approvedResult = await db.transaction(async (tx) => {
        // 1. Atomic conditional update: only update if currently PENDING
        const [updatedReq] = await tx
          .update(tenantMembershipRequests)
          .set({
            status: 'APPROVED',
            appliedRole: role,
            reviewedByUserId: user.id,
            reviewedAt: new Date(),
            reviewNotes: reviewNotes || null,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(tenantMembershipRequests.id, requestId),
              eq(tenantMembershipRequests.organizationId, tenant.id),
              eq(tenantMembershipRequests.status, 'PENDING'),
            ),
          )
          .returning();

        if (!updatedReq) {
          return null;
        }

        // 2. Insert or reactivate membership in tenant_memberships
        // INVARIANT: Creates ZERO records in course_enrollments!
        const membershipId = randomUUID();
        await tx
          .insert(tenantMemberships)
          .values({
            id: membershipId,
            organizationId: tenant.id,
            userId: updatedReq.userId,
            role: role,
            status: 'ACTIVE',
          })
          .onConflictDoUpdate({
            target: [tenantMemberships.organizationId, tenantMemberships.userId],
            set: {
              role: role,
              status: 'ACTIVE',
              updatedAt: new Date(),
            },
          });

        return updatedReq;
      });

      if (!approvedResult) {
        // Determine whether it's a 404 (not found in this tenant) or 409 (already processed)
        const [existing] = await db
          .select()
          .from(tenantMembershipRequests)
          .where(
            and(
              eq(tenantMembershipRequests.id, requestId),
              eq(tenantMembershipRequests.organizationId, tenant.id),
            ),
          )
          .limit(1);

        if (!existing) {
          return reply.status(404).send({
            code: 'REQUEST_NOT_FOUND',
            message: 'Membership request not found',
          });
        }

        return reply.status(409).send({
          code: 'REQUEST_ALREADY_PROCESSED',
          message: `This request has already been ${existing.status.toLowerCase()}.`,
        });
      }

      await logAuditEvent({
        tenantId: tenant.id,
        actorUserId: user.id,
        action: 'MEMBERSHIP_REQUEST_APPROVED',
        entityType: 'MEMBERSHIP_REQUEST',
        entityId: approvedResult.id,
        metadata: {
          applicantUserId: approvedResult.userId,
          grantedRole: role,
          reviewNotes,
        },
      });

      // Notify applicant of approval
      try {
        await notifyMembershipDecision({
          applicantUserId: approvedResult.userId,
          orgName: tenant.name,
          orgSlug: tenant.slug,
          tenantId: tenant.id,
          decision: 'APPROVED',
          role: role,
          logger: request.log,
        });
      } catch (notifyErr) {
        request.log.warn({ err: notifyErr }, 'Failed to notify applicant of approval');
      }

      return reply.status(200).send({
        message: 'Membership request approved successfully.',
        requestId: approvedResult.id,
        role,
        status: 'APPROVED',
      });
    },
  );

  /**
   * 6. Reject Membership Request (Admin)
   */
  app.post(
    '/t/:tenantSlug/membership-requests/:requestId/reject',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'Reject a membership request with optional feedback',
        tags: ['Membership Requests'],
        params: z.object({ tenantSlug: z.string(), requestId: z.string() }),
        body: RejectMembershipRequestSchema,
        response: {
          200: z.object({
            message: z.string(),
            requestId: z.string(),
            status: z.literal('REJECTED'),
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

      if (!tenant || !membership || !user) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      if (!canReviewMembershipRequests(membership)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'Only Organization Owners and Admins can reject membership requests.',
        });
      }

      const { requestId } = request.params as { tenantSlug: string; requestId: string };
      const { reviewNotes } = request.body;

      // Atomic conditional update
      const [rejectedReq] = await db
        .update(tenantMembershipRequests)
        .set({
          status: 'REJECTED',
          reviewedByUserId: user.id,
          reviewedAt: new Date(),
          reviewNotes: reviewNotes || null,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(tenantMembershipRequests.id, requestId),
            eq(tenantMembershipRequests.organizationId, tenant.id),
            eq(tenantMembershipRequests.status, 'PENDING'),
          ),
        )
        .returning();

      if (!rejectedReq) {
        const [existing] = await db
          .select()
          .from(tenantMembershipRequests)
          .where(
            and(
              eq(tenantMembershipRequests.id, requestId),
              eq(tenantMembershipRequests.organizationId, tenant.id),
            ),
          )
          .limit(1);

        if (!existing) {
          return reply.status(404).send({
            code: 'REQUEST_NOT_FOUND',
            message: 'Membership request not found',
          });
        }

        return reply.status(409).send({
          code: 'REQUEST_ALREADY_PROCESSED',
          message: `This request has already been ${existing.status.toLowerCase()}.`,
        });
      }

      await logAuditEvent({
        tenantId: tenant.id,
        actorUserId: user.id,
        action: 'MEMBERSHIP_REQUEST_REJECTED',
        entityType: 'MEMBERSHIP_REQUEST',
        entityId: rejectedReq.id,
        metadata: {
          applicantUserId: rejectedReq.userId,
          reviewNotes,
        },
      });

      // Notify applicant of rejection
      try {
        await notifyMembershipDecision({
          applicantUserId: rejectedReq.userId,
          orgName: tenant.name,
          orgSlug: tenant.slug,
          tenantId: tenant.id,
          decision: 'REJECTED',
          logger: request.log,
        });
      } catch (notifyErr) {
        request.log.warn({ err: notifyErr }, 'Failed to notify applicant of rejection');
      }

      return reply.status(200).send({
        message: 'Membership request rejected.',
        requestId: rejectedReq.id,
        status: 'REJECTED',
      });
    },
  );
};
