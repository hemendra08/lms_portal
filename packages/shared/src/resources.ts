import { z } from 'zod';
import { httpOrRelativeUrlSchema } from './url';

export const ResourceTypeEnum = z.enum(['URL_LINK', 'FILE_ATTACHMENT']);
export type ResourceType = z.infer<typeof ResourceTypeEnum>;

export const CreateResourceSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, 'Resource title must be at least 2 characters')
    .max(255, 'Resource title cannot exceed 255 characters'),
  resourceType: ResourceTypeEnum,
  url: httpOrRelativeUrlSchema,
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
