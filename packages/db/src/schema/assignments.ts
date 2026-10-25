import {
  boolean,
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
import { courseEnrollments } from './enrollments';
import { tenantMemberships } from './memberships';
import { organizations } from './organizations';

/**
 * Assignments Table with Engine-Level Multi-Tenancy Invariant
 */
export const assignments = pgTable(
  'assignments',
  {
    id: text('id').notNull(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    courseId: text('course_id').notNull(),
    moduleId: text('module_id'),
    title: varchar('title', { length: 255 }).notNull(),
    slug: varchar('slug', { length: 255 }).notNull(),
    instructions: text('instructions').notNull(),
    maxPoints: integer('max_points').default(100).notNull(),
    passingPoints: integer('passing_points').default(70).notNull(),
    dueDate: timestamp('due_date', { withTimezone: true }),
    allowedAttempts: integer('allowed_attempts').default(1).notNull(),
    allowFileUploads: boolean('allow_file_uploads').default(true).notNull(),
    allowTextSubmissions: boolean('allow_text_submissions').default(true).notNull(),
    maxFileSizeMb: integer('max_file_size_mb').default(15).notNull(),
    allowedFileTypes: text('allowed_file_types').array(),
    status: varchar('status', { length: 32 }).default('DRAFT').notNull(), // 'DRAFT', 'PUBLISHED', 'ARCHIVED'
    authorMembershipId: text('author_membership_id').references(
      () => tenantMemberships.id,
      { onDelete: 'set null' },
    ),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.tenantId, table.id] }),
    idUnique: uniqueIndex('idx_assignments_id_unique').on(table.id),
    slugTenantUnique: uniqueIndex('idx_assignments_tenant_slug').on(table.tenantId, table.slug),
    courseTenantFk: foreignKey({
      columns: [table.tenantId, table.courseId],
      foreignColumns: [courses.tenantId, courses.id],
      name: 'fk_assignments_course_tenant',
    }).onDelete('cascade'),
    courseIdx: index('idx_assignments_course').on(table.tenantId, table.courseId),
  }),
);

export type Assignment = typeof assignments.$inferSelect;
export type NewAssignment = typeof assignments.$inferInsert;

/**
 * Assignment Submissions Table with Engine-Level Multi-Tenancy Invariant
 */
export const assignmentSubmissions = pgTable(
  'assignment_submissions',
  {
    id: text('id').notNull(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    assignmentId: text('assignment_id').notNull(),
    enrollmentId: text('enrollment_id').notNull(),
    learnerMembershipId: text('learner_membership_id')
      .notNull()
      .references(() => tenantMemberships.id, { onDelete: 'cascade' }),
    attemptNumber: integer('attempt_number').default(1).notNull(),
    submissionText: text('submission_text'),
    attachmentUrl: text('attachment_url'),
    attachmentFilename: varchar('attachment_filename', { length: 255 }),
    attachmentMimeType: varchar('attachment_mime_type', { length: 128 }),
    attachmentSizeBytes: integer('attachment_size_bytes'),
    status: varchar('status', { length: 32 }).default('SUBMITTED').notNull(), // 'DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'GRADED', 'RESUBMISSION_REQUESTED'
    gradePoints: integer('grade_points'),
    gradePercentage: integer('grade_percentage'),
    passed: boolean('passed'),
    feedback: text('feedback'),
    gradedByMembershipId: text('graded_by_membership_id').references(
      () => tenantMemberships.id,
      { onDelete: 'set null' },
    ),
    gradedAt: timestamp('graded_at', { withTimezone: true }),
    submittedAt: timestamp('submitted_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.tenantId, table.id] }),
    idUnique: uniqueIndex('idx_assignment_submissions_id_unique').on(table.id),
    assignmentTenantFk: foreignKey({
      columns: [table.tenantId, table.assignmentId],
      foreignColumns: [assignments.tenantId, assignments.id],
      name: 'fk_submissions_assignment_tenant',
    }).onDelete('cascade'),
    enrollmentTenantFk: foreignKey({
      columns: [table.tenantId, table.enrollmentId],
      foreignColumns: [courseEnrollments.tenantId, courseEnrollments.id],
      name: 'fk_submissions_enrollment_tenant',
    }).onDelete('cascade'),
    uniqueAttempt: uniqueIndex('idx_submissions_unique_attempt').on(
      table.tenantId,
      table.assignmentId,
      table.enrollmentId,
      table.attemptNumber,
    ),
    assignmentIdx: index('idx_submissions_assignment').on(table.tenantId, table.assignmentId),
    enrollmentIdx: index('idx_submissions_enrollment').on(table.tenantId, table.enrollmentId),
  }),
);

export type AssignmentSubmission = typeof assignmentSubmissions.$inferSelect;
export type NewAssignmentSubmission = typeof assignmentSubmissions.$inferInsert;
