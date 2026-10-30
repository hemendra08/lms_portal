import type { OrganizationFeatures } from '@learnsphere/shared';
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
    organizationType: varchar('organization_type', { length: 32 })
      .default('ONLINE_ACADEMY')
      .notNull(),
    logo: text('logo'),
    description: text('description'),
    status: varchar('status', { length: 32 }).default('ACTIVE').notNull(), // 'ACTIVE', 'SUSPENDED', 'ARCHIVED'
    visibility: varchar('visibility', { length: 32 }).default('PUBLIC').notNull(), // 'PUBLIC', 'UNLISTED', 'PRIVATE'
    isDiscoverable: boolean('is_discoverable').default(true).notNull(),
    membershipPolicy: varchar('membership_policy', { length: 32 })
      .default('REQUEST_APPROVAL')
      .notNull(), // 'INVITE_ONLY', 'REQUEST_APPROVAL', 'OPEN_JOIN'
    defaultLanguage: varchar('default_language', { length: 16 }).default('en').notNull(),
    timezone: varchar('timezone', { length: 64 }).default('UTC').notNull(),
    dateFormat: varchar('date_format', { length: 32 }).default('YYYY-MM-DD').notNull(),
    primaryColor: varchar('primary_color', { length: 16 }),
    features: jsonb('features')
      .$type<OrganizationFeatures>()
      .default({
        quizzes: true,
        assignments: true,
        resources: true,
        selfEnrollment: true,
        progressTracking: true,
      })
      .notNull(),
    metadata: jsonb('metadata').default({}).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    discoverableIdx: index('idx_organizations_discoverable').on(table.isDiscoverable, table.status),
    visibilityIdx: index('idx_organizations_visibility').on(table.visibility, table.status),
    typeIdx: index('idx_organizations_type').on(table.organizationType),
    nameIdx: index('idx_organizations_name').on(table.name),
  }),
);

export type Organization = typeof organizations.$inferSelect;
export type NewOrganization = typeof organizations.$inferInsert;
