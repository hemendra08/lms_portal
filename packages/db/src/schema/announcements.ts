import { foreignKey, index, pgTable, text, timestamp, varchar } from 'drizzle-orm/pg-core';
import { courses } from './courses';
import { tenantMemberships } from './memberships';
import { organizations } from './organizations';

/**
 * Announcements Table — Multi-tenant organization and course broadcast announcements
 */
export const announcements = pgTable(
  'announcements',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    courseId: text('course_id'),
    authorMembershipId: text('author_membership_id')
      .notNull()
      .references(() => tenantMemberships.id, { onDelete: 'cascade' }),
    title: varchar('title', { length: 255 }).notNull(),
    content: text('content').notNull(),
    targetAudience: varchar('target_audience', { length: 32 })
      .notNull()
      .default('ALL_MEMBERS'), // 'ALL_MEMBERS' | 'STUDENTS_ONLY' | 'INSTRUCTORS_ONLY' | 'ENROLLED_STUDENTS'
    status: varchar('status', { length: 32 })
      .notNull()
      .default('PUBLISHED'), // 'DRAFT' | 'PUBLISHED' | 'SCHEDULED' | 'ARCHIVED'
    publishedAt: timestamp('published_at', { withTimezone: true }),
    scheduledFor: timestamp('scheduled_for', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    courseFk: foreignKey({
      columns: [table.tenantId, table.courseId],
      foreignColumns: [courses.tenantId, courses.id],
    }).onDelete('cascade'),
    tenantStatusIdx: index('idx_announcements_tenant_status').on(table.tenantId, table.status),
    tenantCourseIdx: index('idx_announcements_tenant_course').on(table.tenantId, table.courseId),
    publishedAtIdx: index('idx_announcements_published_at').on(table.publishedAt),
  })
);

export type Announcement = typeof announcements.$inferSelect;
export type NewAnnouncement = typeof announcements.$inferInsert;
