import {
  type Organization,
  type TenantMembership,
  db,
  organizations,
  tenantMemberships,
} from '@learnsphere/db';
import { and, eq } from 'drizzle-orm';
import type { FastifyReply, FastifyRequest } from 'fastify';

declare module 'fastify' {
  interface FastifyRequest {
    user?: {
      id: string;
      email: string;
      name: string;
      platformRole: string;
    };
    tenant?: Organization;
    membership?: TenantMembership;
  }
}

/**
 * Fastify preHandler to resolve and verify active tenant context
 * Invariant: Returns 404 for non-existent, inactive, or unauthorized organizations (IDOR defense)
 */
export async function verifyTenantContext(
  request: FastifyRequest<{ Params: { tenantSlug?: string } }>,
  reply: FastifyReply,
): Promise<void> {
  const { tenantSlug } = request.params;

  if (!tenantSlug) {
    return reply.status(400).send({
      code: 'BAD_REQUEST',
      message: 'Missing tenantSlug parameter',
    });
  }

  // 1. Fetch Organization by slug
  const [org] = await db
    .select()
    .from(organizations)
    .where(eq(organizations.slug, tenantSlug))
    .limit(1);

  if (!org || org.status === 'ARCHIVED') {
    return reply.status(404).send({
      code: 'ORGANIZATION_NOT_FOUND',
      message: 'Organization not found',
    });
  }

  if (org.status === 'SUSPENDED') {
    return reply.status(404).send({
      code: 'ORGANIZATION_UNAVAILABLE',
      message: 'Organization not found or currently unavailable',
    });
  }

  // 2. Verify authenticated user
  const user = request.user;
  if (!user) {
    return reply.status(401).send({
      code: 'UNAUTHORIZED',
      message: 'Authentication required to access organization resources',
    });
  }

  // 3. Verify active membership in this tenant
  const [membership] = await db
    .select()
    .from(tenantMemberships)
    .where(
      and(
        eq(tenantMemberships.organizationId, org.id),
        eq(tenantMemberships.userId, user.id),
        eq(tenantMemberships.status, 'ACTIVE'),
      ),
    )
    .limit(1);

  if (!membership) {
    // Return 404 to prevent resource existence enumeration (IDOR protection)
    return reply.status(404).send({
      code: 'ORGANIZATION_NOT_FOUND',
      message: 'Organization not found',
    });
  }

  // 4. Decorate request context
  request.tenant = org;
  request.membership = membership;
}
