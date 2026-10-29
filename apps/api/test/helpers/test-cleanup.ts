import {
  auditEvents,
  db,
  organizations,
  tenantInvitations,
  tenantMembershipRequests,
  tenantMemberships,
  users,
} from '@learnsphere/db';
import { inArray, or } from 'drizzle-orm';

// Safety Guard: Invariant to protect user-created accounts and workspaces
const PROTECTED_EMAILS = new Set([
  'owner@gmail.com',
  'admin@gmail.com',
  'instructor01@gmail.com',
  'student01@gmail.com',
  'hemn@gmail.com',
]);

const PROTECTED_SLUGS = new Set(['hemsa-classes']);

export function isProtectedEmail(email: string): boolean {
  const normalized = email.toLowerCase().trim();
  if (PROTECTED_EMAILS.has(normalized)) return true;
  // Extra shield: NEVER delete any @gmail.com address (all real user accounts use @gmail.com)
  if (normalized.endsWith('@gmail.com')) return true;
  return false;
}

export function isProtectedSlug(slug: string): boolean {
  const normalized = slug.toLowerCase().trim();
  if (PROTECTED_SLUGS.has(normalized)) return true;
  return false;
}

// In-memory tracker for active test worker
export const testTracker = {
  userIds: new Set<string>(),
  orgIds: new Set<string>(),
  orgSlugs: new Set<string>(),
};

export function trackTestUser(userId: string): void {
  testTracker.userIds.add(userId);
}

export function trackTestOrg(orgIdOrSlug: string): void {
  if (orgIdOrSlug.startsWith('tenant-') || orgIdOrSlug.startsWith('discovery-') ||
      orgIdOrSlug.startsWith('private-') || orgIdOrSlug.startsWith('open-') ||
      orgIdOrSlug.startsWith('apex-') || orgIdOrSlug.startsWith('race-')) {
    testTracker.orgSlugs.add(orgIdOrSlug);
  } else {
    testTracker.orgIds.add(orgIdOrSlug);
  }
}

/**
 * Cleans up all tracked test entities (users, orgs, and cascading data)
 * while strictly preserving protected user accounts and organizations.
 */
