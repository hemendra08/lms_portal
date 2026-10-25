import {
  boolean,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core';
import { courses } from './courses';
import { lessons } from './lessons';
import { tenantMemberships } from './memberships';
import { organizations } from './organizations';

/**
 * Quizzes Table with Engine-Level Multi-Tenancy Invariant
 */
export const quizzes = pgTable(
  'quizzes',
  {
    id: text('id').notNull(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    courseId: text('course_id'),
    lessonId: text('lesson_id'),
    title: varchar('title', { length: 255 }).notNull(),
    slug: varchar('slug', { length: 255 }).notNull(),
    description: text('description'),
    instructions: text('instructions'),
    status: varchar('status', { length: 32 }).default('DRAFT').notNull(), // 'DRAFT', 'PUBLISHED', 'ARCHIVED'
    timeLimitMinutes: integer('time_limit_minutes'), // null = no time limit
    passingScorePercentage: integer('passing_score_percentage').default(70).notNull(),
    maxAttempts: integer('max_attempts'), // null = unlimited
    shuffleQuestions: boolean('shuffle_questions').default(false).notNull(),
    showCorrectAnswersOnSubmission: boolean('show_correct_answers_on_submission').default(true).notNull(),
    authorMembershipId: text('author_membership_id').references(
      () => tenantMemberships.id,
      { onDelete: 'set null' },
    ),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.tenantId, table.id] }),
    idUnique: uniqueIndex('idx_quizzes_id_unique').on(table.id),
    slugUnique: uniqueIndex('idx_quizzes_tenant_slug').on(table.tenantId, table.slug),
    courseTenantFk: foreignKey({
      columns: [table.tenantId, table.courseId],
      foreignColumns: [courses.tenantId, courses.id],
      name: 'fk_quizzes_course_tenant',
    }).onDelete('cascade'),
    lessonTenantFk: foreignKey({
      columns: [table.tenantId, table.lessonId],
      foreignColumns: [lessons.tenantId, lessons.id],
      name: 'fk_quizzes_lesson_tenant',
    }).onDelete('set null'),
    courseIdx: index('idx_quizzes_course').on(table.tenantId, table.courseId),
    statusIdx: index('idx_quizzes_status').on(table.tenantId, table.status),
  }),
);

export type Quiz = typeof quizzes.$inferSelect;
export type NewQuiz = typeof quizzes.$inferInsert;

/**
 * Quiz Questions Table
 */
export const quizQuestions = pgTable(
  'quiz_questions',
  {
    id: text('id').notNull(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    quizId: text('quiz_id').notNull(),
    questionText: text('question_text').notNull(),
    questionType: varchar('question_type', { length: 32 }).default('SINGLE_CHOICE').notNull(), // 'SINGLE_CHOICE', 'MULTIPLE_CHOICE'
    explanation: text('explanation'),
    points: integer('points').default(1).notNull(),
    sortOrder: integer('sort_order').default(0).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.tenantId, table.id] }),
    idUnique: uniqueIndex('idx_quiz_questions_id_unique').on(table.id),
    quizTenantFk: foreignKey({
      columns: [table.tenantId, table.quizId],
      foreignColumns: [quizzes.tenantId, quizzes.id],
      name: 'fk_quiz_questions_quiz_tenant',
    }).onDelete('cascade'),
    quizIdx: index('idx_quiz_questions_quiz').on(table.tenantId, table.quizId),
    sortIdx: index('idx_quiz_questions_sort').on(table.tenantId, table.quizId, table.sortOrder),
  }),
);

export type QuizQuestion = typeof quizQuestions.$inferSelect;
export type NewQuizQuestion = typeof quizQuestions.$inferInsert;

/**
 * Quiz Question Options Table
 */
export const quizQuestionOptions = pgTable(
  'quiz_question_options',
  {
    id: text('id').notNull(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    questionId: text('question_id').notNull(),
    optionText: text('option_text').notNull(),
    isCorrect: boolean('is_correct').default(false).notNull(),
    explanation: text('explanation'),
    sortOrder: integer('sort_order').default(0).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.tenantId, table.id] }),
    idUnique: uniqueIndex('idx_quiz_question_options_id_unique').on(table.id),
    questionTenantFk: foreignKey({
      columns: [table.tenantId, table.questionId],
      foreignColumns: [quizQuestions.tenantId, quizQuestions.id],
      name: 'fk_quiz_options_question_tenant',
    }).onDelete('cascade'),
    questionIdx: index('idx_quiz_question_options_question').on(table.tenantId, table.questionId),
    sortIdx: index('idx_quiz_question_options_sort').on(table.tenantId, table.questionId, table.sortOrder),
  }),
);

