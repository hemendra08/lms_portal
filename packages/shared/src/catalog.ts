import { z } from 'zod';

/**
 * Course Lifecycle Status
 */
export const CourseStatusEnum = z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']);
export type CourseStatus = z.infer<typeof CourseStatusEnum>;

/**
 * Course Categories
 */
export const CourseCategoryEnum = z.enum([
  'ENGINEERING',
  'DESIGN',
  'BUSINESS',
  'SCIENCE',
  'HUMANITIES',
  'OTHER',
]);
export type CourseCategory = z.infer<typeof CourseCategoryEnum>;

/**
 * Create Course Input Schema
 */
export const CreateCourseSchema = z.object({
  title: z.string().min(3, 'Course title must be at least 3 characters').max(120),
  slug: z
    .string()
    .min(3, 'Course slug must be at least 3 characters')
    .max(128)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase alphanumeric with hyphens'),
  description: z.string().max(2000).optional(),
  thumbnailUrl: z.string().url('Must be a valid URL').optional().or(z.literal('')),
  category: CourseCategoryEnum.default('OTHER'),
  capacity: z.number().int().positive().nullable().optional(),
  prerequisiteCourseId: z.string().nullable().optional(),
  instructorMembershipId: z.string().optional(),
});
export type CreateCourseInput = z.infer<typeof CreateCourseSchema>;

/**
 * Update Course Input Schema
 */
export const UpdateCourseSchema = z.object({
  title: z.string().min(3, 'Course title must be at least 3 characters').max(120).optional(),
  description: z.string().max(2000).optional(),
  thumbnailUrl: z.string().url('Must be a valid URL').optional().or(z.literal('')).nullable(),
  category: CourseCategoryEnum.optional(),
  status: CourseStatusEnum.optional(),
  capacity: z.number().int().positive().nullable().optional(),
  prerequisiteCourseId: z.string().nullable().optional(),
  instructorMembershipId: z.string().optional(),
});
export type UpdateCourseInput = z.infer<typeof UpdateCourseSchema>;

/**
 * Course Response DTO
 */
export const CourseResponseSchema = z.object({
  id: z.string(),
  tenantId: z.string(),
  title: z.string(),
  slug: z.string(),
  description: z.string().nullable().optional(),
  thumbnailUrl: z.string().nullable().optional(),
  category: CourseCategoryEnum,
  status: CourseStatusEnum,
  capacity: z.number().nullable().optional(),
  prerequisiteCourseId: z.string().nullable().optional(),
  instructorMembershipId: z.string(),
  instructorName: z.string().optional(),
  instructorEmail: z.string().email().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type CourseResponse = z.infer<typeof CourseResponseSchema>;

/**
 * Course Filter Query Parameters
 */
export const CourseFilterQuerySchema = z.object({
  status: CourseStatusEnum.optional(),
  category: CourseCategoryEnum.optional(),
  search: z.string().max(100).optional(),
});
export type CourseFilterQuery = z.infer<typeof CourseFilterQuerySchema>;
