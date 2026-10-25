import type { Course, CourseEnrollment, TenantMembership } from '@learnsphere/db';

/**
 * Pure Domain Authorization Policies for Course Enrollment & Roster Management
 */

export function canSelfEnroll(
  membership: TenantMembership,
  course: Course,
  activeCount: number,
  hasCompletedPrerequisite: boolean = true,
): { allowed: boolean; reason?: string } {
  if (membership.status !== 'ACTIVE') {
    return { allowed: false, reason: 'Active organization membership required.' };
  }

  if (course.status !== 'PUBLISHED') {
    return { allowed: false, reason: 'Only published courses accept student enrollment.' };
  }

  if (course.capacity !== null && course.capacity !== undefined && activeCount >= course.capacity) {
    return { allowed: false, reason: 'Course has reached maximum student capacity.' };
  }

  if (course.prerequisiteCourseId && !hasCompletedPrerequisite) {
    return {
      allowed: false,
      reason: 'You must complete the prerequisite course before enrolling in this course.',
    };
  }

  return { allowed: true };
}

export function canAssignEnrollment(membership: TenantMembership, course: Course): boolean {
  if (membership.status !== 'ACTIVE') return false;

  if (['OWNER', 'ADMIN'].includes(membership.role)) {
    return true;
  }

  return membership.role === 'INSTRUCTOR' && course.instructorMembershipId === membership.id;
}

export function canViewRoster(membership: TenantMembership, course: Course): boolean {
  return canAssignEnrollment(membership, course);
}

export function canViewStudentProgress(membership: TenantMembership, course: Course): boolean {
  return canAssignEnrollment(membership, course);
}

export function canDropEnrollment(
  membership: TenantMembership,
  course: Course,
  enrollment: CourseEnrollment,
): boolean {
  if (membership.status !== 'ACTIVE') return false;

  // Learner can drop their own active enrollment
  if (enrollment.learnerMembershipId === membership.id) {
    return true;
  }

  // Instructor or Admin can drop/cancel any student enrollment in this course
  return canAssignEnrollment(membership, course);
}

export function canManageEnrollment(membership: TenantMembership, course: Course): boolean {
  return canAssignEnrollment(membership, course);
}

export function canAccessLearningPlayer(
  membership: TenantMembership,
  course: Course,
  enrollment: CourseEnrollment | null,
): boolean {
  if (membership.status !== 'ACTIVE') return false;

  // Organization Owner, Admin, or the assigned Instructor can access the player for quality inspection
  if (['OWNER', 'ADMIN'].includes(membership.role)) {
    return true;
  }
  if (membership.role === 'INSTRUCTOR' && course.instructorMembershipId === membership.id) {
    return true;
  }

  // Learner must be actively or completed enrolled in this course
  if (!enrollment) return false;
  return (
    enrollment.learnerMembershipId === membership.id &&
    ['ACTIVE', 'COMPLETED'].includes(enrollment.status)
  );
}

