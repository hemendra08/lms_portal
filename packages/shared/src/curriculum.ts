import { z } from 'zod';

export const LessonContentTypeEnum = z.enum(['MARKDOWN', 'VIDEO_EMBED']);
export type LessonContentType = z.infer<typeof LessonContentTypeEnum>;

export const LessonStatusEnum = z.enum(['DRAFT', 'PUBLISHED']);
export type LessonStatus = z.infer<typeof LessonStatusEnum>;

/**
 * Module / Section Schemas
 */
export const CreateModuleSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, 'Section title must be at least 2 characters')
    .max(255, 'Section title cannot exceed 255 characters'),
  description: z.string().trim().max(1000).optional(),
});
export type CreateModuleInput = z.infer<typeof CreateModuleSchema>;

export const UpdateModuleSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, 'Section title must be at least 2 characters')
    .max(255, 'Section title cannot exceed 255 characters')
    .optional(),
  description: z.string().trim().max(1000).optional(),
});
export type UpdateModuleInput = z.infer<typeof UpdateModuleSchema>;

export const ReorderModulesSchema = z.object({
  moduleIds: z.array(z.string().min(1)),
});
export type ReorderModulesInput = z.infer<typeof ReorderModulesSchema>;

export const ModuleResponseSchema = z.object({
  id: z.string(),
  courseId: z.string(),
  title: z.string(),
  description: z.string().nullable().optional(),
  sortOrder: z.number(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type ModuleResponse = z.infer<typeof ModuleResponseSchema>;

/**
 * Lesson Schemas
 */
export const CreateLessonSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, 'Lesson title must be at least 2 characters')
    .max(255, 'Lesson title cannot exceed 255 characters'),
  contentType: LessonContentTypeEnum.default('MARKDOWN'),
  body: z.string().optional().default(''),
  videoUrl: z.string().url('Must be a valid URL').optional().or(z.literal('')),
});
export type CreateLessonInput = z.infer<typeof CreateLessonSchema>;

export const UpdateLessonSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, 'Lesson title must be at least 2 characters')
    .max(255, 'Lesson title cannot exceed 255 characters')
    .optional(),
  contentType: LessonContentTypeEnum.optional(),
  body: z.string().optional(),
  videoUrl: z.string().url('Must be a valid URL').optional().or(z.literal('')).nullable(),
  status: LessonStatusEnum.optional(),
});
export type UpdateLessonInput = z.infer<typeof UpdateLessonSchema>;

export const ReorderLessonsSchema = z.object({
  lessonIds: z.array(z.string().min(1)),
});
export type ReorderLessonsInput = z.infer<typeof ReorderLessonsSchema>;

export const LessonSummarySchema = z.object({
  id: z.string(),
  title: z.string(),
  contentType: LessonContentTypeEnum,
  sortOrder: z.number(),
  status: LessonStatusEnum,
  videoUrl: z.string().nullable().optional(),
  updatedAt: z.string(),
});
export type LessonSummary = z.infer<typeof LessonSummarySchema>;

export const LessonDetailResponseSchema = z.object({
  id: z.string(),
  courseId: z.string(),
  moduleId: z.string(),
  title: z.string(),
  contentType: LessonContentTypeEnum,
  body: z.string(),
  videoUrl: z.string().nullable().optional(),
  sortOrder: z.number(),
  status: LessonStatusEnum,
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type LessonDetailResponse = z.infer<typeof LessonDetailResponseSchema>;

/**
 * Full Course Curriculum Hierarchy Response Schema
 */
export const ModuleWithLessonsSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string().nullable().optional(),
  sortOrder: z.number(),
  lessons: z.array(LessonSummarySchema),
});
export type ModuleWithLessons = z.infer<typeof ModuleWithLessonsSchema>;

export const CourseCurriculumResponseSchema = z.object({
  courseId: z.string(),
  courseTitle: z.string(),
  courseStatus: z.string(),
  modules: z.array(ModuleWithLessonsSchema),
});
export type CourseCurriculumResponse = z.infer<typeof CourseCurriculumResponseSchema>;
