import {
  foreignKey,
  index,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core';
import { courses } from './courses';
import { lessons } from './lessons';
import { tenantMemberships } from './memberships';
import { organizations } from './organizations';

/**
 * Course Enrollments Table with Engine-Level Multi-Tenancy Invariant
 */
export const courseEnrollments = pgTable(
  'course_enrollments',
  {
    id: text('id').notNull(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    courseId: text('course_id').notNull(),
    learnerMembershipId: text('learner_membership_id')
      .notNull()
      .references(() => tenantMemberships.id, { onDelete: 'cascade' }),
    status: varchar('status', { length: 32 }).default('ACTIVE').notNull(), // 'ACTIVE', 'COMPLETED', 'DROPPED'
    enrollmentType: varchar('enrollment_type', { length: 32 }).default('SELF').notNull(), // 'SELF', 'ASSIGNED'
    assignedByMembershipId: text('assigned_by_membership_id').references(
      () => tenantMemberships.id,
      { onDelete: 'set null' },
    ),
    enrolledAt: timestamp('enrolled_at', { withTimezone: true }).defaultNow().notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    droppedAt: timestamp('dropped_at', { withTimezone: true }),
    droppedReason: text('dropped_reason'),
    lastAccessedLessonId: text('last_accessed_lesson_id'),
    lastAccessedAt: timestamp('last_accessed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.tenantId, table.id] }),
    idUnique: uniqueIndex('idx_course_enrollments_id_unique').on(table.id),
    courseTenantFk: foreignKey({
      columns: [table.tenantId, table.courseId],
      foreignColumns: [courses.tenantId, courses.id],
      name: 'fk_course_enrollments_course_tenant',
    }).onDelete('cascade'),
    lastAccessedLessonTenantFk: foreignKey({
      columns: [table.tenantId, table.lastAccessedLessonId],
      foreignColumns: [lessons.tenantId, lessons.id],
      name: 'fk_course_enrollments_last_accessed_lesson',
    }).onDelete('set null'),
    uniqueLearnerCourse: uniqueIndex('idx_course_enrollments_unique').on(
      table.tenantId,
      table.courseId,
      table.learnerMembershipId,
    ),
    courseIdx: index('idx_course_enrollments_course').on(table.tenantId, table.courseId),
    learnerIdx: index('idx_course_enrollments_learner').on(
      table.tenantId,
      table.learnerMembershipId,
    ),
    statusIdx: index('idx_course_enrollments_status').on(table.tenantId, table.status),
  }),
);

export type CourseEnrollment = typeof courseEnrollments.$inferSelect;
export type NewCourseEnrollment = typeof courseEnrollments.$inferInsert;

/**
 * Course Enrollment History Table
 * Tracks enrollment status transitions (ACTIVE -> DROPPED -> ACTIVE -> COMPLETED, etc.)
 */
export const enrollmentHistory = pgTable(
  'enrollment_history',
  {
    id: text('id').notNull(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    enrollmentId: text('enrollment_id').notNull(),
    fromStatus: varchar('from_status', { length: 32 }),
    toStatus: varchar('to_status', { length: 32 }).notNull(),
    reason: text('reason'),
    actorMembershipId: text('actor_membership_id')
      .notNull()
      .references(() => tenantMemberships.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.tenantId, table.id] }),
    idUnique: uniqueIndex('idx_enrollment_history_id_unique').on(table.id),
    enrollmentTenantFk: foreignKey({
      columns: [table.tenantId, table.enrollmentId],
      foreignColumns: [courseEnrollments.tenantId, courseEnrollments.id],
      name: 'fk_enrollment_history_enrollment_tenant',
    }).onDelete('cascade'),
    enrollmentIdx: index('idx_enrollment_history_enrollment').on(
      table.tenantId,
      table.enrollmentId,
    ),
    createdIdx: index('idx_enrollment_history_created').on(table.tenantId, table.createdAt),
  }),
);

export type EnrollmentHistoryEntry = typeof enrollmentHistory.$inferSelect;
export type NewEnrollmentHistoryEntry = typeof enrollmentHistory.$inferInsert;
