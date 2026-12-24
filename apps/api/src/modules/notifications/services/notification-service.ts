import { randomUUID } from 'node:crypto';
import {
  db,
  notifications,
  userNotificationPreferences,
  users,
} from '@learnsphere/db';
import type { NotificationResourceType, NotificationType } from '@learnsphere/shared';
import { eq } from 'drizzle-orm';
import type { FastifyBaseLogger } from 'fastify';
import { emailService } from './email-service.js';

export interface DispatchNotificationParams {
  userId: string;
  tenantId?: string | null | undefined;
  type: NotificationType;
  title: string;
  message: string;
  linkUrl?: string | null | undefined;
  resourceType?: NotificationResourceType | null | undefined;
  resourceId?: string | null | undefined;
  preferenceCategory?: 'announcements' | 'assignmentUpdates' | 'quizResults' | 'courseEnrollments' | undefined;
  logger?: FastifyBaseLogger | undefined;
}

/**
 * Dispatches an in-app notification, checks user preferences, and attempts optional email delivery.
 * Invariant: Non-blocking for primary LMS business transactions.
 */
export async function dispatchNotification(params: DispatchNotificationParams): Promise<string | null> {
  try {
    // 1. Check user preferences for optional categories
    if (params.preferenceCategory) {
      const [prefs] = await db
        .select()
        .from(userNotificationPreferences)
        .where(eq(userNotificationPreferences.userId, params.userId))
        .limit(1);

      if (prefs && prefs[params.preferenceCategory] === false) {
        // User explicitly disabled this category
        return null;
      }
    }

    const notificationId = randomUUID();

    // 2. Insert into notifications table
    await db.insert(notifications).values({
      id: notificationId,
      userId: params.userId,
      tenantId: params.tenantId || null,
      type: params.type,
      title: params.title,
      message: params.message,
      linkUrl: params.linkUrl || null,
      resourceType: params.resourceType || null,
      resourceId: params.resourceId || null,
      isRead: false,
    });

    // 3. Attempt email alert delivery if enabled
    try {
      const [user] = await db
        .select({ email: users.email, name: users.name })
        .from(users)
        .where(eq(users.id, params.userId))
        .limit(1);

      if (user) {
        const [prefs] = await db
          .select({ emailAlerts: userNotificationPreferences.emailAlerts })
          .from(userNotificationPreferences)
          .where(eq(userNotificationPreferences.userId, params.userId))
          .limit(1);

        const emailAllowed = prefs ? prefs.emailAlerts : true;

        if (emailAllowed) {
          const clientBaseUrl = (
            process.env.CLIENT_URL ||
            process.env.BETTER_AUTH_URL ||
            'http://localhost:3000'
          ).replace(/\/+$/, '');
          const { html, text } = emailService.buildNotificationEmail({
            userName: user.name,
            title: params.title,
            message: params.message,
            actionUrl: params.linkUrl ? `${clientBaseUrl}${params.linkUrl}` : undefined,
          });

          const emailRes = await emailService.sendEmail({
            to: user.email,
            subject: `[LearnSphere] ${params.title}`,
            html,
            text,
            logger: params.logger,
          });

          if (emailRes.success) {
            await db
              .update(notifications)
              .set({
                emailSent: true,
                emailSentAt: new Date(),
              })
              .where(eq(notifications.id, notificationId));
          }
        }
      }
    } catch (emailErr) {
      if (params.logger) {
        params.logger.warn({ err: emailErr }, 'Email notification delivery failed, in-app notice saved');
      }
    }

    return notificationId;
  } catch (err) {
    if (params.logger) {
      params.logger.error({ err, params }, 'Failed to dispatch in-app notification');
    } else {
      process.stderr.write(
        `[NotificationService Error] Failed to dispatch notice to user ${params.userId}: ${err}\n`
      );
    }
    return null;
  }
}

/**
 * Domain Event Helpers
 */

export async function notifyMembershipRequestSubmitted(params: {
  approverUserIds: string[];
  applicantName: string;
  orgName: string;
  orgSlug: string;
  tenantId: string;
  logger?: FastifyBaseLogger | undefined;
}) {
  for (const approverId of params.approverUserIds) {
    await dispatchNotification({
      userId: approverId,
      tenantId: params.tenantId,
      type: 'MEMBERSHIP',
      title: 'New Membership Request',
      message: `${params.applicantName} requested to join ${params.orgName}.`,
      linkUrl: `/t/${params.orgSlug}/members`,
      resourceType: 'MEMBERSHIP',
      logger: params.logger,
    });
  }
}

