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

export const MEMBERSHIP_POLICIES = ['INVITE_ONLY', 'REQUEST_APPROVAL', 'OPEN_JOIN'] as const;
export type MembershipPolicy = (typeof MEMBERSHIP_POLICIES)[number];

export const MEMBERSHIP_REQUEST_STATUSES = [
  'PENDING',
  'APPROVED',
  'REJECTED',
  'CANCELLED',
] as const;
export type MembershipRequestStatus = (typeof MEMBERSHIP_REQUEST_STATUSES)[number];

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
  description: z.string().max(500).optional(),
  isDiscoverable: z.boolean().optional().default(true),
  membershipPolicy: z.enum(MEMBERSHIP_POLICIES).optional().default('REQUEST_APPROVAL'),
});
export type CreateOrganizationInput = z.input<typeof CreateOrganizationSchema>;

/**
 * Organization Update Contract
 */
export const UpdateOrganizationSchema = z.object({
  name: z.string().min(3, 'Name must be at least 3 characters').max(100).optional(),
  logo: z.string().url('Must be a valid URL').optional().or(z.literal('')).nullable(),
  description: z.string().max(500).optional().or(z.literal('')).nullable(),
  isDiscoverable: z.boolean().optional(),
  membershipPolicy: z.enum(MEMBERSHIP_POLICIES).optional(),
});
export type UpdateOrganizationInput = z.input<typeof UpdateOrganizationSchema>;

/**
 * Organization Response DTO
 */
export const OrganizationResponseSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  logo: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  status: z.enum(['ACTIVE', 'SUSPENDED', 'ARCHIVED']),
  isDiscoverable: z.boolean().default(true),
  membershipPolicy: z.enum(MEMBERSHIP_POLICIES).default('REQUEST_APPROVAL'),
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
  description: z.string().nullable().optional(),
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

/**
 * Organization Discovery Contracts
 */
export const DiscoverOrganizationsQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type DiscoverOrganizationsQuery = z.infer<typeof DiscoverOrganizationsQuerySchema>;

export const DiscoverableOrgItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  logo: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  membershipPolicy: z.enum(MEMBERSHIP_POLICIES),
  createdAt: z.string().datetime(),
  membershipStatus: z.enum(['ACTIVE_MEMBER', 'REQUEST_PENDING', 'NONE']),
  memberRole: z.enum(['OWNER', 'ADMIN', 'INSTRUCTOR', 'STUDENT']).nullable().optional(),
});
export type DiscoverableOrgItem = z.infer<typeof DiscoverableOrgItemSchema>;

export const DiscoverOrganizationsResponseSchema = z.object({
  items: z.array(DiscoverableOrgItemSchema),
  pagination: z.object({
    page: z.number(),
    limit: z.number(),
    total: z.number(),
  }),
});
export type DiscoverOrganizationsResponse = z.infer<typeof DiscoverOrganizationsResponseSchema>;

/**
 * Membership Request Lifecycle Contracts
 */
export const CreateMembershipRequestSchema = z.object({
  message: z.string().trim().max(500, 'Message cannot exceed 500 characters').optional(),
});
export type CreateMembershipRequestInput = z.infer<typeof CreateMembershipRequestSchema>;

export const ApproveMembershipRequestSchema = z.object({
  role: z.enum(['STUDENT', 'INSTRUCTOR', 'ADMIN']).default('STUDENT'),
  reviewNotes: z.string().trim().max(500).optional(),
});
export type ApproveMembershipRequestInput = z.infer<typeof ApproveMembershipRequestSchema>;

export const RejectMembershipRequestSchema = z.object({
  reviewNotes: z.string().trim().max(500).optional(),
});
export type RejectMembershipRequestInput = z.infer<typeof RejectMembershipRequestSchema>;

export const UserMembershipRequestResponseSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  organizationName: z.string(),
  organizationSlug: z.string(),
  organizationLogo: z.string().nullable().optional(),
  organizationDescription: z.string().nullable().optional(),
  status: z.enum(MEMBERSHIP_REQUEST_STATUSES),
  message: z.string().nullable().optional(),
  appliedRole: z.string(),
  reviewedAt: z.string().nullable().optional(),
  reviewNotes: z.string().nullable().optional(),
  createdAt: z.string().datetime(),
});
export type UserMembershipRequestResponse = z.infer<typeof UserMembershipRequestResponseSchema>;

export const ListTenantMembershipRequestsQuerySchema = z.object({
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'ALL']).default('PENDING'),
});
export type ListTenantMembershipRequestsQuery = z.infer<
  typeof ListTenantMembershipRequestsQuerySchema
>;

export const TenantMembershipRequestItemSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  userId: z.string(),
  userName: z.string(),
  userEmail: z.string().email(),
  status: z.enum(MEMBERSHIP_REQUEST_STATUSES),
  message: z.string().nullable().optional(),
  appliedRole: z.string(),
  reviewedByUserId: z.string().nullable().optional(),
  reviewedByName: z.string().nullable().optional(),
  reviewedAt: z.string().nullable().optional(),
  reviewNotes: z.string().nullable().optional(),
  createdAt: z.string().datetime(),
});
export type TenantMembershipRequestItem = z.infer<typeof TenantMembershipRequestItemSchema>;
