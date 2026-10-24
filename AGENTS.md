# LearnSphere LMS — AI Coding Agent Guidelines

> **Audience:** All AI coding agents, autonomous developers, and contributors  
> **Source of Truth:** `LMS_AGENT_MASTER_BLUEPRINT.md` and `docs/`  
> **Core Mandate:** Multi-tenancy is a **Day-1 architectural invariant**. Every change must maintain strict tenant isolation.

---

## 1. Core Operating Directives (The 16 Rules)

Every agent interacting with this codebase MUST abide by the following sixteen non-negotiable rules:

1. **Read Before Changing:** Inspect the repository, check existing schemas/routes, and read relevant files in `docs/` before modifying code.
2. **Follow Approved Stack:** Stick strictly to the ratified TypeScript stack (Next.js 15 App Router, Fastify 5, PostgreSQL 16, Drizzle ORM, Better Auth, Tailwind CSS 3.4, shadcn/ui, TanStack Query, Zod). Do not introduce .NET, Prisma, Redux, tRPC, or unapproved frameworks.
3. **Modular Monolith Architecture:** Keep code in a single monorepo (`apps/web`, `apps/api`, `packages/contracts`). Maintain clean boundaries between domain modules (`tenancy`, `catalog`, `enrollment`, `assessment`).
4. **Tenant Isolation First:** Never trust `tenantId` from client payloads. Always resolve and verify tenant context server-side from session and URL slug. Return `404 Not Found` for cross-tenant resource lookups.
5. **Zero Premature Abstraction & Bloat:** Avoid generic repositories, microservices, unnecessary wrappers, or complex caching layers until clearly required. Choose the simplest viable solution.
6. **Plan Non-Trivial Work:** For features involving more than one file, produce a concise plan (entities, permissions, APIs, tests) and await confirmation before implementing.
7. **Small, Testable Vertical Slices:** Deliver functionality in thin, end-to-end slices: Database migration → Domain policy → Fastify endpoint → Tests → Minimal interactive UI.
8. **Consistent Naming & Structure:** Use kebab-case for files (`tenant-context.ts`), camelCase for TypeScript identifiers, PascalCase for components/types, and snake_case for database columns (`tenant_id`).
9. **Validate at the Perimeter:** Validate every incoming request with Zod schemas in Fastify route definitions. Never process unvalidated external input.
10. **Include Meaningful Tests:** Every feature must include positive, negative, and **cross-tenant isolation tests** (Tenant A attempting to read/mutate Tenant B resources).
11. **Update Documentation Continuously:** When adding or updating entities, endpoints, or states, update `docs/feature-roadmap.md`, OpenAPI specs, and relevant ADRs.
12. **Never Silently Change Architecture:** Never bypass multi-tenancy, swap the ORM, change auth flows, or alter folder boundaries without an approved Architecture Decision Record (ADR).
13. **Ask Permission for Destructive Actions:** Always ask before dropping database tables, wiping test directories, or force-resetting git history.
14. **Protect Secrets & PII:** Never hardcode API keys, passwords, or secrets. Use `.env.example` placeholders. Never log session tokens or passwords in Pino/Fastify logs.
15. **Respect Scope Prioritization:** Strictly adhere to the scope tiers:
    - **BUILD NOW (P0):** Core local multi-tenant prototype.
    - **BUILD NEXT (P1):** Post-MVP educational and admin depth.
    - **LATER (P2):** Commercial SaaS, payments, media CDN, SSO.
    - **FUTURE (P3):** Cloud infra, Kubernetes, CI/CD, AI agents.
    Never pull LATER/FUTURE features into current milestone tasks.
16. **Fact-Based Quality (Never Fake Passing Tests):** Never claim a test passes, an API responds, or a migration succeeds without actually executing it and inspecting the output.

---

## 2. Reusable Agent Workflow Protocols

### 2.1 Feature Planning Protocol
Before writing application code for any non-trivial feature, present a brief specification:
```markdown
### Task: <Feature Name> (<Feature ID, e.g., C01>)
- **Scope:** BUILD NOW | BUILD NEXT
- **Target Roles:** Platform Admin | Tenant Admin | Instructor | Learner
- **Tenant Context:** How tenant boundary is checked (e.g. `preHandler` slug check)
- **Database Schema:** Tables modified/created, composite foreign keys `(tenant_id, ...)`
- **API Contracts:** Route, method, input Zod schema, output DTO
- **Authorization Invariant:** Specific domain policy (`canEditCourse`, etc.)
- **Cross-Tenant Test Plan:** Explicit attack scenario to verify denial (404)
```

