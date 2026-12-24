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
  completedAt: z.string().nullable(),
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
  remainingLessons: z.number(),
  progressPercentage: z.number(),
  isCompleted: z.boolean(),
  completedLessonIds: z.array(z.string()),
  lastAccessedLessonId: z.string().nullable().optional(),
  lastAccessedAt: z.string().nullable().optional(),
  completedAt: z.string().nullable().optional(),
});
export type CourseProgressResponse = z.infer<typeof CourseProgressResponseSchema>;

/**
 * Record Lesson Access Response DTO
 */
export const RecordLessonAccessResponseSchema = z.object({
  success: z.boolean(),
  lastAccessedLessonId: z.string(),
  lastAccessedAt: z.string(),
});
export type RecordLessonAccessResponse = z.infer<typeof RecordLessonAccessResponseSchema>;

/**
 * Learning Activity History Entry DTO
 */
export const LearningHistoryActionEnum = z.enum(['COMPLETED', 'UNCOMPLETED', 'ACCESSED']);
export type LearningHistoryAction = z.infer<typeof LearningHistoryActionEnum>;

export const LearningHistoryEntrySchema = z.object({
  id: z.string(),
  tenantId: z.string(),
  enrollmentId: z.string(),
  lessonId: z.string(),
  lessonTitle: z.string().optional(),
  action: LearningHistoryActionEnum,
  createdAt: z.string(),
});
export type LearningHistoryEntry = z.infer<typeof LearningHistoryEntrySchema>;

/**
 * Instructor Detailed View of Student Progress
 */
export const StudentProgressDetailResponseSchema = z.object({
  learner: z.object({
    membershipId: z.string(),
    userId: z.string(),
    role: z.string(),
    name: z.string(),
    email: z.string(),
  }),
  enrollment: z.object({
    id: z.string(),
    status: EnrollmentStatusEnum,
    enrolledAt: z.string(),
    completedAt: z.string().nullable().optional(),
    lastAccessedLessonId: z.string().nullable().optional(),
    lastAccessedAt: z.string().nullable().optional(),
  }),
  progress: CourseProgressResponseSchema,
  completedLessonsList: z.array(
    z.object({
      lessonId: z.string(),
      title: z.string(),
      completedAt: z.string(),
    }),
  ),
  recentActivity: z.array(LearningHistoryEntrySchema),
});
export type StudentProgressDetailResponse = z.infer<typeof StudentProgressDetailResponseSchema>;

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
