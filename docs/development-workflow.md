# LearnSphere LMS — Disciplined Development Workflow

> **Audience:** Senior Engineers, AI Coding Agents, and QA Architects  
> **Core Mandate:** Multi-tenancy is a Day-1 architectural invariant. All work proceeds in small, verifiable vertical slices with zero tolerance for unverified assumptions or fabricated test outputs.

---

## 1. Core Workflow Principles

1. **Short, Incremental Milestones:** Work is scoped into tightly bounded vertical slices (1–2 days of development per slice). Large multi-week branches or monolithic pull requests are prohibited.
2. **Plan Before Major Changes:** Any feature or refactoring spanning more than one file requires an explicit, approved plan before any application code is modified.
3. **Triple Contract Alignment:** `packages/contracts` is the authoritative single source of truth for Zod schemas, shared between Fastify route validation and Next.js client forms.
4. **Authoritative Backend Enforcement:** The frontend never makes authoritative permission decisions; it reflects permissions derived from backend-decorated sessions.
5. **Command Transparency:** AI coding agents must execute real commands and report actual terminal output. Fabricated test assertions or hypothetical passes are strictly prohibited.
6. **Zero Silent Error Suppression:** `catch {}` without rethrow, unhandled promise rejections, and fake mock fallbacks that hide backend failures are forbidden.
7. **Radical Simplicity:** Avoid premature generic abstractions, redundant repository layers, microservices, and external messaging brokers. Build the simplest solution that satisfies all constraints.

---

## 2. Monorepo Architecture & Dependency Boundaries

LearnSphere is structured as a TypeScript monorepo orchestrated via `pnpm` workspaces and Turborepo:

```text
learnsphere/
├── apps/
│   ├── web/                    # Next.js 15 App Router (Port 3000)
│   └── api/                    # Fastify 5 REST API (Port 4000)
├── packages/
│   ├── contracts/              # Shared Zod schemas, API DTOs, route parameter types
│   └── config/                 # Shared tsconfig, Biome/ESLint configs, Tailwind presets
├── docs/                       # Architectural specifications, ADRs, test strategies
│   ├── decisions/              # Architecture Decision Records (ADR-XXXX)
│   └── features/               # Detailed vertical-slice feature specifications
├── .agents/skills/             # Project-local Antigravity skills
└── scripts/                    # Database migration, seed, and reset utilities
```

### Strict Dependency Rules:
- `apps/web` **MAY** import `@learnsphere/contracts`.
- `apps/api` **MAY** import `@learnsphere/contracts`.
- `packages/contracts` **MUST NOT** import from `apps/web`, `apps/api`, or any database/ORM library. It remains 100% pure TypeScript + Zod.
- `apps/web` **MUST NEVER** import database connections, Drizzle schemas, or backend modules directly.
- Cross-module backend calls must cross explicit TypeScript interfaces or emit in-process domain events, never direct cross-table SQL mutations outside module boundaries.

---

## 3. Incremental Feature Lifecycle (The 6-Step Vertical Slice)

Every feature slice must strictly execute through six sequential stages:

```mermaid
flowchart TD
    S1["Stage 1: Feature Planning\n(Scope, Policy, Attack Vector)"] --> S2["Stage 2: Contracts Definition\n(packages/contracts)"]
    S2 --> S3["Stage 3: Database & Migration\n(apps/api/src/db)"]
    S3 --> S4["Stage 4: Domain Policies & Routes\n(apps/api/src/modules)"]
    S4 --> S5["Stage 5: Automated Testing\n(Vitest Isolation Matrix)"]
    S5 --> S6["Stage 6: Interactive Frontend\n(apps/web 5 States)"]
```

### Stage 1: Feature Planning
Before writing code, draft a concise feature specification following the template in `.agents/skills/feature-planning`:
- **Feature ID & Name:** (e.g., `C01 - Course Lifecycle`)
- **Target Roles:** (Platform Admin, Tenant Admin, Instructor, Student)
- **Tenant Context Hook:** How the tenant boundary is resolved and validated.
- **Database Schema Changes:** Tables, composite foreign keys `(tenant_id, ...)`, nullability.
- **API Contracts:** Route, HTTP method, input Zod schema, output DTO schema.
- **Authorization Policy:** Specific pure function checks (e.g., `canPublishCourse`).
- **Cross-Tenant Attack Scenario:** Explicit attack vector verifying cross-tenant denial (`404 Not Found`).