export async function notifyMembershipDecision(params: {
  applicantUserId: string;
  orgName: string;
  orgSlug: string;
  tenantId: string;
  decision: 'APPROVED' | 'REJECTED';
  role?: string | undefined;
  logger?: FastifyBaseLogger | undefined;
}) {
  const isApproved = params.decision === 'APPROVED';
  await dispatchNotification({
    userId: params.applicantUserId,
    tenantId: params.tenantId,
    type: 'MEMBERSHIP',
    title: isApproved ? 'Membership Approved!' : 'Membership Request Declined',
    message: isApproved
      ? `Your request to join ${params.orgName} has been approved with role ${params.role || 'STUDENT'}.`
      : `Your request to join ${params.orgName} was not approved.`,
    linkUrl: isApproved ? `/t/${params.orgSlug}/dashboard` : '/organizations',
    resourceType: 'MEMBERSHIP',
    logger: params.logger,
  });
}

export async function notifyCourseEnrollment(params: {
  learnerUserId: string;
  instructorUserId?: string | null | undefined;
  courseTitle: string;
  courseId: string;
  orgSlug: string;
  tenantId: string;
  logger?: FastifyBaseLogger | undefined;
}) {
  // 1. Notify student
  await dispatchNotification({
    userId: params.learnerUserId,
    tenantId: params.tenantId,
    type: 'ACADEMIC',
    title: 'Course Enrollment Confirmed',
    message: `You are successfully enrolled in "${params.courseTitle}".`,
    linkUrl: `/t/${params.orgSlug}/courses/${params.courseId}/learn`,
    resourceType: 'COURSE',
    resourceId: params.courseId,
    preferenceCategory: 'courseEnrollments',
    logger: params.logger,
  });

  // 2. Notify instructor if assigned
  if (params.instructorUserId) {
    await dispatchNotification({
      userId: params.instructorUserId,
      tenantId: params.tenantId,
      type: 'ACADEMIC',
      title: 'New Student Enrolled',
      message: `A new student has enrolled in your course "${params.courseTitle}".`,
      linkUrl: `/t/${params.orgSlug}/courses/${params.courseId}/roster`,
      resourceType: 'COURSE',
      resourceId: params.courseId,
      preferenceCategory: 'courseEnrollments',
      logger: params.logger,
    });
  }
}

export async function notifyQuizResult(params: {
  learnerUserId: string;
  quizTitle: string;
  quizId: string;
  attemptId: string;
  scorePct: number;
  passed: boolean;
  orgSlug: string;
  tenantId: string;
  logger?: FastifyBaseLogger | undefined;
}) {
  await dispatchNotification({
    userId: params.learnerUserId,
    tenantId: params.tenantId,
    type: 'ACADEMIC',
    title: `Quiz Evaluated: ${params.quizTitle}`,
    message: `You scored ${params.scorePct}% (${params.passed ? 'PASSED' : 'NOT PASSED'}). Click to view question review.`,
    linkUrl: `/t/${params.orgSlug}/quizzes/${params.quizId}/attempts/${params.attemptId}`,
    resourceType: 'QUIZ',
    resourceId: params.quizId,
    preferenceCategory: 'quizResults',
    logger: params.logger,
  });
}

export async function notifyAssignmentGraded(params: {
  learnerUserId: string;
  assignmentTitle: string;
  assignmentId: string;
  courseId: string;
  score: number;
  maxScore: number;
  orgSlug: string;
  tenantId: string;
  logger?: FastifyBaseLogger | undefined;
}) {
  await dispatchNotification({
    userId: params.learnerUserId,
    tenantId: params.tenantId,
    type: 'ACADEMIC',
    title: `Assignment Graded: ${params.assignmentTitle}`,
    message: `Your submission received ${params.score}/${params.maxScore} points. Click to review evaluation and feedback.`,
    linkUrl: `/t/${params.orgSlug}/courses/${params.courseId}/assignments/${params.assignmentId}`,
    resourceType: 'ASSIGNMENT',
    resourceId: params.assignmentId,
    preferenceCategory: 'assignmentUpdates',
    logger: params.logger,
  });
}

export async function notifyAnnouncementPublished(params: {
  recipientUserIds: string[];
  announcementTitle: string;
  announcementId: string;
  snippet: string;
  orgSlug: string;
  tenantId: string;
  logger?: FastifyBaseLogger | undefined;
}) {
  for (const userId of params.recipientUserIds) {
    await dispatchNotification({
      userId,
      tenantId: params.tenantId,
      type: 'ANNOUNCEMENT',
      title: `Announcement: ${params.announcementTitle}`,
      message: params.snippet.length > 150 ? `${params.snippet.substring(0, 150)}...` : params.snippet,
      linkUrl: `/t/${params.orgSlug}/announcements/${params.announcementId}`,
      resourceType: 'ANNOUNCEMENT',
      resourceId: params.announcementId,
      preferenceCategory: 'announcements',
      logger: params.logger,
    });
  }
}
