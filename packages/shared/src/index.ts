import { z } from 'zod';

/**
 * Platform and Tenant Roles
 */
export const PlatformRoleEnum = z.enum(['SUPER_ADMIN']);
export type PlatformRole = z.infer<typeof PlatformRoleEnum>;

export const TenantRoleEnum = z.enum(['TENANT_ADMIN', 'INSTRUCTOR', 'LEARNER']);
export type TenantRole = z.infer<typeof TenantRoleEnum>;

export const TenantStatusEnum = z.enum(['ACTIVE', 'SUSPENDED', 'ARCHIVED']);
export type TenantStatus = z.infer<typeof TenantStatusEnum>;

export * from './tenancy';
export * from './catalog';
export * from './curriculum';
export * from './resources';
export * from './enrollments';
export * from './progress';
export * from './quizzes';
export * from './instructor';
export * from './assignments';
export * from './analytics';
export * from './notifications';
export * from './csv';
export * from './url';

/**
 * Standard System Health Check Contract
 */
export const HealthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded', 'error']),
  timestamp: z.string().datetime(),
  uptime: z.number().nonnegative(),
  environment: z.string(),
  database: z.object({
    status: z.enum(['connected', 'disconnected']),
    latencyMs: z.number().nullable(),
  }),
  version: z.string(),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

/**
 * Standard Error Envelope
 */
export const ApiErrorDetailSchema = z.object({
  field: z.string().optional(),
  message: z.string(),
  code: z.string().optional(),
});

export const ApiErrorResponseSchema = z.object({
  code: z.string(),
  message: z.string(),
  errors: z.array(ApiErrorDetailSchema).optional(),
});
export type ApiErrorResponse = z.infer<typeof ApiErrorResponseSchema>;

/**
 * Pagination Query Parameters
 */
export const PaginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().max(100).optional(),
  sortBy: z.string().max(50).optional(),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});
export type PaginationQuery = z.infer<typeof PaginationQuerySchema>;
