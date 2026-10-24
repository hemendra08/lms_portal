# LearnSphere LMS — Drizzle Database Schema Conventions

> **Status:** Ratified Database Schema Coding Standards  
> **Target Audience:** Backend Engineers & AI Coding Agents  
> **ORM:** Drizzle ORM (`drizzle-orm` + `drizzle-kit`)  
> **Engine:** PostgreSQL 16  

---

## 1. Naming & Case Conventions

To prevent casing mismatch between PostgreSQL and TypeScript, strict conventions are enforced:

| Context | Convention | Example |
| :--- | :--- | :--- |
| **SQL Tables** | `snake_case` (Plural or Better Auth standard) | `courses`, `course_modules`, `organization`, `member` |
| **SQL Columns** | `snake_case` | `tenant_id`, `sort_order`, `created_at` |
| **TypeScript Tables** | `camelCase` (Matching schema variable) | `courses`, `courseModules`, `organization`, `member` |
| **TypeScript Columns** | `camelCase` (Field key in Drizzle object) | `tenantId: uuid("tenant_id")` |
| **TypeScript Types** | `PascalCase` | `Course`, `InsertCourse`, `CourseModule` |
| **Indexes** | `idx_<table_name>_<column_names>` | `idx_courses_tenant_status` |
| **Foreign Keys** | `fk_<source_table>_<target_table>` | `fk_module_course` |
| **Unique Constraints** | `uq_<table_name>_<columns>` | `uq_courses_tenant_slug` |

---

## 2. Common Column Patterns & Reusable Helpers

All schema files under `apps/api/src/db/schema/` must use standardized helpers to ensure consistency:

```typescript
// apps/api/src/db/schema/helpers.ts
import { uuid, timestamp } from "drizzle-orm/pg-core";
import { organization } from "./auth";

/**
 * Standard Primary Key Generator (UUIDv4 via gen_random_uuid)
 */
export const primaryKeyId = () => 
  uuid("id").primaryKey().defaultRandom();

/**
 * Standard Multi-Tenant Discriminator Column Helper
 * Enforces non-nullability and cascade deletion on organization removal.
 */
export const tenantId = () =>
  uuid("tenant_id")
    .notNull()
    .references(() => organization.id, { onDelete: "cascade" });

/**
 * Standard UTC Timestamps Helper
 */
export const standardTimestamps = {
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
    .defaultNow()
    .notNull(),
};
```

---

## 3. Defining Multi-Tenant Entities with Composite Keys

When defining nested child entities in Drizzle, composite primary keys and composite foreign keys must be explicitly declared in the extra table configuration callback:

```typescript
// apps/api/src/db/schema/catalog.ts
import { pgTable, uuid, varchar, text, integer, uniqueIndex, foreignKey, primaryKey } from "drizzle-orm/pg-core";
import { primaryKeyId, tenantId, standardTimestamps } from "./helpers";

// 1. Courses Table
export const courses = pgTable(
  "courses",
  {
    id: uuid("id").defaultRandom().notNull(),
    tenantId: tenantId(),
    title: varchar("title", { length: 255 }).notNull(),
    slug: varchar("slug", { length: 128 }).notNull(),
    description: text("description"),
    status: varchar("status", { length: 32 }).default("DRAFT").notNull(),
    instructorMembershipId: uuid("instructor_membership_id").notNull(),
    ...standardTimestamps,
  },
  (table) => ({
    pk: primaryKey({ columns: [table.tenantId, table.id] }),
    uqTenantSlug: uniqueIndex("uq_courses_tenant_slug").on(table.tenantId, table.slug),
    idxTenantStatus: uniqueIndex("idx_courses_tenant_status").on(table.tenantId, table.status),
  })
);

// 2. Course Modules Table (Enforcing Engine-Level Isolation)
export const courseModules = pgTable(
  "course_modules",
  {
    id: uuid("id").defaultRandom().notNull(),
    tenantId: uuid("tenant_id").notNull(),
    courseId: uuid("course_id").notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    ...standardTimestamps,
  },
  (table) => ({
    pk: primaryKey({ columns: [table.tenantId, table.id] }),
    // Storage Engine Invariant: Module's tenant_id must match Course's tenant_id
    fkCourse: foreignKey({
      columns: [table.tenantId, table.courseId],
      foreignColumns: [courses.tenantId, courses.id],
    }).onDelete("cascade"),
    idxCourseSort: uniqueIndex("idx_modules_course_sort").on(table.tenantId, table.courseId, table.sortOrder),
  })
);
```

---

## 4. Indexing Guidelines for Multi-Tenant Query Patterns

1. **Tenant Prefix on Composite Indexes:** Every index on tenant-scoped tables must lead with `tenant_id` (or include it):
   - ✅ `idx_courses_tenant_status ON courses(tenant_id, status)`
   - ❌ `idx_courses_status ON courses(status)` *(Creates index pollution across all tenants)*
2. **Sort Order Indexes:** For hierarchical learning items (modules, lessons, questions), index `(tenant_id, parent_id, sort_order ASC)` to support instant sequential sorting.
3. **Lookup Optimization:** Slugs must be indexed with `(tenant_id, slug)` to enable fast URL resolution within tenant boundaries.

---

## 5. Drizzle Schema File Organization

Schemas are organized by domain in `apps/api/src/db/schema/`:

```text
apps/api/src/db/schema/
├── index.ts        # Re-exports all schemas for Drizzle and Better Auth
├── helpers.ts      # Reusable column helpers (tenantId, timestamps)
├── auth.ts         # Better Auth physical tables (user, session, account, organization, member)
├── catalog.ts      # courses, course_modules, lessons, content_resources
├── enrollment.ts   # enrollments, lesson_progress
├── assessment.ts   # quizzes, quiz_questions, question_options, quiz_attempts, attempt_answers
└── audit.ts        # audit_events, tenant_settings
```
