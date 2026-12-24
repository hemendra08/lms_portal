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

  // Enrolled learners (including instructors taking another instructor's course) can view published assignments
  if (assignment.status !== 'PUBLISHED') {
    return false;
  }
  return Boolean(
    enrollment && (enrollment.status === 'ACTIVE' || enrollment.status === 'COMPLETED'),
  );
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

  if (!enrollment || (enrollment.status !== 'ACTIVE' && enrollment.status !== 'COMPLETED')) {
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
  const submitted = existingSubmissions.filter((s) => s.status !== 'DRAFT');
  const submittedCount = submitted.length;

  // Allow one revision attempt only if the latest submission currently has RESUBMISSION_REQUESTED
  const latestSubmission = submitted.reduce<AssignmentSubmission | null>(
    (latest, cur) => (!latest || cur.attemptNumber > latest.attemptNumber ? cur : latest),
    null,
  );
  const hasActiveResubmissionRequest = latestSubmission?.status === 'RESUBMISSION_REQUESTED';

  if (!hasActiveResubmissionRequest && submittedCount >= assignment.allowedAttempts) {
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
