import type { Organization, TenantMembership } from '@learnsphere/db';
import type { OrganizationFeatures } from '@learnsphere/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';

/**
 * Pure Domain Authorization & Feature Policies
 */

export function isFeatureEnabled(
  tenant: Organization,
  featureKey: keyof OrganizationFeatures,
): boolean {
  if (!tenant || !tenant.features) {
    return true; // Defensive default
  }
  const features = tenant.features as Record<string, boolean>;
  return features[featureKey] !== false;
}

export function canManageFeatures(membership: TenantMembership): boolean {
  return (
    membership.status === 'ACTIVE' && (membership.role === 'OWNER' || membership.role === 'ADMIN')
  );
}

/**
 * Fastify preHandler Hook Factory: Enforce Tenant Feature Guard
 */
export function requireTenantFeature(featureKey: keyof OrganizationFeatures) {
  return async (
    request: FastifyRequest<{ Params: { tenantSlug?: string } }>,
    reply: FastifyReply,
  ): Promise<void> => {
    const tenant = request.tenant;
    if (tenant && !isFeatureEnabled(tenant, featureKey)) {
      reply.status(403).send({
        code: 'FEATURE_DISABLED',
        message: `The '${featureKey}' module is disabled for this organization.`,
      });
      return;
    }
  };
}
