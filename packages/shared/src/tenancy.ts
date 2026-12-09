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

export const ORGANIZATION_TYPES = [
  'SCHOOL',
  'COLLEGE',
  'UNIVERSITY',
  'COACHING_INSTITUTE',
  'CORPORATE',
  'ONLINE_ACADEMY',
  'TRAINING_INSTITUTE',
  'OTHER',
] as const;
export type OrganizationType = (typeof ORGANIZATION_TYPES)[number];

export const ORGANIZATION_VISIBILITIES = ['PUBLIC', 'UNLISTED', 'PRIVATE'] as const;
export type OrganizationVisibility = (typeof ORGANIZATION_VISIBILITIES)[number];

/**
 * Organization Configurable Features Schema
 */
export const OrganizationFeaturesSchema = z.object({
  quizzes: z.boolean().default(true),
  assignments: z.boolean().default(true),
  resources: z.boolean().default(true),
  selfEnrollment: z.boolean().default(true),
  progressTracking: z.boolean().default(true),
});
export type OrganizationFeatures = z.infer<typeof OrganizationFeaturesSchema>;

export interface OrganizationTypeConfig {
  type: OrganizationType;
  label: string;
  description: string;
  studentLabel: string;
  instructorLabel: string;
  courseLabel: string;
  defaultFeatures: OrganizationFeatures;
}

export const ORGANIZATION_TYPE_CONFIGS: Record<OrganizationType, OrganizationTypeConfig> = {
  SCHOOL: {
    type: 'SCHOOL',
    label: 'School (K-12)',
    description: 'Primary, secondary, and high school educational institutions.',
    studentLabel: 'Student',
    instructorLabel: 'Teacher',
    courseLabel: 'Class',
    defaultFeatures: {
      quizzes: true,
      assignments: true,
      resources: true,
      selfEnrollment: false,
      progressTracking: true,
    },
  },
  COLLEGE: {
    type: 'COLLEGE',
    label: 'College',
    description: 'Undergraduate colleges and higher education institutions.',
    studentLabel: 'Student',
    instructorLabel: 'Professor',
    courseLabel: 'Course',
    defaultFeatures: {
      quizzes: true,
      assignments: true,
      resources: true,
      selfEnrollment: true,
      progressTracking: true,
    },
  },
  UNIVERSITY: {
    type: 'UNIVERSITY',
    label: 'University',
    description: 'Multi-department universities and academic faculties.',
    studentLabel: 'Student',
    instructorLabel: 'Faculty / Professor',
    courseLabel: 'Course',
    defaultFeatures: {
      quizzes: true,
      assignments: true,
      resources: true,
      selfEnrollment: true,
      progressTracking: true,
    },
  },
  COACHING_INSTITUTE: {
    type: 'COACHING_INSTITUTE',
    label: 'Coaching Institute',
    description: 'Test preparation, tutoring, and competitive exam centers.',
    studentLabel: 'Student',
    instructorLabel: 'Tutor / Mentor',
    courseLabel: 'Batch',
    defaultFeatures: {
      quizzes: true,
      assignments: false,
      resources: true,
      selfEnrollment: true,
      progressTracking: true,
    },
  },
  CORPORATE: {
    type: 'CORPORATE',
    label: 'Corporate Training',
    description: 'Enterprise onboarding, internal upskilling, and professional development.',
    studentLabel: 'Employee / Learner',
    instructorLabel: 'Trainer / Lead',
    courseLabel: 'Training Program',
    defaultFeatures: {
      quizzes: true,
      assignments: true,
      resources: true,
      selfEnrollment: false,
      progressTracking: true,
    },
  },
  ONLINE_ACADEMY: {
    type: 'ONLINE_ACADEMY',
    label: 'Online Academy',
    description: 'E-learning portals, bootcamps, and digital course creators.',
    studentLabel: 'Learner',
    instructorLabel: 'Instructor',
    courseLabel: 'Course',
    defaultFeatures: {
      quizzes: true,
      assignments: true,
      resources: true,
      selfEnrollment: true,
      progressTracking: true,
    },
  },
  TRAINING_INSTITUTE: {
    type: 'TRAINING_INSTITUTE',
    label: 'Vocational & Training Institute',
    description: 'Technical institutes, trade schools, and hands-on skill centers.',
    studentLabel: 'Trainee',
    instructorLabel: 'Instructor',
    courseLabel: 'Program',
    defaultFeatures: {
      quizzes: true,
      assignments: true,
      resources: true,
      selfEnrollment: true,
      progressTracking: true,
    },
  },
  OTHER: {
    type: 'OTHER',
    label: 'Other Organization',
    description: 'Custom learning communities, non-profits, or specialized programs.',
    studentLabel: 'Member / Learner',
    instructorLabel: 'Instructor',
    courseLabel: 'Course',
    defaultFeatures: {
      quizzes: true,
      assignments: true,
      resources: true,
      selfEnrollment: true,
      progressTracking: true,
    },
  },
};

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
  organizationType: z.enum(ORGANIZATION_TYPES).optional().default('ONLINE_ACADEMY'),
  logo: z.string().url('Must be a valid URL').optional().or(z.literal('')).nullable(),
  description: z.string().max(500).optional().or(z.literal('')).nullable(),
  visibility: z.enum(ORGANIZATION_VISIBILITIES).optional(),
  isDiscoverable: z.boolean().optional(),
  membershipPolicy: z.enum(MEMBERSHIP_POLICIES).optional().default('REQUEST_APPROVAL'),
  defaultLanguage: z.string().max(16).optional().default('en'),
  timezone: z.string().max(64).optional().default('UTC'),
  dateFormat: z.string().max(32).optional().default('YYYY-MM-DD'),
  primaryColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Must be a valid 6-digit hex color (e.g. #2563eb)')
    .optional()
    .or(z.literal(''))
    .nullable(),
});
export type CreateOrganizationInput = z.input<typeof CreateOrganizationSchema>;

