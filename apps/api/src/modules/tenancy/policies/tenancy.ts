import type { TenantMembership } from '@learnsphere/db';

/**
 * Pure Domain Authorization Policies for Tenancy & Memberships
 */

export function canManageOrganization(membership: TenantMembership): boolean {
  return membership.status === 'ACTIVE' && membership.role === 'OWNER';
}

export function canInviteMembers(membership: TenantMembership): boolean {
  return (
    membership.status === 'ACTIVE' && (membership.role === 'OWNER' || membership.role === 'ADMIN')
  );
}

export function canViewMembers(membership: TenantMembership): boolean {
  return (
    membership.status === 'ACTIVE' && ['OWNER', 'ADMIN', 'INSTRUCTOR'].includes(membership.role)
  );
}

export function canRemoveMember(
  actorMembership: TenantMembership,
  targetMembership: TenantMembership,
): boolean {
  if (actorMembership.status !== 'ACTIVE') return false;
  if (actorMembership.id === targetMembership.id) return false; // Cannot remove self via member management

  if (actorMembership.role === 'OWNER') return true;
  if (actorMembership.role === 'ADMIN') {
    // Admins cannot remove Owners or other Admins
    return ['INSTRUCTOR', 'STUDENT'].includes(targetMembership.role);
  }

  return false;
}

export function canUpdateMemberRole(
  actorMembership: TenantMembership,
  targetMembership: TenantMembership,
  newRole: 'STUDENT' | 'INSTRUCTOR' | 'ADMIN',
): boolean {
  if (actorMembership.status !== 'ACTIVE') return false;
  if (actorMembership.id === targetMembership.id) return false; // Cannot change own role
  if (targetMembership.role === 'OWNER') return false; // Cannot demote an Owner
  if (targetMembership.status !== 'ACTIVE') return false;

  if (actorMembership.role === 'OWNER') {
    return ['STUDENT', 'INSTRUCTOR', 'ADMIN'].includes(newRole);
  }

  if (actorMembership.role === 'ADMIN') {
    // Admins cannot modify fellow Admins and cannot escalate anyone to ADMIN
    if (targetMembership.role === 'ADMIN') return false;
    return ['STUDENT', 'INSTRUCTOR'].includes(newRole);
  }

  return false;
}

export function canReviewMembershipRequests(membership: TenantMembership): boolean {
  return (
    membership.status === 'ACTIVE' && (membership.role === 'OWNER' || membership.role === 'ADMIN')
  );
}

export function canAssignRole(
  actorMembership: TenantMembership,
  roleToAssign: 'STUDENT' | 'INSTRUCTOR' | 'ADMIN',
): boolean {
  if (actorMembership.status !== 'ACTIVE') return false;

  if (actorMembership.role === 'OWNER') {
    return ['STUDENT', 'INSTRUCTOR', 'ADMIN'].includes(roleToAssign);
  }

  if (actorMembership.role === 'ADMIN') {
    // Admins can only assign STUDENT or INSTRUCTOR, cannot escalate to ADMIN
    return ['STUDENT', 'INSTRUCTOR'].includes(roleToAssign);
  }

  return false;
}
