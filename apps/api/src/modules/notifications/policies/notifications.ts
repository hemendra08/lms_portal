import type { Announcement, Course, TenantMembership } from '@learnsphere/db';

/**
 * Pure Domain Authorization Policies for Notifications & Announcements
 */

export function canViewNotifications(membership: TenantMembership): boolean {
  return membership.status === 'ACTIVE';
}

export function canCreateOrgAnnouncement(membership: TenantMembership): boolean {
  return (
    membership.status === 'ACTIVE' && (membership.role === 'OWNER' || membership.role === 'ADMIN')
  );
}

export function canCreateCourseAnnouncement(
  membership: TenantMembership,
  course: Course,
): boolean {
  if (membership.status !== 'ACTIVE') return false;
  if (membership.role === 'OWNER' || membership.role === 'ADMIN') return true;
  if (membership.role === 'INSTRUCTOR') {
    return !course.instructorMembershipId || course.instructorMembershipId === membership.id;
  }
  return false;
}

export function canManageAnnouncement(
  membership: TenantMembership,
  announcement: Announcement,
): boolean {
  if (membership.status !== 'ACTIVE') return false;
  if (membership.role === 'OWNER' || membership.role === 'ADMIN') return true;
  if (membership.role === 'INSTRUCTOR') {
    return announcement.authorMembershipId === membership.id;
  }
  return false;
}

export function canViewAnnouncement(
  membership: TenantMembership,
  announcement: Announcement,
  isEnrolledInCourse = false,
): boolean {
  if (membership.status !== 'ACTIVE') return false;

  // Owners and Admins can see all announcements in their tenant
  if (membership.role === 'OWNER' || membership.role === 'ADMIN') return true;

  // Author can always see their own draft/scheduled announcement
  if (announcement.authorMembershipId === membership.id) return true;

  // Non-authors cannot view unpublished announcements
  if (announcement.status !== 'PUBLISHED') return false;

  // Course-specific announcements require course enrollment for students
  if (announcement.courseId && membership.role === 'STUDENT' && !isEnrolledInCourse) {
    return false;
  }

  // Audience targeting rules
  switch (announcement.targetAudience) {
    case 'ALL_MEMBERS':
      return true;
    case 'STUDENTS_ONLY':
      return membership.role === 'STUDENT';
    case 'INSTRUCTORS_ONLY':
      return membership.role === 'INSTRUCTOR';
    case 'ENROLLED_STUDENTS':
      return membership.role === 'STUDENT' && isEnrolledInCourse;
    default:
      return true;
  }
}