### Stage 2: Contract Definition (`packages/contracts`)
Implement Zod schemas in `packages/contracts/src/<domain>/`:
```typescript
import { z } from 'zod';

export const CreateCourseSchema = z.object({
  title: z.string().min(3).max(255),
  description: z.string().max(2000).optional(),
});

export const CourseResponseSchema = z.object({
  id: z.string().uuid(),
  tenantId: z.string().uuid(),
  title: z.string(),
  description: z.string().nullable(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']),
  createdAt: z.string().datetime(),
});

export type CreateCourseInput = z.infer<typeof CreateCourseSchema>;
export type CourseResponse = z.infer<typeof CourseResponseSchema>;
```

### Stage 3: Database & Migration (`apps/api/src/db`)
Define Drizzle tables ensuring:
1. `tenantId` is non-nullable.
2. Composite foreign keys enforce tenant boundaries at the database engine level:
   ```typescript
   foreignKey({
     columns: [table.tenantId, table.courseId],
     foreignColumns: [courses.tenantId, courses.id],
   }).onDelete('cascade')
   ```
3. Generate and verify migration:
   ```bash
   pnpm db:generate
   pnpm db:migrate
   ```

### Stage 4: Domain Policies & Fastify Route Handlers
1. Write pure domain authorization policies under `apps/api/src/modules/<domain>/policies/`:
   ```typescript
   export function canEditCourse(membership: TenantMembership, course: Course): boolean {
     if (membership.role === 'TENANT_ADMIN') return true;
     if (membership.role === 'INSTRUCTOR' && course.instructorMembershipId === membership.id) {
       return true;
     }
     return false;
   }
   ```
2. Implement route handlers with `fastify-type-provider-zod`.
3. Protect routes with the `verifyTenantContext` preHandler.
4. Ensure cross-tenant or missing resources return `404 Not Found` (never 200 or 403).

### Stage 5: Automated Testing
Execute the mandatory 4-point test matrix using Vitest:
- **Authorized Success:** Valid actor executes permitted action $\rightarrow 200/201$.
- **Role Denied:** Valid actor lacks role $\rightarrow 403\text{ Forbidden}$.
- **Cross-Tenant Isolation (IDOR):** Actor in Tenant B attempts accessing Tenant A resource $\rightarrow 404\text{ Not Found}$.
- **Suspended Membership:** Inactive/suspended user is rejected $\rightarrow 401/403$.

### Stage 6: Interactive Frontend Integration
1. Implement Next.js 15 App Router views under `/t/[tenantSlug]/...`.
2. Connect to the backend using TanStack Query.
3. Validate forms with `react-hook-form` using the shared Zod schema.
4. Verify all 5 interactive states:
   - **Loading / Skeleton State**
   - **Empty State**
   - **Error State (with retry)**
   - **Populated State**
   - **Interactive / Submitting State**

---

## 4. TypeScript Strictness & Code Hygiene

### 4.1 TypeScript Compiler Configuration (`tsconfig.json`)
All workspaces must enforce strict type safety:
```json
{
  "compilerOptions": {
    "strict": true,
    "noImplicitAny": true,
    "strictNullChecks": true,
    "strictFunctionTypes": true,
    "noImplicitThis": true,
    "alwaysStrict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noImplicitReturns": true,
    "noFallthroughCasesInSwitch": true,
    "exactOptionalPropertyTypes": true,
    "forceConsistentCasingInFileNames": true
  }
}
```

### 4.2 Prohibited Type Patterns:
- ❌ **`any`:** Absolutely forbidden. Use explicit interfaces, generics, or `unknown` with Zod/type guards.
- ❌ **Blind Casts (`as unknown as T`):** Prohibited except in narrow test setup wrappers.
- ❌ **Non-null Assertions (`!`):** Prohibited unless immediately preceded by a null check.

