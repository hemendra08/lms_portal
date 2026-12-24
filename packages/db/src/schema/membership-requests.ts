import { sql } from 'drizzle-orm';
import { index, pgTable, text, timestamp, uniqueIndex, varchar } from 'drizzle-orm/pg-core';
import { users } from './auth';
import { organizations } from './organizations';

/**
 * Tenant Membership Requests Table
 */
export const tenantMembershipRequests = pgTable(
  'tenant_membership_requests',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: varchar('status', { length: 32 }).default('PENDING').notNull(), // 'PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'
    message: text('message'),
    appliedRole: varchar('applied_role', { length: 32 }).default('STUDENT').notNull(),
    reviewedByUserId: text('reviewed_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    reviewNotes: text('review_notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    orgUserPendingUnique: uniqueIndex('idx_pending_requests_org_user')
      .on(table.organizationId, table.userId)
      .where(sql`status = 'PENDING'`),
    orgStatusIdx: index('idx_membership_requests_org_status').on(
      table.organizationId,
      table.status,
    ),
    userStatusIdx: index('idx_membership_requests_user_status').on(table.userId, table.status),
  }),
);

export type TenantMembershipRequest = typeof tenantMembershipRequests.$inferSelect;
export type NewTenantMembershipRequest = typeof tenantMembershipRequests.$inferInsert;
