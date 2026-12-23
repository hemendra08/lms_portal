import { randomUUID } from 'node:crypto';
import {
  type Course,
  type CourseEnrollment,
  type Quiz,
  type QuizQuestion,
  type QuizQuestionOption,
  courseEnrollments,
  courses,
  db,
  quizAttemptAnswers,
  quizAttempts,
  quizQuestionOptions,
  quizQuestions,
  quizzes,
  tenantMemberships,
  users,
} from '@learnsphere/db';
import {
  ApiErrorResponseSchema,
  type QuestionType,
  QuizAttemptDetailResponseSchema,
  QuizAttemptResponseSchema,
  type QuizAttemptStatus,
  SaveQuizAnswerInputSchema,
} from '@learnsphere/shared';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { verifyTenantContext } from '../../../hooks/tenant-context.js';
import { notifyQuizResult } from '../../notifications/services/notification-service.js';
import { requireTenantFeature } from '../../tenancy/policies/features.js';
import { logAuditEvent } from '../../tenancy/services/audit.js';
import {
  canAccessQuizAttempt,
  canManageQuiz,
  canStartQuizAttempt,
  gradeQuizSubmission,
} from '../policies/quiz-policy.js';

export const attemptRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  /**
   * Helper: Find tenant-isolated quiz
   */
  async function findTenantQuiz(tenantId: string, quizId: string): Promise<Quiz | null> {
    const [quiz] = await db
      .select()
      .from(quizzes)
      .where(and(eq(quizzes.tenantId, tenantId), eq(quizzes.id, quizId)))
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
   * 1. Start Quiz Attempt
   * POST /t/:tenantSlug/quizzes/:quizId/attempts
   */
  app.post(
    '/t/:tenantSlug/quizzes/:quizId/attempts',
    {
      preHandler: [verifyTenantContext, requireTenantFeature('quizzes')],
      schema: {
        summary: 'Start or resume an authorized quiz attempt',
        tags: ['Assessment'],
        params: z.object({ tenantSlug: z.string(), quizId: z.string() }),
        response: {
          200: QuizAttemptResponseSchema,
          201: QuizAttemptResponseSchema,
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

      // Check for active IN_PROGRESS attempt that hasn't expired
      const [existingActive] = await db
        .select()
        .from(quizAttempts)
        .where(
          and(
            eq(quizAttempts.tenantId, tenant.id),
            eq(quizAttempts.quizId, quiz.id),
            eq(quizAttempts.learnerMembershipId, membership.id),
            eq(quizAttempts.status, 'IN_PROGRESS'),
          ),
        )
        .limit(1);

      if (existingActive) {
        // Check if expired
        const isExpired =
          existingActive.expiresAt && Date.now() > existingActive.expiresAt.getTime();
        if (!isExpired) {
          // Resume existing active attempt
          return reply.status(200).send({
            id: existingActive.id,
            tenantId: existingActive.tenantId,
            quizId: existingActive.quizId,
            quizTitle: quiz.title,
            timeLimitMinutes: quiz.timeLimitMinutes,
            passingScorePercentage: quiz.passingScorePercentage,
            learnerMembershipId: existingActive.learnerMembershipId,
            learnerName: user.name,
            attemptNumber: existingActive.attemptNumber,
            status: existingActive.status as QuizAttemptStatus,
            startedAt: existingActive.startedAt.toISOString(),
            submittedAt: existingActive.submittedAt
              ? existingActive.submittedAt.toISOString()
              : null,
            expiresAt: existingActive.expiresAt ? existingActive.expiresAt.toISOString() : null,
            score: existingActive.score,
            totalPoints: existingActive.totalPoints,
            scorePercentage: existingActive.scorePercentage,
            passed: existingActive.passed,
            createdAt: existingActive.createdAt.toISOString(),
            updatedAt: existingActive.updatedAt.toISOString(),
          });
        }

        // It has expired, update to EXPIRED
        await db
          .update(quizAttempts)
          .set({ status: 'EXPIRED', updatedAt: new Date() })
          .where(and(eq(quizAttempts.tenantId, tenant.id), eq(quizAttempts.id, existingActive.id)));
      }

      // Query previous completed/submitted/expired attempts count
      const [attemptsCountRes] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(quizAttempts)
        .where(
          and(
            eq(quizAttempts.tenantId, tenant.id),
            eq(quizAttempts.quizId, quiz.id),
            eq(quizAttempts.learnerMembershipId, membership.id),
          ),
        );
      const completedCount = attemptsCountRes?.count ?? 0;

      // Query course enrollment if quiz is linked to a course
      let enrollment: CourseEnrollment | null = null;
      if (quiz.courseId) {
        const [enr] = await db
          .select()
          .from(courseEnrollments)
          .where(
            and(
              eq(courseEnrollments.tenantId, tenant.id),
              eq(courseEnrollments.courseId, quiz.courseId),
              eq(courseEnrollments.learnerMembershipId, membership.id),
            ),
          )
          .limit(1);
        enrollment = enr ?? null;
      }

      // Validate eligibility
      const check = canStartQuizAttempt(membership, quiz, enrollment, completedCount);
      if (!check.allowed) {
        return reply.status(400).send({
          code: 'ATTEMPT_NOT_ALLOWED',
          message: check.reason || 'You are not eligible to start an attempt on this quiz.',
        });
      }

      const attemptId = randomUUID();
      const startedAt = new Date();
      const expiresAt = quiz.timeLimitMinutes
        ? new Date(startedAt.getTime() + quiz.timeLimitMinutes * 60 * 1000)
        : null;

      const newAttemptRow = {
        id: attemptId,
        tenantId: tenant.id,
        quizId: quiz.id,
        learnerMembershipId: membership.id,
        enrollmentId: enrollment?.id ?? null,
        attemptNumber: completedCount + 1,
        status: 'IN_PROGRESS',
        startedAt,
        expiresAt,
        score: 0,
        totalPoints: 0,
        scorePercentage: 0,
        passed: false,
      };

      const [createdAttempt] = await db.insert(quizAttempts).values(newAttemptRow).returning();

      await logAuditEvent({
        tenantId: tenant.id,
        actorUserId: user.id,
        action: 'QUIZ_ATTEMPT_STARTED',
        entityType: 'QUIZ_ATTEMPT',
        entityId: createdAttempt.id,
        metadata: {
          quizId: quiz.id,
          attemptNumber: createdAttempt.attemptNumber,
          expiresAt: expiresAt?.toISOString(),
        },
      });

      return reply.status(201).send({
        id: createdAttempt.id,
        tenantId: createdAttempt.tenantId,
        quizId: createdAttempt.quizId,
        quizTitle: quiz.title,
        timeLimitMinutes: quiz.timeLimitMinutes,
        passingScorePercentage: quiz.passingScorePercentage,
        learnerMembershipId: createdAttempt.learnerMembershipId,
        learnerName: user.name,
        attemptNumber: createdAttempt.attemptNumber,
        status: createdAttempt.status as QuizAttemptStatus,
        startedAt: createdAttempt.startedAt.toISOString(),
        submittedAt: createdAttempt.submittedAt ? createdAttempt.submittedAt.toISOString() : null,
        expiresAt: createdAttempt.expiresAt ? createdAttempt.expiresAt.toISOString() : null,
        score: createdAttempt.score,
        totalPoints: createdAttempt.totalPoints,
        scorePercentage: createdAttempt.scorePercentage,
        passed: createdAttempt.passed,
        createdAt: createdAttempt.createdAt.toISOString(),
        updatedAt: createdAttempt.updatedAt.toISOString(),
      });
    },
  );

  /**
   * 2. List Attempts for a Quiz
   * GET /t/:tenantSlug/quizzes/:quizId/attempts
   */
  app.get(
    '/t/:tenantSlug/quizzes/:quizId/attempts',
    {
      preHandler: [verifyTenantContext, requireTenantFeature('quizzes')],
      schema: {
        summary: 'List learner attempt history or all attempts for instructors',
        tags: ['Assessment'],
        params: z.object({ tenantSlug: z.string(), quizId: z.string() }),
        response: {
          200: z.array(QuizAttemptResponseSchema),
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
      const isInstructorOrAdmin = canManageQuiz(membership, quiz, course);

      // If learner: only their own attempts. If staff: all attempts.
      const queryFilter = isInstructorOrAdmin
        ? and(eq(quizAttempts.tenantId, tenant.id), eq(quizAttempts.quizId, quiz.id))
        : and(
            eq(quizAttempts.tenantId, tenant.id),
            eq(quizAttempts.quizId, quiz.id),
            eq(quizAttempts.learnerMembershipId, membership.id),
          );

      const attemptsList = await db
        .select({
          attempt: quizAttempts,
          learnerName: users.name,
        })
        .from(quizAttempts)
        .innerJoin(tenantMemberships, eq(quizAttempts.learnerMembershipId, tenantMemberships.id))
        .innerJoin(users, eq(tenantMemberships.userId, users.id))
        .where(queryFilter)
        .orderBy(desc(quizAttempts.createdAt));

      return reply.status(200).send(
        attemptsList.map(({ attempt, learnerName }) => ({
          id: attempt.id,
          tenantId: attempt.tenantId,
          quizId: attempt.quizId,
          quizTitle: quiz.title,
          timeLimitMinutes: quiz.timeLimitMinutes,
          passingScorePercentage: quiz.passingScorePercentage,
          learnerMembershipId: attempt.learnerMembershipId,
          learnerName,
          attemptNumber: attempt.attemptNumber,
          status: attempt.status as QuizAttemptStatus,
          startedAt: attempt.startedAt.toISOString(),
          submittedAt: attempt.submittedAt ? attempt.submittedAt.toISOString() : null,
          expiresAt: attempt.expiresAt ? attempt.expiresAt.toISOString() : null,
          score: attempt.score,
          totalPoints: attempt.totalPoints,
          scorePercentage: attempt.scorePercentage,
          passed: attempt.passed,
          createdAt: attempt.createdAt.toISOString(),
          updatedAt: attempt.updatedAt.toISOString(),
        })),
      );
    },
  );

  /**
   * 3. Get Attempt Details (Runner / Review)
   * GET /t/:tenantSlug/quizzes/:quizId/attempts/:attemptId
   */
  app.get(
    '/t/:tenantSlug/quizzes/:quizId/attempts/:attemptId',
    {
      preHandler: [verifyTenantContext, requireTenantFeature('quizzes')],
      schema: {
        summary: 'Get full attempt details with questions and student answers',
        tags: ['Assessment'],
        params: z.object({
          tenantSlug: z.string(),
          quizId: z.string(),
          attemptId: z.string(),
        }),
        response: {
          200: QuizAttemptDetailResponseSchema,
          401: ApiErrorResponseSchema,
          403: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;
      const { quizId, attemptId } = request.params as {
        tenantSlug: string;
        quizId: string;
        attemptId: string;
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

      const [attempt] = await db
        .select()
        .from(quizAttempts)
        .where(
          and(
            eq(quizAttempts.tenantId, tenant.id),
            eq(quizAttempts.quizId, quiz.id),
            eq(quizAttempts.id, attemptId),
          ),
        )
        .limit(1);

      if (!attempt) {
        return reply.status(404).send({
          code: 'ATTEMPT_NOT_FOUND',
          message: 'Quiz attempt not found.',
        });
      }

      const course = await getQuizCourse(tenant.id, quiz.courseId);
      if (!canAccessQuizAttempt(membership, attempt, quiz, course)) {
        return reply.status(404).send({
          code: 'ATTEMPT_NOT_FOUND',
          message: 'Quiz attempt not found.',
        });
      }

      // Check if active attempt has expired
      let isExpired = false;
      if (
        attempt.status === 'IN_PROGRESS' &&
        attempt.expiresAt &&
        Date.now() > attempt.expiresAt.getTime()
      ) {
        isExpired = true;
      }

      // Query learner name
      const [learner] = await db
        .select({ name: users.name })
        .from(tenantMemberships)
        .innerJoin(users, eq(tenantMemberships.userId, users.id))
        .where(eq(tenantMemberships.id, attempt.learnerMembershipId))
        .limit(1);

      // Query questions and options
      const questions = await getQuizQuestionsWithOptions(tenant.id, quiz.id);

      // Query student answers recorded so far
      const answers = await db
        .select()
        .from(quizAttemptAnswers)
        .where(
          and(
            eq(quizAttemptAnswers.tenantId, tenant.id),
            eq(quizAttemptAnswers.attemptId, attempt.id),
          ),
        )
        .orderBy(asc(quizAttemptAnswers.answeredAt));

      const isStaff = canManageQuiz(membership, quiz, course);
      const isCompleted = attempt.status === 'SUBMITTED' || attempt.status === 'EXPIRED';
      const revealAnswers = isCompleted && (quiz.showCorrectAnswersOnSubmission || isStaff);

      return reply.status(200).send({
        id: attempt.id,
        tenantId: attempt.tenantId,
        quizId: attempt.quizId,
        quizTitle: quiz.title,
        instructions: quiz.instructions,
        timeLimitMinutes: quiz.timeLimitMinutes,
        passingScorePercentage: quiz.passingScorePercentage,
        showCorrectAnswersOnSubmission: quiz.showCorrectAnswersOnSubmission,
        learnerMembershipId: attempt.learnerMembershipId,
        learnerName: learner?.name,
        attemptNumber: attempt.attemptNumber,
        status: isExpired ? 'EXPIRED' : (attempt.status as QuizAttemptStatus),
        startedAt: attempt.startedAt.toISOString(),
        submittedAt: attempt.submittedAt ? attempt.submittedAt.toISOString() : null,
        expiresAt: attempt.expiresAt ? attempt.expiresAt.toISOString() : null,
        score: attempt.score,
        totalPoints: attempt.totalPoints,
        scorePercentage: attempt.scorePercentage,
        passed: attempt.passed,
        createdAt: attempt.createdAt.toISOString(),
        updatedAt: attempt.updatedAt.toISOString(),
        questions: questions.map((q) => ({
          id: q.id,
          questionText: q.questionText,
          questionType: q.questionType as QuestionType,
          points: q.points,
          sortOrder: q.sortOrder,
          explanation: revealAnswers ? q.explanation : undefined,
          options: q.options.map((opt) => ({
            id: opt.id,
            optionText: opt.optionText,
            sortOrder: opt.sortOrder,
            isCorrect: revealAnswers ? opt.isCorrect : undefined,
            explanation: revealAnswers ? opt.explanation : undefined,
          })),
        })),
        answers: answers.map((a) => ({
          id: a.id,
          questionId: a.questionId,
          selectedOptionIds: a.selectedOptionIds,
          pointsEarned: revealAnswers ? a.pointsEarned : undefined,
          isCorrect: revealAnswers ? a.isCorrect : undefined,
          answeredAt: a.answeredAt.toISOString(),
        })),
      });
    },
  );

  /**
   * 4. Save/Update Answer for a Question
   * PUT /t/:tenantSlug/quizzes/:quizId/attempts/:attemptId/answers
   */
  app.put(
    '/t/:tenantSlug/quizzes/:quizId/attempts/:attemptId/answers',
    {
      preHandler: [verifyTenantContext, requireTenantFeature('quizzes')],
      schema: {
        summary: 'Save an answer response for a question while attempt is active',
        tags: ['Assessment'],
        params: z.object({
          tenantSlug: z.string(),
          quizId: z.string(),
          attemptId: z.string(),
        }),
        body: SaveQuizAnswerInputSchema,
        response: {
          200: z.object({ success: z.boolean(), questionId: z.string() }),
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
      const { quizId, attemptId } = request.params as {
        tenantSlug: string;
        quizId: string;
        attemptId: string;
      };
      const { questionId, selectedOptionIds } = request.body;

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

      const [attempt] = await db
        .select()
        .from(quizAttempts)
        .where(
          and(
            eq(quizAttempts.tenantId, tenant.id),
            eq(quizAttempts.quizId, quiz.id),
            eq(quizAttempts.id, attemptId),
            eq(quizAttempts.learnerMembershipId, membership.id),
          ),
        )
        .limit(1);

      if (!attempt) {
        return reply.status(404).send({
          code: 'ATTEMPT_NOT_FOUND',
          message: 'Quiz attempt not found.',
        });
      }

      if (attempt.status !== 'IN_PROGRESS') {
        return reply.status(400).send({
          code: 'ATTEMPT_NOT_ACTIVE',
          message: 'This quiz attempt has already been submitted or closed.',
        });
      }

      // Check expiry
      if (attempt.expiresAt && Date.now() > attempt.expiresAt.getTime()) {
        await db
          .update(quizAttempts)
          .set({ status: 'EXPIRED', updatedAt: new Date() })
          .where(and(eq(quizAttempts.tenantId, tenant.id), eq(quizAttempts.id, attempt.id)));

        return reply.status(400).send({
          code: 'ATTEMPT_EXPIRED',
          message: 'The time limit for this quiz has expired.',
        });
      }

      // Verify question belongs to this quiz
      const [question] = await db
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

      if (!question) {
        return reply.status(404).send({
          code: 'QUESTION_NOT_FOUND',
          message: 'Question not found in this quiz.',
        });
      }

      // Upsert answer
      const answerId = randomUUID();
      await db
        .insert(quizAttemptAnswers)
        .values({
          id: answerId,
          tenantId: tenant.id,
          attemptId: attempt.id,
          questionId,
          selectedOptionIds,
          pointsEarned: 0,
          isCorrect: false,
          answeredAt: new Date(),
        })
        .onConflictDoUpdate({
          target: [
            quizAttemptAnswers.tenantId,
            quizAttemptAnswers.attemptId,
            quizAttemptAnswers.questionId,
          ],
          set: {
            selectedOptionIds,
            answeredAt: new Date(),
          },
        });

      return reply.status(200).send({ success: true, questionId });
    },
  );

  /**
   * 5. Submit Quiz Attempt (Server-Side Evaluation & Scoring)
   * POST /t/:tenantSlug/quizzes/:quizId/attempts/:attemptId/submit
   */
  app.post(
    '/t/:tenantSlug/quizzes/:quizId/attempts/:attemptId/submit',
    {
      preHandler: [verifyTenantContext, requireTenantFeature('quizzes')],
      schema: {
        summary: 'Submit quiz attempt for instant server-side grading and scoring',
        tags: ['Assessment'],
        params: z.object({
          tenantSlug: z.string(),
          quizId: z.string(),
          attemptId: z.string(),
        }),
        response: {
          200: QuizAttemptResponseSchema,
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
      const { quizId, attemptId } = request.params as {
        tenantSlug: string;
        quizId: string;
        attemptId: string;
      };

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

      const [attempt] = await db
        .select()
        .from(quizAttempts)
        .where(
          and(
            eq(quizAttempts.tenantId, tenant.id),
            eq(quizAttempts.quizId, quiz.id),
            eq(quizAttempts.id, attemptId),
            eq(quizAttempts.learnerMembershipId, membership.id),
          ),
        )
        .limit(1);

      if (!attempt) {
        return reply.status(404).send({
          code: 'ATTEMPT_NOT_FOUND',
          message: 'Quiz attempt not found.',
        });
      }

      // Fast-path idempotent check before acquiring transaction lock
      if (attempt.status === 'SUBMITTED') {
        return reply.status(200).send({
          id: attempt.id,
          tenantId: attempt.tenantId,
          quizId: attempt.quizId,
          quizTitle: quiz.title,
          timeLimitMinutes: quiz.timeLimitMinutes,
          passingScorePercentage: quiz.passingScorePercentage,
          learnerMembershipId: attempt.learnerMembershipId,
          learnerName: user.name,
          attemptNumber: attempt.attemptNumber,
          status: attempt.status as QuizAttemptStatus,
          startedAt: attempt.startedAt.toISOString(),
          submittedAt: attempt.submittedAt ? attempt.submittedAt.toISOString() : null,
          expiresAt: attempt.expiresAt ? attempt.expiresAt.toISOString() : null,
          score: attempt.score,
          totalPoints: attempt.totalPoints,
          scorePercentage: attempt.scorePercentage,
          passed: attempt.passed,
          createdAt: attempt.createdAt.toISOString(),
          updatedAt: attempt.updatedAt.toISOString(),
        });
      }

      if (attempt.status === 'EXPIRED') {
        return reply.status(400).send({
          code: 'ATTEMPT_EXPIRED',
          message: 'The time limit for this quiz has expired.',
        });
      }

      if (attempt.status !== 'IN_PROGRESS') {
        return reply.status(409).send({
          code: 'ATTEMPT_NOT_IN_PROGRESS',
          message: 'This quiz attempt is no longer in progress.',
        });
      }

      // Query all questions with options (immutable during attempt)
      const questionsWithOptions = await getQuizQuestionsWithOptions(tenant.id, quiz.id);

      const submittedAt = new Date();

      // Atomic submission: lock the attempt row with FOR UPDATE so concurrent submits
      // serialize, enforce expiry, read answers, grade, and transition IN_PROGRESS -> SUBMITTED.
      const txResult = await db.transaction(async (tx) => {
        const [lockedAttempt] = await tx
          .select()
          .from(quizAttempts)
          .where(
            and(
              eq(quizAttempts.tenantId, tenant.id),
              eq(quizAttempts.quizId, quiz.id),
              eq(quizAttempts.id, attempt.id),
              eq(quizAttempts.learnerMembershipId, membership.id),
            ),
          )
          .for('update')
          .limit(1);

        if (!lockedAttempt) {
          return { kind: 'not_found' as const };
        }

        if (lockedAttempt.status === 'SUBMITTED') {
          return { kind: 'already_submitted' as const, attempt: lockedAttempt };
        }

        if (lockedAttempt.status === 'EXPIRED') {
          return { kind: 'expired' as const };
        }

        if (lockedAttempt.status !== 'IN_PROGRESS') {
          return { kind: 'not_in_progress' as const };
        }

        // Enforce quiz time limit before grading
        if (lockedAttempt.expiresAt && submittedAt.getTime() > lockedAttempt.expiresAt.getTime()) {
          await tx
            .update(quizAttempts)
            .set({ status: 'EXPIRED', updatedAt: submittedAt })
            .where(
              and(
                eq(quizAttempts.tenantId, tenant.id),
                eq(quizAttempts.id, lockedAttempt.id),
                eq(quizAttempts.status, 'IN_PROGRESS'),
              ),
            );
          return { kind: 'expired' as const };
        }

        // Read saved student answers inside the transaction after acquiring the attempt lock
        const answers = await tx
          .select()
          .from(quizAttemptAnswers)
          .where(
            and(
              eq(quizAttemptAnswers.tenantId, tenant.id),
              eq(quizAttemptAnswers.attemptId, lockedAttempt.id),
            ),
          );

        const answersMap = new Map<string, string[]>();
        for (const a of answers) {
          answersMap.set(a.questionId, a.selectedOptionIds);
        }

        // Execute server-side deterministic grading
        const gradeSummary = gradeQuizSubmission(quiz, questionsWithOptions, answersMap);

        // Batch multi-row upsert for per-question grading
        if (gradeSummary.questionResults.length > 0) {
          await tx
            .insert(quizAttemptAnswers)
            .values(
              gradeSummary.questionResults.map((qr) => ({
                id: randomUUID(),
                tenantId: tenant.id,
                attemptId: lockedAttempt.id,
                questionId: qr.questionId,
                selectedOptionIds: answersMap.get(qr.questionId) || [],
                pointsEarned: qr.pointsEarned,
                isCorrect: qr.isCorrect,
                answeredAt: submittedAt,
              })),
            )
            .onConflictDoUpdate({
              target: [
                quizAttemptAnswers.tenantId,
                quizAttemptAnswers.attemptId,
                quizAttemptAnswers.questionId,
              ],
              set: {
                pointsEarned: sql`excluded.points_earned`,
                isCorrect: sql`excluded.is_correct`,
              },
            });
        }

        // Conditional state transition IN_PROGRESS -> SUBMITTED
        const [res] = await tx
          .update(quizAttempts)
          .set({
            status: 'SUBMITTED',
            submittedAt,
            score: gradeSummary.score,
            totalPoints: gradeSummary.totalPoints,
            scorePercentage: gradeSummary.scorePercentage,
            passed: gradeSummary.passed,
            updatedAt: submittedAt,
          })
          .where(
            and(
              eq(quizAttempts.tenantId, tenant.id),
              eq(quizAttempts.id, lockedAttempt.id),
              eq(quizAttempts.status, 'IN_PROGRESS'),
            ),
          )
          .returning();

        if (!res) {
          return { kind: 'not_in_progress' as const };
        }

        return { kind: 'submitted' as const, attempt: res };
      });

      if (txResult.kind === 'not_found') {
        return reply.status(404).send({
          code: 'ATTEMPT_NOT_FOUND',
          message: 'Quiz attempt not found.',
        });
      }

      if (txResult.kind === 'expired') {
        return reply.status(400).send({
          code: 'ATTEMPT_EXPIRED',
          message: 'The time limit for this quiz has expired.',
        });
      }

      if (txResult.kind === 'not_in_progress') {
        return reply.status(409).send({
          code: 'ATTEMPT_NOT_IN_PROGRESS',
          message: 'This quiz attempt is no longer in progress.',
        });
      }

      const updatedAttempt = txResult.attempt;

      if (txResult.kind === 'already_submitted') {
        return reply.status(200).send({
          id: updatedAttempt.id,
          tenantId: updatedAttempt.tenantId,
          quizId: updatedAttempt.quizId,
          quizTitle: quiz.title,
          timeLimitMinutes: quiz.timeLimitMinutes,
          passingScorePercentage: quiz.passingScorePercentage,
          learnerMembershipId: updatedAttempt.learnerMembershipId,
          learnerName: user.name,
          attemptNumber: updatedAttempt.attemptNumber,
          status: updatedAttempt.status as QuizAttemptStatus,
          startedAt: updatedAttempt.startedAt.toISOString(),
          submittedAt: updatedAttempt.submittedAt ? updatedAttempt.submittedAt.toISOString() : null,
          expiresAt: updatedAttempt.expiresAt ? updatedAttempt.expiresAt.toISOString() : null,
          score: updatedAttempt.score,
          totalPoints: updatedAttempt.totalPoints,
          scorePercentage: updatedAttempt.scorePercentage,
          passed: updatedAttempt.passed,
          createdAt: updatedAttempt.createdAt.toISOString(),
          updatedAt: updatedAttempt.updatedAt.toISOString(),
        });
      }

      await logAuditEvent({
        tenantId: tenant.id,
        actorUserId: user.id,
        action: 'QUIZ_ATTEMPT_SUBMITTED',
        entityType: 'QUIZ_ATTEMPT',
        entityId: updatedAttempt.id,
        metadata: {
          score: updatedAttempt.score,
          totalPoints: updatedAttempt.totalPoints,
          scorePercentage: updatedAttempt.scorePercentage,
          passed: updatedAttempt.passed,
        },
      });

      // Dispatch notification to student
      try {
        await notifyQuizResult({
          learnerUserId: user.id,
          quizTitle: quiz.title,
          quizId: quiz.id,
          attemptId: updatedAttempt.id,
          scorePct: updatedAttempt.scorePercentage,
          passed: updatedAttempt.passed,
          orgSlug: tenant.slug,
          tenantId: tenant.id,
          logger: request.log,
        });
      } catch (notifyErr) {
        request.log.warn({ err: notifyErr }, 'Failed to dispatch quiz result notification');
      }

      return reply.status(200).send({
        id: updatedAttempt.id,
        tenantId: updatedAttempt.tenantId,
        quizId: updatedAttempt.quizId,
        quizTitle: quiz.title,
        timeLimitMinutes: quiz.timeLimitMinutes,
        passingScorePercentage: quiz.passingScorePercentage,
        learnerMembershipId: updatedAttempt.learnerMembershipId,
        learnerName: user.name,
        attemptNumber: updatedAttempt.attemptNumber,
        status: updatedAttempt.status as QuizAttemptStatus,
        startedAt: updatedAttempt.startedAt.toISOString(),
        submittedAt: updatedAttempt.submittedAt ? updatedAttempt.submittedAt.toISOString() : null,
        expiresAt: updatedAttempt.expiresAt ? updatedAttempt.expiresAt.toISOString() : null,
        score: updatedAttempt.score,
        totalPoints: updatedAttempt.totalPoints,
        scorePercentage: updatedAttempt.scorePercentage,
        passed: updatedAttempt.passed,
        createdAt: updatedAttempt.createdAt.toISOString(),
        updatedAt: updatedAttempt.updatedAt.toISOString(),
      });
    },
  );
};
