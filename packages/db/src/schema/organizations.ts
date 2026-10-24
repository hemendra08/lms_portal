import { jsonb, pgTable, text, timestamp, varchar } from 'drizzle-orm/pg-core';

/**
 * Organizations / Tenants Table
 */
export const organizations = pgTable('organizations', {
  id: text('id').primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  slug: varchar('slug', { length: 64 }).notNull().unique(),
  logo: text('logo'),
  status: varchar('status', { length: 32 }).default('ACTIVE').notNull(), // 'ACTIVE', 'SUSPENDED', 'ARCHIVED'
  metadata: jsonb('metadata').default({}).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export type Organization = typeof organizations.$inferSelect;
export type NewOrganization = typeof organizations.$inferInsert;