### 4.3 Linting & Formatting Rules
- Linter: **Biome** (or ESLint 9 flat config).
- Formatter: 2 spaces, single quotes for TypeScript, double quotes for JSX, trailing commas where valid, 100-character line width.
- Clean execution: `pnpm lint` and `pnpm typecheck` must pass with 0 errors and 0 warnings before any commit.

---

## 5. Database Safety & Local Reset Rules

### 5.1 Migration Safety Invariants
1. **Migrations Are Additive:** Never modify an already-applied migration file. Always generate a new sequential migration.
2. **Zero Data-Loss Alterations:** Renaming columns or changing types must follow expand-and-contract patterns.
3. **Composite Foreign Keys:** Every child table MUST include composite foreign keys referencing `(tenant_id, id)` of its parent.
4. **Explicit Indexes:** Every query filtering on `tenant_id` alongside other predicates must have a compound index (e.g., `CREATE INDEX idx_courses_tenant_status ON courses (tenant_id, status)`).

### 5.2 Local Database Reset Protocol
When working locally, state corruption or schema divergence is resolved via the deterministic reset workflow:
```bash
# 1. Terminate active local backend connections
# 2. Drop and recreate the local development database
pnpm db:reset

# 3. Apply all migrations from zero
pnpm db:migrate

# 4. Seed the approved 3-organization demo dataset
pnpm db:seed
```

The seed script loads the three standard test organizations defined in `docs/demo-data.md`:
- `Apex Institute of Technology` (`apex-institute`) — Higher Education
- `Nexus Enterprise Learning` (`nexus-corp`) — Corporate Compliance
- `Vertex Competitive Academy` (`vertex-prep`) — Test Preparation

---

## 6. Command Execution & Result Verification Protocol

To ensure factual integrity and prevent AI hallucination:

1. **Mandatory Command Execution:** An agent or engineer must never claim a test passed, a migration applied, or a build succeeded without executing the specific CLI command.
2. **Terminal Output Reporting:** After running a command, report:
   - The exact command line invoked.
   - The exit code.
   - The terminal output summary (number of tests passed/failed, duration, migration hashes).
3. **Prohibition of Fabricated Results:** Outputting fabricated test reports or asserting "All tests pass" without running the test runner is considered a critical engineering violation.
4. **Failure Analysis:** When a command fails, report the raw error trace, explain the root cause, and present the remediation before re-executing.

---

## 7. Bug Severity & Triage Conventions

Bugs discovered during development or QA are triaged under four strict severity levels:

| Severity | Definition | Examples | Response Expectation |
| :--- | :--- | :--- | :--- |
| **P0 - Blocker** | Multi-tenant isolation breach, data leak, auth bypass, or database corruption. | Tenant A views Tenant B courses; unauthenticated access to admin routes; missing composite FK allowing cross-tenant writes. | **Halt all feature work.** Fix and verify immediately with automated test. |
| **P1 - Critical** | Core workflow broken with no workaround. | Enrollment transaction fails; quiz submission crashes; login cookie fails to set; course builder cannot save sections. | Fix before completing the current vertical slice. |
| **P2 - Major** | Non-critical feature broken or degraded; workaround exists. | Filter dropdown fails; sorting order reversed; empty state visual glitch; export CSV missing a column. | Fix during the current milestone. |
| **P3 - Minor** | Cosmetic defect, minor typography issue, or non-blocking edge case. | Alignment off by 4px; typo in error message; suboptimal hover animation. | Triage to polish backlog. |

---

## 8. Development Verification Commands

| Action | Command | Scope |
| :--- | :--- | :--- |
| **Workspace Install** | `pnpm install` | Monorepo root |
| **Typecheck All** | `pnpm typecheck` | Monorepo root |
| **Lint & Format** | `pnpm lint` | Monorepo root |
| **Execute All Tests** | `pnpm test` | Monorepo root |
| **Execute Isolation Tests** | `pnpm --filter @learnsphere/api test:isolation` | API package |
| **Generate DB Migration** | `pnpm --filter @learnsphere/api db:generate` | API package |
| **Apply DB Migrations** | `pnpm --filter @learnsphere/api db:migrate` | API package |
| **Reset & Reseed Local DB** | `pnpm --filter @learnsphere/api db:reset` | API package |
| **Start Local Dev Server** | `pnpm dev` | Next.js (3000) + Fastify (4000) |
