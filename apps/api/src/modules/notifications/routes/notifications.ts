import { db, notifications, organizations } from '@learnsphere/db';
import {
  ApiErrorResponseSchema,
  NotificationResponseSchema,
  NotificationsListQuerySchema,
  NotificationsListResponseSchema,
  UnreadCountResponseSchema,
} from '@learnsphere/shared';
import { and, desc, eq, ilike, isNull, or, sql } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { requireAuth } from '../../../hooks/auth-context.js';
import { verifyTenantContext } from '../../../hooks/tenant-context.js';

export const notificationRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  /**
   * 1. List Notifications in Active Tenant
   */
  app.get(
    '/t/:tenantSlug/notifications',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'List user notifications in active organization',
        tags: ['Notifications'],
        params: z.object({ tenantSlug: z.string() }),
        querystring: NotificationsListQuerySchema,
        response: {
          200: NotificationsListResponseSchema,
          401: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const user = request.user;
      const tenant = request.tenant;

      if (!user || !tenant) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const { status, type, search, page, limit } = request.query;
      const offset = (page - 1) * limit;

      // Base filters: belonging to current user and either this tenant or global platform notice
      const conditions = [
        eq(notifications.userId, user.id),
        or(eq(notifications.tenantId, tenant.id), isNull(notifications.tenantId)),
      ];

      if (status === 'UNREAD') {
        conditions.push(eq(notifications.isRead, false));
      } else if (status === 'READ') {
        conditions.push(eq(notifications.isRead, true));
      }

      if (type && type !== 'ALL') {
        conditions.push(eq(notifications.type, type));
      }

      if (search?.trim()) {
        const pattern = `%${search.trim()}%`;
        const searchClause = or(
          ilike(notifications.title, pattern),
          ilike(notifications.message, pattern),
        );
        if (searchClause) conditions.push(searchClause);
      }

      const whereClause = and(...conditions);

      const [items, [{ total }], [{ unreadCount }]] = await Promise.all([
        db
          .select({
            id: notifications.id,
            userId: notifications.userId,
            tenantId: notifications.tenantId,
            type: notifications.type,
            title: notifications.title,
            message: notifications.message,
            linkUrl: notifications.linkUrl,
            resourceType: notifications.resourceType,
            resourceId: notifications.resourceId,
            isRead: notifications.isRead,
            readAt: notifications.readAt,
            expiresAt: notifications.expiresAt,
            createdAt: notifications.createdAt,
            tenantName: organizations.name,
            tenantSlug: organizations.slug,
          })
          .from(notifications)
          .leftJoin(organizations, eq(notifications.tenantId, organizations.id))
          .where(whereClause)
          .orderBy(desc(notifications.createdAt))
          .limit(limit)
          .offset(offset),
        db
          .select({ total: sql<number>`count(*)::int` })
          .from(notifications)
          .where(whereClause),
        db
          .select({ unreadCount: sql<number>`count(*)::int` })
          .from(notifications)
          .where(
            and(
              eq(notifications.userId, user.id),
              or(eq(notifications.tenantId, tenant.id), isNull(notifications.tenantId)),
              eq(notifications.isRead, false),
            ),
          ),
      ]);

      return reply.status(200).send({
        items: items.map((item) => ({
          ...item,
          type: item.type as 'ACADEMIC' | 'ANNOUNCEMENT' | 'SYSTEM' | 'MEMBERSHIP',
          resourceType: (item.resourceType as 'COURSE' | 'QUIZ' | 'ASSIGNMENT' | 'ANNOUNCEMENT' | 'MEMBERSHIP') || null,
          createdAt: item.createdAt.toISOString(),
          readAt: item.readAt ? item.readAt.toISOString() : null,
          expiresAt: item.expiresAt ? item.expiresAt.toISOString() : null,
        })),
        pagination: {
          page,
          limit,
          total,
        },
        unreadCount,
      });
    },
  );

  /**
   * 2. Quick Unread Notification Count for Header Bell
   */
  app.get(
    '/t/:tenantSlug/notifications/unread-count',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'Get count of unread notifications in tenant',
        tags: ['Notifications'],
        params: z.object({ tenantSlug: z.string() }),
        response: {
          200: UnreadCountResponseSchema,
          401: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const user = request.user;
      const tenant = request.tenant;

      if (!user || !tenant) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const [res] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(notifications)
        .where(
          and(
            eq(notifications.userId, user.id),
            or(eq(notifications.tenantId, tenant.id), isNull(notifications.tenantId)),
            eq(notifications.isRead, false),
          ),
        );

      return reply.status(200).send({ count: res?.count ?? 0 });
    },
  );

  /**
   * 3. Mark Single Notification Read (Tenant-scoped)
   */
  app.patch(
    '/t/:tenantSlug/notifications/:notificationId/read',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'Mark single notification as read',
        tags: ['Notifications'],
        params: z.object({
          tenantSlug: z.string(),
          notificationId: z.string(),
        }),
        response: {
          200: NotificationResponseSchema,
          401: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const user = request.user;
      const tenant = request.tenant;
      const { notificationId } = request.params as { tenantSlug: string; notificationId: string };

      if (!user || !tenant) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      // Check notification belongs to current user and either this tenant or global
      const [existing] = await db
        .select()
        .from(notifications)
        .where(
          and(
            eq(notifications.id, notificationId),
            eq(notifications.userId, user.id),
            or(eq(notifications.tenantId, tenant.id), isNull(notifications.tenantId)),
          ),
        )
        .limit(1);

      if (!existing) {
        return reply.status(404).send({
          code: 'NOTIFICATION_NOT_FOUND',
          message: 'Notification not found',
        });
      }

      const [updated] = await db
        .update(notifications)
        .set({
          isRead: true,
          readAt: new Date(),
        })
        .where(eq(notifications.id, existing.id))
        .returning();

      return reply.status(200).send({
        ...updated,
        type: updated.type as 'ACADEMIC' | 'ANNOUNCEMENT' | 'SYSTEM' | 'MEMBERSHIP',
        resourceType: (updated.resourceType as 'COURSE' | 'QUIZ' | 'ASSIGNMENT' | 'ANNOUNCEMENT' | 'MEMBERSHIP') || null,
        createdAt: updated.createdAt.toISOString(),
        readAt: updated.readAt ? updated.readAt.toISOString() : null,
        expiresAt: updated.expiresAt ? updated.expiresAt.toISOString() : null,
      });
    },
  );

  /**
   * 4. Mark All Notifications as Read in Tenant
   */
  app.post(
    '/t/:tenantSlug/notifications/mark-all-read',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'Mark all notifications as read in organization',
        tags: ['Notifications'],
        params: z.object({ tenantSlug: z.string() }),
        response: {
          200: z.object({ success: z.boolean(), updatedCount: z.number() }),
          401: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const user = request.user;
      const tenant = request.tenant;

      if (!user || !tenant) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const updated = await db
        .update(notifications)
        .set({
          isRead: true,
          readAt: new Date(),
        })
        .where(
          and(
            eq(notifications.userId, user.id),
            or(eq(notifications.tenantId, tenant.id), isNull(notifications.tenantId)),
            eq(notifications.isRead, false),
          ),
        )
        .returning();

      return reply.status(200).send({
        success: true,
        updatedCount: updated.length,
      });
    },
  );

  /**
   * 5. Global Notification Feed (Personal Hub / Cross-Tenant)
   */
  app.get(
    '/notifications',
    {
      preHandler: [requireAuth],
      schema: {
        summary: 'List all notifications for authenticated user across organizations',
        tags: ['Notifications'],
        querystring: NotificationsListQuerySchema,
        response: {
          200: NotificationsListResponseSchema,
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

      const { status, type, search, page, limit } = request.query;
      const offset = (page - 1) * limit;

      const conditions = [eq(notifications.userId, user.id)];

      if (status === 'UNREAD') {
        conditions.push(eq(notifications.isRead, false));
      } else if (status === 'READ') {
        conditions.push(eq(notifications.isRead, true));
      }

      if (type && type !== 'ALL') {
        conditions.push(eq(notifications.type, type));
      }

      if (search?.trim()) {
        const pattern = `%${search.trim()}%`;
        const searchClause = or(
          ilike(notifications.title, pattern),
          ilike(notifications.message, pattern),
        );
        if (searchClause) conditions.push(searchClause);
      }

      const whereClause = and(...conditions);

      const [items, [{ total }], [{ unreadCount }]] = await Promise.all([
        db
          .select({
            id: notifications.id,
            userId: notifications.userId,
            tenantId: notifications.tenantId,
            type: notifications.type,
            title: notifications.title,
            message: notifications.message,
            linkUrl: notifications.linkUrl,
            resourceType: notifications.resourceType,
            resourceId: notifications.resourceId,
            isRead: notifications.isRead,
            readAt: notifications.readAt,
            expiresAt: notifications.expiresAt,
            createdAt: notifications.createdAt,
            tenantName: organizations.name,
            tenantSlug: organizations.slug,
          })
          .from(notifications)
          .leftJoin(organizations, eq(notifications.tenantId, organizations.id))
          .where(whereClause)
          .orderBy(desc(notifications.createdAt))
          .limit(limit)
          .offset(offset),
        db
          .select({ total: sql<number>`count(*)::int` })
          .from(notifications)
          .where(whereClause),
        db
          .select({ unreadCount: sql<number>`count(*)::int` })
          .from(notifications)
          .where(and(eq(notifications.userId, user.id), eq(notifications.isRead, false))),
      ]);

      return reply.status(200).send({
        items: items.map((item) => ({
          ...item,
          type: item.type as 'ACADEMIC' | 'ANNOUNCEMENT' | 'SYSTEM' | 'MEMBERSHIP',
          resourceType: (item.resourceType as 'COURSE' | 'QUIZ' | 'ASSIGNMENT' | 'ANNOUNCEMENT' | 'MEMBERSHIP') || null,
          createdAt: item.createdAt.toISOString(),
          readAt: item.readAt ? item.readAt.toISOString() : null,
          expiresAt: item.expiresAt ? item.expiresAt.toISOString() : null,
        })),
        pagination: {
          page,
          limit,
          total,
        },
        unreadCount,
      });
    },
  );

  /**
   * 6. Global Unread Notification Count
   */
  app.get(
    '/notifications/unread-count',
    {
      preHandler: [requireAuth],
      schema: {
        summary: 'Get global unread notification count for user',
        tags: ['Notifications'],
        response: {
          200: UnreadCountResponseSchema,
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

      const [res] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(notifications)
        .where(and(eq(notifications.userId, user.id), eq(notifications.isRead, false)));

      return reply.status(200).send({ count: res?.count ?? 0 });
    },
  );

  /**
   * 6b. Global Mark Single Notification Read
   */
  app.patch(
    '/notifications/:notificationId/read',
    {
      preHandler: [requireAuth],
      schema: {
        summary: 'Mark single notification as read globally for user',
        tags: ['Notifications'],
        params: z.object({ notificationId: z.string() }),
        response: {
          200: NotificationResponseSchema,
          401: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const user = request.user;
      const { notificationId } = request.params;

      if (!user) {
        return reply.status(401).send({
          code: 'UNAUTHORIZED',
          message: 'Authentication required',
        });
      }

      const [existing] = await db
        .select()
        .from(notifications)
        .where(and(eq(notifications.id, notificationId), eq(notifications.userId, user.id)))
        .limit(1);

      if (!existing) {
        return reply.status(404).send({
          code: 'NOTIFICATION_NOT_FOUND',
          message: 'Notification not found',
        });
      }

      const [updated] = await db
        .update(notifications)
        .set({
          isRead: true,
          readAt: existing.readAt ?? new Date(),
        })
        .where(eq(notifications.id, existing.id))
        .returning();

      return reply.status(200).send({
        ...updated,
        type: updated.type as 'ACADEMIC' | 'ANNOUNCEMENT' | 'SYSTEM' | 'MEMBERSHIP',
        resourceType:
          (updated.resourceType as
            | 'COURSE'
            | 'QUIZ'
            | 'ASSIGNMENT'
            | 'ANNOUNCEMENT'
            | 'MEMBERSHIP') || null,
        createdAt: updated.createdAt.toISOString(),
        readAt: updated.readAt ? updated.readAt.toISOString() : null,
        expiresAt: updated.expiresAt ? updated.expiresAt.toISOString() : null,
      });
    },
  );

  /**
   * 7. Global Mark All Read
   */
  app.post(
    '/notifications/mark-all-read',
    {
      preHandler: [requireAuth],
      schema: {
        summary: 'Mark all notifications as read globally for user',
        tags: ['Notifications'],
        response: {
          200: z.object({ success: z.boolean(), updatedCount: z.number() }),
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

      const updated = await db
        .update(notifications)
        .set({
          isRead: true,
          readAt: new Date(),
        })
        .where(and(eq(notifications.userId, user.id), eq(notifications.isRead, false)))
        .returning();

      return reply.status(200).send({
        success: true,
        updatedCount: updated.length,
      });
    },
  );

  /**
   * 8. Dismiss / Delete Single Notification
   */
  app.delete(
    '/notifications/:notificationId',
    {
      preHandler: [requireAuth],
      schema: {
        summary: 'Delete or dismiss a notification',
        tags: ['Notifications'],
        params: z.object({ notificationId: z.string() }),
        response: {
          200: z.object({ success: z.boolean() }),
          401: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const user = request.user;
      const { notificationId } = request.params;

      if (!user) {
        return reply.status(401).send({
          code: 'UNAUTHORIZED',
          message: 'Authentication required',
        });
      }

      const [existing] = await db
        .select()
        .from(notifications)
        .where(and(eq(notifications.id, notificationId), eq(notifications.userId, user.id)))
        .limit(1);

      if (!existing) {
        return reply.status(404).send({
          code: 'NOTIFICATION_NOT_FOUND',
          message: 'Notification not found',
        });
      }

      await db.delete(notifications).where(eq(notifications.id, existing.id));

      return reply.status(200).send({ success: true });
    },
  );
};
