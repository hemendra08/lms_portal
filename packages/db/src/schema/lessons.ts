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
import { courseModules } from './modules';
import { organizations } from './organizations';

/**
 * Lessons Table with Engine-Level Multi-Tenancy Invariant
 */
export const lessons = pgTable(
  'lessons',
  {
    id: text('id').notNull(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    courseId: text('course_id').notNull(),
    moduleId: text('module_id').notNull(),
    title: varchar('title', { length: 255 }).notNull(),
    contentType: varchar('content_type', { length: 32 }).default('MARKDOWN').notNull(), // 'MARKDOWN', 'VIDEO_EMBED', 'PDF_DOCUMENT'
    body: text('body').default('').notNull(),
    videoUrl: text('video_url'),
    documentUrl: text('document_url'),
    estimatedDurationMinutes: integer('estimated_duration_minutes'),
    sortOrder: integer('sort_order').default(0).notNull(),
    status: varchar('status', { length: 32 }).default('DRAFT').notNull(), // 'DRAFT', 'PUBLISHED'
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.tenantId, table.id] }),
    idUnique: uniqueIndex('idx_lessons_id_unique').on(table.id),
    moduleTenantFk: foreignKey({
      columns: [table.tenantId, table.moduleId],
      foreignColumns: [courseModules.tenantId, courseModules.id],
      name: 'fk_lessons_module_tenant',
    }).onDelete('cascade'),
    courseTenantFk: foreignKey({
      columns: [table.tenantId, table.courseId],
      foreignColumns: [courses.tenantId, courses.id],
      name: 'fk_lessons_course_tenant',
    }).onDelete('cascade'),
    moduleSortIdx: index('idx_lessons_module_sort').on(
      table.tenantId,
      table.moduleId,
      table.sortOrder,
    ),
    courseIdx: index('idx_lessons_course').on(table.tenantId, table.courseId),
  }),
);

export type Lesson = typeof lessons.$inferSelect;
export type NewLesson = typeof lessons.$inferInsert;
