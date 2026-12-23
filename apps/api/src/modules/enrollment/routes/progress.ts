import { randomUUID } from 'node:crypto';
import {
  type Course,
  courseEnrollments,
  courseModules,
  courses,
  db,
  enrollmentHistory,
  learningHistory,
  lessonProgress,
  lessons,
  tenantMemberships,
  users,
} from '@learnsphere/db';
import {
  ApiErrorResponseSchema,
  CoursePlayerResponseSchema,
  CourseProgressResponseSchema,
  LearningHistoryEntrySchema,
  RecordLessonAccessResponseSchema,
  StudentProgressDetailResponseSchema,
  ToggleLessonProgressSchema,
} from '@learnsphere/shared';
import { and, asc, desc, eq, inArray, or } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { verifyTenantContext } from '../../../hooks/tenant-context.js';
import { canEditCourse } from '../../catalog/policies/course-policy.js';
import { requireTenantFeature } from '../../tenancy/policies/features.js';
import { logAuditEvent } from '../../tenancy/services/audit.js';
import { canAccessLearningPlayer, canViewStudentProgress } from '../policies/enrollment-policy.js';

export const progressRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  /**
   * Helper: Find course by ID or slug in active tenant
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
   * 1. Get Course Player & Learning Syllabus
   * GET /t/:tenantSlug/courses/:courseId/player
   */
  app.get(
    '/t/:tenantSlug/courses/:courseId/player',
    {
      preHandler: [verifyTenantContext, requireTenantFeature('progressTracking')],
      schema: {
        summary: 'Get course player data including syllabus and learner completion state',
        tags: ['Enrollment'],
        params: z.object({ tenantSlug: z.string(), courseId: z.string() }),
        response: {
          200: CoursePlayerResponseSchema,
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
          message: 'Course not found in this organization.',
        });
      }

      // Query caller's enrollment
      const [enrollment] = await db
        .select()
        .from(courseEnrollments)
        .where(
          and(
            eq(courseEnrollments.tenantId, tenant.id),
            eq(courseEnrollments.courseId, course.id),
            eq(courseEnrollments.learnerMembershipId, membership.id),
          ),
        )
        .limit(1);

      if (!canAccessLearningPlayer(membership, course, enrollment ?? null)) {
        return reply.status(403).send({
          code: 'ENROLLMENT_REQUIRED',
          message: 'You must be actively enrolled in this course to access the learning player.',
        });
      }

      // Query instructor details
      const [instructor] = await db
        .select({ name: users.name })
        .from(tenantMemberships)
        .innerJoin(users, eq(tenantMemberships.userId, users.id))
        .where(eq(tenantMemberships.id, course.instructorMembershipId))
        .limit(1);

      // Query modules and lessons
      const modules = await db
        .select()
        .from(courseModules)
        .where(and(eq(courseModules.tenantId, tenant.id), eq(courseModules.courseId, course.id)))
        .orderBy(asc(courseModules.sortOrder));

      const moduleIds = modules.map((m) => m.id);

      const isStaffViewer = canEditCourse(membership, course);
      let allLessons: Array<typeof lessons.$inferSelect> = [];
      if (moduleIds.length > 0) {
        const lessonConditions = [
          eq(lessons.tenantId, tenant.id),
          inArray(lessons.moduleId, moduleIds),
        ];
        if (!isStaffViewer) {
          lessonConditions.push(eq(lessons.status, 'PUBLISHED'));
        }
        allLessons = await db
          .select()
          .from(lessons)
          .where(and(...lessonConditions))
          .orderBy(asc(lessons.sortOrder));
      }

      const visibleLessonIds = new Set(allLessons.map((l) => l.id));

      // Query completed lessons for this enrollment (if enrollment exists)
      const completedLessonIds = new Set<string>();
      if (enrollment) {
        const progressRows = await db
          .select({ lessonId: lessonProgress.lessonId })
          .from(lessonProgress)
          .where(
            and(
              eq(lessonProgress.tenantId, tenant.id),
              eq(lessonProgress.enrollmentId, enrollment.id),
              eq(lessonProgress.completed, true),
            ),
          );
        for (const p of progressRows) {
          if (visibleLessonIds.has(p.lessonId)) {
            completedLessonIds.add(p.lessonId);
          }
        }
      }

      const totalLessons = allLessons.length;
      const completedLessons = completedLessonIds.size;
      const remainingLessons = Math.max(0, totalLessons - completedLessons);
      const progressPercentage =
        totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;
      const isCompleted = completedLessons >= totalLessons && totalLessons > 0;

      // Group lessons by module
      const modulesWithLessons = modules.map((mod) => ({
        id: mod.id,
        title: mod.title,
        description: mod.description,
        sortOrder: mod.sortOrder,
        lessons: allLessons
          .filter((l) => l.moduleId === mod.id)
          .map((l) => ({
            id: l.id,
            moduleId: l.moduleId,
            title: l.title,
            contentType: l.contentType as 'MARKDOWN' | 'VIDEO_EMBED' | 'PDF_DOCUMENT',
            sortOrder: l.sortOrder,
            status: l.status,
            estimatedDurationMinutes: l.estimatedDurationMinutes,
            isCompleted: completedLessonIds.has(l.id),
          })),
      }));

      return reply.status(200).send({
        course: {
          id: course.id,
          title: course.title,
          slug: course.slug,
          description: course.description,
          category: course.category,
          status: course.status,
          instructorName: instructor?.name,
        },
        enrollment: enrollment
          ? {
              id: enrollment.id,
              status: enrollment.status as 'ACTIVE' | 'COMPLETED' | 'DROPPED',
              enrolledAt: enrollment.enrolledAt.toISOString(),
              completedAt: enrollment.completedAt?.toISOString() ?? null,
            }
          : {
              id: 'preview',
              status: 'ACTIVE',
              enrolledAt: new Date().toISOString(),
              completedAt: null,
            },
        progress: {
          courseId: course.id,
          enrollmentId: enrollment?.id ?? 'preview',
          enrollmentStatus: (enrollment?.status as 'ACTIVE' | 'COMPLETED' | 'DROPPED') ?? 'ACTIVE',
          totalLessons,
          completedLessons,
          remainingLessons,
          progressPercentage,
          isCompleted,
          completedLessonIds: Array.from(completedLessonIds),
          lastAccessedLessonId: enrollment?.lastAccessedLessonId ?? null,
          lastAccessedAt: enrollment?.lastAccessedAt?.toISOString() ?? null,
          completedAt: enrollment?.completedAt?.toISOString() ?? null,
        },
        modules: modulesWithLessons,
      });
    },
  );

  /**
   * 2. Get Course Progress Summary
   * GET /t/:tenantSlug/courses/:courseId/progress
   */
  app.get(
    '/t/:tenantSlug/courses/:courseId/progress',
    {
      preHandler: [verifyTenantContext, requireTenantFeature('progressTracking')],
      schema: {
        summary: 'Get calculated learning completion percentage and lesson progress',
        tags: ['Enrollment'],
        params: z.object({ tenantSlug: z.string(), courseId: z.string() }),
        response: {
          200: CourseProgressResponseSchema,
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
          message: 'Course not found in this organization.',
        });
      }

      const [enrollment] = await db
        .select()
        .from(courseEnrollments)
        .where(
          and(
            eq(courseEnrollments.tenantId, tenant.id),
            eq(courseEnrollments.courseId, course.id),
            eq(courseEnrollments.learnerMembershipId, membership.id),
          ),
        )
        .limit(1);

      if (!canAccessLearningPlayer(membership, course, enrollment ?? null)) {
        return reply.status(403).send({
          code: 'ENROLLMENT_REQUIRED',
          message: 'You must be enrolled in this course to view progress.',
        });
      }

      // Total published lessons
      const courseLessonList = await db
        .select({ id: lessons.id })
        .from(lessons)
        .where(
          and(
            eq(lessons.tenantId, tenant.id),
            eq(lessons.courseId, course.id),
            eq(lessons.status, 'PUBLISHED'),
          ),
        );

      const totalLessons = courseLessonList.length;
      const publishedLessonIds = new Set(courseLessonList.map((l) => l.id));

      // Completed published lessons
      let completedLessonIds: string[] = [];
      if (enrollment) {
        const progressList = await db
          .select({ lessonId: lessonProgress.lessonId })
          .from(lessonProgress)
          .where(
            and(
              eq(lessonProgress.tenantId, tenant.id),
              eq(lessonProgress.enrollmentId, enrollment.id),
              eq(lessonProgress.completed, true),
            ),
          );
        completedLessonIds = progressList
          .map((p) => p.lessonId)
          .filter((id) => publishedLessonIds.has(id));
      }

      const completedLessons = completedLessonIds.length;
      const remainingLessons = Math.max(0, totalLessons - completedLessons);
      const progressPercentage =
        totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;
      const isCompleted = completedLessons >= totalLessons && totalLessons > 0;

      return reply.status(200).send({
        courseId: course.id,
        enrollmentId: enrollment?.id ?? 'preview',
        enrollmentStatus: (enrollment?.status as 'ACTIVE' | 'COMPLETED' | 'DROPPED') ?? 'ACTIVE',
        totalLessons,
        completedLessons,
        remainingLessons,
        progressPercentage,
        isCompleted,
        completedLessonIds,
        lastAccessedLessonId: enrollment?.lastAccessedLessonId ?? null,
        lastAccessedAt: enrollment?.lastAccessedAt?.toISOString() ?? null,
        completedAt: enrollment?.completedAt?.toISOString() ?? null,
      });
    },
  );

  /**
   * 3. Record Lesson Access (Resume Learning Tracker)
   * POST /t/:tenantSlug/courses/:courseId/lessons/:lessonId/access
   */
  app.post(
    '/t/:tenantSlug/courses/:courseId/lessons/:lessonId/access',
    {
      preHandler: [verifyTenantContext, requireTenantFeature('progressTracking')],
      schema: {
        summary: 'Record that a learner accessed a lesson for resume learning tracking',
        tags: ['Enrollment'],
        params: z.object({
          tenantSlug: z.string(),
          courseId: z.string(),
          lessonId: z.string(),
        }),
        response: {
          200: RecordLessonAccessResponseSchema,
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
          message: 'Course not found in this organization.',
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
          message: 'Lesson not found in this course.',
        });
      }

      const [enrollment] = await db
        .select()
        .from(courseEnrollments)
        .where(
          and(
            eq(courseEnrollments.tenantId, tenant.id),
            eq(courseEnrollments.courseId, course.id),
            eq(courseEnrollments.learnerMembershipId, membership.id),
          ),
        )
        .limit(1);

      if (!enrollment || enrollment.status === 'DROPPED') {
        return reply.status(403).send({
          code: 'ENROLLMENT_REQUIRED',
          message: 'You must have an active enrollment in this course to access lessons.',
        });
      }

      if (!canEditCourse(membership, course) && lesson.status !== 'PUBLISHED') {
        return reply.status(404).send({
          code: 'LESSON_NOT_FOUND',
          message: 'Lesson not found in this course.',
        });
      }

      const now = new Date();

      // Update enrollment last accessed lesson
      await db
        .update(courseEnrollments)
        .set({
          lastAccessedLessonId: lesson.id,
          lastAccessedAt: now,
          updatedAt: now,
        })
        .where(
          and(eq(courseEnrollments.tenantId, tenant.id), eq(courseEnrollments.id, enrollment.id)),
        );

      // Record access in learning history
      await db.insert(learningHistory).values({
        id: randomUUID(),
        tenantId: tenant.id,
        enrollmentId: enrollment.id,
        lessonId: lesson.id,
        action: 'ACCESSED',
        createdAt: now,
      });

      return reply.status(200).send({
        success: true,
        lastAccessedLessonId: lesson.id,
        lastAccessedAt: now.toISOString(),
      });
    },
  );

  /**
   * 4. Toggle / Update Lesson Completion
   * POST /t/:tenantSlug/courses/:courseId/lessons/:lessonId/progress
   */
  app.post(
    '/t/:tenantSlug/courses/:courseId/lessons/:lessonId/progress',
    {
      preHandler: [verifyTenantContext, requireTenantFeature('progressTracking')],
      schema: {
        summary: 'Toggle or update lesson completion status and recalculate course progress',
        tags: ['Enrollment'],
        params: z.object({
          tenantSlug: z.string(),
          courseId: z.string(),
          lessonId: z.string(),
        }),
        body: ToggleLessonProgressSchema,
        response: {
          200: CourseProgressResponseSchema,
          400: ApiErrorResponseSchema,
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
      const { completed } = request.body;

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
          message: 'Course not found in this organization.',
        });
      }

      // Verify lesson exists in course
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
          message: 'Lesson not found in this course.',
        });
      }

      // Find active enrollment
      const [enrollment] = await db
        .select()
        .from(courseEnrollments)
        .where(
          and(
            eq(courseEnrollments.tenantId, tenant.id),
            eq(courseEnrollments.courseId, course.id),
            eq(courseEnrollments.learnerMembershipId, membership.id),
          ),
        )
        .limit(1);

      if (!enrollment || enrollment.status === 'DROPPED') {
        return reply.status(403).send({
          code: 'ENROLLMENT_REQUIRED',
          message: 'You must have an active enrollment in this course to record progress.',
        });
      }

      if (lesson.status !== 'PUBLISHED') {
        return reply.status(404).send({
          code: 'LESSON_NOT_FOUND',
          message: 'Lesson not found in this course.',
        });
      }

      const now = new Date();

      // Query existing progress record
      const [existingProgress] = await db
        .select()
        .from(lessonProgress)
        .where(
          and(
            eq(lessonProgress.tenantId, tenant.id),
            eq(lessonProgress.enrollmentId, enrollment.id),
            eq(lessonProgress.lessonId, lesson.id),
          ),
        )
        .limit(1);

      if (existingProgress) {
        await db
          .update(lessonProgress)
          .set({
            completed,
            completedAt: completed ? now : null,
            updatedAt: now,
          })
          .where(
            and(eq(lessonProgress.tenantId, tenant.id), eq(lessonProgress.id, existingProgress.id)),
          );
      } else {
        await db.insert(lessonProgress).values({
          id: randomUUID(),
          tenantId: tenant.id,
          enrollmentId: enrollment.id,
          lessonId: lesson.id,
          completed,
          completedAt: completed ? now : null,
        });
      }

      // Record in learning history timeline
      await db.insert(learningHistory).values({
        id: randomUUID(),
        tenantId: tenant.id,
        enrollmentId: enrollment.id,
        lessonId: lesson.id,
        action: completed ? 'COMPLETED' : 'UNCOMPLETED',
        createdAt: now,
      });

      // Update last accessed lesson on enrollment
      await db
        .update(courseEnrollments)
        .set({
          lastAccessedLessonId: lesson.id,
          lastAccessedAt: now,
          updatedAt: now,
        })
        .where(
          and(eq(courseEnrollments.tenantId, tenant.id), eq(courseEnrollments.id, enrollment.id)),
        );

      // Recalculate course progress across published lessons
      const courseLessonList = await db
        .select({ id: lessons.id })
        .from(lessons)
        .where(
          and(
            eq(lessons.tenantId, tenant.id),
            eq(lessons.courseId, course.id),
            eq(lessons.status, 'PUBLISHED'),
          ),
        );

      const totalLessons = courseLessonList.length;
      const publishedLessonIds = new Set(courseLessonList.map((l) => l.id));

      const completedProgressRows = await db
        .select({ lessonId: lessonProgress.lessonId })
        .from(lessonProgress)
        .where(
          and(
            eq(lessonProgress.tenantId, tenant.id),
            eq(lessonProgress.enrollmentId, enrollment.id),
            eq(lessonProgress.completed, true),
          ),
        );

      const completedLessonIds = completedProgressRows
        .map((p) => p.lessonId)
        .filter((id) => publishedLessonIds.has(id));
      const completedLessons = completedLessonIds.length;
      const remainingLessons = Math.max(0, totalLessons - completedLessons);
      const progressPercentage =
        totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;
      const isCompleted = completedLessons >= totalLessons && totalLessons > 0;

      let currentEnrollmentStatus = enrollment.status;
      let completedAtDate = enrollment.completedAt;

      // Auto-transition to COMPLETED when 100% reached
      if (isCompleted && enrollment.status !== 'COMPLETED') {
        completedAtDate = now;
        currentEnrollmentStatus = 'COMPLETED';

        await db
          .update(courseEnrollments)
          .set({
            status: 'COMPLETED',
            completedAt: completedAtDate,
            updatedAt: now,
          })
          .where(
            and(eq(courseEnrollments.tenantId, tenant.id), eq(courseEnrollments.id, enrollment.id)),
          );

        await db.insert(enrollmentHistory).values({
          id: randomUUID(),
          tenantId: tenant.id,
          enrollmentId: enrollment.id,
          fromStatus: 'ACTIVE',
          toStatus: 'COMPLETED',
          reason: 'All lessons completed (100% course progress reached)',
          actorMembershipId: membership.id,
        });

        await logAuditEvent({
          tenantId: tenant.id,
          actorUserId: user.id,
          action: 'COURSE_COMPLETED',
          entityType: 'ENROLLMENT',
          entityId: enrollment.id,
          metadata: { courseId: course.id, totalLessons },
        });
      } else if (!isCompleted && enrollment.status === 'COMPLETED') {
        // If a lesson was marked incomplete, revert status to ACTIVE
        currentEnrollmentStatus = 'ACTIVE';
        completedAtDate = null;

        await db
          .update(courseEnrollments)
          .set({
            status: 'ACTIVE',
            completedAt: null,
            updatedAt: now,
          })
          .where(
            and(eq(courseEnrollments.tenantId, tenant.id), eq(courseEnrollments.id, enrollment.id)),
          );

        await db.insert(enrollmentHistory).values({
          id: randomUUID(),
          tenantId: tenant.id,
          enrollmentId: enrollment.id,
          fromStatus: 'COMPLETED',
          toStatus: 'ACTIVE',
          reason: 'Lesson marked incomplete (progress fell below 100%)',
          actorMembershipId: membership.id,
        });
      }

      await logAuditEvent({
        tenantId: tenant.id,
        actorUserId: user.id,
        action: 'LESSON_PROGRESS_UPDATED',
        entityType: 'LESSON',
        entityId: lesson.id,
        metadata: { courseId: course.id, completed, progressPercentage },
      });

      return reply.status(200).send({
        courseId: course.id,
        enrollmentId: enrollment.id,
        enrollmentStatus: currentEnrollmentStatus as 'ACTIVE' | 'COMPLETED' | 'DROPPED',
        totalLessons,
        completedLessons,
        remainingLessons,
        progressPercentage,
        isCompleted,
        completedLessonIds,
        lastAccessedLessonId: lesson.id,
        lastAccessedAt: now.toISOString(),
        completedAt: completedAtDate?.toISOString() ?? null,
      });
    },
  );

  /**
   * 5. Learning Activity History
   * GET /t/:tenantSlug/courses/:courseId/progress/history
   */
  app.get(
    '/t/:tenantSlug/courses/:courseId/progress/history',
    {
      preHandler: [verifyTenantContext, requireTenantFeature('progressTracking')],
      schema: {
        summary: "Get current learner's learning activity timeline in this course",
        tags: ['Enrollment'],
        params: z.object({ tenantSlug: z.string(), courseId: z.string() }),
        response: {
          200: z.array(LearningHistoryEntrySchema),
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
          message: 'Course not found in this organization.',
        });
      }

      const [enrollment] = await db
        .select()
        .from(courseEnrollments)
        .where(
          and(
            eq(courseEnrollments.tenantId, tenant.id),
            eq(courseEnrollments.courseId, course.id),
            eq(courseEnrollments.learnerMembershipId, membership.id),
          ),
        )
        .limit(1);

      if (!enrollment) {
        return reply.status(403).send({
          code: 'ENROLLMENT_REQUIRED',
          message: 'You must be enrolled in this course to view learning history.',
        });
      }

      const historyRows = await db
        .select({
          history: learningHistory,
          lessonTitle: lessons.title,
        })
        .from(learningHistory)
        .innerJoin(
          lessons,
          and(
            eq(learningHistory.lessonId, lessons.id),
            eq(learningHistory.tenantId, lessons.tenantId),
          ),
        )
        .where(
          and(
            eq(learningHistory.tenantId, tenant.id),
            eq(learningHistory.enrollmentId, enrollment.id),
          ),
        )
        .orderBy(desc(learningHistory.createdAt))
        .limit(50);

      return reply.status(200).send(
        historyRows.map((r) => ({
          id: r.history.id,
          tenantId: r.history.tenantId,
          enrollmentId: r.history.enrollmentId,
          lessonId: r.history.lessonId,
          lessonTitle: r.lessonTitle,
          action: r.history.action as 'COMPLETED' | 'UNCOMPLETED' | 'ACCESSED',
          createdAt: r.history.createdAt.toISOString(),
        })),
      );
    },
  );

  /**
   * 6. Instructor View of Authorized Student's Progress Breakdown
   * GET /t/:tenantSlug/courses/:courseId/enrollments/:enrollmentId/progress
   */
  app.get(
    '/t/:tenantSlug/courses/:courseId/enrollments/:enrollmentId/progress',
    {
      preHandler: [verifyTenantContext, requireTenantFeature('progressTracking')],
      schema: {
        summary: "Instructor/Admin view of an enrolled student's detailed progress breakdown",
        tags: ['Enrollment'],
        params: z.object({
          tenantSlug: z.string(),
          courseId: z.string(),
          enrollmentId: z.string(),
        }),
        response: {
          200: StudentProgressDetailResponseSchema,
          401: ApiErrorResponseSchema,
          403: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;
      const { courseId, enrollmentId } = request.params as {
        tenantSlug: string;
        courseId: string;
        enrollmentId: string;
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
          message: 'Course not found in this organization.',
        });
      }

      // Check instructor/admin authorization
      if (!canViewStudentProgress(membership, course)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'Only instructors and administrators can view individual student progress.',
        });
      }

      // Query the targeted student enrollment with tenant isolation
      const [enrollmentRow] = await db
        .select({
          enrollment: courseEnrollments,
          member: tenantMemberships,
          user: users,
        })
        .from(courseEnrollments)
        .innerJoin(
          tenantMemberships,
          and(
            eq(courseEnrollments.learnerMembershipId, tenantMemberships.id),
            eq(courseEnrollments.tenantId, tenantMemberships.organizationId),
          ),
        )
        .innerJoin(users, eq(tenantMemberships.userId, users.id))
        .where(
          and(
            eq(courseEnrollments.tenantId, tenant.id),
            eq(courseEnrollments.courseId, course.id),
            eq(courseEnrollments.id, enrollmentId),
          ),
        )
        .limit(1);

      if (!enrollmentRow) {
        return reply.status(404).send({
          code: 'ENROLLMENT_NOT_FOUND',
          message: 'Student enrollment record not found in this course.',
        });
      }

      const { enrollment, member, user } = enrollmentRow;

      // Query all published lessons in course
      const allLessons = await db
        .select({ id: lessons.id, title: lessons.title })
        .from(lessons)
        .where(
          and(
            eq(lessons.tenantId, tenant.id),
            eq(lessons.courseId, course.id),
            eq(lessons.status, 'PUBLISHED'),
          ),
        );

      const totalLessons = allLessons.length;

      // Query completed published lessons for this student
      const progressRecords = await db
        .select({
          lessonId: lessonProgress.lessonId,
          completed: lessonProgress.completed,
          completedAt: lessonProgress.completedAt,
          title: lessons.title,
        })
        .from(lessonProgress)
        .innerJoin(
          lessons,
          and(
            eq(lessonProgress.lessonId, lessons.id),
            eq(lessonProgress.tenantId, lessons.tenantId),
            eq(lessons.status, 'PUBLISHED'),
          ),
        )
        .where(
          and(
            eq(lessonProgress.tenantId, tenant.id),
            eq(lessonProgress.enrollmentId, enrollment.id),
            eq(lessonProgress.completed, true),
          ),
        );

      const completedLessonIds = progressRecords.map((p) => p.lessonId);
      const completedLessons = completedLessonIds.length;
      const remainingLessons = Math.max(0, totalLessons - completedLessons);
      const progressPercentage =
        totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;
      const isCompleted = completedLessons >= totalLessons && totalLessons > 0;

      // Query recent activity history for this student
      const activityRows = await db
        .select({
          history: learningHistory,
          lessonTitle: lessons.title,
        })
        .from(learningHistory)
        .innerJoin(
          lessons,
          and(
            eq(learningHistory.lessonId, lessons.id),
            eq(learningHistory.tenantId, lessons.tenantId),
          ),
        )
        .where(
          and(
            eq(learningHistory.tenantId, tenant.id),
            eq(learningHistory.enrollmentId, enrollment.id),
          ),
        )
        .orderBy(desc(learningHistory.createdAt))
        .limit(20);

      return reply.status(200).send({
        learner: {
          membershipId: member.id,
          userId: user.id,
          role: member.role,
          name: user.name,
          email: user.email,
        },
        enrollment: {
          id: enrollment.id,
          status: enrollment.status as 'ACTIVE' | 'COMPLETED' | 'DROPPED',
          enrolledAt: enrollment.enrolledAt.toISOString(),
          completedAt: enrollment.completedAt?.toISOString() ?? null,
          lastAccessedLessonId: enrollment.lastAccessedLessonId ?? null,
          lastAccessedAt: enrollment.lastAccessedAt?.toISOString() ?? null,
        },
        progress: {
          courseId: course.id,
          enrollmentId: enrollment.id,
          enrollmentStatus: enrollment.status as 'ACTIVE' | 'COMPLETED' | 'DROPPED',
          totalLessons,
          completedLessons,
          remainingLessons,
          progressPercentage,
          isCompleted,
          completedLessonIds,
          lastAccessedLessonId: enrollment.lastAccessedLessonId ?? null,
          lastAccessedAt: enrollment.lastAccessedAt?.toISOString() ?? null,
          completedAt: enrollment.completedAt?.toISOString() ?? null,
        },
        completedLessonsList: progressRecords.map((p) => ({
          lessonId: p.lessonId,
          title: p.title,
          completedAt: (p.completedAt ?? new Date()).toISOString(),
        })),
        recentActivity: activityRows.map((a) => ({
          id: a.history.id,
          tenantId: a.history.tenantId,
          enrollmentId: a.history.enrollmentId,
          lessonId: a.history.lessonId,
          lessonTitle: a.lessonTitle,
          action: a.history.action as 'COMPLETED' | 'UNCOMPLETED' | 'ACCESSED',
          createdAt: a.history.createdAt.toISOString(),
        })),
      });
    },
  );
};
