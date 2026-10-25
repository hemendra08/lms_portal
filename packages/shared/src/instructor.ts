import { z } from 'zod';
import { CourseCategoryEnum, CourseStatusEnum } from './catalog';

/**
 * Instructor Dashboard Aggregate Statistics
 */
export const InstructorStatsSchema = z.object({
  totalCourses: z.number(),
  publishedCourses: z.number(),
  draftCourses: z.number(),
  totalEnrollments: z.number(),
  activeEnrollments: z.number(),
  completedEnrollments: z.number(),
  totalQuizzes: z.number(),
  totalQuizAttempts: z.number(),
  averageQuizScore: z.number(),
  quizPassRate: z.number(),
});
export type InstructorStats = z.infer<typeof InstructorStatsSchema>;

/**
 * Course Summary for Instructor View
 */
export const InstructorCourseSummarySchema = z.object({
  id: z.string(),
  title: z.string(),
  slug: z.string(),
  status: CourseStatusEnum,
  category: CourseCategoryEnum,
  lessonsCount: z.number(),
  enrolledCount: z.number(),
  quizzesCount: z.number(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type InstructorCourseSummary = z.infer<typeof InstructorCourseSummarySchema>;

/**
 * Recent Enrollment Row
 */
export const InstructorRecentEnrollmentSchema = z.object({
  id: z.string(),
  courseId: z.string(),
  courseTitle: z.string(),
  learnerMembershipId: z.string(),
  learnerName: z.string(),
  learnerEmail: z.string(),
  status: z.string(),
  progressPercentage: z.number(),
  enrolledAt: z.string(),
});
export type InstructorRecentEnrollment = z.infer<typeof InstructorRecentEnrollmentSchema>;

/**
 * Recent Quiz Submission Row
 */
export const InstructorRecentQuizSubmissionSchema = z.object({
  id: z.string(),
  quizId: z.string(),
  quizTitle: z.string(),
  courseTitle: z.string().nullable().optional(),
  learnerName: z.string(),
  attemptNumber: z.number(),
  score: z.number(),
  totalPoints: z.number(),
  scorePercentage: z.number(),
  passed: z.boolean(),
  submittedAt: z.string(),
});
export type InstructorRecentQuizSubmission = z.infer<typeof InstructorRecentQuizSubmissionSchema>;

/**
 * Recent Learning Activity Row
 */
export const InstructorRecentActivitySchema = z.object({
  id: z.string(),
  action: z.string(),
  courseTitle: z.string(),
  lessonTitle: z.string(),
  learnerName: z.string(),
  createdAt: z.string(),
});
export type InstructorRecentActivity = z.infer<typeof InstructorRecentActivitySchema>;

/**
 * Full Instructor Dashboard Response
 */
export const InstructorDashboardResponseSchema = z.object({
  stats: InstructorStatsSchema,
  assignedCourses: z.array(InstructorCourseSummarySchema),
  recentEnrollments: z.array(InstructorRecentEnrollmentSchema),
  recentQuizSubmissions: z.array(InstructorRecentQuizSubmissionSchema),
  recentActivity: z.array(InstructorRecentActivitySchema),
});
export type InstructorDashboardResponse = z.infer<typeof InstructorDashboardResponseSchema>;
