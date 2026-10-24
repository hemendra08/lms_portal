---
name: db-migration-review
description: >-
  Use this skill when defining Drizzle ORM schemas, generating SQL migrations,
  inspecting indexes, and verifying composite foreign keys for multi-tenancy.
---

# Database Migration Review Skill

## 1. When to Use
Activate this skill whenever introducing new tables, modifying database columns, adding indexes, or generating Drizzle SQL migrations in `apps/api/src/db/`.

## 2. Required Inputs & Documentation
- Target schema modifications in `apps/api/src/db/schema/`.
- [`docs/database-design.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/database-design.md) — Canonical table specifications.
- [`docs/schema-conventions.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/schema-conventions.md) — Column helpers and naming rules.
- [`docs/database-erd.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/database-erd.md) — Relationship diagram.

## 3. Step-by-Step Review & Migration Workflow
1. **Schema Definition Audit:**
   - Verify table is declared in appropriate domain file (`catalog.ts`, `assessment.ts`).
   - Check that tenant-scoped tables use `tenantId()` helper or non-nullable `tenant_id` UUID column.
2. **Composite Key Verification:**
   - Confirm composite primary key: `primaryKey({ columns: [table.tenantId, table.id] })`.
   - Confirm composite foreign keys on child tables (e.g. Module -> Course, Lesson -> Module).
3. **Index Naming & Ordering:**
   - Ensure all tenant queries are supported by composite indexes starting with `tenant_id`:
     `index("idx_table_tenant_status").on(table.tenantId, table.status)`.
   - Check unique indexes on slugs: `uniqueIndex("uq_courses_tenant_slug").on(table.tenantId, table.slug)`.
4. **Migration Generation:**
   - Execute `pnpm db:generate`.
   - Inspect the generated SQL file in `apps/api/drizzle/migrations/`.
5. **Safety & Destructive Check:**
   - Verify the migration does not unintentionally drop existing production tables or columns.
   - Confirm soft deletion (`status = 'ARCHIVED'` or `deleted_at`) is used for entities with historical data.
6. **Execution & Rollback Testing:**
   - Apply migration locally: `pnpm db:migrate`.
   - Verify seed script runs successfully against updated schema: `pnpm db:seed`.

## 4. Quality & Security Checkpoints
- [ ] Non-nullable `tenant_id` present on all tenant-owned entities.
- [ ] Composite foreign keys physically exist in generated SQL.
- [ ] No manual SQL execution; migrations generated deterministically via Drizzle Kit.
- [ ] Index names adhere to `idx_<table_name>_<columns>` conventions.

## 5. Expected Outputs
- Updated TypeScript schema in `apps/api/src/db/schema/`.
- Versioned SQL migration file in `apps/api/drizzle/migrations/`.
- Clean terminal output from `pnpm db:migrate`.

## 6. Completion Criteria
- Migration executes cleanly against local PostgreSQL without foreign key violations or type errors.

## 7. Actions the Agent Must Avoid
- ❌ Do NOT drop database tables or wipe test directories without explicit user approval.
- ❌ Do NOT modify database schemas directly via GUI tools (pgAdmin, DBeaver) without updating Drizzle schema files.
- ❌ Do NOT omit `tenant_id` from composite indexes.
