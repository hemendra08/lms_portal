import { db, organizations, tenantMembershipRequests, tenantMemberships } from '@learnsphere/db';
import {
  ApiErrorResponseSchema,
  DiscoverOrganizationsQuerySchema,
  DiscoverOrganizationsResponseSchema,
  DiscoverableOrgItemSchema,
  type OrganizationType,
  type OrganizationVisibility,
} from '@learnsphere/shared';
import { and, count, eq, ilike, inArray, or } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { requireAuth } from '../../../hooks/auth-context.js';

export const discoveryRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  /**
   * 1. Discover Public Organizations
   */
  app.get(
    '/organizations/discover',
    {
      preHandler: [requireAuth],
      schema: {
        summary: 'Discover and search publicly listed organizations',
        tags: ['Tenancy Discovery'],
        querystring: DiscoverOrganizationsQuerySchema,
        response: {
          200: DiscoverOrganizationsResponseSchema,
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

      const { q, type, page = 1, limit = 20 } = request.query;

      // Base condition: Active and Publicly Discoverable
      const conditions = [
        eq(organizations.status, 'ACTIVE'),
        eq(organizations.visibility, 'PUBLIC'),
        eq(organizations.isDiscoverable, true),
      ];

      // Optional organization type filter
      if (type) {
        conditions.push(eq(organizations.organizationType, type));
      }

      // Optional name search filter
      if (q && q.trim().length > 0) {
        const sanitized = q.trim().replace(/[%_]/g, '\\$&');
        conditions.push(ilike(organizations.name, `%${sanitized}%`));
      }

      const combinedCondition = and(...conditions);

      // Query total count
      const [countResult] = await db
        .select({ total: count() })
        .from(organizations)
        .where(combinedCondition);
      const total = Number(countResult?.total || 0);

      // Query paginated items
      const orgs = await db
        .select()
        .from(organizations)
        .where(combinedCondition)
        .limit(limit)
        .offset((page - 1) * limit)
        .orderBy(organizations.name);

      const orgIds = orgs.map((o) => o.id);
      const membershipsMap = new Map<string, string>();
      const pendingRequestsSet = new Set<string>();

      if (orgIds.length > 0) {
        // Find existing active memberships for caller
        const userMemberships = await db
          .select({
            orgId: tenantMemberships.organizationId,
            role: tenantMemberships.role,
          })
          .from(tenantMemberships)
          .where(
            and(
              eq(tenantMemberships.userId, user.id),
              eq(tenantMemberships.status, 'ACTIVE'),
              inArray(tenantMemberships.organizationId, orgIds),
            ),
          );
        for (const m of userMemberships) {
          membershipsMap.set(m.orgId, m.role);
        }

        // Find existing pending join requests for caller
        const userPending = await db
          .select({ orgId: tenantMembershipRequests.organizationId })
          .from(tenantMembershipRequests)
          .where(
            and(
              eq(tenantMembershipRequests.userId, user.id),
              eq(tenantMembershipRequests.status, 'PENDING'),
              inArray(tenantMembershipRequests.organizationId, orgIds),
            ),
          );
        for (const p of userPending) {
          pendingRequestsSet.add(p.orgId);
        }
      }

      const items = orgs.map((o) => {
        const memberRole = membershipsMap.get(o.id);
        let membershipStatus: 'ACTIVE_MEMBER' | 'REQUEST_PENDING' | 'NONE' = 'NONE';
        if (memberRole) {
          membershipStatus = 'ACTIVE_MEMBER';
        } else if (pendingRequestsSet.has(o.id)) {
          membershipStatus = 'REQUEST_PENDING';
        }

        return {
          id: o.id,
          name: o.name,
          slug: o.slug,
          organizationType: (o.organizationType || 'ONLINE_ACADEMY') as OrganizationType,
          logo: o.logo,
          description: o.description,
          visibility: (o.visibility || 'PUBLIC') as OrganizationVisibility,
          membershipPolicy: o.membershipPolicy as 'INVITE_ONLY' | 'REQUEST_APPROVAL' | 'OPEN_JOIN',
          defaultLanguage: o.defaultLanguage || 'en',
          timezone: o.timezone || 'UTC',
          createdAt: o.createdAt.toISOString(),
          membershipStatus,
          memberRole: (memberRole as 'OWNER' | 'ADMIN' | 'INSTRUCTOR' | 'STUDENT') || null,
        };
      });

      return reply.status(200).send({
        items,
        pagination: {
          page,
          limit,
          total,
        },
      });
    },
  );

  /**
   * 2. Get Public Organization Discovery Profile
   */
  app.get(
    '/organizations/discover/:slug',
    {
      schema: {
        summary: 'Get public organization discovery profile',
        tags: ['Tenancy Discovery'],
        params: z.object({ slug: z.string() }),
        response: {
          200: DiscoverableOrgItemSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const user = request.user;
      const { slug } = request.params;

      const [org] = await db
        .select()
        .from(organizations)
        .where(
          and(
            eq(organizations.slug, slug),
            eq(organizations.status, 'ACTIVE'),
            or(
              and(eq(organizations.visibility, 'PUBLIC'), eq(organizations.isDiscoverable, true)),
              eq(organizations.visibility, 'UNLISTED'),
            ),
          ),
        )
        .limit(1);

      if (!org) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found or not publicly discoverable',
        });
      }

      let membership: { role: string } | undefined;
      let pendingRequest: { id: string } | undefined;

      if (user) {
        const [foundMembership] = await db
          .select({ role: tenantMemberships.role })
          .from(tenantMemberships)
          .where(
            and(
              eq(tenantMemberships.organizationId, org.id),
              eq(tenantMemberships.userId, user.id),
              eq(tenantMemberships.status, 'ACTIVE'),
            ),
          )
          .limit(1);
        membership = foundMembership;

        const [foundPending] = await db
          .select({ id: tenantMembershipRequests.id })
          .from(tenantMembershipRequests)
          .where(
            and(
              eq(tenantMembershipRequests.organizationId, org.id),
              eq(tenantMembershipRequests.userId, user.id),
              eq(tenantMembershipRequests.status, 'PENDING'),
            ),
          )
          .limit(1);
        pendingRequest = foundPending;
      }

      let membershipStatus: 'ACTIVE_MEMBER' | 'REQUEST_PENDING' | 'NONE' = 'NONE';
      if (membership) {
        membershipStatus = 'ACTIVE_MEMBER';
      } else if (pendingRequest) {
        membershipStatus = 'REQUEST_PENDING';
      }

      return reply.status(200).send({
        id: org.id,
        name: org.name,
        slug: org.slug,
        organizationType: (org.organizationType || 'ONLINE_ACADEMY') as OrganizationType,
        logo: org.logo,
        description: org.description,
        visibility: (org.visibility || 'PUBLIC') as OrganizationVisibility,
        membershipPolicy: org.membershipPolicy as 'INVITE_ONLY' | 'REQUEST_APPROVAL' | 'OPEN_JOIN',
        defaultLanguage: org.defaultLanguage || 'en',
        timezone: org.timezone || 'UTC',
        createdAt: org.createdAt.toISOString(),
        membershipStatus,
        memberRole: (membership?.role as 'OWNER' | 'ADMIN' | 'INSTRUCTOR' | 'STUDENT') || null,
      });
    },
  );
};
