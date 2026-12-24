import { randomUUID } from 'node:crypto';
import {
  type Course,
  contentResources,
  courseEnrollments,
  courseModules,
  courses,
  db,
  lessons,
} from '@learnsphere/db';
import {
  ApiErrorResponseSchema,
  CourseCurriculumResponseSchema,
  CreateLessonSchema,
  CreateModuleSchema,
  LessonDetailResponseSchema,
  ModuleResponseSchema,
  ReorderLessonsSchema,
  ReorderModulesSchema,
  UpdateLessonSchema,
  UpdateModuleSchema,
} from '@learnsphere/shared';
import { and, asc, eq, inArray, max, or, sql } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { verifyTenantContext } from '../../../hooks/tenant-context.js';
import { logAuditEvent } from '../../tenancy/services/audit.js';
import {
  canEditCourse,
  canManageCurriculum,
  canViewCourse,
  canViewLesson,
} from '../policies/course-policy.js';

export const curriculumRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  /**
   * Helper: Find course by UUID or slug strictly scoped to tenant
   */
  async function findTenantCourse(
    tenantId: string,
    courseIdOrSlug: string,
  ): Promise<Course | null> {
    const [course] = await db
      .select()
      .from(courses)
      .where(
        and(
          eq(courses.tenantId, tenantId),
          or(eq(courses.id, courseIdOrSlug), eq(courses.slug, courseIdOrSlug)),
        ),
      )
      .limit(1);

    return course ?? null;
  }

  /**
   * 1. Get Course Curriculum Outline (Modules and Lessons)
   */
  app.get(
    '/t/:tenantSlug/courses/:courseId/curriculum',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'Get course curriculum tree with sections and lessons',
        tags: ['Curriculum'],
        params: z.object({ tenantSlug: z.string(), courseId: z.string() }),
        response: {
          200: CourseCurriculumResponseSchema,
          401: ApiErrorResponseSchema,
          403: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;
      const { courseId } = request.params as { tenantSlug: string; courseId: string };

      if (!tenant || !membership) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const course = await findTenantCourse(tenant.id, courseId);
      if (!course) {
        return reply.status(404).send({
          code: 'COURSE_NOT_FOUND',
          message: 'Course not found in this organization',
        });
      }

      if (!canViewCourse(membership, course)) {
        return reply.status(404).send({
          code: 'COURSE_NOT_FOUND',
          message: 'Course not found in this organization',
        });
      }

      const isInstructorOrAdmin = canEditCourse(membership, course);

      // Fetch all modules for course
      const allModules = await db
        .select()
        .from(courseModules)
        .where(and(eq(courseModules.tenantId, tenant.id), eq(courseModules.courseId, course.id)))
        .orderBy(asc(courseModules.sortOrder));

      // Fetch all lessons for course
      const allLessons = await db
        .select()
        .from(lessons)
        .where(and(eq(lessons.tenantId, tenant.id), eq(lessons.courseId, course.id)))
        .orderBy(asc(lessons.sortOrder));

      // Filter lessons for students (only published)
      const visibleLessons = isInstructorOrAdmin
        ? allLessons
        : allLessons.filter((l) => l.status === 'PUBLISHED');

      // Group lessons by moduleId
      const lessonsByModule = new Map<string, typeof visibleLessons>();
      for (const lesson of visibleLessons) {
        const list = lessonsByModule.get(lesson.moduleId) ?? [];
        list.push(lesson);
        lessonsByModule.set(lesson.moduleId, list);
      }

      const formattedModules = allModules.map((mod) => ({
        id: mod.id,
        title: mod.title,
        description: mod.description,
        sortOrder: mod.sortOrder,
        lessons: (lessonsByModule.get(mod.id) ?? []).map((l) => ({
          id: l.id,
          title: l.title,
          contentType: l.contentType as 'MARKDOWN' | 'VIDEO_EMBED' | 'PDF_DOCUMENT',
          sortOrder: l.sortOrder,
          status: l.status as 'DRAFT' | 'PUBLISHED',
          videoUrl: l.videoUrl,
          documentUrl: l.documentUrl,
          estimatedDurationMinutes: l.estimatedDurationMinutes,
          updatedAt: l.updatedAt.toISOString(),
        })),
      }));

      return reply.status(200).send({
        courseId: course.id,
        courseTitle: course.title,
        courseStatus: course.status,
        modules: formattedModules,
      });
    },
  );

  /**
   * 2. Add Section / Module
   */
  app.post(
    '/t/:tenantSlug/courses/:courseId/modules',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'Add a new section/module to a course',
        tags: ['Curriculum'],
        params: z.object({ tenantSlug: z.string(), courseId: z.string() }),
        body: CreateModuleSchema,
        response: {
          201: ModuleResponseSchema,
          401: ApiErrorResponseSchema,
          403: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;
      const user = request.user;
      const { courseId } = request.params as { tenantSlug: string; courseId: string };
      const body = request.body;

      if (!tenant || !membership || !user) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const course = await findTenantCourse(tenant.id, courseId);
      if (!course) {
        return reply.status(404).send({
          code: 'COURSE_NOT_FOUND',
          message: 'Course not found in this organization',
        });
      }

      if (!canManageCurriculum(membership, course)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to modify this course curriculum',
        });
      }

      // Calculate next sort_order
      const [orderResult] = await db
        .select({ maxOrder: max(courseModules.sortOrder) })
        .from(courseModules)
        .where(and(eq(courseModules.tenantId, tenant.id), eq(courseModules.courseId, course.id)));

      const nextOrder = (orderResult?.maxOrder ?? 0) + 1;
      const newModuleId = randomUUID();

      const [newModule] = await db
        .insert(courseModules)
        .values({
          id: newModuleId,
          tenantId: tenant.id,
          courseId: course.id,
          title: body.title,
          description: body.description ?? null,
          sortOrder: nextOrder,
        })
        .returning();

      await logAuditEvent({
        tenantId: tenant.id,
        actorUserId: user.id,
        action: 'COURSE_MODULE_CREATED',
        entityType: 'course_module',
        entityId: newModule.id,
        metadata: { courseId: course.id, title: newModule.title, sortOrder: newModule.sortOrder },
      });

      return reply.status(201).send({
        id: newModule.id,
        courseId: newModule.courseId,
        title: newModule.title,
        description: newModule.description,
        sortOrder: newModule.sortOrder,
        createdAt: newModule.createdAt.toISOString(),
        updatedAt: newModule.updatedAt.toISOString(),
      });
    },
  );

  /**
   * 3. Update Section / Module
   */
  app.patch(
    '/t/:tenantSlug/courses/:courseId/modules/:moduleId',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'Update section/module details',
        tags: ['Curriculum'],
        params: z.object({
          tenantSlug: z.string(),
          courseId: z.string(),
          moduleId: z.string(),
        }),
        body: UpdateModuleSchema,
        response: {
          200: ModuleResponseSchema,
          401: ApiErrorResponseSchema,
          403: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;
      const { courseId, moduleId } = request.params as {
        tenantSlug: string;
        courseId: string;
        moduleId: string;
      };
      const body = request.body;

      if (!tenant || !membership) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const course = await findTenantCourse(tenant.id, courseId);
      if (!course) {
        return reply.status(404).send({
          code: 'COURSE_NOT_FOUND',
          message: 'Course not found in this organization',
        });
      }

      if (!canManageCurriculum(membership, course)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to modify this course curriculum',
        });
      }

      const [existingModule] = await db
        .select()
        .from(courseModules)
        .where(
          and(
            eq(courseModules.tenantId, tenant.id),
            eq(courseModules.courseId, course.id),
            eq(courseModules.id, moduleId),
          ),
        )
        .limit(1);

      if (!existingModule) {
        return reply.status(404).send({
          code: 'MODULE_NOT_FOUND',
          message: 'Section not found in this course',
        });
      }

      const updateData: Partial<typeof courseModules.$inferInsert> = {
        updatedAt: new Date(),
      };
      if (body.title !== undefined) updateData.title = body.title;
      if (body.description !== undefined) updateData.description = body.description;

      const [updatedModule] = await db
        .update(courseModules)
        .set(updateData)
        .where(
          and(
            eq(courseModules.tenantId, tenant.id),
            eq(courseModules.courseId, course.id),
            eq(courseModules.id, moduleId),
          ),
        )
        .returning();

      return reply.status(200).send({
        id: updatedModule.id,
        courseId: updatedModule.courseId,
        title: updatedModule.title,
        description: updatedModule.description,
        sortOrder: updatedModule.sortOrder,
        createdAt: updatedModule.createdAt.toISOString(),
        updatedAt: updatedModule.updatedAt.toISOString(),
      });
    },
  );

  /**
   * 4. Delete Section / Module
   */
  app.delete(
    '/t/:tenantSlug/courses/:courseId/modules/:moduleId',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'Delete a section/module and its lessons',
        tags: ['Curriculum'],
        params: z.object({
          tenantSlug: z.string(),
          courseId: z.string(),
          moduleId: z.string(),
        }),
        response: {
          204: z.object({}),
          401: ApiErrorResponseSchema,
          403: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;
      const { courseId, moduleId } = request.params as {
        tenantSlug: string;
        courseId: string;
        moduleId: string;
      };

      if (!tenant || !membership) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const course = await findTenantCourse(tenant.id, courseId);
      if (!course) {
        return reply.status(404).send({
          code: 'COURSE_NOT_FOUND',
          message: 'Course not found in this organization',
        });
      }

      if (!canManageCurriculum(membership, course)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to delete this section',
        });
      }

      const [existingModule] = await db
        .select()
        .from(courseModules)
        .where(
          and(
            eq(courseModules.tenantId, tenant.id),
            eq(courseModules.courseId, course.id),
            eq(courseModules.id, moduleId),
          ),
        )
        .limit(1);

      if (!existingModule) {
        return reply.status(404).send({
          code: 'MODULE_NOT_FOUND',
          message: 'Section not found in this course',
        });
      }

      await db
        .delete(courseModules)
        .where(
          and(
            eq(courseModules.tenantId, tenant.id),
            eq(courseModules.courseId, course.id),
            eq(courseModules.id, moduleId),
          ),
        );

      return reply.status(204).send({});
    },
  );

  /**
   * 5. Reorder Sections / Modules
   */
  app.put(
    '/t/:tenantSlug/courses/:courseId/modules/reorder',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'Reorder sections in a course',
        tags: ['Curriculum'],
        params: z.object({ tenantSlug: z.string(), courseId: z.string() }),
        body: ReorderModulesSchema,
        response: {
          200: z.object({ success: z.boolean() }),
          401: ApiErrorResponseSchema,
          403: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;
      const { courseId } = request.params as { tenantSlug: string; courseId: string };
      const { moduleIds } = request.body;

      if (!tenant || !membership) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const course = await findTenantCourse(tenant.id, courseId);
      if (!course) {
        return reply.status(404).send({
          code: 'COURSE_NOT_FOUND',
          message: 'Course not found in this organization',
        });
      }

      if (!canManageCurriculum(membership, course)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to reorder sections in this course',
        });
      }

      if (moduleIds.length > 0) {
        const sortCase = sql`CASE ${courseModules.id} ${sql.join(
          moduleIds.map((id, i) => sql`WHEN ${id} THEN ${i + 1}::int`),
          sql` `,
        )} END`;
        await db
          .update(courseModules)
          .set({ sortOrder: sortCase, updatedAt: new Date() })
          .where(
            and(
              eq(courseModules.tenantId, tenant.id),
              eq(courseModules.courseId, course.id),
              inArray(courseModules.id, moduleIds),
            ),
          );
      }

      return reply.status(200).send({ success: true });
    },
  );

  /**
   * 6. Add Lesson to Section
   */
  app.post(
    '/t/:tenantSlug/courses/:courseId/modules/:moduleId/lessons',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'Add a new lesson to a section',
        tags: ['Curriculum'],
        params: z.object({
          tenantSlug: z.string(),
          courseId: z.string(),
          moduleId: z.string(),
        }),
        body: CreateLessonSchema,
        response: {
          201: LessonDetailResponseSchema,
          401: ApiErrorResponseSchema,
          403: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;
      const user = request.user;
      const { courseId, moduleId } = request.params as {
        tenantSlug: string;
        courseId: string;
        moduleId: string;
      };
      const body = request.body;

      if (!tenant || !membership || !user) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const course = await findTenantCourse(tenant.id, courseId);
      if (!course) {
        return reply.status(404).send({
          code: 'COURSE_NOT_FOUND',
          message: 'Course not found in this organization',
        });
      }

      if (!canManageCurriculum(membership, course)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to modify this course curriculum',
        });
      }

      const [existingModule] = await db
        .select()
        .from(courseModules)
        .where(
          and(
            eq(courseModules.tenantId, tenant.id),
            eq(courseModules.courseId, course.id),
            eq(courseModules.id, moduleId),
          ),
        )
        .limit(1);

      if (!existingModule) {
        return reply.status(404).send({
          code: 'MODULE_NOT_FOUND',
          message: 'Section not found in this course',
        });
      }

      const [orderResult] = await db
        .select({ maxOrder: max(lessons.sortOrder) })
        .from(lessons)
        .where(
          and(
            eq(lessons.tenantId, tenant.id),
            eq(lessons.courseId, course.id),
            eq(lessons.moduleId, moduleId),
          ),
        );

      const nextOrder = (orderResult?.maxOrder ?? 0) + 1;
      const newLessonId = randomUUID();

      const [newLesson] = await db
        .insert(lessons)
        .values({
          id: newLessonId,
          tenantId: tenant.id,
          courseId: course.id,
          moduleId: existingModule.id,
          title: body.title,
          contentType: body.contentType,
          body: body.body ?? '',
          videoUrl: body.videoUrl ? body.videoUrl : null,
          documentUrl: body.documentUrl ? body.documentUrl : null,
          estimatedDurationMinutes: body.estimatedDurationMinutes ?? null,
          sortOrder: nextOrder,
          status: 'DRAFT',
        })
        .returning();

      await logAuditEvent({
        tenantId: tenant.id,
        actorUserId: user.id,
        action: 'COURSE_LESSON_CREATED',
        entityType: 'lesson',
        entityId: newLesson.id,
        metadata: { courseId: course.id, moduleId: existingModule.id, title: newLesson.title },
      });

      return reply.status(201).send({
        id: newLesson.id,
        courseId: newLesson.courseId,
        moduleId: newLesson.moduleId,
        title: newLesson.title,
        contentType: newLesson.contentType as 'MARKDOWN' | 'VIDEO_EMBED' | 'PDF_DOCUMENT',
        body: newLesson.body,
        videoUrl: newLesson.videoUrl,
        documentUrl: newLesson.documentUrl,
        estimatedDurationMinutes: newLesson.estimatedDurationMinutes,
        sortOrder: newLesson.sortOrder,
        status: newLesson.status as 'DRAFT' | 'PUBLISHED',
        resources: [],
        createdAt: newLesson.createdAt.toISOString(),
        updatedAt: newLesson.updatedAt.toISOString(),
      });
    },
  );

  /**
   * 7. Get Lesson Detail
   */
  app.get(
    '/t/:tenantSlug/courses/:courseId/lessons/:lessonId',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'Get lesson detail by ID',
        tags: ['Curriculum'],
        params: z.object({
          tenantSlug: z.string(),
          courseId: z.string(),
          lessonId: z.string(),
        }),
        response: {
          200: LessonDetailResponseSchema,
          401: ApiErrorResponseSchema,
          403: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;
      const { courseId, lessonId } = request.params as {
        tenantSlug: string;
        courseId: string;
        lessonId: string;
      };

      if (!tenant || !membership) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const course = await findTenantCourse(tenant.id, courseId);
      if (!course) {
        return reply.status(404).send({
          code: 'COURSE_NOT_FOUND',
          message: 'Course not found in this organization',
        });
      }

      const [lesson] = await db
        .select()
        .from(lessons)
        .where(
          and(
            eq(lessons.tenantId, tenant.id),
            eq(lessons.courseId, course.id),
            eq(lessons.id, lessonId),
          ),
        )
        .limit(1);

      if (!lesson) {
        return reply.status(404).send({
          code: 'LESSON_NOT_FOUND',
          message: 'Lesson not found in this course',
        });
      }

      let enrollment: { status: string } | null = null;
      if (!canEditCourse(membership, course)) {
        const [foundEnrollment] = await db
          .select({ status: courseEnrollments.status })
          .from(courseEnrollments)
          .where(
            and(
              eq(courseEnrollments.tenantId, tenant.id),
              eq(courseEnrollments.courseId, course.id),
              eq(courseEnrollments.learnerMembershipId, membership.id),
            ),
          )
          .limit(1);
        enrollment = foundEnrollment ?? null;
      }

      if (!canViewLesson(membership, course, lesson.status, enrollment)) {
        return reply.status(403).send({
          code: 'ENROLLMENT_REQUIRED',
          message: 'You must be enrolled in this course to view this lesson',
        });
      }

      const lessonResources = await db
        .select()
        .from(contentResources)
        .where(
          and(
            eq(contentResources.tenantId, tenant.id),
            eq(contentResources.courseId, course.id),
            eq(contentResources.lessonId, lesson.id),
          ),
        );

      return reply.status(200).send({
        id: lesson.id,
        courseId: lesson.courseId,
        moduleId: lesson.moduleId,
        title: lesson.title,
        contentType: lesson.contentType as 'MARKDOWN' | 'VIDEO_EMBED' | 'PDF_DOCUMENT',
        body: lesson.body,
        videoUrl: lesson.videoUrl,
        documentUrl: lesson.documentUrl,
        estimatedDurationMinutes: lesson.estimatedDurationMinutes,
        sortOrder: lesson.sortOrder,
        status: lesson.status as 'DRAFT' | 'PUBLISHED',
        resources: lessonResources.map((r) => ({
          id: r.id,
          courseId: r.courseId,
          lessonId: r.lessonId,
          title: r.title,
          resourceType: r.resourceType as 'URL_LINK' | 'FILE_ATTACHMENT',
          url: r.url,
          fileSizeBytes: r.fileSizeBytes,
          mimeType: r.mimeType,
          createdAt: r.createdAt.toISOString(),
        })),
        createdAt: lesson.createdAt.toISOString(),
        updatedAt: lesson.updatedAt.toISOString(),
      });
    },
  );

  /**
   * 8. Update Lesson Content & Status
   */
  app.patch(
    '/t/:tenantSlug/courses/:courseId/lessons/:lessonId',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'Update lesson title, body, contentType, videoUrl, or status',
        tags: ['Curriculum'],
        params: z.object({
          tenantSlug: z.string(),
          courseId: z.string(),
          lessonId: z.string(),
        }),
        body: UpdateLessonSchema,
        response: {
          200: LessonDetailResponseSchema,
          401: ApiErrorResponseSchema,
          403: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;
      const user = request.user;
      const { courseId, lessonId } = request.params as {
        tenantSlug: string;
        courseId: string;
        lessonId: string;
      };
      const body = request.body;

      if (!tenant || !membership || !user) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const course = await findTenantCourse(tenant.id, courseId);
      if (!course) {
        return reply.status(404).send({
          code: 'COURSE_NOT_FOUND',
          message: 'Course not found in this organization',
        });
      }

      if (!canManageCurriculum(membership, course)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to modify this course curriculum',
        });
      }

      const [existingLesson] = await db
        .select()
        .from(lessons)
        .where(
          and(
            eq(lessons.tenantId, tenant.id),
            eq(lessons.courseId, course.id),
            eq(lessons.id, lessonId),
          ),
        )
        .limit(1);

      if (!existingLesson) {
        return reply.status(404).send({
          code: 'LESSON_NOT_FOUND',
          message: 'Lesson not found in this course',
        });
      }

      const updateData: Partial<typeof lessons.$inferInsert> = {
        updatedAt: new Date(),
      };
      if (body.title !== undefined) updateData.title = body.title;
      if (body.contentType !== undefined) updateData.contentType = body.contentType;
      if (body.body !== undefined) updateData.body = body.body;
      if (body.videoUrl !== undefined) updateData.videoUrl = body.videoUrl ? body.videoUrl : null;
      if (body.documentUrl !== undefined)
        updateData.documentUrl = body.documentUrl ? body.documentUrl : null;
      if (body.estimatedDurationMinutes !== undefined)
        updateData.estimatedDurationMinutes = body.estimatedDurationMinutes ?? null;
      if (body.status !== undefined) updateData.status = body.status;

      const [updatedLesson] = await db
        .update(lessons)
        .set(updateData)
        .where(
          and(
            eq(lessons.tenantId, tenant.id),
            eq(lessons.courseId, course.id),
            eq(lessons.id, lessonId),
          ),
        )
        .returning();

      const lessonResources = await db
        .select()
        .from(contentResources)
        .where(
          and(
            eq(contentResources.tenantId, tenant.id),
            eq(contentResources.courseId, course.id),
            eq(contentResources.lessonId, lessonId),
          ),
        );

      return reply.status(200).send({
        id: updatedLesson.id,
        courseId: updatedLesson.courseId,
        moduleId: updatedLesson.moduleId,
        title: updatedLesson.title,
        contentType: updatedLesson.contentType as 'MARKDOWN' | 'VIDEO_EMBED' | 'PDF_DOCUMENT',
        body: updatedLesson.body,
        videoUrl: updatedLesson.videoUrl,
        documentUrl: updatedLesson.documentUrl,
        estimatedDurationMinutes: updatedLesson.estimatedDurationMinutes,
        sortOrder: updatedLesson.sortOrder,
        status: updatedLesson.status as 'DRAFT' | 'PUBLISHED',
        resources: lessonResources.map((r) => ({
          id: r.id,
          courseId: r.courseId,
          lessonId: r.lessonId,
          title: r.title,
          resourceType: r.resourceType as 'URL_LINK' | 'FILE_ATTACHMENT',
          url: r.url,
          fileSizeBytes: r.fileSizeBytes,
          mimeType: r.mimeType,
          createdAt: r.createdAt.toISOString(),
        })),
        createdAt: updatedLesson.createdAt.toISOString(),
        updatedAt: updatedLesson.updatedAt.toISOString(),
      });
    },
  );

  /**
   * 9. Delete Lesson
   */
  app.delete(
    '/t/:tenantSlug/courses/:courseId/lessons/:lessonId',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'Delete a lesson',
        tags: ['Curriculum'],
        params: z.object({
          tenantSlug: z.string(),
          courseId: z.string(),
          lessonId: z.string(),
        }),
        response: {
          204: z.object({}),
          401: ApiErrorResponseSchema,
          403: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;
      const { courseId, lessonId } = request.params as {
        tenantSlug: string;
        courseId: string;
        lessonId: string;
      };

      if (!tenant || !membership) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const course = await findTenantCourse(tenant.id, courseId);
      if (!course) {
        return reply.status(404).send({
          code: 'COURSE_NOT_FOUND',
          message: 'Course not found in this organization',
        });
      }

      if (!canManageCurriculum(membership, course)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to delete this lesson',
        });
      }

      const [existingLesson] = await db
        .select()
        .from(lessons)
        .where(
          and(
            eq(lessons.tenantId, tenant.id),
            eq(lessons.courseId, course.id),
            eq(lessons.id, lessonId),
          ),
        )
        .limit(1);

      if (!existingLesson) {
        return reply.status(404).send({
          code: 'LESSON_NOT_FOUND',
          message: 'Lesson not found in this course',
        });
      }

      await db
        .delete(lessons)
        .where(
          and(
            eq(lessons.tenantId, tenant.id),
            eq(lessons.courseId, course.id),
            eq(lessons.id, lessonId),
          ),
        );

      return reply.status(204).send({});
    },
  );

  /**
   * 10. Reorder Lessons within a Section
   */
  app.put(
    '/t/:tenantSlug/courses/:courseId/modules/:moduleId/lessons/reorder',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'Reorder lessons within a section',
        tags: ['Curriculum'],
        params: z.object({
          tenantSlug: z.string(),
          courseId: z.string(),
          moduleId: z.string(),
        }),
        body: ReorderLessonsSchema,
        response: {
          200: z.object({ success: z.boolean() }),
          401: ApiErrorResponseSchema,
          403: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;
      const { courseId, moduleId } = request.params as {
        tenantSlug: string;
        courseId: string;
        moduleId: string;
      };
      const { lessonIds } = request.body;

      if (!tenant || !membership) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const course = await findTenantCourse(tenant.id, courseId);
      if (!course) {
        return reply.status(404).send({
          code: 'COURSE_NOT_FOUND',
          message: 'Course not found in this organization',
        });
      }

      if (!canManageCurriculum(membership, course)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to reorder lessons in this course',
        });
      }

      if (lessonIds.length > 0) {
        const sortCase = sql`CASE ${lessons.id} ${sql.join(
          lessonIds.map((id, i) => sql`WHEN ${id} THEN ${i + 1}::int`),
          sql` `,
        )} END`;
        await db
          .update(lessons)
          .set({ sortOrder: sortCase, updatedAt: new Date() })
          .where(
            and(
              eq(lessons.tenantId, tenant.id),
              eq(lessons.courseId, course.id),
              eq(lessons.moduleId, moduleId),
              inArray(lessons.id, lessonIds),
            ),
          );
      }

      return reply.status(200).send({ success: true });
    },
  );
};
