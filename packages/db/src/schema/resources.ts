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
import { lessons } from './lessons';
import { organizations } from './organizations';

/**
 * Content Resources & Attachments Table with Engine-Level Multi-Tenancy Invariant
 */
export const contentResources = pgTable(
  'content_resources',
  {
    id: text('id').notNull(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    courseId: text('course_id').notNull(),
    lessonId: text('lesson_id').notNull(),
    title: varchar('title', { length: 255 }).notNull(),
    resourceType: varchar('resource_type', { length: 32 }).notNull(), // 'URL_LINK', 'FILE_ATTACHMENT'
    url: text('url').notNull(),
    storageFilename: text('storage_filename'),
    fileSizeBytes: integer('file_size_bytes'),
    mimeType: varchar('mime_type', { length: 128 }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.tenantId, table.id] }),
    idUnique: uniqueIndex('idx_resources_id_unique').on(table.id),
    lessonTenantFk: foreignKey({
      columns: [table.tenantId, table.lessonId],
      foreignColumns: [lessons.tenantId, lessons.id],
      name: 'fk_resources_lesson_tenant',
    }).onDelete('cascade'),
    courseTenantFk: foreignKey({
      columns: [table.tenantId, table.courseId],
      foreignColumns: [courses.tenantId, courses.id],
      name: 'fk_resources_course_tenant',
    }).onDelete('cascade'),
    lessonIdx: index('idx_resources_lesson').on(table.tenantId, table.lessonId),
    courseIdx: index('idx_resources_course').on(table.tenantId, table.courseId),
  }),
);

export type ContentResource = typeof contentResources.$inferSelect;
export type NewContentResource = typeof contentResources.$inferInsert;
