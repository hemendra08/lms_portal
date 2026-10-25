import { z } from 'zod';
import { LessonContentTypeEnum } from './curriculum';
import { EnrollmentStatusEnum } from './enrollments';

/**
 * Toggle Lesson Progress Input Schema
 */
export const ToggleLessonProgressSchema = z.object({
  completed: z.boolean().default(true),
});
export type ToggleLessonProgressInput = z.infer<typeof ToggleLessonProgressSchema>;

/**
 * Individual Lesson Progress Entry DTO
 */
export const LessonProgressResponseSchema = z.object({
  id: z.string(),
  tenantId: z.string(),
  enrollmentId: z.string(),
  lessonId: z.string(),
  completed: z.boolean(),
  completedAt: z.string(),
});
export type LessonProgressResponse = z.infer<typeof LessonProgressResponseSchema>;

/**
 * Overall Course Learning Progress Summary DTO
 */
export const CourseProgressResponseSchema = z.object({
  courseId: z.string(),
  enrollmentId: z.string(),
  enrollmentStatus: EnrollmentStatusEnum,
  totalLessons: z.number(),
  completedLessons: z.number(),
  progressPercentage: z.number(),
  isCompleted: z.boolean(),
  completedLessonIds: z.array(z.string()),
  lastAccessedLessonId: z.string().nullable().optional(),
  completedAt: z.string().nullable().optional(),
});
export type CourseProgressResponse = z.infer<typeof CourseProgressResponseSchema>;

/**
 * Player Lesson with Completion Status
 */
export const PlayerLessonSchema = z.object({
  id: z.string(),
  moduleId: z.string(),
  title: z.string(),
  contentType: LessonContentTypeEnum,
  sortOrder: z.number(),
  status: z.string(),
  estimatedDurationMinutes: z.number().nullable().optional(),
  isCompleted: z.boolean(),
});
export type PlayerLesson = z.infer<typeof PlayerLessonSchema>;

/**
 * Player Module Hierarchy
 */
export const PlayerModuleSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string().nullable().optional(),
  sortOrder: z.number(),
  lessons: z.array(PlayerLessonSchema),
});
export type PlayerModule = z.infer<typeof PlayerModuleSchema>;

/**
 * Complete Student Learning Player Response DTO
 */
export const CoursePlayerResponseSchema = z.object({
  course: z.object({
    id: z.string(),
    title: z.string(),
    slug: z.string(),
    description: z.string().nullable().optional(),
    category: z.string(),
    status: z.string(),
    instructorName: z.string().optional(),
  }),
  enrollment: z.object({
    id: z.string(),
    status: EnrollmentStatusEnum,
    enrolledAt: z.string(),
    completedAt: z.string().nullable().optional(),
  }),
  progress: CourseProgressResponseSchema,
  modules: z.array(PlayerModuleSchema),
});
export type CoursePlayerResponse = z.infer<typeof CoursePlayerResponseSchema>;
