import type { Course, TenantMembership } from '@learnsphere/db';

/**
 * Pure Domain Authorization Policies for Course Catalog & Management
 */

export function canCreateCourse(membership: TenantMembership): boolean {
  return (
    membership.status === 'ACTIVE' && ['OWNER', 'ADMIN', 'INSTRUCTOR'].includes(membership.role)
  );
}

export function canViewCourse(membership: TenantMembership, course: Course): boolean {
  if (membership.status !== 'ACTIVE') return false;

  // Published courses are readable by any active member in the tenant
  if (course.status === 'PUBLISHED') {
    return true;
  }

  // Draft and Archived courses are visible only to Owners, Admins, or the assigned Instructor
  if (['OWNER', 'ADMIN'].includes(membership.role)) {
    return true;
  }

  return membership.role === 'INSTRUCTOR' && course.instructorMembershipId === membership.id;
}

export function canEditCourse(membership: TenantMembership, course: Course): boolean {
  if (membership.status !== 'ACTIVE') return false;

  if (['OWNER', 'ADMIN'].includes(membership.role)) {
    return true;
  }

  return membership.role === 'INSTRUCTOR' && course.instructorMembershipId === membership.id;
}

export function canPublishCourse(membership: TenantMembership, course: Course): boolean {
  return canEditCourse(membership, course);
}

export function canDeleteCourse(membership: TenantMembership, course: Course): boolean {
  return canEditCourse(membership, course);
}

export function canManageCurriculum(membership: TenantMembership, course: Course): boolean {
  return canEditCourse(membership, course);
}

export function canViewLesson(
  membership: TenantMembership,
  course: Course,
  lessonStatus: string,
  enrollment?: { status: string } | null,
): boolean {
  if (membership.status !== 'ACTIVE') return false;

  if (canEditCourse(membership, course)) {
    return true;
  }

  if (course.status === 'PUBLISHED' && lessonStatus === 'PUBLISHED') {
    return Boolean(
      enrollment && (enrollment.status === 'ACTIVE' || enrollment.status === 'COMPLETED'),
    );
  }

  return false;
}