export type QuizQuestionOption = typeof quizQuestionOptions.$inferSelect;
export type NewQuizQuestionOption = typeof quizQuestionOptions.$inferInsert;

/**
 * Quiz Attempts Table
 */
export const quizAttempts = pgTable(
  'quiz_attempts',
  {
    id: text('id').notNull(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    quizId: text('quiz_id').notNull(),
    learnerMembershipId: text('learner_membership_id')
      .notNull()
      .references(() => tenantMemberships.id, { onDelete: 'cascade' }),
    enrollmentId: text('enrollment_id'),
    attemptNumber: integer('attempt_number').default(1).notNull(),
    status: varchar('status', { length: 32 }).default('IN_PROGRESS').notNull(), // 'IN_PROGRESS', 'SUBMITTED', 'EXPIRED'
    startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    score: integer('score').default(0).notNull(),
    totalPoints: integer('total_points').default(0).notNull(),
    scorePercentage: integer('score_percentage').default(0).notNull(),
    passed: boolean('passed').default(false).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.tenantId, table.id] }),
    idUnique: uniqueIndex('idx_quiz_attempts_id_unique').on(table.id),
    quizTenantFk: foreignKey({
      columns: [table.tenantId, table.quizId],
      foreignColumns: [quizzes.tenantId, quizzes.id],
      name: 'fk_quiz_attempts_quiz_tenant',
    }).onDelete('cascade'),
    quizIdx: index('idx_quiz_attempts_quiz').on(table.tenantId, table.quizId),
    learnerIdx: index('idx_quiz_attempts_learner').on(
      table.tenantId,
      table.learnerMembershipId,
    ),
    statusIdx: index('idx_quiz_attempts_status').on(table.tenantId, table.status),
    uniqueAttempt: uniqueIndex('idx_quiz_attempts_unique').on(
      table.tenantId,
      table.quizId,
      table.learnerMembershipId,
      table.attemptNumber,
    ),
  }),
);

export type QuizAttempt = typeof quizAttempts.$inferSelect;
export type NewQuizAttempt = typeof quizAttempts.$inferInsert;

/**
 * Quiz Attempt Answers Table
 */
export const quizAttemptAnswers = pgTable(
  'quiz_attempt_answers',
  {
    id: text('id').notNull(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    attemptId: text('attempt_id').notNull(),
    questionId: text('question_id').notNull(),
    selectedOptionIds: jsonb('selected_option_ids').$type<string[]>().default([]).notNull(),
    pointsEarned: integer('points_earned').default(0).notNull(),
    isCorrect: boolean('is_correct').default(false).notNull(),
    answeredAt: timestamp('answered_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.tenantId, table.id] }),
    idUnique: uniqueIndex('idx_quiz_attempt_answers_id_unique').on(table.id),
    attemptTenantFk: foreignKey({
      columns: [table.tenantId, table.attemptId],
      foreignColumns: [quizAttempts.tenantId, quizAttempts.id],
      name: 'fk_quiz_attempt_answers_attempt_tenant',
    }).onDelete('cascade'),
    questionTenantFk: foreignKey({
      columns: [table.tenantId, table.questionId],
      foreignColumns: [quizQuestions.tenantId, quizQuestions.id],
      name: 'fk_quiz_attempt_answers_question_tenant',
    }).onDelete('cascade'),
    attemptIdx: index('idx_quiz_attempt_answers_attempt').on(table.tenantId, table.attemptId),
    questionIdx: index('idx_quiz_attempt_answers_question').on(
      table.tenantId,
      table.questionId,
    ),
    uniqueQuestionAnswer: uniqueIndex('idx_quiz_attempt_answers_unique').on(
      table.tenantId,
      table.attemptId,
      table.questionId,
    ),
  }),
);

export type QuizAttemptAnswer = typeof quizAttemptAnswers.$inferSelect;
export type NewQuizAttemptAnswer = typeof quizAttemptAnswers.$inferInsert;

