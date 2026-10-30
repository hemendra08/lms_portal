import { z } from 'zod';

/**
 * Notification Types and Constants
 */
export const NOTIFICATION_TYPES = [
  'ACADEMIC',
  'ANNOUNCEMENT',
  'SYSTEM',
  'MEMBERSHIP',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const NOTIFICATION_RESOURCE_TYPES = [
  'COURSE',
  'QUIZ',
  'ASSIGNMENT',
  'ANNOUNCEMENT',
  'MEMBERSHIP',
] as const;
export type NotificationResourceType = (typeof NOTIFICATION_RESOURCE_TYPES)[number];

/**
 * In-App Notification DTO
 */
export const NotificationResponseSchema = z.object({
  id: z.string(),
  userId: z.string(),
  tenantId: z.string().nullable().optional(),
  tenantName: z.string().nullable().optional(),
  tenantSlug: z.string().nullable().optional(),
  type: z.enum(NOTIFICATION_TYPES),
  title: z.string(),
  message: z.string(),
  linkUrl: z.string().nullable().optional(),
  resourceType: z.enum(NOTIFICATION_RESOURCE_TYPES).nullable().optional(),
  resourceId: z.string().nullable().optional(),
  isRead: z.boolean(),
  readAt: z.string().or(z.date()).nullable().optional(),
  expiresAt: z.string().or(z.date()).nullable().optional(),
  createdAt: z.string().or(z.date()),
});
export type NotificationResponse = z.infer<typeof NotificationResponseSchema>;

/**
 * Query notifications list filter
 */
export const NotificationsListQuerySchema = z.object({
  status: z.enum(['ALL', 'UNREAD', 'READ']).optional().default('ALL'),
  type: z.enum([...NOTIFICATION_TYPES, 'ALL']).optional().default('ALL'),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type NotificationsListQuery = z.infer<typeof NotificationsListQuerySchema>;

export const NotificationsListResponseSchema = z.object({
  items: z.array(NotificationResponseSchema),
  pagination: z.object({
    page: z.number(),
    limit: z.number(),
    total: z.number(),
  }),
  unreadCount: z.number(),
});
export type NotificationsListResponse = z.infer<typeof NotificationsListResponseSchema>;

export const UnreadCountResponseSchema = z.object({
  count: z.number(),
});
export type UnreadCountResponse = z.infer<typeof UnreadCountResponseSchema>;

/**
 * Announcement Audiences & Statuses
 */
export const ANNOUNCEMENT_TARGET_AUDIENCES = [
  'ALL_MEMBERS',
  'STUDENTS_ONLY',
  'INSTRUCTORS_ONLY',
  'ENROLLED_STUDENTS',
] as const;
export type AnnouncementTargetAudience = (typeof ANNOUNCEMENT_TARGET_AUDIENCES)[number];

export const ANNOUNCEMENT_STATUSES = [
  'DRAFT',
  'PUBLISHED',
  'SCHEDULED',
  'ARCHIVED',
] as const;
export type AnnouncementStatus = (typeof ANNOUNCEMENT_STATUSES)[number];

/**
 * Create Announcement Contract
 */
export const CreateAnnouncementSchema = z.object({
  title: z.string().min(3, 'Title must be at least 3 characters').max(255),
  content: z.string().min(5, 'Content must be at least 5 characters'),
  courseId: z.string().nullable().optional(),
  targetAudience: z.enum(ANNOUNCEMENT_TARGET_AUDIENCES).default('ALL_MEMBERS'),
  status: z.enum(ANNOUNCEMENT_STATUSES).default('PUBLISHED'),
  scheduledFor: z.string().datetime().nullable().optional(),
});
export type CreateAnnouncementInput = z.infer<typeof CreateAnnouncementSchema>;

/**
 * Update Announcement Contract
 */
export const UpdateAnnouncementSchema = CreateAnnouncementSchema.partial();
export type UpdateAnnouncementInput = z.infer<typeof UpdateAnnouncementSchema>;

/**
 * Announcement Response DTO
 */
export const AnnouncementResponseSchema = z.object({
  id: z.string(),
  tenantId: z.string(),
  courseId: z.string().nullable().optional(),
  courseTitle: z.string().nullable().optional(),
  authorMembershipId: z.string(),
  authorName: z.string().nullable().optional(),
  authorRole: z.string().nullable().optional(),
  title: z.string(),
  content: z.string(),
  targetAudience: z.enum(ANNOUNCEMENT_TARGET_AUDIENCES),
  status: z.enum(ANNOUNCEMENT_STATUSES),
  publishedAt: z.string().or(z.date()).nullable().optional(),
  scheduledFor: z.string().or(z.date()).nullable().optional(),
  createdAt: z.string().or(z.date()),
  updatedAt: z.string().or(z.date()),
});
export type AnnouncementResponse = z.infer<typeof AnnouncementResponseSchema>;

export const AnnouncementsListQuerySchema = z.object({
  courseId: z.string().optional(),
  status: z.enum([...ANNOUNCEMENT_STATUSES, 'ALL']).optional().default('PUBLISHED'),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type AnnouncementsListQuery = z.infer<typeof AnnouncementsListQuerySchema>;

export const AnnouncementsListResponseSchema = z.object({
  items: z.array(AnnouncementResponseSchema),
  pagination: z.object({
    page: z.number(),
    limit: z.number(),
    total: z.number(),
  }),
});
export type AnnouncementsListResponse = z.infer<typeof AnnouncementsListResponseSchema>;

/**
 * User Notification Preferences Contracts
 */
export const NotificationPreferencesSchema = z.object({
  emailAlerts: z.boolean().default(true),
  announcements: z.boolean().default(true),
  assignmentUpdates: z.boolean().default(true),
  quizResults: z.boolean().default(true),
  courseEnrollments: z.boolean().default(true),
});
export type NotificationPreferences = z.infer<typeof NotificationPreferencesSchema>;

export const UpdateNotificationPreferencesSchema = NotificationPreferencesSchema.partial();
export type UpdateNotificationPreferencesInput = z.infer<typeof UpdateNotificationPreferencesSchema>;

export const NotificationPreferencesResponseSchema = NotificationPreferencesSchema.extend({
  userId: z.string(),
  updatedAt: z.string().or(z.date()),
});
export type NotificationPreferencesResponse = z.infer<typeof NotificationPreferencesResponseSchema>;
