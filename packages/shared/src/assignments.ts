import { z } from 'zod';

export const AssignmentStatusEnum = z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']);
export type AssignmentStatus = z.infer<typeof AssignmentStatusEnum>;

export const AssignmentSubmissionStatusEnum = z.enum([
  'DRAFT',
  'SUBMITTED',
  'UNDER_REVIEW',
  'GRADED',
  'RESUBMISSION_REQUESTED',
]);
export type AssignmentSubmissionStatus = z.infer<typeof AssignmentSubmissionStatusEnum>;

/**
 * Create Assignment Input Schema
 */
export const CreateAssignmentSchema = z
  .object({
    title: z.string().trim().min(3, 'Title must be at least 3 characters').max(255),
    slug: z.string().trim().min(2).max(255).optional(),
    moduleId: z.string().nullable().optional(),
    instructions: z.string().trim().min(5, 'Instructions must be at least 5 characters'),
    maxPoints: z.number().int().min(1).max(1000).default(100),
    passingPoints: z.number().int().min(1).max(1000).default(70),
    dueDate: z.string().datetime().nullable().optional(),
    allowedAttempts: z.number().int().min(1).max(10).default(1),
    allowFileUploads: z.boolean().default(true),
    allowTextSubmissions: z.boolean().default(true),
    maxFileSizeMb: z.number().int().min(1).max(50).default(15),
    allowedFileTypes: z.array(z.string()).default(['pdf', 'docx', 'zip', 'txt']),
  })
  .refine((data) => data.allowFileUploads || data.allowTextSubmissions, {
    message: 'At least one submission method (file upload or text notes) must be enabled',
    path: ['allowTextSubmissions'],
  })
  .refine((data) => data.passingPoints <= data.maxPoints, {
    message: 'Passing points cannot exceed maximum points',
    path: ['passingPoints'],
  });
export type CreateAssignmentInput = z.infer<typeof CreateAssignmentSchema>;

/**
 * Update Assignment Input Schema
 */
export const UpdateAssignmentSchema = z.object({
  title: z.string().trim().min(3).max(255).optional(),
  instructions: z.string().trim().min(5).optional(),
  moduleId: z.string().nullable().optional(),
  maxPoints: z.number().int().min(1).max(1000).optional(),
  passingPoints: z.number().int().min(1).max(1000).optional(),
  dueDate: z.string().datetime().nullable().optional(),
  allowedAttempts: z.number().int().min(1).max(10).optional(),
  allowFileUploads: z.boolean().optional(),
  allowTextSubmissions: z.boolean().optional(),
  maxFileSizeMb: z.number().int().min(1).max(50).optional(),
  allowedFileTypes: z.array(z.string()).optional(),
  status: AssignmentStatusEnum.optional(),
});
export type UpdateAssignmentInput = z.infer<typeof UpdateAssignmentSchema>;

/**
 * Submit Assignment Input Schema (Text content and/or file)
 */
export const SubmitAssignmentSchema = z.object({
  submissionText: z.string().max(25000).optional(),
});
export type SubmitAssignmentInput = z.infer<typeof SubmitAssignmentSchema>;

/**
 * Grade Submission Input Schema
 */
export const GradeAssignmentSubmissionSchema = z.object({
  gradePoints: z.number().int().min(0),
  feedback: z.string().trim().min(1, 'Feedback cannot be empty').max(5000),
});
export type GradeAssignmentSubmissionInput = z.infer<typeof GradeAssignmentSubmissionSchema>;

/**
 * Request Resubmission Input Schema
 */
export const RequestResubmissionSchema = z.object({
  feedback: z.string().trim().min(1, 'Feedback is required when requesting revisions').max(2000),
});
export type RequestResubmissionInput = z.infer<typeof RequestResubmissionSchema>;

/**
 * Assignment Response DTO Schema
 */
export const AssignmentResponseSchema = z.object({
  id: z.string(),
  tenantId: z.string(),
  courseId: z.string(),
  moduleId: z.string().nullable().optional(),
  title: z.string(),
  slug: z.string(),
  instructions: z.string(),
  maxPoints: z.number(),
  passingPoints: z.number(),
  dueDate: z.string().nullable().optional(),
  allowedAttempts: z.number(),
  allowFileUploads: z.boolean(),
  allowTextSubmissions: z.boolean(),
  maxFileSizeMb: z.number(),
  allowedFileTypes: z.array(z.string()),
  status: AssignmentStatusEnum,
  authorMembershipId: z.string().nullable().optional(),
  submissionsCount: z.number().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type AssignmentResponse = z.infer<typeof AssignmentResponseSchema>;

/**
 * Assignment Submission Response DTO Schema
 */
export const AssignmentSubmissionResponseSchema = z.object({
  id: z.string(),
  tenantId: z.string(),
  assignmentId: z.string(),
  enrollmentId: z.string(),
  learnerMembershipId: z.string(),
  learnerName: z.string().optional(),
  learnerEmail: z.string().optional(),
  attemptNumber: z.number(),
  submissionText: z.string().nullable().optional(),
  attachmentUrl: z.string().nullable().optional(),
  attachmentFilename: z.string().nullable().optional(),
  attachmentMimeType: z.string().nullable().optional(),
  attachmentSizeBytes: z.number().nullable().optional(),
  status: AssignmentSubmissionStatusEnum,
  gradePoints: z.number().nullable().optional(),
  gradePercentage: z.number().nullable().optional(),
  passed: z.boolean().nullable().optional(),
  feedback: z.string().nullable().optional(),
  gradedByMembershipId: z.string().nullable().optional(),
  gradedByName: z.string().nullable().optional(),
  gradedAt: z.string().nullable().optional(),
  submittedAt: z.string(),
  updatedAt: z.string(),
});
export type AssignmentSubmissionResponse = z.infer<typeof AssignmentSubmissionResponseSchema>;

/**
 * Full Assignment Detail with Student's Active Submission (for Student Learning View)
 */
export const AssignmentDetailResponseSchema = AssignmentResponseSchema.extend({
  mySubmissions: z.array(AssignmentSubmissionResponseSchema).optional(),
  activeSubmission: AssignmentSubmissionResponseSchema.nullable().optional(),
});
export type AssignmentDetailResponse = z.infer<typeof AssignmentDetailResponseSchema>;
