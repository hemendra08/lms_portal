import {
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
  OrganizationDashboardResponseSchema,
} from '@learnsphere/shared';
import { and, desc, eq, sql } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { verifyTenantContext } from '../../../hooks/tenant-context';

export const analyticsRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  /**
   * GET /t/:tenantSlug/organization/dashboard
   * Real PostgreSQL-backed organization performance metrics, course roster, and member statistics
   */
  app.get(
    '/t/:tenantSlug/organization/dashboard',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'Organization Dashboard metrics and performance overview',
        tags: ['Tenancy'],
        params: z.object({ tenantSlug: z.string() }),
        response: {
          200: OrganizationDashboardResponseSchema,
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

      // Check authorization: Owner or Admin only
      const isOrgAdmin = ['OWNER', 'ADMIN'].includes(membership.role);
      if (!isOrgAdmin || membership.status !== 'ACTIVE') {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'Only organization administrators and owners can access the organization dashboard.',
        });
      }

      // 1. Member stats
      const [memberStatsRow] = await db
        .select({
          total: sql<number>`count(*)::int`,
          activeStudents: sql<number>`count(case when ${tenantMemberships.role} = 'STUDENT' and ${tenantMemberships.status} = 'ACTIVE' then 1 end)::int`,
          activeInstructors: sql<number>`count(case when ${tenantMemberships.role} = 'INSTRUCTOR' and ${tenantMemberships.status} = 'ACTIVE' then 1 end)::int`,
          activeAdmins: sql<number>`count(case when ${tenantMemberships.role} in ('OWNER', 'ADMIN') and ${tenantMemberships.status} = 'ACTIVE' then 1 end)::int`,
        })
        .from(tenantMemberships)
        .where(eq(tenantMemberships.organizationId, tenant.id));

      const memberStats = {
        totalMembers: memberStatsRow?.total ?? 0,
        activeStudents: memberStatsRow?.activeStudents ?? 0,
        activeInstructors: memberStatsRow?.activeInstructors ?? 0,
        activeAdmins: memberStatsRow?.activeAdmins ?? 0,
      };

      // 2. Course stats
      const [courseStatsRow] = await db
        .select({
          total: sql<number>`count(*)::int`,
          published: sql<number>`count(case when ${courses.status} = 'PUBLISHED' then 1 end)::int`,
          draft: sql<number>`count(case when ${courses.status} = 'DRAFT' then 1 end)::int`,
          archived: sql<number>`count(case when ${courses.status} = 'ARCHIVED' then 1 end)::int`,
        })
        .from(courses)
        .where(eq(courses.tenantId, tenant.id));

      const courseStats = {
        totalCourses: courseStatsRow?.total ?? 0,
        publishedCourses: courseStatsRow?.published ?? 0,
        draftCourses: courseStatsRow?.draft ?? 0,
        archivedCourses: courseStatsRow?.archived ?? 0,
      };

      // 3. Enrollment stats
      const [enrollmentStatsRow] = await db
        .select({
          total: sql<number>`count(*)::int`,
          active: sql<number>`count(case when ${courseEnrollments.status} = 'ACTIVE' then 1 end)::int`,
          completed: sql<number>`count(case when ${courseEnrollments.status} = 'COMPLETED' then 1 end)::int`,
          dropped: sql<number>`count(case when ${courseEnrollments.status} = 'DROPPED' then 1 end)::int`,
        })
        .from(courseEnrollments)
        .where(eq(courseEnrollments.tenantId, tenant.id));

      const totalEnrollments = enrollmentStatsRow?.total ?? 0;
      const completedEnrollments = enrollmentStatsRow?.completed ?? 0;
      const overallCompletionRate =
        totalEnrollments > 0
          ? Math.round((completedEnrollments / totalEnrollments) * 100)
          : 0;

      const enrollmentStats = {
        totalEnrollments,
        activeEnrollments: enrollmentStatsRow?.active ?? 0,
        completedEnrollments,
        droppedEnrollments: enrollmentStatsRow?.dropped ?? 0,
        overallCompletionRate,
      };

      // 4. Quiz stats
      const [quizCountsRow] = await db
        .select({
          total: sql<number>`count(*)::int`,
          published: sql<number>`count(case when ${quizzes.status} = 'PUBLISHED' then 1 end)::int`,
        })
        .from(quizzes)
        .where(eq(quizzes.tenantId, tenant.id));

      const [attemptStatsRow] = await db
        .select({
          totalAttempts: sql<number>`count(*)::int`,
          passedAttempts: sql<number>`count(case when ${quizAttempts.status} = 'SUBMITTED' and ${quizAttempts.passed} = true then 1 end)::int`,
          submittedAttempts: sql<number>`count(case when ${quizAttempts.status} = 'SUBMITTED' then 1 end)::int`,
          avgScore: sql<number>`coalesce(avg(case when ${quizAttempts.status} = 'SUBMITTED' then ${quizAttempts.scorePercentage} end), 0)::int`,
        })
        .from(quizAttempts)
        .where(eq(quizAttempts.tenantId, tenant.id));

      const submittedAttempts = attemptStatsRow?.submittedAttempts ?? 0;
      const passedAttempts = attemptStatsRow?.passedAttempts ?? 0;
      const passRatePercentage =
        submittedAttempts > 0
          ? Math.round((passedAttempts / submittedAttempts) * 100)
          : 0;

      const quizStats = {
        totalQuizzes: quizCountsRow?.total ?? 0,
        publishedQuizzes: quizCountsRow?.published ?? 0,
        totalAttempts: attemptStatsRow?.totalAttempts ?? 0,
        passedAttempts,
        averageScorePercentage: attemptStatsRow?.avgScore ?? 0,
        passRatePercentage,
      };

      // 5. Engagement stats
      const [lessonCountRow] = await db
        .select({
          totalLessons: sql<number>`count(*)::int`,
        })
        .from(lessons)
        .where(eq(lessons.tenantId, tenant.id));

      const [completedLessonsRow] = await db
        .select({
          completedCount: sql<number>`count(*)::int`,
        })
        .from(lessonProgress)
        .where(
          and(
            eq(lessonProgress.tenantId, tenant.id),
            eq(lessonProgress.completed, true),
          ),
        );

      const [activityCountRow] = await db
        .select({
          totalEvents: sql<number>`count(*)::int`,
        })
        .from(learningHistory)
        .where(eq(learningHistory.tenantId, tenant.id));

      const engagementStats = {
        totalLessons: lessonCountRow?.totalLessons ?? 0,
        completedLessons: completedLessonsRow?.completedCount ?? 0,
        totalActivityEvents: activityCountRow?.totalEvents ?? 0,
      };

      // 6. Course-by-course performance breakdown
      const allCourses = await db
        .select({
          id: courses.id,
          title: courses.title,
          slug: courses.slug,
          status: courses.status,
          category: courses.category,
          createdAt: courses.createdAt,
          instructorName: users.name,
        })
        .from(courses)
        .leftJoin(
          tenantMemberships,
          eq(courses.instructorMembershipId, tenantMemberships.id),
        )
        .leftJoin(users, eq(tenantMemberships.userId, users.id))
        .where(eq(courses.tenantId, tenant.id))
        .orderBy(desc(courses.createdAt));

      let coursesPerformance: any[] = [];

      if (allCourses.length > 0) {
        const [courseLessonCounts, courseEnrollmentCounts, courseQuizCounts, courseQuizScoreAverages] =
          await Promise.all([
            db
              .select({
                courseId: lessons.courseId,
                count: sql<number>`count(*)::int`,
              })
              .from(lessons)
              .where(eq(lessons.tenantId, tenant.id))
              .groupBy(lessons.courseId),

            db
              .select({
                courseId: courseEnrollments.courseId,
                total: sql<number>`count(*)::int`,
                active: sql<number>`count(case when ${courseEnrollments.status} = 'ACTIVE' then 1 end)::int`,
                completed: sql<number>`count(case when ${courseEnrollments.status} = 'COMPLETED' then 1 end)::int`,
              })
              .from(courseEnrollments)
              .where(eq(courseEnrollments.tenantId, tenant.id))
              .groupBy(courseEnrollments.courseId),

            db
              .select({
                courseId: quizzes.courseId,
                count: sql<number>`count(*)::int`,
              })
              .from(quizzes)
              .where(
                and(
                  eq(quizzes.tenantId, tenant.id),
                  sql`${quizzes.courseId} is not null`,
                ),
              )
              .groupBy(quizzes.courseId),

            db
              .select({
                courseId: quizzes.courseId,
                avgScore: sql<number>`coalesce(avg(case when ${quizAttempts.status} = 'SUBMITTED' then ${quizAttempts.scorePercentage} end), 0)::int`,
                attemptCount: sql<number>`count(case when ${quizAttempts.status} = 'SUBMITTED' then 1 end)::int`,
              })
              .from(quizzes)
              .innerJoin(
                quizAttempts,
                and(
                  eq(quizzes.tenantId, quizAttempts.tenantId),
                  eq(quizzes.id, quizAttempts.quizId),
                ),
              )
              .where(
                and(
                  eq(quizzes.tenantId, tenant.id),
                  sql`${quizzes.courseId} is not null`,
                ),
              )
              .groupBy(quizzes.courseId),
          ]);

        const lessonMap = new Map(courseLessonCounts.map((l) => [l.courseId, l.count]));
        const enrollmentMap = new Map(courseEnrollmentCounts.map((e) => [e.courseId, e]));
        const quizMap = new Map(courseQuizCounts.map((q) => [q.courseId!, q.count]));
        const quizScoreMap = new Map(courseQuizScoreAverages.map((s) => [s.courseId!, s]));

        coursesPerformance = allCourses.map((c) => {
          const enr = enrollmentMap.get(c.id);
          const totalEnrolled = enr?.total ?? 0;
          const activeEnrolled = enr?.active ?? 0;
          const completedEnrolled = enr?.completed ?? 0;
          const completionRate =
            totalEnrolled > 0
              ? Math.round((completedEnrolled / totalEnrolled) * 100)
              : 0;

          const qScore = quizScoreMap.get(c.id);
          const avgQuizScore =
            qScore && qScore.attemptCount > 0 ? qScore.avgScore : null;

          return {
            id: c.id,
            title: c.title,
            slug: c.slug,
            status: c.status as any,
            category: c.category as any,
            instructorName: c.instructorName ?? null,
            lessonsCount: lessonMap.get(c.id) ?? 0,
            totalEnrolled,
            activeEnrolled,
            completedEnrolled,
            completionRate,
            quizzesCount: quizMap.get(c.id) ?? 0,
            averageQuizScore: avgQuizScore,
            createdAt: c.createdAt.toISOString(),
          };
        });
      }

      // 7. Recent learning activity (up to 10 events)
      const recentActivityRaw = await db
        .select({
          id: learningHistory.id,
          action: learningHistory.action,
          createdAt: learningHistory.createdAt,
          learnerName: users.name,
          courseTitle: courses.title,
          lessonTitle: lessons.title,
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
          tenantMemberships,
          eq(courseEnrollments.learnerMembershipId, tenantMemberships.id),
        )
        .innerJoin(users, eq(tenantMemberships.userId, users.id))
        .leftJoin(
          courses,
          and(
            eq(courseEnrollments.tenantId, courses.tenantId),
            eq(courseEnrollments.courseId, courses.id),
          ),
        )
        .leftJoin(
          lessons,
          and(
            eq(learningHistory.tenantId, lessons.tenantId),
            eq(learningHistory.lessonId, lessons.id),
          ),
        )
        .where(eq(learningHistory.tenantId, tenant.id))
        .orderBy(desc(learningHistory.createdAt))
        .limit(10);

      const recentActivity = recentActivityRaw.map((a) => ({
        id: a.id,
        action: a.action,
        learnerName: a.learnerName,
        courseTitle: a.courseTitle ?? null,
        lessonTitle: a.lessonTitle ?? null,
        createdAt: a.createdAt.toISOString(),
      }));

      return reply.status(200).send({
        tenant: {
          id: tenant.id,
          name: tenant.name,
          slug: tenant.slug,
          status: tenant.status,
          createdAt: tenant.createdAt.toISOString(),
        },
        memberStats,
        courseStats,
        enrollmentStats,
        quizStats,
        engagementStats,
        courses: coursesPerformance,
        recentActivity,
      });
    },
  );
};
