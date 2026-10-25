import {
  boolean,
  foreignKey,
  index,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { courseEnrollments } from './enrollments';
import { lessons } from './lessons';
import { organizations } from './organizations';

/**
 * Lesson Progress Table with Engine-Level Multi-Tenancy Invariant
 */
export const lessonProgress = pgTable(
  'lesson_progress',
  {
    id: text('id').notNull(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    enrollmentId: text('enrollment_id').notNull(),
    lessonId: text('lesson_id').notNull(),
    completed: boolean('completed').default(true).notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.tenantId, table.id] }),
    idUnique: uniqueIndex('idx_lesson_progress_id_unique').on(table.id),
    enrollmentTenantFk: foreignKey({
      columns: [table.tenantId, table.enrollmentId],
      foreignColumns: [courseEnrollments.tenantId, courseEnrollments.id],
      name: 'fk_lesson_progress_enrollment_tenant',
    }).onDelete('cascade'),
    lessonTenantFk: foreignKey({
      columns: [table.tenantId, table.lessonId],
      foreignColumns: [lessons.tenantId, lessons.id],
      name: 'fk_lesson_progress_lesson_tenant',
    }).onDelete('cascade'),
    uniqueEnrollmentLesson: uniqueIndex('idx_lesson_progress_unique').on(
      table.tenantId,
      table.enrollmentId,
      table.lessonId,
    ),
    enrollmentIdx: index('idx_lesson_progress_enrollment').on(
      table.tenantId,
      table.enrollmentId,
    ),
    lessonIdx: index('idx_lesson_progress_lesson').on(table.tenantId, table.lessonId),
  }),
);

export type LessonProgress = typeof lessonProgress.$inferSelect;
export type NewLessonProgress = typeof lessonProgress.$inferInsert;

/**
 * Learning Activity History Table with Engine-Level Multi-Tenancy Invariant
 * Records immutable learning actions (COMPLETED, UNCOMPLETED, ACCESSED)
 */
export const learningHistory = pgTable(
  'learning_history',
  {
    id: text('id').notNull(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    enrollmentId: text('enrollment_id').notNull(),
    lessonId: text('lesson_id').notNull(),
    action: text('action').notNull(), // 'COMPLETED', 'UNCOMPLETED', 'ACCESSED'
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.tenantId, table.id] }),
    idUnique: uniqueIndex('idx_learning_history_id_unique').on(table.id),
    enrollmentTenantFk: foreignKey({
      columns: [table.tenantId, table.enrollmentId],
      foreignColumns: [courseEnrollments.tenantId, courseEnrollments.id],
      name: 'fk_learning_history_enrollment_tenant',
    }).onDelete('cascade'),
    lessonTenantFk: foreignKey({
      columns: [table.tenantId, table.lessonId],
      foreignColumns: [lessons.tenantId, lessons.id],
      name: 'fk_learning_history_lesson_tenant',
    }).onDelete('cascade'),
    enrollmentIdx: index('idx_learning_history_enrollment').on(
      table.tenantId,
      table.enrollmentId,
    ),
    createdIdx: index('idx_learning_history_created').on(
      table.tenantId,
      table.createdAt,
    ),
  }),
);

export type LearningHistoryEntry = typeof learningHistory.$inferSelect;
export type NewLearningHistoryEntry = typeof learningHistory.$inferInsert;
