import {
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core';
import { courses } from './courses';
import { organizations } from './organizations';

/**
 * Course Modules (Sections/Chapters) with Engine-Level Multi-Tenancy Invariant
 */
export const courseModules = pgTable(
  'course_modules',
  {
    id: text('id').notNull(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    courseId: text('course_id').notNull(),
    title: varchar('title', { length: 255 }).notNull(),
    description: text('description'),
    sortOrder: integer('sort_order').default(0).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.tenantId, table.id] }),
    idUnique: uniqueIndex('idx_course_modules_id_unique').on(table.id),
    courseTenantFk: foreignKey({
      columns: [table.tenantId, table.courseId],
      foreignColumns: [courses.tenantId, courses.id],
      name: 'fk_course_modules_course_tenant',
    }).onDelete('cascade'),
    courseSortIdx: index('idx_course_modules_sort').on(
      table.tenantId,
      table.courseId,
      table.sortOrder,
    ),
  }),
);

export type CourseModule = typeof courseModules.$inferSelect;
export type NewCourseModule = typeof courseModules.$inferInsert;
