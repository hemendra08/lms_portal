import type {
  Assignment,
  AssignmentSubmission,
  Course,
  CourseEnrollment,
  TenantMembership,
} from '@learnsphere/db';

/**
 * Pure Domain Authorization & Validation Policies for Assignments
 */

export function canCreateAssignment(membership: TenantMembership, course?: Course | null): boolean {
  if (membership.status !== 'ACTIVE') return false;

  if (['OWNER', 'ADMIN'].includes(membership.role)) {
    return true;
  }

  if (membership.role === 'INSTRUCTOR') {
    if (
      !course ||
      !course.instructorMembershipId ||
      course.instructorMembershipId === membership.id
    ) {
      return true;
    }
  }

  return false;
}

export function canManageAssignment(
  membership: TenantMembership,
  assignment: Assignment,
  course?: Course | null,
): boolean {
  if (membership.status !== 'ACTIVE') return false;

  if (['OWNER', 'ADMIN'].includes(membership.role)) {
    return true;
  }

  if (membership.role === 'INSTRUCTOR') {
    if (assignment.authorMembershipId === membership.id) {
      return true;
    }
    if (course && course.instructorMembershipId === membership.id) {
      return true;
    }
    if (!assignment.authorMembershipId && (!course || !course.instructorMembershipId)) {
      return true;
    }
  }

  return false;
}

export function canViewAssignment(
  membership: TenantMembership,
  assignment: Assignment,
  course?: Course | null,
  enrollment?: CourseEnrollment | null,
): boolean {
  if (membership.status !== 'ACTIVE') return false;

  // Instructors and admins can view any assignment they manage or teach
  if (canManageAssignment(membership, assignment, course)) {
    return true;
  }

  // Learners can only view published assignments in courses they are actively enrolled in
  if (membership.role === 'STUDENT' || membership.role === 'LEARNER') {
    if (assignment.status !== 'PUBLISHED') {
      return false;
    }
    return Boolean(enrollment && enrollment.status === 'ACTIVE');
  }

  return false;
}

export function canSubmitAssignment(
  membership: TenantMembership,
  assignment: Assignment,
  enrollment: CourseEnrollment | null | undefined,
  existingSubmissions: AssignmentSubmission[] = [],
): { allowed: boolean; reason?: string } {
  if (membership.status !== 'ACTIVE') {
    return { allowed: false, reason: 'Membership is inactive or suspended' };
  }

  if (!enrollment || enrollment.status !== 'ACTIVE') {
    return { allowed: false, reason: 'Active course enrollment is required to submit' };
  }

  if (assignment.status !== 'PUBLISHED') {
    return { allowed: false, reason: 'Assignment is not open for submissions' };
  }

  // Check deadline
  if (assignment.dueDate) {
    const deadline = new Date(assignment.dueDate).getTime();
    if (Date.now() > deadline) {
      return { allowed: false, reason: 'Assignment deadline has passed' };
    }
  }

  // Check attempt limit
  const submittedCount = existingSubmissions.filter((s) => s.status !== 'DRAFT').length;

  // If instructor requested resubmission, allow another attempt even if prior attempt exists
  const hasResubmissionRequest = existingSubmissions.some(
    (s) => s.status === 'RESUBMISSION_REQUESTED',
  );

  if (!hasResubmissionRequest && submittedCount >= assignment.allowedAttempts) {
    return {
      allowed: false,
      reason: `Maximum attempts reached (${assignment.allowedAttempts})`,
    };
  }

  return { allowed: true };
}

export function canGradeSubmission(
  membership: TenantMembership,
  assignment: Assignment,
  course?: Course | null,
): boolean {
  return canManageAssignment(membership, assignment, course);
}
