import { index, pgTable, text, timestamp, varchar } from 'drizzle-orm/pg-core';
import { users } from './auth';
import { organizations } from './organizations';

/**
 * Tenant Invitations Table
 */
export const tenantInvitations = pgTable(
  'tenant_invitations',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    email: varchar('email', { length: 255 }).notNull(),
    role: varchar('role', { length: 32 }).default('STUDENT').notNull(),
    status: varchar('status', { length: 32 }).default('PENDING').notNull(), // 'PENDING', 'ACCEPTED', 'EXPIRED', 'REVOKED'
    tokenHash: varchar('token_hash', { length: 64 }).notNull().unique(), // SHA-256 of raw invitation token
    invitedByUserId: text('invited_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    orgEmailIdx: index('idx_invitations_org_email').on(table.organizationId, table.email),
  }),
);

export type TenantInvitation = typeof tenantInvitations.$inferSelect;
export type NewTenantInvitation = typeof tenantInvitations.$inferInsert;
