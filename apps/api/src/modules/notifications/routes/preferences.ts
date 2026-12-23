import { db, userNotificationPreferences } from '@learnsphere/db';
import {
  ApiErrorResponseSchema,
  NotificationPreferencesResponseSchema,
  UpdateNotificationPreferencesSchema,
} from '@learnsphere/shared';
import { eq } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { requireAuth } from '../../../hooks/auth-context.js';

export const notificationPreferencesRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  /**
   * 1. Get Current User Notification Preferences
   */
  app.get(
    '/users/me/notification-preferences',
    {
      preHandler: [requireAuth],
      schema: {
        summary: 'Get notification preferences for authenticated user',
        tags: ['Notifications'],
        response: {
          200: NotificationPreferencesResponseSchema,
          401: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const user = request.user;
      if (!user) {
        return reply.status(401).send({
          code: 'UNAUTHORIZED',
          message: 'Authentication required',
        });
      }

      const [pref] = await db
        .select()
        .from(userNotificationPreferences)
        .where(eq(userNotificationPreferences.userId, user.id));

      if (!pref) {
        // Return default system preferences
        return reply.status(200).send({
          userId: user.id,
          emailAlerts: true,
          announcements: true,
          assignmentUpdates: true,
          quizResults: true,
          courseEnrollments: true,
          updatedAt: new Date(),
        });
      }

      return reply.status(200).send({
        userId: pref.userId,
        emailAlerts: pref.emailAlerts,
        announcements: pref.announcements,
        assignmentUpdates: pref.assignmentUpdates,
        quizResults: pref.quizResults,
        courseEnrollments: pref.courseEnrollments,
        updatedAt: pref.updatedAt,
      });
    }
  );

  /**
   * 2. Update Current User Notification Preferences
   */
  app.patch(
    '/users/me/notification-preferences',
    {
      preHandler: [requireAuth],
      schema: {
        summary: 'Update notification preferences for authenticated user',
        tags: ['Notifications'],
        body: UpdateNotificationPreferencesSchema,
        response: {
          200: NotificationPreferencesResponseSchema,
          401: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const user = request.user;
      if (!user) {
        return reply.status(401).send({
          code: 'UNAUTHORIZED',
          message: 'Authentication required',
        });
      }

      const [existing] = await db
        .select()
        .from(userNotificationPreferences)
        .where(eq(userNotificationPreferences.userId, user.id));

      const result = existing
        ? (
            await db
              .update(userNotificationPreferences)
              .set({
                ...request.body,
                updatedAt: new Date(),
              })
              .where(eq(userNotificationPreferences.userId, user.id))
              .returning()
          )[0]
        : (
            await db
              .insert(userNotificationPreferences)
              .values({
                id: crypto.randomUUID(),
                userId: user.id,
                emailAlerts: request.body.emailAlerts ?? true,
                announcements: request.body.announcements ?? true,
                assignmentUpdates: request.body.assignmentUpdates ?? true,
                quizResults: request.body.quizResults ?? true,
                courseEnrollments: request.body.courseEnrollments ?? true,
                updatedAt: new Date(),
              })
              .returning()
          )[0];

      return reply.status(200).send({
        userId: result.userId,
        emailAlerts: result.emailAlerts,
        announcements: result.announcements,
        assignmentUpdates: result.assignmentUpdates,
        quizResults: result.quizResults,
        courseEnrollments: result.courseEnrollments,
        updatedAt: result.updatedAt,
      });
    }
  );
};