### 2.2 Implementation Protocol (Vertical Slice)
Implement strictly in the following sequence:
1. **Contracts (`packages/contracts`):** Define input Zod schemas, output response DTOs, and route parameters.
2. **Database (`apps/api/src/db`):** Define Drizzle table schema with composite foreign keys. Generate and run migration (`pnpm db:generate`, `pnpm db:migrate`).
3. **Domain Policy (`apps/api/src/modules/<domain>/policies`):** Pure TypeScript functions checking resource ownership and roles.
4. **API Route & Handler (`apps/api/src/modules/<domain>/routes`):** Fastify route with Zod type provider validation and tenant `preHandler`.
5. **Automated Tests (`apps/api/test`):** Integration tests for success, unauthorized access, and cross-tenant leakage.
6. **UI Integration (`apps/web`):** Next.js App Router page with TanStack Query mutation/query, form validation via React Hook Form, and all interactive states (loading, empty, error, success).

### 2.3 Testing Protocol
Every tenant-scoped feature must pass this minimal test matrix:
- [ ] **Authorized Success:** Valid actor in Tenant A can perform allowed action on Tenant A resource.
- [ ] **Role Denied:** Invalid actor (e.g., Learner attempting course publishing) receives `403 Forbidden`.
- [ ] **Cross-Tenant Isolation (IDOR Attack):** Valid actor in Tenant B requesting Tenant A resource ID receives `404 Not Found` (never 200, never 403).
- [ ] **Stale/Suspended Membership:** Inactive or suspended membership immediately fails authentication/authorization.

### 2.4 Documentation Protocol
After completing an implementation slice:
1. Update `docs/feature-roadmap.md` changing status from `PLANNED` to `DONE`.
2. Document new routes in Fastify route schemas (auto-reflected in Scalar OpenAPI viewer).
3. If any architectural trade-off or deviation was made, create `docs/decisions/ADR-XXXX-<title>.md`.

### 2.5 Approved Project Skills (`.agents/skills/`)
Agents should activate the corresponding project-local skill under `.agents/skills/` during each phase of development:

| Skill | Path | Description & Trigger |
| :--- | :--- | :--- |
| **Feature Planning** | `.agents/skills/feature-planning` | Formulate feature spec, contracts, domain policies, and test matrix before coding. |
| **Backend Implementation** | `.agents/skills/backend-implementation` | Build Fastify 5 routes, domain policies, and Drizzle queries with tenant context. |
| **Frontend Implementation** | `.agents/skills/frontend-implementation` | Build Next.js 15 views, shadcn/ui components, and TanStack Query with 5 UI states. |
| **Multi-Tenant Security Review** | `.agents/skills/multi-tenant-security-review` | Audit code against cross-tenant IDOR attacks, leakages, and tenant context resolution. |
| **Database Migration Review** | `.agents/skills/db-migration-review` | Validate Drizzle SQL migrations, composite foreign keys, and zero-downtime safety. |
| **API Contract Documentation** | `.agents/skills/api-contract-documentation` | Ensure Zod contracts, Fastify route schemas, and Scalar OpenAPI specs are synchronized. |
| **Testing & Verification** | `.agents/skills/testing-verification` | Run real automated integration tests with the mandatory 4-point isolation matrix. |
| **Browser UI Verification** | `.agents/skills/browser-ui-verification` | Verify 5 UI states, accessibility, responsive viewports, and clean tenant switching. |
| **Code Review & Refactoring** | `.agents/skills/code-review-refactoring` | Enforce radical simplicity, eliminate bloat/wrappers, and check strict TypeScript. |
| **Documentation Synchronization** | `.agents/skills/docs-synchronization` | Keep roadmap status, ADRs, database diagrams, and specs updated after changes. |

---

## 3. Architecture Quick Reference

- **Frontend:** Next.js 15 App Router (`apps/web`). Routes follow `/t/[tenantSlug]/...`. Uses Next.js proxy rewrites in `next.config.ts` mapping `/api/*` to `http://localhost:4000/api/*` (same-origin cookies).
- **Backend:** Fastify 5 (`apps/api`). Port `4000`. Modular architecture under `src/modules/{tenancy,catalog,enrollment,assessment}`.
- **Auth:** Better Auth (`apps/api/src/plugins/auth.ts`) using Drizzle adapter. Better Auth `organization` is mapped 1:1 to the domain `tenants` model.
- **Tenant Context Hook:** Fastify `preHandler` (`apps/api/src/hooks/tenant-context.ts`) resolves `:tenantSlug`, checks active membership, and decorates `req.tenant` and `req.membership`.
- **Database:** PostgreSQL 16. Shared tables with `tenant_id` and composite keys:
  ```sql
  FOREIGN KEY (tenant_id, course_id) REFERENCES courses(tenant_id, id) ON DELETE CASCADE;
  ```

---

## 4. Forbidden Actions

- ❌ Do NOT install packages without checking `docs/tech-stack.md`.
- ❌ Do NOT add Docker Compose for production, Kubernetes configs, Helm charts, or CI/CD pipelines in the current local phase.
- ❌ Do NOT create microservices or separate backend processes.
- ❌ Do NOT store session tokens in localStorage or client-accessible JavaScript.
- ❌ Do NOT return `403 Forbidden` for missing cross-tenant resources (always return `404 Not Found`).
- ❌ Do NOT skip tests or mark features `DONE` without verification.
