import { boolean, index, jsonb, pgTable, text, timestamp, varchar } from 'drizzle-orm/pg-core';

/**
 * Organizations / Tenants Table
 */
export const organizations = pgTable(
  'organizations',
  {
    id: text('id').primaryKey(),
    name: varchar('name', { length: 255 }).notNull(),
    slug: varchar('slug', { length: 64 }).notNull().unique(),
    logo: text('logo'),
    description: text('description'),
    status: varchar('status', { length: 32 }).default('ACTIVE').notNull(), // 'ACTIVE', 'SUSPENDED', 'ARCHIVED'
    isDiscoverable: boolean('is_discoverable').default(true).notNull(),
    membershipPolicy: varchar('membership_policy', { length: 32 })
      .default('REQUEST_APPROVAL')
      .notNull(), // 'INVITE_ONLY', 'REQUEST_APPROVAL', 'OPEN_JOIN'
    metadata: jsonb('metadata').default({}).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    discoverableIdx: index('idx_organizations_discoverable').on(table.isDiscoverable, table.status),
    nameIdx: index('idx_organizations_name').on(table.name),
  }),
);

export type Organization = typeof organizations.$inferSelect;
export type NewOrganization = typeof organizations.$inferInsert;
