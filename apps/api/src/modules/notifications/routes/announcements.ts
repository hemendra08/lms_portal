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
      await db
        .update(announcements)
        .set({ status: 'PUBLISHED', publishedAt: new Date() })
        .where(
          and(
            eq(announcements.tenantId, tenant.id),
            eq(announcements.status, 'SCHEDULED'),
            sql`${announcements.scheduledFor} <= NOW()`,
          ),
        );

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
        conditions.push(
          or(
            eq(announcements.status, 'PUBLISHED'),
            eq(announcements.authorMembershipId, membership.id),
          )!,
        );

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

          conditions.push(or(...audienceFilters)!);
        } else if (membership.role === 'INSTRUCTOR') {
          // Instructors see: ALL_MEMBERS, INSTRUCTORS_ONLY, or their authored course announcements
          conditions.push(
            or(
              inArray(announcements.targetAudience, ['ALL_MEMBERS', 'INSTRUCTORS_ONLY']),
              eq(announcements.authorMembershipId, membership.id),
            )!,
          );
        }
      } else if (status && status !== 'ALL') {
        conditions.push(eq(announcements.status, status));
      }

      if (search && search.trim()) {
        const pattern = `%${search.trim()}%`;
        conditions.push(
          or(
            ilike(announcements.title, pattern),
            ilike(announcements.content, pattern),
          )!,
        );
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
      const isPublished = status === 'PUBLISHED';
      const isScheduled = status === 'SCHEDULED' && scheduledFor && new Date(scheduledFor) > now;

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
          status: isScheduled ? 'SCHEDULED' : status,
          publishedAt: isPublished ? now : null,
          scheduledFor: isScheduled ? new Date(scheduledFor!) : null,
          createdAt: now,
          updatedAt: now,
        })
        .returning();

      // If published immediately, dispatch notifications to matching members
      if (isPublished) {
        try {
          let recipientUserIds: string[] = [];

          if (courseId) {
            // Find enrolled students in this course
            const enrolled = await db
              .select({ userId: tenantMemberships.userId })
              .from(courseEnrollments)
              .innerJoin(tenantMemberships, eq(courseEnrollments.learnerMembershipId, tenantMemberships.id))
              .where(
                and(
                  eq(courseEnrollments.tenantId, tenant.id),
                  eq(courseEnrollments.courseId, courseId),
                  eq(courseEnrollments.status, 'ACTIVE'),
                ),
              );
            recipientUserIds = enrolled.map((e) => e.userId);
          } else {
            // Organization-wide recipients based on targetAudience
            const memberQuery = db
              .select({ userId: tenantMemberships.userId })
              .from(tenantMemberships)
              .where(
                and(
                  eq(tenantMemberships.organizationId, tenant.id),
                  eq(tenantMemberships.status, 'ACTIVE'),
                ),
              );

            const allMembers = await memberQuery;
            recipientUserIds = allMembers.map((m) => m.userId);
          }

          // Do not notify the author
          recipientUserIds = recipientUserIds.filter((uid) => uid !== user.id);

          await notifyAnnouncementPublished({
            recipientUserIds,
            announcementTitle: title,
            announcementId,
            snippet: content,
            orgSlug: tenant.slug,
            tenantId: tenant.id,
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

      const updates: Partial<typeof announcements.$inferInsert> = {
        updatedAt: new Date(),
      };

      if (request.body.title !== undefined) updates.title = request.body.title;
      if (request.body.content !== undefined) updates.content = request.body.content;
      if (request.body.targetAudience !== undefined) updates.targetAudience = request.body.targetAudience;
      if (request.body.status !== undefined) {
        updates.status = request.body.status;
        if (request.body.status === 'PUBLISHED' && !existing.publishedAt) {
          updates.publishedAt = new Date();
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

      return reply.status(200).send({
        ...updated,
        courseTitle: null,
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
