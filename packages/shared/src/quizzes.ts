import { z } from 'zod';

/**
 * Quiz Status Lifecycle
 */
export const QuizStatusEnum = z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']);
export type QuizStatus = z.infer<typeof QuizStatusEnum>;

/**
 * Supported Quiz Question Types
 * Note: Advanced types (free text, file upload, code runner) are deferred to Post-MVP (BUILD NEXT).
 */
export const QuestionTypeEnum = z.enum(['SINGLE_CHOICE', 'MULTIPLE_CHOICE']);
export type QuestionType = z.infer<typeof QuestionTypeEnum>;

/**
 * Quiz Question Option Schema
 */
export const CreateQuizOptionInputSchema = z.object({
  id: z.string().optional(),
  optionText: z.string().min(1, 'Option text is required'),
  isCorrect: z.boolean().default(false),
  explanation: z.string().nullable().optional(),
  sortOrder: z.number().default(0),
});
export type CreateQuizOptionInput = z.infer<typeof CreateQuizOptionInputSchema>;

export const QuizOptionResponseSchema = z.object({
  id: z.string(),
  questionId: z.string(),
  optionText: z.string(),
  isCorrect: z.boolean().optional(), // Omitted for learners before submission
  explanation: z.string().nullable().optional(),
  sortOrder: z.number(),
});
export type QuizOptionResponse = z.infer<typeof QuizOptionResponseSchema>;

/**
 * Quiz Question Schema
 */
export const CreateQuizQuestionInputSchema = z.object({
  questionText: z.string().min(1, 'Question text is required'),
  questionType: QuestionTypeEnum.default('SINGLE_CHOICE'),
  explanation: z.string().nullable().optional(),
  points: z.number().int().min(1).default(1),
  sortOrder: z.number().default(0),
  options: z.array(CreateQuizOptionInputSchema).min(2, 'At least 2 options are required'),
});
export type CreateQuizQuestionInput = z.infer<typeof CreateQuizQuestionInputSchema>;

export const UpdateQuizQuestionInputSchema = z.object({
  questionText: z.string().min(1).optional(),
  questionType: QuestionTypeEnum.optional(),
  explanation: z.string().nullable().optional(),
  points: z.number().int().min(1).optional(),
  sortOrder: z.number().optional(),
  options: z.array(CreateQuizOptionInputSchema).min(2).optional(),
});
export type UpdateQuizQuestionInput = z.infer<typeof UpdateQuizQuestionInputSchema>;

export const ReorderQuizQuestionsSchema = z.object({
  questionIds: z.array(z.string()).min(1, 'At least one question ID required'),
});
export type ReorderQuizQuestionsInput = z.infer<typeof ReorderQuizQuestionsSchema>;

export const QuizQuestionResponseSchema = z.object({
  id: z.string(),
  quizId: z.string(),
  questionText: z.string(),
  questionType: QuestionTypeEnum,
  explanation: z.string().nullable().optional(),
  points: z.number(),
  sortOrder: z.number(),
  options: z.array(QuizOptionResponseSchema),
});
export type QuizQuestionResponse = z.infer<typeof QuizQuestionResponseSchema>;

/**
 * Quiz Inputs
 */
export const CreateQuizInputSchema = z.object({
  title: z.string().min(1, 'Title is required').max(255),
  slug: z
    .string()
    .min(1, 'Slug is required')
    .max(255)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must consist of lowercase alphanumeric characters and hyphens'),
  description: z.string().nullable().optional(),
  instructions: z.string().nullable().optional(),
  courseId: z.string().nullable().optional(),
  lessonId: z.string().nullable().optional(),
  timeLimitMinutes: z.number().int().positive().nullable().optional(),
  passingScorePercentage: z.number().int().min(1).max(100).default(70),
  maxAttempts: z.number().int().positive().nullable().optional(),
  shuffleQuestions: z.boolean().default(false),
  showCorrectAnswersOnSubmission: z.boolean().default(true),
});
export type CreateQuizInput = z.infer<typeof CreateQuizInputSchema>;

export const UpdateQuizInputSchema = CreateQuizInputSchema.partial().omit({ slug: true });
export type UpdateQuizInput = z.infer<typeof UpdateQuizInputSchema>;

export const QuizFilterQuerySchema = z.object({
  courseId: z.string().optional(),
  lessonId: z.string().optional(),
  status: QuizStatusEnum.optional(),
  search: z.string().optional(),
});
export type QuizFilterQuery = z.infer<typeof QuizFilterQuerySchema>;

/**
 * Quiz Response DTOs
 */
export const QuizResponseSchema = z.object({
  id: z.string(),
  tenantId: z.string(),
  courseId: z.string().nullable().optional(),
  lessonId: z.string().nullable().optional(),
  courseTitle: z.string().optional(),
  lessonTitle: z.string().optional(),
  title: z.string(),
  slug: z.string(),
  description: z.string().nullable().optional(),
  instructions: z.string().nullable().optional(),
  status: QuizStatusEnum,
  timeLimitMinutes: z.number().nullable().optional(),
  passingScorePercentage: z.number(),
  maxAttempts: z.number().nullable().optional(),
  shuffleQuestions: z.boolean(),
  showCorrectAnswersOnSubmission: z.boolean(),
  authorMembershipId: z.string().nullable().optional(),
  authorName: z.string().optional(),
  totalQuestions: z.number(),
  totalPoints: z.number(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type QuizResponse = z.infer<typeof QuizResponseSchema>;

export const QuizDetailResponseSchema = QuizResponseSchema.extend({
  questions: z.array(QuizQuestionResponseSchema),
});
export type QuizDetailResponse = z.infer<typeof QuizDetailResponseSchema>;
