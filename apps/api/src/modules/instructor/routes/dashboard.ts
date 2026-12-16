import {
  type Course,
  courseEnrollments,
  courses,
  db,
  learningHistory,
  lessonProgress,
  lessons,
  quizAttempts,
  quizzes,
  tenantMemberships,
  users,
} from '@learnsphere/db';
import {
  ApiErrorResponseSchema,
  type CourseCategory,
  type CourseStatus,
  InstructorDashboardResponseSchema,
} from '@learnsphere/shared';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { verifyTenantContext } from '../../../hooks/tenant-context.js';

export const instructorDashboardRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  /**
   * GET /t/:tenantSlug/instructor/dashboard
   * Aggregates real tenant-scoped metrics and activity for instructors and tenant admins
   */
  app.get(
    '/t/:tenantSlug/instructor/dashboard',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'Instructor & Admin overview metrics, assigned courses, roster, and activity',
        tags: ['Instructor'],
        params: z.object({ tenantSlug: z.string() }),
        response: {
          200: InstructorDashboardResponseSchema,
          401: ApiErrorResponseSchema,
          403: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;

      if (!tenant || !membership) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      // Check authorization: Owner, Admin, or Instructor
      const isStaff = ['OWNER', 'ADMIN', 'INSTRUCTOR'].includes(membership.role);
      if (!isStaff || membership.status !== 'ACTIVE') {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'Only instructors and organization administrators can access this dashboard.',
        });
      }

      const isOwnerOrAdmin = ['OWNER', 'ADMIN'].includes(membership.role);

      // 1. Scoped courses: Admins see all courses in tenant; Instructors see assigned courses
      const courseFilter = isOwnerOrAdmin
        ? eq(courses.tenantId, tenant.id)
        : and(eq(courses.tenantId, tenant.id), eq(courses.instructorMembershipId, membership.id));

      const scopedCourses: Course[] = await db
        .select()
        .from(courses)
        .where(courseFilter)
        .orderBy(desc(courses.createdAt));

      const courseIds = scopedCourses.map((c) => c.id);

      // If no assigned courses, return clean empty dashboard structure
      if (courseIds.length === 0) {
        return reply.status(200).send({
          stats: {
            totalCourses: 0,
            publishedCourses: 0,
            draftCourses: 0,
            totalEnrollments: 0,
            activeEnrollments: 0,
            completedEnrollments: 0,
            totalQuizzes: 0,
            totalQuizAttempts: 0,
            averageQuizScore: 0,
            quizPassRate: 0,
          },
          assignedCourses: [],
          recentEnrollments: [],
          recentQuizSubmissions: [],
          recentActivity: [],
        });
      }

      // 2. Query content metrics per course (lessons count, enrollments count, quizzes count)
      const lessonCounts = await db
        .select({
          courseId: lessons.courseId,
          count: sql<number>`count(*)::int`,
        })
        .from(lessons)
        .where(and(eq(lessons.tenantId, tenant.id), inArray(lessons.courseId, courseIds)))
        .groupBy(lessons.courseId);

      const enrollmentCounts = await db
        .select({
          courseId: courseEnrollments.courseId,
          count: sql<number>`count(*)::int`,
        })
        .from(courseEnrollments)
        .where(
          and(
            eq(courseEnrollments.tenantId, tenant.id),
            inArray(courseEnrollments.courseId, courseIds),
          ),
        )
        .groupBy(courseEnrollments.courseId);

      const quizCounts = await db
        .select({
          courseId: quizzes.courseId,
          count: sql<number>`count(*)::int`,
        })
        .from(quizzes)
        .where(and(eq(quizzes.tenantId, tenant.id), inArray(quizzes.courseId, courseIds)))
        .groupBy(quizzes.courseId);

      const lessonCountMap = new Map(lessonCounts.map((l) => [l.courseId, l.count]));
      const enrollmentCountMap = new Map(enrollmentCounts.map((e) => [e.courseId, e.count]));
      const quizCountMap = new Map(quizCounts.map((q) => [q.courseId ?? '', q.count]));

      const assignedCourses = scopedCourses.map((c) => ({
        id: c.id,
        title: c.title,
        slug: c.slug,
        status: c.status as CourseStatus,
        category: c.category as CourseCategory,
        lessonsCount: lessonCountMap.get(c.id) ?? 0,
        enrolledCount: enrollmentCountMap.get(c.id) ?? 0,
        quizzesCount: quizCountMap.get(c.id) ?? 0,
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString(),
      }));

      // 3. Aggregate stats
      const publishedCourses = scopedCourses.filter((c) => c.status === 'PUBLISHED').length;
      const draftCourses = scopedCourses.filter((c) => c.status === 'DRAFT').length;

      // Query total enrollments breakdown
      const [enrollmentStats] = await db
        .select({
          total: sql<number>`count(*)::int`,
          active: sql<number>`count(case when ${courseEnrollments.status} = 'ACTIVE' then 1 end)::int`,
          completed: sql<number>`count(case when ${courseEnrollments.status} = 'COMPLETED' then 1 end)::int`,
        })
        .from(courseEnrollments)
        .where(
          and(
            eq(courseEnrollments.tenantId, tenant.id),
            inArray(courseEnrollments.courseId, courseIds),
          ),
        );

      // Query quizzes linked to instructor's courses
      const scopedQuizzes = await db
        .select()
        .from(quizzes)
        .where(and(eq(quizzes.tenantId, tenant.id), inArray(quizzes.courseId, courseIds)));
      const quizIds = scopedQuizzes.map((q) => q.id);

      let totalQuizAttempts = 0;
      let averageQuizScore = 0;
      let quizPassRate = 0;

      if (quizIds.length > 0) {
        const [quizStats] = await db
          .select({
            totalAttempts: sql<number>`count(*)::int`,
            avgScore: sql<number>`coalesce(avg(case when ${quizAttempts.status} = 'SUBMITTED' then ${quizAttempts.scorePercentage} end), 0)::int`,
            passedCount: sql<number>`count(case when ${quizAttempts.status} = 'SUBMITTED' and ${quizAttempts.passed} = true then 1 end)::int`,
            submittedCount: sql<number>`count(case when ${quizAttempts.status} = 'SUBMITTED' then 1 end)::int`,
          })
          .from(quizAttempts)
          .where(and(eq(quizAttempts.tenantId, tenant.id), inArray(quizAttempts.quizId, quizIds)));

        totalQuizAttempts = quizStats?.totalAttempts ?? 0;
        averageQuizScore = quizStats?.avgScore ?? 0;
        const submitted = quizStats?.submittedCount ?? 0;
        quizPassRate =
          submitted > 0 ? Math.round(((quizStats?.passedCount ?? 0) / submitted) * 100) : 0;
      }

      // 4. Query recent enrollments (up to 8)
      const recentEnrollmentsRaw = await db
        .select({
          enrollment: courseEnrollments,
          courseTitle: courses.title,
          userName: users.name,
          userEmail: users.email,
        })
        .from(courseEnrollments)
        .innerJoin(
          courses,
          and(
            eq(courseEnrollments.tenantId, courses.tenantId),
            eq(courseEnrollments.courseId, courses.id),
          ),
        )
        .innerJoin(
          tenantMemberships,
          eq(courseEnrollments.learnerMembershipId, tenantMemberships.id),
        )
        .innerJoin(users, eq(tenantMemberships.userId, users.id))
        .where(
          and(
            eq(courseEnrollments.tenantId, tenant.id),
            inArray(courseEnrollments.courseId, courseIds),
          ),
        )
        .orderBy(desc(courseEnrollments.enrolledAt))
        .limit(8);

      // Compute progress percentage for recent enrollments
      const recentEnrollmentIds = recentEnrollmentsRaw.map((r) => r.enrollment.id);
      let progressCountsMap = new Map<string, number>();

      if (recentEnrollmentIds.length > 0) {
        const progressCounts = await db
          .select({
            enrollmentId: lessonProgress.enrollmentId,
            count: sql<number>`count(*)::int`,
          })
          .from(lessonProgress)
          .where(
            and(
              eq(lessonProgress.tenantId, tenant.id),
              inArray(lessonProgress.enrollmentId, recentEnrollmentIds),
              eq(lessonProgress.completed, true),
            ),
          )
          .groupBy(lessonProgress.enrollmentId);

        progressCountsMap = new Map(progressCounts.map((p) => [p.enrollmentId, p.count]));
      }

      const recentEnrollments = recentEnrollmentsRaw.map((r) => {
        const totalCourseLessons = lessonCountMap.get(r.enrollment.courseId) ?? 0;
        const completed = progressCountsMap.get(r.enrollment.id) ?? 0;
        const progressPercentage =
          totalCourseLessons > 0 ? Math.round((completed / totalCourseLessons) * 100) : 0;

        return {
          id: r.enrollment.id,
          courseId: r.enrollment.courseId,
          courseTitle: r.courseTitle,
          learnerMembershipId: r.enrollment.learnerMembershipId,
          learnerName: r.userName,
          learnerEmail: r.userEmail,
          status: r.enrollment.status,
          progressPercentage,
          enrolledAt: r.enrollment.enrolledAt.toISOString(),
        };
      });

      // 5. Query recent quiz submissions (up to 8)
      let recentQuizSubmissions: Array<{
        id: string;
        quizId: string;
        quizTitle: string;
        courseTitle?: string | null;
        learnerName: string;
        attemptNumber: number;
        score: number;
        totalPoints: number;
        scorePercentage: number;
        passed: boolean;
        submittedAt: string;
      }> = [];

      if (quizIds.length > 0) {
        const rawSubmissions = await db
          .select({
            attempt: quizAttempts,
            quizTitle: quizzes.title,
            courseTitle: courses.title,
            userName: users.name,
          })
          .from(quizAttempts)
          .innerJoin(
            quizzes,
            and(eq(quizAttempts.tenantId, quizzes.tenantId), eq(quizAttempts.quizId, quizzes.id)),
          )
          .leftJoin(
            courses,
            and(eq(quizzes.tenantId, courses.tenantId), eq(quizzes.courseId, courses.id)),
          )
          .innerJoin(tenantMemberships, eq(quizAttempts.learnerMembershipId, tenantMemberships.id))
          .innerJoin(users, eq(tenantMemberships.userId, users.id))
          .where(
            and(
              eq(quizAttempts.tenantId, tenant.id),
              inArray(quizAttempts.quizId, quizIds),
              eq(quizAttempts.status, 'SUBMITTED'),
            ),
          )
          .orderBy(desc(quizAttempts.submittedAt))
          .limit(8);

        recentQuizSubmissions = rawSubmissions.map((s) => ({
          id: s.attempt.id,
          quizId: s.attempt.quizId,
          quizTitle: s.quizTitle,
          courseTitle: s.courseTitle ?? null,
          learnerName: s.userName,
          attemptNumber: s.attempt.attemptNumber,
          score: s.attempt.score,
          totalPoints: s.attempt.totalPoints,
          scorePercentage: s.attempt.scorePercentage,
          passed: s.attempt.passed,
          submittedAt: (s.attempt.submittedAt || s.attempt.updatedAt).toISOString(),
        }));
      }

      // 6. Query recent learning activity (up to 8)
      const rawActivity = await db
        .select({
          historyId: learningHistory.id,
          action: learningHistory.action,
          createdAt: learningHistory.createdAt,
          lessonTitle: lessons.title,
          courseTitle: courses.title,
          userName: users.name,
        })
        .from(learningHistory)
        .innerJoin(
          courseEnrollments,
          and(
            eq(learningHistory.tenantId, courseEnrollments.tenantId),
            eq(learningHistory.enrollmentId, courseEnrollments.id),
          ),
        )
        .innerJoin(
          courses,
          and(
            eq(courseEnrollments.tenantId, courses.tenantId),
            eq(courseEnrollments.courseId, courses.id),
          ),
        )
        .innerJoin(
          lessons,
          and(
            eq(learningHistory.tenantId, lessons.tenantId),
            eq(learningHistory.lessonId, lessons.id),
          ),
        )
        .innerJoin(
          tenantMemberships,
          eq(courseEnrollments.learnerMembershipId, tenantMemberships.id),
        )
        .innerJoin(users, eq(tenantMemberships.userId, users.id))
        .where(
          and(
            eq(learningHistory.tenantId, tenant.id),
            inArray(courseEnrollments.courseId, courseIds),
          ),
        )
        .orderBy(desc(learningHistory.createdAt))
        .limit(8);

      const recentActivity = rawActivity.map((a) => ({
        id: a.historyId,
        action: a.action,
        courseTitle: a.courseTitle,
        lessonTitle: a.lessonTitle,
        learnerName: a.userName,
        createdAt: a.createdAt.toISOString(),
      }));

      return reply.status(200).send({
        stats: {
          totalCourses: scopedCourses.length,
          publishedCourses,
          draftCourses,
          totalEnrollments: enrollmentStats?.total ?? 0,
          activeEnrollments: enrollmentStats?.active ?? 0,
          completedEnrollments: enrollmentStats?.completed ?? 0,
          totalQuizzes: scopedQuizzes.length,
          totalQuizAttempts,
          averageQuizScore,
          quizPassRate,
        },
        assignedCourses,
        recentEnrollments,
        recentQuizSubmissions,
        recentActivity,
      });
    },
  );
};
