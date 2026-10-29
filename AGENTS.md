# LearnSphere LMS — AI Coding Agent Guidelines

> **Audience:** All AI coding agents, autonomous developers, and contributors  
> **Source of Truth:** `LMS_AGENT_MASTER_BLUEPRINT.md`, `docs/code-organization-guidelines.md`, and `docs/`  
> **Core Mandate:** Multi-tenancy is a **Day-1 architectural invariant**. Every change must maintain strict tenant isolation and radical simplicity.

---

## 1. Core Operating Directives (The 10 Golden Rules)

Every agent interacting with this codebase MUST abide by the following ten non-negotiable rules:

1. **Simple & Consistent Naming:** Use clear, intuitive, and standard names across the entire stack.
   - Files: kebab-case (`membership-requests.ts`, `tenant-context.ts`)
   - TypeScript identifiers & functions: camelCase (`canReviewMembershipRequests`, `createTestUser`)
   - Types, Interfaces & React components: PascalCase (`TenantMembershipRequest`, `JoinRequestModal`)
   - Database tables & columns: snake_case (`tenant_membership_requests`, `tenant_id`)
   - Avoid acronyms, cryptic abbreviations, or overly verbose abstractions. Use "Organization" for user-facing domain contexts and "Tenant" (`tenantId`, `tenantSlug`) for infrastructure isolation.

2. **Strict Module Separation:** Maintain clean boundaries within our modular monolith.
   - Domain modules (`tenancy`, `catalog`, `enrollment`, `assessment`) live under `apps/api/src/modules/`.
   - Each module exclusively owns its business logic and policies.
   - Cross-module communication must occur via exported TypeScript interfaces, domain services, or shared contracts (`packages/shared`), never by reaching into another module's internal implementation or running direct cross-table SQL mutations outside module boundaries.

3. **Systematic Implementation:** Work deliberately in thin, testable, end-to-end vertical slices.
   - Understand existing schemas, routes, and docs before touching code.
   - Deliver one feature or small task at a time following the approved roadmap (`docs/implementation-roadmap.md`).
   - Sequence: **Shared Contract (`packages/shared`) → Database Migration (`packages/db`) → Domain Policy → Fastify Route (`apps/api`) → Automated Tests → Next.js UI (`apps/web`)**.
   - Verify the current task completely before starting another. Never touch unrelated features.

4. **Clean Code & Radical Simplicity (Anti-Bloat):**
   - Write small, single-responsibility functions. Keep route handlers thin by delegating authorization to pure domain policies (`policies/`).
   - **Zero Generic Repositories:** Use Drizzle ORM queries directly within route handlers or domain services.
   - Eliminate dead code, unused imports, commented-out blocks, and useless one-line wrappers.
   - Strict TypeScript: Zero `any`, zero unvalidated `as unknown as T` casts.
   - Validate every external input at the Fastify perimeter using Zod type providers.

5. **Consistent Frontend Experience:**
   - Adhere strictly to the established design system (Tailwind CSS 3.4 + shadcn/ui).
   - Reusable UI primitives belong in `apps/web/src/components/ui/`; domain-specific components belong in `apps/web/src/components/<domain>/`.
   - Every data-fetching screen and component MUST cleanly handle the **5 Mandatory UI States**:
     1. *Loading:* Skeleton loader or spinner.
     2. *Empty:* Descriptive message, illustration/icon, and clear primary call-to-action.
     3. *Error:* Clear alert message with a retry mechanism.
     4. *Success / Interactive:* Data displayed cleanly with accessible action triggers.
     5. *Unauthorized:* Clear 403 screen explaining why access is denied and where to navigate.
   - Ensure forms use React Hook Form + Zod contracts with inline validation errors.

6. **Safe Feature Integration & Day-1 Multi-Tenancy:**
   - **Never trust `tenantId` from client bodies or query params.** Always resolve tenant context server-side from session cookies and URL slugs via the Fastify `preHandler` hook (`tenant-context.ts`).
   - **IDOR Defense:** Cross-tenant resource lookups or missing resources MUST return `404 Not Found` (never 200, never 403).
   - Enforce database composite foreign keys `FOREIGN KEY (tenant_id, course_id) REFERENCES courses(tenant_id, id) ON DELETE CASCADE`.
   - Preserve circular-dependency-free layering: `packages/shared` has zero internal workspace dependencies; `apps/web` never imports database schemas or backend modules.

7. **Git Branch Discipline & Demo Feature Quarantine:**
   - Respect the 3-tier branch model: `main` (production-ready stable LMS), `dev` (active integration), `demo` (isolated demo sandbox).
   - **Strict Demo Quarantine:** NEVER merge demo-only behavior (such as displaying OTP codes in API responses, automated auth bypasses, or hardcoded mock credentials) into `dev` or `main`. The real application must always require authentic credentials and validation.
   - Never commit secrets, private keys, or `.env` files.
   - Never switch, merge, rebase, push, or delete branches without explicit user permission.

8. **Feature Documentation Standards:**
   For every new feature or significant modification, document:
   - **What it does:** Clear user and system summary.
   - **Why it exists:** Problem solved and business value.
   - **Where its code lives:** Specific paths for contracts, schemas, routes, policies, and UI components.
   - **Module interactions:** Cross-domain dependencies.
   - **APIs & Database tables:** Endpoints, methods, DTOs, tables, and composite keys.
   - **Business & Security rules:** Authorization invariants, roles, and edge cases.
   - **Test verification:** Integration test matrix and verification evidence.