/**
 * Organization Update Contract
 */
export const UpdateOrganizationSchema = z.object({
  name: z.string().min(3, 'Name must be at least 3 characters').max(100).optional(),
  organizationType: z.enum(ORGANIZATION_TYPES).optional(),
  logo: z.string().url('Must be a valid URL').optional().or(z.literal('')).nullable(),
  description: z.string().max(500).optional().or(z.literal('')).nullable(),
  visibility: z.enum(ORGANIZATION_VISIBILITIES).optional(),
  isDiscoverable: z.boolean().optional(),
  membershipPolicy: z.enum(MEMBERSHIP_POLICIES).optional(),
  defaultLanguage: z.string().max(16).optional(),
  timezone: z.string().max(64).optional(),
  dateFormat: z.string().max(32).optional(),
  primaryColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Must be a valid 6-digit hex color')
    .optional()
    .or(z.literal(''))
    .nullable(),
  features: OrganizationFeaturesSchema.partial().optional(),
});
export type UpdateOrganizationInput = z.input<typeof UpdateOrganizationSchema>;

/**
 * Organization Response DTO
 */
export const OrganizationResponseSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  organizationType: z.enum(ORGANIZATION_TYPES).default('ONLINE_ACADEMY'),
  logo: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  status: z.enum(['ACTIVE', 'SUSPENDED', 'ARCHIVED']),
  visibility: z.enum(ORGANIZATION_VISIBILITIES).default('PUBLIC'),
  isDiscoverable: z.boolean().default(true),
  membershipPolicy: z.enum(MEMBERSHIP_POLICIES).default('REQUEST_APPROVAL'),
  defaultLanguage: z.string().default('en'),
  timezone: z.string().default('UTC'),
  dateFormat: z.string().default('YYYY-MM-DD'),
  primaryColor: z.string().nullable().optional(),
  features: OrganizationFeaturesSchema.default({
    quizzes: true,
    assignments: true,
    resources: true,
    selfEnrollment: true,
    progressTracking: true,
  }),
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
  organizationType: z.enum(ORGANIZATION_TYPES).default('ONLINE_ACADEMY').optional(),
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
 * Update Member Role Contract
 */
export const UpdateMemberRoleSchema = z.object({
  role: z.enum(['ADMIN', 'INSTRUCTOR', 'STUDENT']),
});
export type UpdateMemberRoleInput = z.infer<typeof UpdateMemberRoleSchema>;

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
  type: z.enum(ORGANIZATION_TYPES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type DiscoverOrganizationsQuery = z.infer<typeof DiscoverOrganizationsQuerySchema>;

export const DiscoverableOrgItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  organizationType: z.enum(ORGANIZATION_TYPES).default('ONLINE_ACADEMY'),
  logo: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  visibility: z.enum(ORGANIZATION_VISIBILITIES).default('PUBLIC'),
  membershipPolicy: z.enum(MEMBERSHIP_POLICIES),
  defaultLanguage: z.string().default('en'),
  timezone: z.string().default('UTC'),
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

/**
 * Bulk Member CSV Import Contracts
 */
export const BulkMemberImportRowSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
  email: z.string().trim().email('Valid email is required'),
  role: z.enum(['STUDENT', 'INSTRUCTOR', 'ADMIN']).default('STUDENT'),
});
export type BulkMemberImportRow = z.infer<typeof BulkMemberImportRowSchema>;

export const BulkMemberImportRequestSchema = z.object({
  rows: z.array(BulkMemberImportRowSchema).min(1, 'At least one row is required').max(500),
  sendWelcomeEmail: z.boolean().default(true),
});
export type BulkMemberImportRequest = z.infer<typeof BulkMemberImportRequestSchema>;

export const BulkMemberImportResultSchema = z.object({
  totalRows: z.number(),
  createdUsersCount: z.number(),
  addedMembershipsCount: z.number(),
  skippedExistingCount: z.number(),
  failedRows: z.array(
    z.object({
      rowNumber: z.number(),
      email: z.string(),
      reason: z.string(),
    }),
  ),
});
export type BulkMemberImportResult = z.infer<typeof BulkMemberImportResultSchema>;
