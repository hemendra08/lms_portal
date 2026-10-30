import { boolean, index, pgTable, text, timestamp, varchar } from 'drizzle-orm/pg-core';
import { users } from './auth';
import { organizations } from './organizations';

/**
 * Notifications Table — Stores in-app notices for users
 */
export const notifications = pgTable(
  'notifications',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tenantId: text('tenant_id').references(() => organizations.id, { onDelete: 'cascade' }),
    type: varchar('type', { length: 64 }).notNull(), // 'ACADEMIC' | 'ANNOUNCEMENT' | 'SYSTEM' | 'MEMBERSHIP'
    title: varchar('title', { length: 255 }).notNull(),
    message: text('message').notNull(),
    linkUrl: text('link_url'),
    resourceType: varchar('resource_type', { length: 64 }), // 'COURSE' | 'QUIZ' | 'ASSIGNMENT' | 'ANNOUNCEMENT' | 'MEMBERSHIP'
    resourceId: text('resource_id'),
    isRead: boolean('is_read').notNull().default(false),
    readAt: timestamp('read_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    emailSent: boolean('email_sent').notNull().default(false),
    emailSentAt: timestamp('email_sent_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    userReadIdx: index('idx_notifications_user_read').on(table.userId, table.isRead),
    userTenantIdx: index('idx_notifications_user_tenant').on(table.userId, table.tenantId),
    createdAtIdx: index('idx_notifications_created_at').on(table.createdAt),
  })
);

export type Notification = typeof notifications.$inferSelect;
export type NewNotification = typeof notifications.$inferInsert;
