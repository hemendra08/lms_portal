import { z } from 'zod';

export const RESERVED_SLUGS = [
  'api',
  'login',
  'register',
  'admin',
  'platform',
  'assets',
  'organizations',
  'docs',
  'health',
  'invite',
] as const;

/**
 * Organization Creation Contract
 */
export const CreateOrganizationSchema = z.object({
  name: z.string().min(3, 'Name must be at least 3 characters').max(100),
  slug: z
    .string()
    .min(3, 'Slug must be at least 3 characters')
    .max(64)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase alphanumeric with hyphens')
    .refine((slug) => !RESERVED_SLUGS.includes(slug as (typeof RESERVED_SLUGS)[number]), {
      message: 'This organization slug is reserved by the system',
    }),
  logo: z.string().url().optional(),
});
export type CreateOrganizationInput = z.infer<typeof CreateOrganizationSchema>;

/**
 * Organization Update Contract
 */
export const UpdateOrganizationSchema = z.object({
  name: z.string().min(3, 'Name must be at least 3 characters').max(100).optional(),
  logo: z.string().url('Must be a valid URL').optional().or(z.literal('')).nullable(),
});
export type UpdateOrganizationInput = z.infer<typeof UpdateOrganizationSchema>;

/**
 * Organization Response DTO
 */
export const OrganizationResponseSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  logo: z.string().nullable().optional(),
  status: z.enum(['ACTIVE', 'SUSPENDED', 'ARCHIVED']),
  createdAt: z.string().datetime(),
});
export type OrganizationResponse = z.infer<typeof OrganizationResponseSchema>;

/**
 * User's Organization Membership DTO (for tenant switcher)
 */
export const UserOrganizationResponseSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  organizationName: z.string(),
  organizationSlug: z.string(),
  logo: z.string().nullable().optional(),
  role: z.enum(['OWNER', 'ADMIN', 'INSTRUCTOR', 'STUDENT']),
  status: z.enum(['ACTIVE', 'SUSPENDED']),
});
export type UserOrganizationResponse = z.infer<typeof UserOrganizationResponseSchema>;

/**
 * Member Roster Item DTO
 */
export const MemberResponseSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  userId: z.string(),
  name: z.string(),
  email: z.string().email(),
  role: z.enum(['OWNER', 'ADMIN', 'INSTRUCTOR', 'STUDENT']),
  status: z.enum(['ACTIVE', 'SUSPENDED']),
  createdAt: z.string().datetime(),
});
export type MemberResponse = z.infer<typeof MemberResponseSchema>;

/**
 * Invite Member Contract
 */
export const InviteMemberSchema = z.object({
  email: z.string().email('Valid email address required'),
  role: z.enum(['ADMIN', 'INSTRUCTOR', 'STUDENT']),
});
export type InviteMemberInput = z.infer<typeof InviteMemberSchema>;

/**
 * Accept Invitation Contract
 */
export const AcceptInvitationSchema = z.object({
  token: z.string().min(1, 'Invitation token required'),
});
export type AcceptInvitationInput = z.infer<typeof AcceptInvitationSchema>;
