import { index, pgTable, text, timestamp, uniqueIndex, varchar } from 'drizzle-orm/pg-core';
import { users } from './auth';
import { organizations } from './organizations';

/**
 * Tenant Memberships Table
 */
export const tenantMemberships = pgTable(
  'tenant_memberships',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: varchar('role', { length: 32 }).default('STUDENT').notNull(), // 'OWNER', 'ADMIN', 'INSTRUCTOR', 'STUDENT'
    status: varchar('status', { length: 32 }).default('ACTIVE').notNull(), // 'ACTIVE', 'SUSPENDED'
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    orgUserUnique: uniqueIndex('idx_memberships_org_user').on(table.organizationId, table.userId),
    orgRoleIdx: index('idx_memberships_org_role').on(table.organizationId, table.role),
    userOrgIdx: index('idx_memberships_user_org').on(table.userId, table.organizationId),
  }),
);

export type TenantMembership = typeof tenantMemberships.$inferSelect;
export type NewTenantMembership = typeof tenantMemberships.$inferInsert;
