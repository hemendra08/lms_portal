import {
  type AnyPgColumn,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core';
import { tenantMemberships } from './memberships';
import { organizations } from './organizations';

/**
 * Courses Table with Engine-Level Multi-Tenancy Invariant
 */
export const courses = pgTable(
  'courses',
  {
    id: text('id').notNull(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    title: varchar('title', { length: 255 }).notNull(),
    slug: varchar('slug', { length: 128 }).notNull(),
    description: text('description'),
    thumbnailUrl: text('thumbnail_url'),
    category: varchar('category', { length: 64 }).default('OTHER').notNull(),
    status: varchar('status', { length: 32 }).default('DRAFT').notNull(), // 'DRAFT', 'PUBLISHED', 'ARCHIVED'
    capacity: integer('capacity'), // Maximum allowed active learners, null = unlimited
    prerequisiteCourseId: text('prerequisite_course_id').references((): AnyPgColumn => courses.id, {
      onDelete: 'set null',
    }), // Prerequisite course in same tenant
    instructorMembershipId: text('instructor_membership_id')
      .notNull()
      .references(() => tenantMemberships.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.tenantId, table.id] }),
    idUnique: uniqueIndex('idx_courses_id_unique').on(table.id),
    tenantSlugUnique: uniqueIndex('idx_courses_tenant_slug').on(table.tenantId, table.slug),
    tenantStatusIdx: index('idx_courses_tenant_status').on(table.tenantId, table.status),
    instructorIdx: index('idx_courses_instructor').on(table.tenantId, table.instructorMembershipId),
    prerequisiteIdx: index('idx_courses_prerequisite').on(
      table.tenantId,
      table.prerequisiteCourseId,
    ),
  }),
);

export type Course = typeof courses.$inferSelect;
export type NewCourse = typeof courses.$inferInsert;
