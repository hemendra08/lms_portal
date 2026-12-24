import { index, jsonb, pgTable, text, timestamp, varchar } from 'drizzle-orm/pg-core';
import { users } from './auth';
import { organizations } from './organizations';

/**
 * System and Tenant Audit Events Table
 */
export const auditEvents = pgTable(
  'audit_events',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id').references(() => organizations.id, { onDelete: 'set null' }),
    actorUserId: text('actor_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    action: varchar('action', { length: 64 }).notNull(), // 'ORG_CREATED', 'MEMBER_INVITED', 'ROLE_CHANGED'
    entityType: varchar('entity_type', { length: 64 }).notNull(), // 'ORGANIZATION', 'MEMBER', 'INVITATION'
    entityId: varchar('entity_id', { length: 64 }).notNull(),
    metadata: jsonb('metadata').default({}).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    tenantTimeIdx: index('idx_audit_tenant_time').on(table.tenantId, table.createdAt),
  }),
);

export type AuditEvent = typeof auditEvents.$inferSelect;
export type NewAuditEvent = typeof auditEvents.$inferInsert;
