import { boolean, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { users } from './auth';

/**
 * User Notification Preferences Table
 */
export const userNotificationPreferences = pgTable(
  'user_notification_preferences',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    emailAlerts: boolean('email_alerts').notNull().default(true),
    announcements: boolean('announcements').notNull().default(true),
    assignmentUpdates: boolean('assignment_updates').notNull().default(true),
    quizResults: boolean('quiz_results').notNull().default(true),
    courseEnrollments: boolean('course_enrollments').notNull().default(true),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    userPrefIdx: uniqueIndex('idx_user_notification_pref').on(table.userId),
  })
);

export type UserNotificationPreference = typeof userNotificationPreferences.$inferSelect;
export type NewUserNotificationPreference = typeof userNotificationPreferences.$inferInsert;