export async function cleanupTrackedArtifacts(options?: {
  userIds?: string[];
  orgIds?: string[];
  orgSlugs?: string[];
}): Promise<{ deletedUsers: number; deletedOrgs: number }> {
  const targetUserIds = Array.from(
    new Set([...testTracker.userIds, ...(options?.userIds || [])]),
  );
  const targetOrgIds = Array.from(
    new Set([...testTracker.orgIds, ...(options?.orgIds || [])]),
  );
  const targetOrgSlugs = Array.from(
    new Set([...testTracker.orgSlugs, ...(options?.orgSlugs || [])]),
  );

  // Clear tracking sets immediately
  testTracker.userIds.clear();
  testTracker.orgIds.clear();
  testTracker.orgSlugs.clear();

  if (targetUserIds.length === 0 && targetOrgIds.length === 0 && targetOrgSlugs.length === 0) {
    return { deletedUsers: 0, deletedOrgs: 0 };
  }

  // 1. Resolve safe user IDs to delete (filter out protected emails)
  let safeUserIds: string[] = [];
  if (targetUserIds.length > 0) {
    const candidateUsers = await db
      .select({ id: users.id, email: users.email })
      .from(users)
      .where(inArray(users.id, targetUserIds));

    safeUserIds = candidateUsers
      .filter((u) => !isProtectedEmail(u.email))
      .map((u) => u.id);
  }

  // 2. Discover organizations created by or linked to these test users
  const discoveredOrgIds = new Set<string>(targetOrgIds);

  if (safeUserIds.length > 0) {
    const memberships = await db
      .select({ organizationId: tenantMemberships.organizationId })
      .from(tenantMemberships)
      .where(inArray(tenantMemberships.userId, safeUserIds));

    for (const m of memberships) {
      if (m.organizationId) {
        discoveredOrgIds.add(m.organizationId);
      }
    }
  }

  // Resolve slugs to IDs if any
  if (targetOrgSlugs.length > 0) {
    const orgsBySlug = await db
      .select({ id: organizations.id, slug: organizations.slug })
      .from(organizations)
      .where(inArray(organizations.slug, targetOrgSlugs));

    for (const o of orgsBySlug) {
      if (!isProtectedSlug(o.slug)) {
        discoveredOrgIds.add(o.id);
      }
    }
  }

  // 3. Filter candidate organizations to ensure none are protected
  let safeOrgIds: string[] = [];
  if (discoveredOrgIds.size > 0) {
    const candidateOrgs = await db
      .select({ id: organizations.id, slug: organizations.slug })
      .from(organizations)
      .where(inArray(organizations.id, Array.from(discoveredOrgIds)));

    safeOrgIds = candidateOrgs
      .filter((o) => !isProtectedSlug(o.slug))
      .map((o) => o.id);
  }

  if (safeUserIds.length === 0 && safeOrgIds.length === 0) {
    return { deletedUsers: 0, deletedOrgs: 0 };
  }

  // 4. Perform atomic cascading cleanup
  await db.transaction(async (tx) => {
    // 4a. Delete audit events referencing these users or orgs
    if (safeUserIds.length > 0 || safeOrgIds.length > 0) {
      const conditions = [];
      if (safeUserIds.length > 0) {
        conditions.push(inArray(auditEvents.actorUserId, safeUserIds));
      }
      if (safeOrgIds.length > 0) {
        conditions.push(inArray(auditEvents.tenantId, safeOrgIds));
      }
      await tx.delete(auditEvents).where(or(...conditions));
    }

    // 4b. Delete membership requests referencing these orgs or users
    if (safeOrgIds.length > 0 || safeUserIds.length > 0) {
      const reqConditions = [];
      if (safeOrgIds.length > 0) {
        reqConditions.push(inArray(tenantMembershipRequests.organizationId, safeOrgIds));
      }
      if (safeUserIds.length > 0) {
        reqConditions.push(inArray(tenantMembershipRequests.userId, safeUserIds));
        reqConditions.push(inArray(tenantMembershipRequests.reviewedByUserId, safeUserIds));
      }
      await tx.delete(tenantMembershipRequests).where(or(...reqConditions));
    }

    // 4c. Delete invitations referencing these orgs or invitedBy users
    if (safeOrgIds.length > 0 || safeUserIds.length > 0) {
      const invConditions = [];
      if (safeOrgIds.length > 0) {
        invConditions.push(inArray(tenantInvitations.organizationId, safeOrgIds));
      }
      if (safeUserIds.length > 0) {
        invConditions.push(inArray(tenantInvitations.invitedByUserId, safeUserIds));
      }
      await tx.delete(tenantInvitations).where(or(...invConditions));
    }

    // 4d. Delete test organizations (cascades to courses, modules, lessons, quizzes, assignments, enrollments)
    if (safeOrgIds.length > 0) {
      await tx.delete(organizations).where(inArray(organizations.id, safeOrgIds));
    }

    // 4e. Delete test users (cascades to sessions and accounts)
    if (safeUserIds.length > 0) {
      await tx.delete(users).where(inArray(users.id, safeUserIds));
    }
  });

  return {
    deletedUsers: safeUserIds.length,
    deletedOrgs: safeOrgIds.length,
  };
}

/**
 * Targeted purge of historical leftover test accounts and organizations
 * strictly preserving all non-test accounts and organizations.
 */
export async function purgeAllHistoricalTestArtifacts(): Promise<{
  deletedUsers: number;
  deletedOrgs: number;
}> {
  // Query all users
  const allUsers = await db.select({ id: users.id, email: users.email }).from(users);
  const testUserIds = allUsers
    .filter((u) => !isProtectedEmail(u.email))
    .map((u) => u.id);

  // Query all orgs
  const allOrgs = await db.select({ id: organizations.id, slug: organizations.slug }).from(organizations);
  const testOrgIds = allOrgs
    .filter((o) => !isProtectedSlug(o.slug))
    .map((o) => o.id);

  return cleanupTrackedArtifacts({
    userIds: testUserIds,
    orgIds: testOrgIds,
  });
}
