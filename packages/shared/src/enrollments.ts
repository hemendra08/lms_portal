import { z } from 'zod';
import { CourseResponseSchema } from './catalog';

/**
 * Enrollment Lifecycle Statuses
 */
export const EnrollmentStatusEnum = z.enum(['ACTIVE', 'COMPLETED', 'DROPPED']);
export type EnrollmentStatus = z.infer<typeof EnrollmentStatusEnum>;

/**
 * Enrollment Type (Self-enrolled vs Assigned by Instructor/Admin)
 */
export const EnrollmentTypeEnum = z.enum(['SELF', 'ASSIGNED']);
export type EnrollmentType = z.infer<typeof EnrollmentTypeEnum>;

/**
 * Self-Enrollment Input Schema
 */
export const SelfEnrollSchema = z.object({});
export type SelfEnrollInput = z.infer<typeof SelfEnrollSchema>;

/**
 * Direct Assignment Schema (Instructor/Admin enrolling a student)
 */
export const AssignEnrollmentSchema = z.object({
  learnerMembershipId: z.string().min(1, 'Learner membership ID is required'),
  reason: z.string().max(500).optional(),
});
export type AssignEnrollmentInput = z.infer<typeof AssignEnrollmentSchema>;

/**
 * Drop Enrollment Schema
 */
export const DropEnrollmentSchema = z.object({
  reason: z.string().max(500).optional(),
});
export type DropEnrollmentInput = z.infer<typeof DropEnrollmentSchema>;

/**
 * Update Enrollment Status Schema (Admin/Instructor update)
 */
export const UpdateEnrollmentStatusSchema = z.object({
  status: EnrollmentStatusEnum,
  reason: z.string().max(500).optional(),
});
export type UpdateEnrollmentStatusInput = z.infer<typeof UpdateEnrollmentStatusSchema>;

/**
 * Filter Query Schema for Roster & Enrollments
 */
export const EnrollmentFilterQuerySchema = z.object({
  status: EnrollmentStatusEnum.optional(),
  search: z.string().optional(),
});
export type EnrollmentFilterQuery = z.infer<typeof EnrollmentFilterQuerySchema>;

/**
 * Enrollment Progress Summary DTO
 */
export const EnrollmentProgressSummarySchema = z.object({
  totalLessons: z.number(),
  completedLessons: z.number(),
  remainingLessons: z.number(),
  progressPercentage: z.number(),
  isCompleted: z.boolean(),
});
export type EnrollmentProgressSummary = z.infer<typeof EnrollmentProgressSummarySchema>;

/**
 * Individual Enrollment Response DTO
 */
export const EnrollmentResponseSchema = z.object({
  id: z.string(),
  tenantId: z.string(),
  courseId: z.string(),
  learnerMembershipId: z.string(),
  status: EnrollmentStatusEnum,
  enrollmentType: EnrollmentTypeEnum,
  assignedByMembershipId: z.string().nullable().optional(),
  enrolledAt: z.string(),
  completedAt: z.string().nullable().optional(),
  droppedAt: z.string().nullable().optional(),
  droppedReason: z.string().nullable().optional(),
  lastAccessedLessonId: z.string().nullable().optional(),
  lastAccessedAt: z.string().nullable().optional(),
  progress: EnrollmentProgressSummarySchema.optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
  learner: z
    .object({
      membershipId: z.string(),
      userId: z.string(),
      role: z.string(),
      name: z.string(),
      email: z.string(),
    })
    .optional(),
  course: CourseResponseSchema.optional(),
});
export type EnrollmentResponse = z.infer<typeof EnrollmentResponseSchema>;

/**
 * Course Enrollment Roster Response DTO
 */
export const EnrollmentRosterResponseSchema = z.object({
  course: z.object({
    id: z.string(),
    title: z.string(),
    slug: z.string(),
    status: z.string(),
    capacity: z.number().nullable().optional(),
    activeEnrollmentCount: z.number(),
    isFull: z.boolean(),
    prerequisiteCourse: z
      .object({
        id: z.string(),
        title: z.string(),
      })
      .nullable()
      .optional(),
  }),
  enrollments: z.array(EnrollmentResponseSchema),
});
export type EnrollmentRosterResponse = z.infer<typeof EnrollmentRosterResponseSchema>;

/**
 * Enrollment Status Transition History Entry DTO
 */
export const EnrollmentHistoryEntrySchema = z.object({
  id: z.string(),
  enrollmentId: z.string(),
  fromStatus: z.string().nullable().optional(),
  toStatus: z.string(),
  reason: z.string().nullable().optional(),
  actorMembershipId: z.string(),
  actorName: z.string().optional(),
  createdAt: z.string(),
});
export type EnrollmentHistoryEntry = z.infer<typeof EnrollmentHistoryEntrySchema>;
