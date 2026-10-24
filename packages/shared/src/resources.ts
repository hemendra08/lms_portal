import { z } from 'zod';

export const ResourceTypeEnum = z.enum(['URL_LINK', 'FILE_ATTACHMENT']);
export type ResourceType = z.infer<typeof ResourceTypeEnum>;

export const CreateResourceSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, 'Resource title must be at least 2 characters')
    .max(255, 'Resource title cannot exceed 255 characters'),
  resourceType: ResourceTypeEnum,
  url: z.string().min(1, 'Resource URL or file path is required'),
  fileSizeBytes: z.number().int().nonnegative().optional().nullable(),
  mimeType: z.string().max(128).optional().nullable(),
});
export type CreateResourceInput = z.infer<typeof CreateResourceSchema>;

export const ResourceResponseSchema = z.object({
  id: z.string(),
  courseId: z.string(),
  lessonId: z.string(),
  title: z.string(),
  resourceType: ResourceTypeEnum,
  url: z.string(),
  fileSizeBytes: z.number().nullable().optional(),
  mimeType: z.string().nullable().optional(),
  createdAt: z.string(),
});
export type ResourceResponse = z.infer<typeof ResourceResponseSchema>;