9. **Clear Post-Task Reporting:**
   After completing every task, provide a concise explanation covering:
   - *What was changed*
   - *Why it was changed*
   - *Which files were affected (with clickable links)*
   - *Whether other modules or consumers were affected*
   - *Test execution status (real command outputs from `pnpm test` and `pnpm typecheck`)*
   - *What remains pending or recommended next steps*

10. **Zero Overengineering (YAGNI & Modular Monolith):**
    - Prefer the simplest viable solution that satisfies architectural invariants.
    - Stick strictly to the ratified stack: Next.js 15, Fastify 5, PostgreSQL 16, Drizzle ORM, Better Auth, TanStack Query, Tailwind CSS, shadcn/ui.
    - Do NOT introduce microservices, event buses (Kafka, RabbitMQ), distributed caching (Redis), GraphQL, or unapproved npm packages.
    - Respect scope tiers: Focus strictly on **BUILD NOW (P0)**. Defer P2 (Stripe, SSO, CDN) and P3 (K8s, CI/CD, AI agents) until formally prioritized.

---

## 2. Standard Vertical Slice Protocol

Implement all feature tasks strictly in the following 6-step sequence:

```mermaid
flowchart LR
    S1["1. Contracts\n(packages/shared)"] --> S2["2. Database\n(packages/db)"]
    S2 --> S3["3. Domain Policy\n(apps/api/policies)"]
    S3 --> S4["4. Fastify Route\n(apps/api/routes)"]
    S4 --> S5["5. Automated Tests\n(apps/api/test)"]
    S5 --> S6["6. Next.js UI\n(apps/web)"]
```

1. **Contracts (`packages/shared/src/<domain>.ts`):** Define input Zod schemas, output DTO types, and route parameters.
2. **Database (`packages/db/src/schema/<domain>.ts`):** Define Drizzle table schema with composite foreign keys. Generate and run migration (`pnpm db:generate`, `pnpm db:migrate`).
3. **Domain Policy (`apps/api/src/modules/<domain>/policies/<policy>.ts`):** Pure TypeScript functions checking resource ownership, roles, and business invariants.
4. **API Route (`apps/api/src/modules/<domain>/routes/<route>.ts`):** Fastify route with Zod type provider validation and tenant `preHandler`.
5. **Automated Tests (`apps/api/test/integration/<domain>/`):** Real Vitest integration tests covering the mandatory 4-point isolation matrix:
   - [ ] Authorized success
   - [ ] Role denied (`403 Forbidden`)
   - [ ] Cross-tenant IDOR attack (`404 Not Found`)
   - [ ] Inactive/suspended tenant or membership denial
6. **UI Integration (`apps/web/src/app/...`):** Next.js App Router page with TanStack Query mutation/query, form validation via React Hook Form, and all 5 UI states.

---

## 3. Architecture Quick Reference

- **Frontend:** Next.js 15 App Router (`apps/web`). Routes follow `/t/[tenantSlug]/...` for tenant workspaces and `/organizations` for global user discovery. Proxies `/api/*` to `http://localhost:4000/api/*` in local development (same-origin cookies).
- **Backend:** Fastify 5 (`apps/api`). Port `4000`. Modular architecture under `src/modules/{tenancy,catalog,enrollment,assessment,instructor}`.
- **Contracts:** `@learnsphere/shared` (`packages/shared`). Pure Zod schemas and DTO types. Zero external dependencies.
- **Database:** PostgreSQL 16 via `@learnsphere/db` (`packages/db`). Shared tables with `tenant_id` and composite keys:
  ```sql
  FOREIGN KEY (tenant_id, course_id) REFERENCES courses(tenant_id, id) ON DELETE CASCADE;
  ```
- **Auth:** Better Auth (`apps/api/src/plugins/auth.ts`) using Drizzle adapter. Better Auth `organization` maps 1:1 to the domain `organizations` model.
- **Tenant Context Hook:** Fastify `preHandler` (`apps/api/src/hooks/tenant-context.ts`) resolves `:tenantSlug`, checks active membership, and decorates `req.tenant` and `req.membership`.
- **Test Teardown Invariant:** Automated tests must clean up created test accounts/workspaces in `afterAll` via `cleanupTrackedArtifacts()` without deleting manual user data (`@gmail.com`, `hemsa-classes`).

---

## 4. Forbidden Actions

- ❌ **NEVER** install packages without checking `docs/tech-stack.md`.
- ❌ **NEVER** add Docker Compose for production, Kubernetes configs, Helm charts, or CI/CD pipelines in the current local phase.
- ❌ **NEVER** create microservices, separate backend processes, or external message queues.
- ❌ **NEVER** store session tokens in localStorage or client-accessible JavaScript.
- ❌ **NEVER** return `403 Forbidden` for missing cross-tenant resources (always return `404 Not Found`).
- ❌ **NEVER** merge demo-only authentication bypasses, mock OTP disclosures, or backdoor credentials into `dev` or `main`.
- ❌ **NEVER** claim a test passes without executing `pnpm test` and reporting the real output.
- ❌ **NEVER** perform destructive database actions (dropping tables, truncating user data) without explicit confirmation.
