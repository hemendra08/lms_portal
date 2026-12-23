import { randomUUID } from 'node:crypto';
import {
  type Course,
  type Quiz,
  type QuizQuestion,
  type QuizQuestionOption,
  courseEnrollments,
  courses,
  db,
  lessons,
  quizQuestionOptions,
  quizQuestions,
  quizzes,
  tenantMemberships,
  users,
} from '@learnsphere/db';
import {
  ApiErrorResponseSchema,
  BulkImportQuizQuestionsRequestSchema,
  BulkImportQuizQuestionsResultSchema,
  CreateQuizInputSchema,
  CreateQuizQuestionInputSchema,
  type QuestionType,
  QuizDetailResponseSchema,
  QuizFilterQuerySchema,
  QuizQuestionResponseSchema,
  QuizResponseSchema,
  type QuizStatus,
  ReorderQuizQuestionsSchema,
  UpdateQuizInputSchema,
  UpdateQuizQuestionInputSchema,
} from '@learnsphere/shared';
import { and, asc, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { verifyTenantContext } from '../../../hooks/tenant-context.js';
import { canEditCourse } from '../../catalog/policies/course-policy.js';
import { requireTenantFeature } from '../../tenancy/policies/features.js';
import { logAuditEvent } from '../../tenancy/services/audit.js';
import {
  canCreateQuiz,
  canManageQuiz,
  canViewQuizAuthoring,
  validateQuizForPublish,
} from '../policies/quiz-policy.js';

export const quizRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  /**
   * Helper: Find quiz by ID or slug in active tenant
   */
  async function findTenantQuiz(tenantId: string, quizIdOrSlug: string): Promise<Quiz | null> {
    const [quiz] = await db
      .select()
      .from(quizzes)
      .where(
        and(
          eq(quizzes.tenantId, tenantId),
          or(eq(quizzes.id, quizIdOrSlug), eq(quizzes.slug, quizIdOrSlug)),
        ),
      )
      .limit(1);
    return quiz ?? null;
  }

  /**
   * Helper: Query course if courseId is present
   */
  async function getQuizCourse(tenantId: string, courseId?: string | null): Promise<Course | null> {
    if (!courseId) return null;
    const [course] = await db
      .select()
      .from(courses)
      .where(and(eq(courses.tenantId, tenantId), eq(courses.id, courseId)))
      .limit(1);
    return course ?? null;
  }

  /**
   * Helper: Query full questions with options for a quiz
   */
  async function getQuizQuestionsWithOptions(
    tenantId: string,
    quizId: string,
  ): Promise<Array<QuizQuestion & { options: QuizQuestionOption[] }>> {
    const questions = await db
      .select()
      .from(quizQuestions)
      .where(and(eq(quizQuestions.tenantId, tenantId), eq(quizQuestions.quizId, quizId)))
      .orderBy(asc(quizQuestions.sortOrder), asc(quizQuestions.createdAt));

    if (questions.length === 0) return [];

    const questionIds = questions.map((q) => q.id);
    const options = await db
      .select()
      .from(quizQuestionOptions)
      .where(
        and(
          eq(quizQuestionOptions.tenantId, tenantId),
          inArray(quizQuestionOptions.questionId, questionIds),
        ),
      )
      .orderBy(asc(quizQuestionOptions.sortOrder), asc(quizQuestionOptions.createdAt));

    return questions.map((q) => ({
      ...q,
      options: options.filter((o) => o.questionId === q.id),
    }));
  }

  /**
   * 1. Create Quiz
   * POST /t/:tenantSlug/quizzes
   */
  app.post(
    '/t/:tenantSlug/quizzes',
    {
      preHandler: [verifyTenantContext, requireTenantFeature('quizzes')],
      schema: {
        summary: 'Create a new draft quiz in the organization',
        tags: ['Assessment'],
        params: z.object({ tenantSlug: z.string() }),
        body: CreateQuizInputSchema,
        response: {
          201: QuizResponseSchema,
          400: ApiErrorResponseSchema,
          401: ApiErrorResponseSchema,
          403: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
          409: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;
      const user = request.user;
      const data = request.body;

      if (!tenant || !membership || !user) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      if (!canCreateQuiz(membership)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to create quizzes in this organization.',
        });
      }

      // Check unique slug within tenant
      const existingSlug = await findTenantQuiz(tenant.id, data.slug);
      if (existingSlug) {
        return reply.status(409).send({
          code: 'QUIZ_SLUG_CONFLICT',
          message: 'A quiz with this slug already exists in this organization.',
        });
      }

      // Validate optional course assignment
      let courseTitle: string | undefined;
      if (data.courseId) {
        const course = await getQuizCourse(tenant.id, data.courseId);
        if (!course) {
          return reply.status(404).send({
            code: 'COURSE_NOT_FOUND',
            message: 'Assigned course not found in this organization.',
          });
        }
        if (!canEditCourse(membership, course)) {
          return reply.status(403).send({
            code: 'FORBIDDEN',
            message: 'You do not have permission to attach quizzes to this course.',
          });
        }
        courseTitle = course.title;
      }

      // Validate optional lesson assignment
      let lessonTitle: string | undefined;
      if (data.lessonId) {
        const [lesson] = await db
          .select({ title: lessons.title, courseId: lessons.courseId })
          .from(lessons)
          .where(and(eq(lessons.tenantId, tenant.id), eq(lessons.id, data.lessonId)))
          .limit(1);

        if (!lesson) {
          return reply.status(404).send({
            code: 'LESSON_NOT_FOUND',
            message: 'Assigned lesson not found in this organization.',
          });
        }
        if (data.courseId && lesson.courseId !== data.courseId) {
          return reply.status(400).send({
            code: 'LESSON_COURSE_MISMATCH',
            message: 'Assigned lesson does not belong to the selected course.',
          });
        }
        const lessonCourse = await getQuizCourse(tenant.id, lesson.courseId);
        if (!lessonCourse || !canEditCourse(membership, lessonCourse)) {
          return reply.status(403).send({
            code: 'FORBIDDEN',
            message: 'You do not have permission to attach quizzes to this lesson.',
          });
        }
        lessonTitle = lesson.title;
      }

      const quizId = randomUUID();
      const [newQuiz] = await db
        .insert(quizzes)
        .values({
          id: quizId,
          tenantId: tenant.id,
          courseId: data.courseId ?? null,
          lessonId: data.lessonId ?? null,
          title: data.title,
          slug: data.slug,
          description: data.description ?? null,
          instructions: data.instructions ?? null,
          status: 'DRAFT',
          timeLimitMinutes: data.timeLimitMinutes ?? null,
          passingScorePercentage: data.passingScorePercentage ?? 70,
          maxAttempts: data.maxAttempts ?? null,
          shuffleQuestions: data.shuffleQuestions ?? false,
          showCorrectAnswersOnSubmission: data.showCorrectAnswersOnSubmission ?? true,
          authorMembershipId: membership.id,
        })
        .returning();

      await logAuditEvent({
        tenantId: tenant.id,
        actorUserId: user.id,
        action: 'QUIZ_CREATED',
        entityType: 'QUIZ',
        entityId: newQuiz.id,
        metadata: { title: newQuiz.title, slug: newQuiz.slug },
      });

      return reply.status(201).send({
        id: newQuiz.id,
        tenantId: newQuiz.tenantId,
        courseId: newQuiz.courseId,
        lessonId: newQuiz.lessonId,
        courseTitle,
        lessonTitle,
        title: newQuiz.title,
        slug: newQuiz.slug,
        description: newQuiz.description,
        instructions: newQuiz.instructions,
        status: newQuiz.status as QuizStatus,
        timeLimitMinutes: newQuiz.timeLimitMinutes,
        passingScorePercentage: newQuiz.passingScorePercentage,
        maxAttempts: newQuiz.maxAttempts,
        shuffleQuestions: newQuiz.shuffleQuestions,
        showCorrectAnswersOnSubmission: newQuiz.showCorrectAnswersOnSubmission,
        authorMembershipId: newQuiz.authorMembershipId,
        authorName: user.name,
        totalQuestions: 0,
        totalPoints: 0,
        createdAt: newQuiz.createdAt.toISOString(),
        updatedAt: newQuiz.updatedAt.toISOString(),
      });
    },
  );

  /**
   * 2. List Quizzes
   * GET /t/:tenantSlug/quizzes
   */
  app.get(
    '/t/:tenantSlug/quizzes',
    {
      preHandler: [verifyTenantContext, requireTenantFeature('quizzes')],
      schema: {
        summary: 'List quizzes in the organization with optional course and status filters',
        tags: ['Assessment'],
        params: z.object({ tenantSlug: z.string() }),
        querystring: QuizFilterQuerySchema,
        response: {
          200: z.array(QuizResponseSchema),
          401: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;
      const query = request.query as {
        courseId?: string;
        lessonId?: string;
        status?: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
        search?: string;
      };

      if (!tenant || !membership) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const conditions = [eq(quizzes.tenantId, tenant.id)];
      if (query.courseId) conditions.push(eq(quizzes.courseId, query.courseId));
      if (query.lessonId) conditions.push(eq(quizzes.lessonId, query.lessonId));
      if (query.status) conditions.push(eq(quizzes.status, query.status));
      if (query.search?.trim()) {
        conditions.push(ilike(quizzes.title, `%${query.search.trim()}%`));
      }

      const quizRows = await db
        .select({
          quiz: quizzes,
          authorName: users.name,
          courseTitle: courses.title,
          courseStatus: courses.status,
          courseInstructorMembershipId: courses.instructorMembershipId,
          lessonTitle: lessons.title,
        })
        .from(quizzes)
        .leftJoin(tenantMemberships, eq(quizzes.authorMembershipId, tenantMemberships.id))
        .leftJoin(users, eq(tenantMemberships.userId, users.id))
        .leftJoin(
          courses,
          and(eq(quizzes.courseId, courses.id), eq(quizzes.tenantId, courses.tenantId)),
        )
        .leftJoin(
          lessons,
          and(eq(quizzes.lessonId, lessons.id), eq(quizzes.tenantId, lessons.tenantId)),
        )
        .where(and(...conditions))
        .orderBy(desc(quizzes.createdAt));

      let visibleRows = quizRows;
      if (!['OWNER', 'ADMIN'].includes(membership.role)) {
        if (membership.role === 'INSTRUCTOR') {
          visibleRows = quizRows.filter(
            (r) =>
              r.quiz.authorMembershipId === membership.id ||
              (r.quiz.courseId !== null && r.courseInstructorMembershipId === membership.id) ||
              (r.quiz.status === 'PUBLISHED' &&
                (!r.quiz.courseId || r.courseStatus === 'PUBLISHED')),
          );
        } else {
          const enrollments = await db
            .select({ courseId: courseEnrollments.courseId })
            .from(courseEnrollments)
            .where(
              and(
                eq(courseEnrollments.tenantId, tenant.id),
                eq(courseEnrollments.learnerMembershipId, membership.id),
                inArray(courseEnrollments.status, ['ACTIVE', 'COMPLETED']),
              ),
            );
          const enrolledCourseIds = new Set(enrollments.map((e) => e.courseId));

          visibleRows = quizRows.filter(
            (r) =>
              r.quiz.status === 'PUBLISHED' &&
              (!r.quiz.courseId ||
                (r.courseStatus === 'PUBLISHED' && enrolledCourseIds.has(r.quiz.courseId))),
          );
        }
      }

      if (visibleRows.length === 0) {
        return reply.status(200).send([]);
      }

      // Query question counts and points
      const quizIds = visibleRows.map((r) => r.quiz.id);
      const questionStats = await db
        .select({
          quizId: quizQuestions.quizId,
          count: sql<number>`count(*)::int`,
          points: sql<number>`coalesce(sum(${quizQuestions.points}), 0)::int`,
        })
        .from(quizQuestions)
        .where(and(eq(quizQuestions.tenantId, tenant.id), inArray(quizQuestions.quizId, quizIds)))
        .groupBy(quizQuestions.quizId);

      const statsMap = new Map<string, { count: number; points: number }>();
      for (const s of questionStats) {
        statsMap.set(s.quizId, { count: s.count, points: s.points });
      }

      return reply.status(200).send(
        visibleRows.map((r) => ({
          id: r.quiz.id,
          tenantId: r.quiz.tenantId,
          courseId: r.quiz.courseId,
          lessonId: r.quiz.lessonId,
          courseTitle: r.courseTitle ?? undefined,
          lessonTitle: r.lessonTitle ?? undefined,
          title: r.quiz.title,
          slug: r.quiz.slug,
          description: r.quiz.description,
          instructions: r.quiz.instructions,
          status: r.quiz.status as QuizStatus,
          timeLimitMinutes: r.quiz.timeLimitMinutes,
          passingScorePercentage: r.quiz.passingScorePercentage,
          maxAttempts: r.quiz.maxAttempts,
          shuffleQuestions: r.quiz.shuffleQuestions,
          showCorrectAnswersOnSubmission: r.quiz.showCorrectAnswersOnSubmission,
          authorMembershipId: r.quiz.authorMembershipId,
          authorName: r.authorName ?? undefined,
          totalQuestions: statsMap.get(r.quiz.id)?.count ?? 0,
          totalPoints: statsMap.get(r.quiz.id)?.points ?? 0,
          createdAt: r.quiz.createdAt.toISOString(),
          updatedAt: r.quiz.updatedAt.toISOString(),
        })),
      );
    },
  );

  /**
   * 3. Get Quiz Details (with full questions & options)
   * GET /t/:tenantSlug/quizzes/:quizId
   */
  app.get(
    '/t/:tenantSlug/quizzes/:quizId',
    {
      preHandler: [verifyTenantContext, requireTenantFeature('quizzes')],
      schema: {
        summary: 'Get detailed quiz information including questions and answer options',
        tags: ['Assessment'],
        params: z.object({ tenantSlug: z.string(), quizId: z.string() }),
        response: {
          200: QuizDetailResponseSchema,
          401: ApiErrorResponseSchema,
          403: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;
      const { quizId } = request.params as { tenantSlug: string; quizId: string };

      if (!tenant || !membership) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const quiz = await findTenantQuiz(tenant.id, quizId);
      if (!quiz) {
        return reply.status(404).send({
          code: 'QUIZ_NOT_FOUND',
          message: 'Quiz not found in this organization.',
        });
      }

      const course = await getQuizCourse(tenant.id, quiz.courseId);

      // Check authoring authorization (if authoring mode, must be instructor/admin)
      if (!canViewQuizAuthoring(membership, quiz, course)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to view this quiz in authoring mode.',
        });
      }

      // Query author details
      let authorName: string | undefined;
      if (quiz.authorMembershipId) {
        const [author] = await db
          .select({ name: users.name })
          .from(tenantMemberships)
          .innerJoin(users, eq(tenantMemberships.userId, users.id))
          .where(eq(tenantMemberships.id, quiz.authorMembershipId))
          .limit(1);
        authorName = author?.name;
      }

      // Query questions and options
      const questions = await getQuizQuestionsWithOptions(tenant.id, quiz.id);

      const totalQuestions = questions.length;
      const totalPoints = questions.reduce((sum, q) => sum + q.points, 0);

      return reply.status(200).send({
        id: quiz.id,
        tenantId: quiz.tenantId,
        courseId: quiz.courseId,
        lessonId: quiz.lessonId,
        courseTitle: course?.title,
        title: quiz.title,
        slug: quiz.slug,
        description: quiz.description,
        instructions: quiz.instructions,
        status: quiz.status as QuizStatus,
        timeLimitMinutes: quiz.timeLimitMinutes,
        passingScorePercentage: quiz.passingScorePercentage,
        maxAttempts: quiz.maxAttempts,
        shuffleQuestions: quiz.shuffleQuestions,
        showCorrectAnswersOnSubmission: quiz.showCorrectAnswersOnSubmission,
        authorMembershipId: quiz.authorMembershipId,
        authorName,
        totalQuestions,
        totalPoints,
        createdAt: quiz.createdAt.toISOString(),
        updatedAt: quiz.updatedAt.toISOString(),
        questions: questions.map((q) => ({
          id: q.id,
          quizId: q.quizId,
          questionText: q.questionText,
          questionType: q.questionType as QuestionType,
          explanation: q.explanation,
          points: q.points,
          sortOrder: q.sortOrder,
          options: q.options.map((o) => ({
            id: o.id,
            questionId: o.questionId,
            optionText: o.optionText,
            isCorrect: o.isCorrect,
            explanation: o.explanation,
            sortOrder: o.sortOrder,
          })),
        })),
      });
    },
  );

  /**
   * 4. Update Quiz
   * PATCH /t/:tenantSlug/quizzes/:quizId
   */
  app.patch(
    '/t/:tenantSlug/quizzes/:quizId',
    {
      preHandler: [verifyTenantContext, requireTenantFeature('quizzes')],
      schema: {
        summary: 'Update quiz metadata, timing, and settings',
        tags: ['Assessment'],
        params: z.object({ tenantSlug: z.string(), quizId: z.string() }),
        body: UpdateQuizInputSchema,
        response: {
          200: QuizResponseSchema,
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
      const { quizId } = request.params as { tenantSlug: string; quizId: string };
      const data = request.body;

      if (!tenant || !membership || !user) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const quiz = await findTenantQuiz(tenant.id, quizId);
      if (!quiz) {
        return reply.status(404).send({
          code: 'QUIZ_NOT_FOUND',
          message: 'Quiz not found in this organization.',
        });
      }

      const course = await getQuizCourse(tenant.id, quiz.courseId);
      if (!canManageQuiz(membership, quiz, course)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to modify this quiz.',
        });
      }

      // If course assignment changed, validate course belongs to tenant
      if (data.courseId !== undefined && data.courseId !== null) {
        const newCourse = await getQuizCourse(tenant.id, data.courseId);
        if (!newCourse) {
          return reply.status(404).send({
            code: 'COURSE_NOT_FOUND',
            message: 'Target course not found in this organization.',
          });
        }
      }

      const [updatedQuiz] = await db
        .update(quizzes)
        .set({
          ...data,
          updatedAt: new Date(),
        })
        .where(and(eq(quizzes.tenantId, tenant.id), eq(quizzes.id, quiz.id)))
        .returning();

      await logAuditEvent({
        tenantId: tenant.id,
        actorUserId: user.id,
        action: 'QUIZ_UPDATED',
        entityType: 'QUIZ',
        entityId: updatedQuiz.id,
        metadata: { updates: Object.keys(data) },
      });

      const questions = await db
        .select({
          count: sql<number>`count(*)::int`,
          points: sql<number>`coalesce(sum(${quizQuestions.points}), 0)::int`,
        })
        .from(quizQuestions)
        .where(and(eq(quizQuestions.tenantId, tenant.id), eq(quizQuestions.quizId, quiz.id)));

      return reply.status(200).send({
        id: updatedQuiz.id,
        tenantId: updatedQuiz.tenantId,
        courseId: updatedQuiz.courseId,
        lessonId: updatedQuiz.lessonId,
        title: updatedQuiz.title,
        slug: updatedQuiz.slug,
        description: updatedQuiz.description,
        instructions: updatedQuiz.instructions,
        status: updatedQuiz.status as QuizStatus,
        timeLimitMinutes: updatedQuiz.timeLimitMinutes,
        passingScorePercentage: updatedQuiz.passingScorePercentage,
        maxAttempts: updatedQuiz.maxAttempts,
        shuffleQuestions: updatedQuiz.shuffleQuestions,
        showCorrectAnswersOnSubmission: updatedQuiz.showCorrectAnswersOnSubmission,
        authorMembershipId: updatedQuiz.authorMembershipId,
        totalQuestions: questions[0]?.count ?? 0,
        totalPoints: questions[0]?.points ?? 0,
        createdAt: updatedQuiz.createdAt.toISOString(),
        updatedAt: updatedQuiz.updatedAt.toISOString(),
      });
    },
  );

  /**
   * 5. Publish Quiz
   * POST /t/:tenantSlug/quizzes/:quizId/publish
   */
  app.post(
    '/t/:tenantSlug/quizzes/:quizId/publish',
    {
      preHandler: [verifyTenantContext, requireTenantFeature('quizzes')],
      schema: {
        summary: 'Validate and publish a quiz',
        tags: ['Assessment'],
        params: z.object({ tenantSlug: z.string(), quizId: z.string() }),
        response: {
          200: QuizResponseSchema,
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
      const { quizId } = request.params as { tenantSlug: string; quizId: string };

      if (!tenant || !membership || !user) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const quiz = await findTenantQuiz(tenant.id, quizId);
      if (!quiz) {
        return reply.status(404).send({
          code: 'QUIZ_NOT_FOUND',
          message: 'Quiz not found in this organization.',
        });
      }

      const course = await getQuizCourse(tenant.id, quiz.courseId);
      if (!canManageQuiz(membership, quiz, course)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to publish this quiz.',
        });
      }

      const questions = await getQuizQuestionsWithOptions(tenant.id, quiz.id);
      const validation = validateQuizForPublish(quiz, questions);

      if (!validation.valid) {
        return reply.status(400).send({
          code: 'QUIZ_NOT_PUBLISHABLE',
          message: validation.reason || 'Quiz does not meet publication criteria.',
        });
      }

      const [publishedQuiz] = await db
        .update(quizzes)
        .set({
          status: 'PUBLISHED',
          updatedAt: new Date(),
        })
        .where(and(eq(quizzes.tenantId, tenant.id), eq(quizzes.id, quiz.id)))
        .returning();

      await logAuditEvent({
        tenantId: tenant.id,
        actorUserId: user.id,
        action: 'QUIZ_PUBLISHED',
        entityType: 'QUIZ',
        entityId: publishedQuiz.id,
        metadata: { totalQuestions: questions.length },
      });

      const totalPoints = questions.reduce((sum, q) => sum + q.points, 0);

      return reply.status(200).send({
        id: publishedQuiz.id,
        tenantId: publishedQuiz.tenantId,
        courseId: publishedQuiz.courseId,
        lessonId: publishedQuiz.lessonId,
        title: publishedQuiz.title,
        slug: publishedQuiz.slug,
        description: publishedQuiz.description,
        instructions: publishedQuiz.instructions,
        status: 'PUBLISHED',
        timeLimitMinutes: publishedQuiz.timeLimitMinutes,
        passingScorePercentage: publishedQuiz.passingScorePercentage,
        maxAttempts: publishedQuiz.maxAttempts,
        shuffleQuestions: publishedQuiz.shuffleQuestions,
        showCorrectAnswersOnSubmission: publishedQuiz.showCorrectAnswersOnSubmission,
        authorMembershipId: publishedQuiz.authorMembershipId,
        totalQuestions: questions.length,
        totalPoints,
        createdAt: publishedQuiz.createdAt.toISOString(),
        updatedAt: publishedQuiz.updatedAt.toISOString(),
      });
    },
  );

  /**
   * 6. Archive Quiz
   * POST /t/:tenantSlug/quizzes/:quizId/archive
   */
  app.post(
    '/t/:tenantSlug/quizzes/:quizId/archive',
    {
      preHandler: [verifyTenantContext, requireTenantFeature('quizzes')],
      schema: {
        summary: 'Archive a quiz',
        tags: ['Assessment'],
        params: z.object({ tenantSlug: z.string(), quizId: z.string() }),
        response: {
          200: QuizResponseSchema,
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
      const { quizId } = request.params as { tenantSlug: string; quizId: string };

      if (!tenant || !membership || !user) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const quiz = await findTenantQuiz(tenant.id, quizId);
      if (!quiz) {
        return reply.status(404).send({
          code: 'QUIZ_NOT_FOUND',
          message: 'Quiz not found in this organization.',
        });
      }

      const course = await getQuizCourse(tenant.id, quiz.courseId);
      if (!canManageQuiz(membership, quiz, course)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to archive this quiz.',
        });
      }

      const [archivedQuiz] = await db
        .update(quizzes)
        .set({
          status: 'ARCHIVED',
          updatedAt: new Date(),
        })
        .where(and(eq(quizzes.tenantId, tenant.id), eq(quizzes.id, quiz.id)))
        .returning();

      const [archivedStats] = await db
        .select({
          count: sql<number>`count(*)::int`,
          points: sql<number>`coalesce(sum(${quizQuestions.points}), 0)::int`,
        })
        .from(quizQuestions)
        .where(
          and(eq(quizQuestions.tenantId, tenant.id), eq(quizQuestions.quizId, archivedQuiz.id)),
        );

      return reply.status(200).send({
        id: archivedQuiz.id,
        tenantId: archivedQuiz.tenantId,
        courseId: archivedQuiz.courseId,
        lessonId: archivedQuiz.lessonId,
        title: archivedQuiz.title,
        slug: archivedQuiz.slug,
        description: archivedQuiz.description,
        instructions: archivedQuiz.instructions,
        status: 'ARCHIVED',
        timeLimitMinutes: archivedQuiz.timeLimitMinutes,
        passingScorePercentage: archivedQuiz.passingScorePercentage,
        maxAttempts: archivedQuiz.maxAttempts,
        shuffleQuestions: archivedQuiz.shuffleQuestions,
        showCorrectAnswersOnSubmission: archivedQuiz.showCorrectAnswersOnSubmission,
        authorMembershipId: archivedQuiz.authorMembershipId,
        totalQuestions: archivedStats?.count ?? 0,
        totalPoints: archivedStats?.points ?? 0,
        createdAt: archivedQuiz.createdAt.toISOString(),
        updatedAt: archivedQuiz.updatedAt.toISOString(),
      });
    },
  );

  /**
   * 7. Delete Quiz
   * DELETE /t/:tenantSlug/quizzes/:quizId
   */
  app.delete(
    '/t/:tenantSlug/quizzes/:quizId',
    {
      preHandler: [verifyTenantContext, requireTenantFeature('quizzes')],
      schema: {
        summary: 'Permanently remove a quiz and its questions',
        tags: ['Assessment'],
        params: z.object({ tenantSlug: z.string(), quizId: z.string() }),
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
      const user = request.user;
      const { quizId } = request.params as { tenantSlug: string; quizId: string };

      if (!tenant || !membership || !user) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const quiz = await findTenantQuiz(tenant.id, quizId);
      if (!quiz) {
        return reply.status(404).send({
          code: 'QUIZ_NOT_FOUND',
          message: 'Quiz not found in this organization.',
        });
      }

      const course = await getQuizCourse(tenant.id, quiz.courseId);
      if (!canManageQuiz(membership, quiz, course)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to delete this quiz.',
        });
      }

      await db.delete(quizzes).where(and(eq(quizzes.tenantId, tenant.id), eq(quizzes.id, quiz.id)));

      await logAuditEvent({
        tenantId: tenant.id,
        actorUserId: user.id,
        action: 'QUIZ_DELETED',
        entityType: 'QUIZ',
        entityId: quiz.id,
        metadata: { title: quiz.title },
      });

      return reply.status(200).send({ success: true });
    },
  );

  /**
   * 8. Add Question to Quiz
   * POST /t/:tenantSlug/quizzes/:quizId/questions
   */
  app.post(
    '/t/:tenantSlug/quizzes/:quizId/questions',
    {
      preHandler: [verifyTenantContext, requireTenantFeature('quizzes')],
      schema: {
        summary: 'Add a new question with answer options to a quiz',
        tags: ['Assessment'],
        params: z.object({ tenantSlug: z.string(), quizId: z.string() }),
        body: CreateQuizQuestionInputSchema,
        response: {
          201: QuizQuestionResponseSchema,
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
      const { quizId } = request.params as { tenantSlug: string; quizId: string };
      const data = request.body;

      if (!tenant || !membership) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const quiz = await findTenantQuiz(tenant.id, quizId);
      if (!quiz) {
        return reply.status(404).send({
          code: 'QUIZ_NOT_FOUND',
          message: 'Quiz not found in this organization.',
        });
      }

      const course = await getQuizCourse(tenant.id, quiz.courseId);
      if (!canManageQuiz(membership, quiz, course)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to edit questions on this quiz.',
        });
      }

      // Check single choice vs multiple choice validation
      const correctCount = data.options.filter((o) => o.isCorrect).length;
      if (data.questionType === 'SINGLE_CHOICE' && correctCount > 1) {
        return reply.status(400).send({
          code: 'INVALID_QUESTION_OPTIONS',
          message: 'Single-choice question cannot have more than one correct option.',
        });
      }

      const questionId = randomUUID();

      const [newQuestion] = await db
        .insert(quizQuestions)
        .values({
          id: questionId,
          tenantId: tenant.id,
          quizId: quiz.id,
          questionText: data.questionText,
          questionType: data.questionType,
          explanation: data.explanation ?? null,
          points: data.points,
          sortOrder: data.sortOrder,
        })
        .returning();

      const optionInserts = data.options.map((opt, idx) => ({
        id: randomUUID(),
        tenantId: tenant.id,
        questionId: newQuestion.id,
        optionText: opt.optionText,
        isCorrect: opt.isCorrect,
        explanation: opt.explanation ?? null,
        sortOrder: opt.sortOrder ?? idx,
      }));

      const createdOptions = await db.insert(quizQuestionOptions).values(optionInserts).returning();

      return reply.status(201).send({
        id: newQuestion.id,
        quizId: newQuestion.quizId,
        questionText: newQuestion.questionText,
        questionType: newQuestion.questionType as QuestionType,
        explanation: newQuestion.explanation,
        points: newQuestion.points,
        sortOrder: newQuestion.sortOrder,
        options: createdOptions.map((o) => ({
          id: o.id,
          questionId: o.questionId,
          optionText: o.optionText,
          isCorrect: o.isCorrect,
          explanation: o.explanation,
          sortOrder: o.sortOrder,
        })),
      });
    },
  );

  /**
   * 9. Update Question & Options
   * PATCH /t/:tenantSlug/quizzes/:quizId/questions/:questionId
   */
  app.patch(
    '/t/:tenantSlug/quizzes/:quizId/questions/:questionId',
    {
      preHandler: [verifyTenantContext, requireTenantFeature('quizzes')],
      schema: {
        summary: 'Update an existing question and its options',
        tags: ['Assessment'],
        params: z.object({
          tenantSlug: z.string(),
          quizId: z.string(),
          questionId: z.string(),
        }),
        body: UpdateQuizQuestionInputSchema,
        response: {
          200: QuizQuestionResponseSchema,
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
      const { quizId, questionId } = request.params as {
        tenantSlug: string;
        quizId: string;
        questionId: string;
      };
      const data = request.body;

      if (!tenant || !membership) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const quiz = await findTenantQuiz(tenant.id, quizId);
      if (!quiz) {
        return reply.status(404).send({
          code: 'QUIZ_NOT_FOUND',
          message: 'Quiz not found in this organization.',
        });
      }

      const course = await getQuizCourse(tenant.id, quiz.courseId);
      if (!canManageQuiz(membership, quiz, course)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to update questions on this quiz.',
        });
      }

      const [existingQuestion] = await db
        .select()
        .from(quizQuestions)
        .where(
          and(
            eq(quizQuestions.tenantId, tenant.id),
            eq(quizQuestions.quizId, quiz.id),
            eq(quizQuestions.id, questionId),
          ),
        )
        .limit(1);

      if (!existingQuestion) {
        return reply.status(404).send({
          code: 'QUESTION_NOT_FOUND',
          message: 'Question not found in this quiz.',
        });
      }

      const questionType = data.questionType ?? existingQuestion.questionType;

      if (data.options) {
        const correctCount = data.options.filter((o) => o.isCorrect).length;
        if (questionType === 'SINGLE_CHOICE' && correctCount > 1) {
          return reply.status(400).send({
            code: 'INVALID_QUESTION_OPTIONS',
            message: 'Single-choice question cannot have more than one correct option.',
          });
        }
      }

      // Update question metadata
      const [updatedQuestion] = await db
        .update(quizQuestions)
        .set({
          questionText: data.questionText ?? existingQuestion.questionText,
          questionType: data.questionType ?? existingQuestion.questionType,
          explanation:
            data.explanation !== undefined ? data.explanation : existingQuestion.explanation,
          points: data.points ?? existingQuestion.points,
          sortOrder: data.sortOrder ?? existingQuestion.sortOrder,
          updatedAt: new Date(),
        })
        .where(and(eq(quizQuestions.tenantId, tenant.id), eq(quizQuestions.id, questionId)))
        .returning();

      // If options are provided, replace existing options
      let updatedOptions: QuizQuestionOption[] = [];
      if (data.options) {
        await db
          .delete(quizQuestionOptions)
          .where(
            and(
              eq(quizQuestionOptions.tenantId, tenant.id),
              eq(quizQuestionOptions.questionId, questionId),
            ),
          );

        const optionInserts = data.options.map((opt, idx) => ({
          id: randomUUID(),
          tenantId: tenant.id,
          questionId,
          optionText: opt.optionText,
          isCorrect: opt.isCorrect,
          explanation: opt.explanation ?? null,
          sortOrder: opt.sortOrder ?? idx,
        }));

        updatedOptions = await db.insert(quizQuestionOptions).values(optionInserts).returning();
      } else {
        updatedOptions = await db
          .select()
          .from(quizQuestionOptions)
          .where(
            and(
              eq(quizQuestionOptions.tenantId, tenant.id),
              eq(quizQuestionOptions.questionId, questionId),
            ),
          )
          .orderBy(asc(quizQuestionOptions.sortOrder));
      }

      return reply.status(200).send({
        id: updatedQuestion.id,
        quizId: updatedQuestion.quizId,
        questionText: updatedQuestion.questionText,
        questionType: updatedQuestion.questionType as QuestionType,
        explanation: updatedQuestion.explanation,
        points: updatedQuestion.points,
        sortOrder: updatedQuestion.sortOrder,
        options: updatedOptions.map((o) => ({
          id: o.id,
          questionId: o.questionId,
          optionText: o.optionText,
          isCorrect: o.isCorrect,
          explanation: o.explanation,
          sortOrder: o.sortOrder,
        })),
      });
    },
  );

  /**
   * 10. Delete Question
   * DELETE /t/:tenantSlug/quizzes/:quizId/questions/:questionId
   */
  app.delete(
    '/t/:tenantSlug/quizzes/:quizId/questions/:questionId',
    {
      preHandler: [verifyTenantContext, requireTenantFeature('quizzes')],
      schema: {
        summary: 'Delete a question from a quiz',
        tags: ['Assessment'],
        params: z.object({
          tenantSlug: z.string(),
          quizId: z.string(),
          questionId: z.string(),
        }),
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
      const { quizId, questionId } = request.params as {
        tenantSlug: string;
        quizId: string;
        questionId: string;
      };

      if (!tenant || !membership) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const quiz = await findTenantQuiz(tenant.id, quizId);
      if (!quiz) {
        return reply.status(404).send({
          code: 'QUIZ_NOT_FOUND',
          message: 'Quiz not found in this organization.',
        });
      }

      const course = await getQuizCourse(tenant.id, quiz.courseId);
      if (!canManageQuiz(membership, quiz, course)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to delete questions on this quiz.',
        });
      }

      await db
        .delete(quizQuestions)
        .where(
          and(
            eq(quizQuestions.tenantId, tenant.id),
            eq(quizQuestions.quizId, quiz.id),
            eq(quizQuestions.id, questionId),
          ),
        );

      return reply.status(200).send({ success: true });
    },
  );

  /**
   * 11. Reorder Questions
   * PUT /t/:tenantSlug/quizzes/:quizId/questions/reorder
   */
  app.put(
    '/t/:tenantSlug/quizzes/:quizId/questions/reorder',
    {
      preHandler: [verifyTenantContext, requireTenantFeature('quizzes')],
      schema: {
        summary: 'Reorder questions within a quiz',
        tags: ['Assessment'],
        params: z.object({ tenantSlug: z.string(), quizId: z.string() }),
        body: ReorderQuizQuestionsSchema,
        response: {
          200: z.object({ success: z.boolean() }),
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
      const { quizId } = request.params as { tenantSlug: string; quizId: string };
      const { questionIds } = request.body;

      if (!tenant || !membership) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const quiz = await findTenantQuiz(tenant.id, quizId);
      if (!quiz) {
        return reply.status(404).send({
          code: 'QUIZ_NOT_FOUND',
          message: 'Quiz not found in this organization.',
        });
      }

      const course = await getQuizCourse(tenant.id, quiz.courseId);
      if (!canManageQuiz(membership, quiz, course)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to reorder questions on this quiz.',
        });
      }

      if (questionIds.length > 0) {
        const sortCase = sql`CASE ${quizQuestions.id} ${sql.join(
          questionIds.map((id, i) => sql`WHEN ${id} THEN ${i}::int`),
          sql` `,
        )} END`;
        await db
          .update(quizQuestions)
          .set({ sortOrder: sortCase, updatedAt: new Date() })
          .where(
            and(
              eq(quizQuestions.tenantId, tenant.id),
              eq(quizQuestions.quizId, quiz.id),
              inArray(quizQuestions.id, questionIds),
            ),
          );
      }

      return reply.status(200).send({ success: true });
    },
  );

  /**
   * 12. Bulk Import Questions into Quiz
   */
  app.post(
    '/t/:tenantSlug/quizzes/:quizId/questions/bulk-import',
    {
      preHandler: [verifyTenantContext, requireTenantFeature('quizzes')],
      schema: {
        summary: 'Bulk import quiz questions and options in a single transaction',
        tags: ['Assessment'],
        params: z.object({ tenantSlug: z.string(), quizId: z.string() }),
        body: BulkImportQuizQuestionsRequestSchema,
        response: {
          201: BulkImportQuizQuestionsResultSchema,
          400: ApiErrorResponseSchema,
          403: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;
      const user = request.user;
      const { quizId } = request.params as { tenantSlug: string; quizId: string };

      if (!tenant || !membership || !user) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const [quiz] = await db
        .select()
        .from(quizzes)
        .where(and(eq(quizzes.tenantId, tenant.id), eq(quizzes.id, quizId)))
        .limit(1);

      if (!quiz) {
        return reply.status(404).send({
          code: 'QUIZ_NOT_FOUND',
          message: 'Quiz not found in this organization.',
        });
      }

      const course = await getQuizCourse(tenant.id, quiz.courseId);
      if (!canManageQuiz(membership, quiz, course)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to import questions into this quiz.',
        });
      }

      const { questions: incomingQuestions } = request.body;

      // Validate option invariants before writing
      for (let i = 0; i < incomingQuestions.length; i++) {
        const q = incomingQuestions[i];
        const correctCount = q.options.filter((opt) => opt.isCorrect).length;
        if (correctCount === 0) {
          return reply.status(400).send({
            code: 'VALIDATION_ERROR',
            message: `Question ${i + 1} ("${q.questionText.slice(0, 40)}") must have at least one correct option.`,
          });
        }
        if (q.questionType === 'SINGLE_CHOICE' && correctCount !== 1) {
          return reply.status(400).send({
            code: 'VALIDATION_ERROR',
            message: `Question ${i + 1} is SINGLE_CHOICE and must have exactly one correct option.`,
          });
        }
      }

      const createdQuestions = await db.transaction(async (tx) => {
        const [maxSortRow] = await tx
          .select({ maxOrder: sql<number>`COALESCE(MAX(${quizQuestions.sortOrder}), -1)` })
          .from(quizQuestions)
          .where(and(eq(quizQuestions.tenantId, tenant.id), eq(quizQuestions.quizId, quiz.id)));

        const baseSortOrder = Number(maxSortRow?.maxOrder ?? -1) + 1;

        const questionRows = incomingQuestions.map((q, idx) => ({
          id: randomUUID(),
          tenantId: tenant.id,
          quizId: quiz.id,
          questionText: q.questionText,
          questionType: q.questionType,
          explanation: q.explanation ?? null,
          points: q.points,
          sortOrder: baseSortOrder + idx,
        }));

        const insertedQuestions = await tx.insert(quizQuestions).values(questionRows).returning();

        const optionRows: Array<{
          id: string;
          tenantId: string;
          questionId: string;
          optionText: string;
          isCorrect: boolean;
          explanation: string | null;
          sortOrder: number;
        }> = [];

        insertedQuestions.forEach((insertedQ, qIdx) => {
          const sourceOpts = incomingQuestions[qIdx].options;
          sourceOpts.forEach((opt, optIdx) => {
            optionRows.push({
              id: randomUUID(),
              tenantId: tenant.id,
              questionId: insertedQ.id,
              optionText: opt.optionText,
              isCorrect: opt.isCorrect,
              explanation: opt.explanation ?? null,
              sortOrder: opt.sortOrder ?? optIdx,
            });
          });
        });

        const insertedOptions = await tx
          .insert(quizQuestionOptions)
          .values(optionRows)
          .returning();

        const optionsByQ = new Map<string, typeof insertedOptions>();
        for (const opt of insertedOptions) {
          const list = optionsByQ.get(opt.questionId) ?? [];
          list.push(opt);
          optionsByQ.set(opt.questionId, list);
        }

        return insertedQuestions.map((q) => ({
          id: q.id,
          quizId: q.quizId,
          questionText: q.questionText,
          questionType: q.questionType as QuestionType,
          explanation: q.explanation,
          points: q.points,
          sortOrder: q.sortOrder,
          options: (optionsByQ.get(q.id) ?? []).map((o) => ({
            id: o.id,
            questionId: o.questionId,
            optionText: o.optionText,
            isCorrect: o.isCorrect,
            explanation: o.explanation,
            sortOrder: o.sortOrder,
          })),
        }));
      });

      await logAuditEvent({
        tenantId: tenant.id,
        actorUserId: user.id,
        action: 'QUIZ_QUESTIONS_BULK_IMPORTED',
        entityType: 'QUIZ',
        entityId: quiz.id,
        metadata: { importedCount: createdQuestions.length },
      });

      return reply.status(201).send({
        importedCount: createdQuestions.length,
        questions: createdQuestions,
      });
    },
  );
};
