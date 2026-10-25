import { z } from 'zod';
import { CourseCategoryEnum, CourseStatusEnum } from './catalog';

/**
 * Organization Member Stats DTO
 */
export const OrganizationMemberStatsSchema = z.object({
  totalMembers: z.number(),
  activeStudents: z.number(),
  activeInstructors: z.number(),
  activeAdmins: z.number(),
});
export type OrganizationMemberStats = z.infer<typeof OrganizationMemberStatsSchema>;

/**
 * Organization Course Stats DTO
 */
export const OrganizationCourseStatsSchema = z.object({
  totalCourses: z.number(),
  publishedCourses: z.number(),
  draftCourses: z.number(),
  archivedCourses: z.number(),
});
export type OrganizationCourseStats = z.infer<typeof OrganizationCourseStatsSchema>;

/**
 * Organization Enrollment Stats DTO
 */
export const OrganizationEnrollmentStatsSchema = z.object({
  totalEnrollments: z.number(),
  activeEnrollments: z.number(),
  completedEnrollments: z.number(),
  droppedEnrollments: z.number(),
  overallCompletionRate: z.number(), // 0 - 100%
});
export type OrganizationEnrollmentStats = z.infer<typeof OrganizationEnrollmentStatsSchema>;

/**
 * Organization Quiz Stats DTO
 */
export const OrganizationQuizStatsSchema = z.object({
  totalQuizzes: z.number(),
  publishedQuizzes: z.number(),
  totalAttempts: z.number(),
  passedAttempts: z.number(),
  averageScorePercentage: z.number(), // 0 - 100%
  passRatePercentage: z.number(), // 0 - 100%
});
export type OrganizationQuizStats = z.infer<typeof OrganizationQuizStatsSchema>;

/**
 * Organization Engagement Stats DTO
 */
export const OrganizationEngagementStatsSchema = z.object({
  totalLessons: z.number(),
  completedLessons: z.number(),
  totalActivityEvents: z.number(),
});
export type OrganizationEngagementStats = z.infer<typeof OrganizationEngagementStatsSchema>;

/**
 * Course Performance Row in Organization Analytics
 */
export const OrganizationCoursePerformanceSchema = z.object({
  id: z.string(),
  title: z.string(),
  slug: z.string(),
  status: CourseStatusEnum,
  category: CourseCategoryEnum,
  instructorName: z.string().nullable().optional(),
  lessonsCount: z.number(),
  totalEnrolled: z.number(),
  activeEnrolled: z.number(),
  completedEnrolled: z.number(),
  completionRate: z.number(), // 0 - 100%
  quizzesCount: z.number(),
  averageQuizScore: z.number().nullable().optional(),
  createdAt: z.string(),
});
export type OrganizationCoursePerformance = z.infer<typeof OrganizationCoursePerformanceSchema>;

/**
 * Recent Activity Event Row
 */
export const OrganizationRecentActivitySchema = z.object({
  id: z.string(),
  action: z.string(),
  learnerName: z.string(),
  courseTitle: z.string().nullable().optional(),
  lessonTitle: z.string().nullable().optional(),
  createdAt: z.string(),
});
export type OrganizationRecentActivity = z.infer<typeof OrganizationRecentActivitySchema>;

/**
 * Full Organization Dashboard Response Schema
 */
export const OrganizationDashboardResponseSchema = z.object({
  tenant: z.object({
    id: z.string(),
    name: z.string(),
    slug: z.string(),
    status: z.string(),
    createdAt: z.string(),
  }),
  memberStats: OrganizationMemberStatsSchema,
  courseStats: OrganizationCourseStatsSchema,
  enrollmentStats: OrganizationEnrollmentStatsSchema,
  quizStats: OrganizationQuizStatsSchema,
  engagementStats: OrganizationEngagementStatsSchema,
  courses: z.array(OrganizationCoursePerformanceSchema),
  recentActivity: z.array(OrganizationRecentActivitySchema),
});
export type OrganizationDashboardResponse = z.infer<typeof OrganizationDashboardResponseSchema>;
