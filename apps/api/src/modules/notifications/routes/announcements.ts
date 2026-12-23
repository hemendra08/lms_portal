import { randomUUID } from 'node:crypto';
import {
  announcements,
  courseEnrollments,
  courses,
  db,
  tenantMemberships,
  users,
} from '@learnsphere/db';
import {
  AnnouncementResponseSchema,
  AnnouncementsListQuerySchema,
  AnnouncementsListResponseSchema,
  ApiErrorResponseSchema,
  CreateAnnouncementSchema,
  UpdateAnnouncementSchema,
} from '@learnsphere/shared';
import { and, desc, eq, ilike, inArray, isNull, or, sql } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { verifyTenantContext } from '../../../hooks/tenant-context.js';
import {
  canCreateCourseAnnouncement,
  canCreateOrgAnnouncement,
  canManageAnnouncement,
  canViewAnnouncement,
} from '../policies/notifications.js';
import { notifyAnnouncementPublished } from '../services/notification-service.js';

export const announcementRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  async function dispatchAnnouncementNotifications(params: {
    tenantId: string;
    orgSlug: string;
    announcementId: string;
    title: string;
    content: string;
    courseId: string | null;
    targetAudience: string;
    authorMembershipId: string;
    logger: Parameters<typeof notifyAnnouncementPublished>[0]['logger'];
  }): Promise<void> {
    let recipientUserIds: string[] = [];

    if (params.courseId) {
      if (params.targetAudience === 'INSTRUCTORS_ONLY') {
        const [course] = await db
          .select({ instructorMembershipId: courses.instructorMembershipId })
          .from(courses)
          .where(and(eq(courses.tenantId, params.tenantId), eq(courses.id, params.courseId)))
          .limit(1);

        if (course?.instructorMembershipId) {
          const [inst] = await db
            .select({ userId: tenantMemberships.userId, membershipId: tenantMemberships.id })
            .from(tenantMemberships)
            .where(
              and(
                eq(tenantMemberships.id, course.instructorMembershipId),
                eq(tenantMemberships.organizationId, params.tenantId),
                eq(tenantMemberships.status, 'ACTIVE'),
              ),
            )
            .limit(1);
          if (inst && inst.membershipId !== params.authorMembershipId) {
            recipientUserIds = [inst.userId];
          }
        }
      } else {
        const enrolled = await db
          .select({
            userId: tenantMemberships.userId,
            membershipId: tenantMemberships.id,
          })
          .from(courseEnrollments)
          .innerJoin(
            tenantMemberships,
            eq(courseEnrollments.learnerMembershipId, tenantMemberships.id),
          )
          .where(
            and(
              eq(courseEnrollments.tenantId, params.tenantId),
              eq(courseEnrollments.courseId, params.courseId),
              inArray(courseEnrollments.status, ['ACTIVE', 'COMPLETED']),
              eq(tenantMemberships.status, 'ACTIVE'),
            ),
          );
        recipientUserIds = enrolled
          .filter((e) => e.membershipId !== params.authorMembershipId)
          .map((e) => e.userId);
      }
    } else {
      const roleCondition =
        params.targetAudience === 'STUDENTS_ONLY'
          ? inArray(tenantMemberships.role, ['STUDENT', 'LEARNER'])
          : params.targetAudience === 'INSTRUCTORS_ONLY'
            ? inArray(tenantMemberships.role, ['OWNER', 'ADMIN', 'INSTRUCTOR'])
            : undefined;

      const conditions = [
        eq(tenantMemberships.organizationId, params.tenantId),
        eq(tenantMemberships.status, 'ACTIVE'),
      ];
      if (roleCondition) conditions.push(roleCondition);

      const members = await db
        .select({
          userId: tenantMemberships.userId,
          membershipId: tenantMemberships.id,
        })
        .from(tenantMemberships)
        .where(and(...conditions));

      recipientUserIds = members
        .filter((m) => m.membershipId !== params.authorMembershipId)
        .map((m) => m.userId);
    }

    if (recipientUserIds.length > 0) {
      await notifyAnnouncementPublished({
        recipientUserIds: Array.from(new Set(recipientUserIds)),
        announcementTitle: params.title,
        announcementId: params.announcementId,
        snippet: params.content,
        orgSlug: params.orgSlug,
        tenantId: params.tenantId,
        logger: params.logger,
      });
    }
  }

  /**
   * 1. List Announcements in Active Tenant
   */
  app.get(
    '/t/:tenantSlug/announcements',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'List accessible announcements in organization',
        tags: ['Announcements'],
        params: z.object({ tenantSlug: z.string() }),
        querystring: AnnouncementsListQuerySchema,
        response: {
          200: AnnouncementsListResponseSchema,
          401: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const user = request.user;
      const tenant = request.tenant;
      const membership = request.membership;

      if (!user || !tenant || !membership) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const { courseId, status, search, page, limit } = request.query;
      const offset = (page - 1) * limit;

      // 1. Just-in-time publication sweep for scheduled announcements
      const dueScheduled = await db
        .update(announcements)
        .set({ status: 'PUBLISHED', publishedAt: new Date(), updatedAt: new Date() })
        .where(
          and(
            eq(announcements.tenantId, tenant.id),
            eq(announcements.status, 'SCHEDULED'),
            sql`${announcements.scheduledFor} <= NOW()`,
          ),
        )
        .returning();

      for (const item of dueScheduled) {
        try {
          await dispatchAnnouncementNotifications({
            tenantId: tenant.id,
            orgSlug: tenant.slug,
            announcementId: item.id,
            title: item.title,
            content: item.content,
            courseId: item.courseId,
            targetAudience: item.targetAudience,
            authorMembershipId: item.authorMembershipId,
            logger: request.log,
          });
        } catch (notifErr) {
          request.log.warn(
            { err: notifErr, announcementId: item.id },
            'Failed to dispatch scheduled announcement notifications',
          );
        }
      }

      // 2. Resolve learner enrollments if caller is STUDENT
      let enrolledCourseIds: string[] = [];
      if (membership.role === 'STUDENT') {
        const studentEnrollments = await db
          .select({ courseId: courseEnrollments.courseId })
          .from(courseEnrollments)
          .where(
            and(
              eq(courseEnrollments.tenantId, tenant.id),
              eq(courseEnrollments.learnerMembershipId, membership.id),
              eq(courseEnrollments.status, 'ACTIVE'),
            ),
          );
        enrolledCourseIds = studentEnrollments.map((e) => e.courseId);
      }

      // 3. Build visibility conditions
      const conditions = [eq(announcements.tenantId, tenant.id)];

      if (courseId) {
        conditions.push(eq(announcements.courseId, courseId));
      }

      const isStaff = membership.role === 'OWNER' || membership.role === 'ADMIN';

      if (!isStaff) {
        // Students and Instructors can only see PUBLISHED announcements (or their own authored items)
        const visibilityClause = or(
          eq(announcements.status, 'PUBLISHED'),
          eq(announcements.authorMembershipId, membership.id),
        );
        if (visibilityClause) conditions.push(visibilityClause);

        if (membership.role === 'STUDENT') {
          // Audience restrictions: general org announcement OR enrolled course announcement
          const audienceFilters = [
            and(
              isNull(announcements.courseId),
              inArray(announcements.targetAudience, ['ALL_MEMBERS', 'STUDENTS_ONLY']),
            ),
          ];

          if (enrolledCourseIds.length > 0) {
            audienceFilters.push(
              and(
                inArray(announcements.courseId, enrolledCourseIds),
                inArray(announcements.targetAudience, ['ALL_MEMBERS', 'STUDENTS_ONLY', 'ENROLLED_STUDENTS']),
              ),
            );
          }

          const audienceClause = or(...audienceFilters);
          if (audienceClause) conditions.push(audienceClause);
        } else if (membership.role === 'INSTRUCTOR') {
          // Instructors see: ALL_MEMBERS, INSTRUCTORS_ONLY, or their authored course announcements
          const instructorClause = or(
            inArray(announcements.targetAudience, ['ALL_MEMBERS', 'INSTRUCTORS_ONLY']),
            eq(announcements.authorMembershipId, membership.id),
          );
          if (instructorClause) conditions.push(instructorClause);
        }
      } else if (status && status !== 'ALL') {
        conditions.push(eq(announcements.status, status));
      }

      if (search?.trim()) {
        const pattern = `%${search.trim()}%`;
        const searchClause = or(
          ilike(announcements.title, pattern),
          ilike(announcements.content, pattern),
        );
        if (searchClause) conditions.push(searchClause);
      }

      const whereClause = and(...conditions);

      const [items, [{ total }]] = await Promise.all([
        db
          .select({
            id: announcements.id,
            tenantId: announcements.tenantId,
            courseId: announcements.courseId,
            authorMembershipId: announcements.authorMembershipId,
            title: announcements.title,
            content: announcements.content,
            targetAudience: announcements.targetAudience,
            status: announcements.status,
            publishedAt: announcements.publishedAt,
            scheduledFor: announcements.scheduledFor,
            createdAt: announcements.createdAt,
            updatedAt: announcements.updatedAt,
            courseTitle: courses.title,
            authorName: users.name,
            authorRole: tenantMemberships.role,
          })
          .from(announcements)
          .leftJoin(courses, eq(announcements.courseId, courses.id))
          .innerJoin(tenantMemberships, eq(announcements.authorMembershipId, tenantMemberships.id))
          .innerJoin(users, eq(tenantMemberships.userId, users.id))
          .where(whereClause)
          .orderBy(desc(announcements.publishedAt), desc(announcements.createdAt))
          .limit(limit)
          .offset(offset),
        db
          .select({ total: sql<number>`count(*)::int` })
          .from(announcements)
          .where(whereClause),
      ]);

      return reply.status(200).send({
        items: items.map((a) => ({
          ...a,
          targetAudience: a.targetAudience as 'ALL_MEMBERS' | 'STUDENTS_ONLY' | 'INSTRUCTORS_ONLY' | 'ENROLLED_STUDENTS',
          status: a.status as 'DRAFT' | 'PUBLISHED' | 'SCHEDULED' | 'ARCHIVED',
          publishedAt: a.publishedAt ? a.publishedAt.toISOString() : null,
          scheduledFor: a.scheduledFor ? a.scheduledFor.toISOString() : null,
          createdAt: a.createdAt.toISOString(),
          updatedAt: a.updatedAt.toISOString(),
        })),
        pagination: {
          page,
          limit,
          total,
        },
      });
    },
  );

  /**
   * 2. Create Announcement
   */
  app.post(
    '/t/:tenantSlug/announcements',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'Create a new organization or course announcement',
        tags: ['Announcements'],
        params: z.object({ tenantSlug: z.string() }),
        body: CreateAnnouncementSchema,
        response: {
          201: AnnouncementResponseSchema,
          400: ApiErrorResponseSchema,
          403: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const user = request.user;
      const tenant = request.tenant;
      const membership = request.membership;

      if (!user || !tenant || !membership) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const { title, content, courseId, targetAudience, status, scheduledFor } = request.body;

      // Validate Course Authorization if courseId is specified
      let resolvedCourse: typeof courses.$inferSelect | null = null;
      if (courseId) {
        const [course] = await db
          .select()
          .from(courses)
          .where(and(eq(courses.id, courseId), eq(courses.tenantId, tenant.id)))
          .limit(1);

        if (!course) {
          return reply.status(404).send({
            code: 'COURSE_NOT_FOUND',
            message: 'Target course not found in this organization.',
          });
        }

        if (!canCreateCourseAnnouncement(membership, course)) {
          return reply.status(403).send({
            code: 'FORBIDDEN',
            message: 'You can only create announcements for courses assigned to you.',
          });
        }
        resolvedCourse = course;
      } else {
        // Organization-wide announcement requires Owner or Admin
        if (!canCreateOrgAnnouncement(membership)) {
          return reply.status(403).send({
            code: 'FORBIDDEN',
            message: 'Only Organization Owners and Admins can publish organization-wide announcements.',
          });
        }
      }

      const announcementId = randomUUID();
      const now = new Date();
      if (status === 'SCHEDULED') {
        if (!scheduledFor || Number.isNaN(new Date(scheduledFor).getTime()) || new Date(scheduledFor) <= now) {
          return reply.status(400).send({
            code: 'INVALID_SCHEDULE_TIME',
            message: 'Scheduled announcements require a valid future date and time.',
          });
        }
      }
      const isPublished = status === 'PUBLISHED';
      const isScheduled = status === 'SCHEDULED';

      const [newAnnouncement] = await db
        .insert(announcements)
        .values({
          id: announcementId,
          tenantId: tenant.id,
          courseId: courseId || null,
          authorMembershipId: membership.id,
          title,
          content,
          targetAudience,
          status,
          publishedAt: isPublished ? now : null,
          scheduledFor: isScheduled && scheduledFor ? new Date(scheduledFor) : null,
          createdAt: now,
          updatedAt: now,
        })
        .returning();

      // If published immediately, dispatch notifications to matching members
      if (isPublished) {
        try {
          await dispatchAnnouncementNotifications({
            tenantId: tenant.id,
            orgSlug: tenant.slug,
            announcementId,
            title,
            content,
            courseId: courseId || null,
            targetAudience,
            authorMembershipId: membership.id,
            logger: request.log,
          });
        } catch (notifErr) {
          request.log.warn({ err: notifErr }, 'Failed to dispatch announcement notifications');
        }
      }

      return reply.status(201).send({
        ...newAnnouncement,
        courseTitle: resolvedCourse ? resolvedCourse.title : null,
        authorName: user.name,
        authorRole: membership.role,
        targetAudience: newAnnouncement.targetAudience as 'ALL_MEMBERS' | 'STUDENTS_ONLY' | 'INSTRUCTORS_ONLY' | 'ENROLLED_STUDENTS',
        status: newAnnouncement.status as 'DRAFT' | 'PUBLISHED' | 'SCHEDULED' | 'ARCHIVED',
        publishedAt: newAnnouncement.publishedAt ? newAnnouncement.publishedAt.toISOString() : null,
        scheduledFor: newAnnouncement.scheduledFor ? newAnnouncement.scheduledFor.toISOString() : null,
        createdAt: newAnnouncement.createdAt.toISOString(),
        updatedAt: newAnnouncement.updatedAt.toISOString(),
      });
    },
  );

  /**
   * 3. Get Announcement Details
   */
  app.get(
    '/t/:tenantSlug/announcements/:announcementId',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'Get announcement details by ID',
        tags: ['Announcements'],
        params: z.object({
          tenantSlug: z.string(),
          announcementId: z.string(),
        }),
        response: {
          200: AnnouncementResponseSchema,
          400: ApiErrorResponseSchema,
          401: ApiErrorResponseSchema,
          403: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const user = request.user;
      const tenant = request.tenant;
      const membership = request.membership;
      const { announcementId } = request.params as { tenantSlug: string; announcementId: string };

      if (!user || !tenant || !membership) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const [item] = await db
        .select({
          id: announcements.id,
          tenantId: announcements.tenantId,
          courseId: announcements.courseId,
          authorMembershipId: announcements.authorMembershipId,
          title: announcements.title,
          content: announcements.content,
          targetAudience: announcements.targetAudience,
          status: announcements.status,
          publishedAt: announcements.publishedAt,
          scheduledFor: announcements.scheduledFor,
          createdAt: announcements.createdAt,
          updatedAt: announcements.updatedAt,
          courseTitle: courses.title,
          authorName: users.name,
          authorRole: tenantMemberships.role,
        })
        .from(announcements)
        .leftJoin(courses, eq(announcements.courseId, courses.id))
        .innerJoin(tenantMemberships, eq(announcements.authorMembershipId, tenantMemberships.id))
        .innerJoin(users, eq(tenantMemberships.userId, users.id))
        .where(
          and(
            eq(announcements.id, announcementId),
            eq(announcements.tenantId, tenant.id),
          ),
        )
        .limit(1);

      if (!item) {
        return reply.status(404).send({
          code: 'ANNOUNCEMENT_NOT_FOUND',
          message: 'Announcement not found in this organization.',
        });
      }

      // Check course enrollment for students
      let isEnrolled = false;
      if (item.courseId && membership.role === 'STUDENT') {
        const [enrollment] = await db
          .select()
          .from(courseEnrollments)
          .where(
            and(
              eq(courseEnrollments.tenantId, tenant.id),
              eq(courseEnrollments.courseId, item.courseId),
              eq(courseEnrollments.learnerMembershipId, membership.id),
              eq(courseEnrollments.status, 'ACTIVE'),
            ),
          )
          .limit(1);
        isEnrolled = Boolean(enrollment);
      }

      if (!canViewAnnouncement(membership, item, isEnrolled)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to view this announcement.',
        });
      }

      return reply.status(200).send({
        ...item,
        targetAudience: item.targetAudience as 'ALL_MEMBERS' | 'STUDENTS_ONLY' | 'INSTRUCTORS_ONLY' | 'ENROLLED_STUDENTS',
        status: item.status as 'DRAFT' | 'PUBLISHED' | 'SCHEDULED' | 'ARCHIVED',
        publishedAt: item.publishedAt ? item.publishedAt.toISOString() : null,
        scheduledFor: item.scheduledFor ? item.scheduledFor.toISOString() : null,
        createdAt: item.createdAt.toISOString(),
        updatedAt: item.updatedAt.toISOString(),
      });
    },
  );

  /**
   * 4. Update Announcement
   */
  app.patch(
    '/t/:tenantSlug/announcements/:announcementId',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'Update or publish an announcement',
        tags: ['Announcements'],
        params: z.object({
          tenantSlug: z.string(),
          announcementId: z.string(),
        }),
        body: UpdateAnnouncementSchema,
        response: {
          200: AnnouncementResponseSchema,
          400: ApiErrorResponseSchema,
          401: ApiErrorResponseSchema,
          403: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const user = request.user;
      const tenant = request.tenant;
      const membership = request.membership;
      const { announcementId } = request.params as { tenantSlug: string; announcementId: string };

      if (!user || !tenant || !membership) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const [existing] = await db
        .select()
        .from(announcements)
        .where(
          and(
            eq(announcements.id, announcementId),
            eq(announcements.tenantId, tenant.id),
          ),
        )
        .limit(1);

      if (!existing) {
        return reply.status(404).send({
          code: 'ANNOUNCEMENT_NOT_FOUND',
          message: 'Announcement not found in this organization.',
        });
      }

      if (!canManageAnnouncement(membership, existing)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to edit this announcement.',
        });
      }

      const now = new Date();
      const updates: Partial<typeof announcements.$inferInsert> = {
        updatedAt: now,
      };

      const nextStatus = request.body.status ?? existing.status;
      const nextScheduledForStr =
        request.body.scheduledFor !== undefined
          ? request.body.scheduledFor
          : existing.scheduledFor
            ? existing.scheduledFor.toISOString()
            : null;

      if (nextStatus === 'SCHEDULED') {
        if (
          !nextScheduledForStr ||
          Number.isNaN(new Date(nextScheduledForStr).getTime()) ||
          new Date(nextScheduledForStr) <= now
        ) {
          return reply.status(400).send({
            code: 'INVALID_SCHEDULE_TIME',
            message: 'Scheduled announcements require a valid future date and time.',
          });
        }
      }

      if (request.body.title !== undefined) updates.title = request.body.title;
      if (request.body.content !== undefined) updates.content = request.body.content;
      if (request.body.targetAudience !== undefined) {
        updates.targetAudience = request.body.targetAudience;
      }
      if (request.body.status !== undefined) {
        updates.status = request.body.status;
        if (request.body.status === 'PUBLISHED' && !existing.publishedAt) {
          updates.publishedAt = now;
        }
      }
      if (request.body.scheduledFor !== undefined) {
        updates.scheduledFor = request.body.scheduledFor ? new Date(request.body.scheduledFor) : null;
      }

      const [updated] = await db
        .update(announcements)
        .set(updates)
        .where(eq(announcements.id, existing.id))
        .returning();

      if (
        request.body.status === 'PUBLISHED' &&
        existing.status !== 'PUBLISHED' &&
        !existing.publishedAt
      ) {
        try {
          await dispatchAnnouncementNotifications({
            tenantId: tenant.id,
            orgSlug: tenant.slug,
            announcementId: updated.id,
            title: updated.title,
            content: updated.content,
            courseId: updated.courseId,
            targetAudience: updated.targetAudience,
            authorMembershipId: updated.authorMembershipId,
            logger: request.log,
          });
        } catch (notifErr) {
          request.log.warn({ err: notifErr }, 'Failed to dispatch published announcement alerts');
        }
      }

      let resolvedCourseTitle: string | null = null;
      if (updated.courseId) {
        const [courseRow] = await db
          .select({ title: courses.title })
          .from(courses)
          .where(and(eq(courses.tenantId, tenant.id), eq(courses.id, updated.courseId)))
          .limit(1);
        resolvedCourseTitle = courseRow?.title ?? null;
      }

      return reply.status(200).send({
        ...updated,
        courseTitle: resolvedCourseTitle,
        authorName: user.name,
        authorRole: membership.role,
        targetAudience: updated.targetAudience as 'ALL_MEMBERS' | 'STUDENTS_ONLY' | 'INSTRUCTORS_ONLY' | 'ENROLLED_STUDENTS',
        status: updated.status as 'DRAFT' | 'PUBLISHED' | 'SCHEDULED' | 'ARCHIVED',
        publishedAt: updated.publishedAt ? updated.publishedAt.toISOString() : null,
        scheduledFor: updated.scheduledFor ? updated.scheduledFor.toISOString() : null,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      });
    },
  );

  /**
   * 5. Archive / Delete Announcement
   */
  app.delete(
    '/t/:tenantSlug/announcements/:announcementId',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'Archive or delete an announcement',
        tags: ['Announcements'],
        params: z.object({
          tenantSlug: z.string(),
          announcementId: z.string(),
        }),
        response: {
          200: z.object({ success: z.boolean(), message: z.string() }),
          401: ApiErrorResponseSchema,
          403: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const user = request.user;
      const tenant = request.tenant;
      const membership = request.membership;
      const { announcementId } = request.params as { tenantSlug: string; announcementId: string };

      if (!user || !tenant || !membership) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const [existing] = await db
        .select()
        .from(announcements)
        .where(
          and(
            eq(announcements.id, announcementId),
            eq(announcements.tenantId, tenant.id),
          ),
        )
        .limit(1);

      if (!existing) {
        return reply.status(404).send({
          code: 'ANNOUNCEMENT_NOT_FOUND',
          message: 'Announcement not found in this organization.',
        });
      }

      if (!canManageAnnouncement(membership, existing)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to delete this announcement.',
        });
      }

      await db.delete(announcements).where(eq(announcements.id, existing.id));

      return reply.status(200).send({
        success: true,
        message: 'Announcement deleted successfully.',
      });
    },
  );
};
