# LearnSphere LMS — Code Review Checklist & Quality Gates

> **Audience:** Senior Engineers, AI Coding Agents, and Peer Reviewers  
> **Core Mandate:** Code reviews are the primary defense against multi-tenant data leakage, architectural bloat, and silent bugs. Every pull request or vertical slice must pass these non-negotiable gates.

---

## 1. The Code Review Process

```mermaid
flowchart LR
    A["1. Self-Review\n(Author Checklist)"] --> B["2. Verification Run\n(Typecheck + Lint + Test)"]
    B --> C["3. Security & Isolation Gate\n(Multi-Tenant Audit)"]
    C --> D["4. Simplicity & Architecture Gate\n(Anti-Bloat Check)"]
    D --> E["5. Approval & Merge\n(Linear Squash/Rebase)"]
```

### Review Rules:
1. **No Rubber-Stamping:** Reviewers must inspect the actual code diff and test outputs. Approving without reviewing is forbidden.
2. **Fact-Based Quality:** PRs must include the real terminal output of `pnpm test`, `pnpm typecheck`, and `pnpm lint`.
3. **Blocking vs. Non-Blocking Feedback:**
   - **[BLOCKER]:** Multi-tenant risk, missing composite FK, unvalidated external input, TypeScript `any`, missing tests. Must be fixed before merge.
   - **[NIT]:** Minor naming preference or formatting suggestion. May be merged with follow-up.

---

## 2. Gate 1: Multi-Tenancy & Security Invariants (CRITICAL)

- [ ] **No Client-Supplied Tenant IDs:** `tenantId` is **never** extracted from request body, query parameters, or client headers. It is derived exclusively from the authenticated session context (`req.tenant.id`).
- [ ] **Cross-Tenant IDOR Defense:** Every resource query includes `eq(table.tenantId, req.tenant.id)`.
- [ ] **Strict 404 Behavior:** Cross-tenant resource probes return `404 Not Found` (never 200, never 403).
- [ ] **Composite Foreign Keys:** Child tables enforce `(tenant_id, parent_id)` composite foreign keys referencing parent tables.
- [ ] **No Secret Leaks:** No passwords, session secrets, or API keys logged in Pino/Fastify structured logs or exposed to client DTOs.
- [ ] **Session & Cookie Security:** Cookies use `HttpOnly`, `SameSite=Lax`, `Path=/`, and are signed server-side.

---

## 3. Gate 2: Architecture & Modular Monolith Boundaries

- [ ] **Clean Domain Boundaries:** Route handlers reside under `apps/api/src/modules/<domain>/routes/`. Domain policies reside under `apps/api/src/modules/<domain>/policies/`.
- [ ] **No Cross-Module Database Mutations:** Module A (e.g. `catalog`) does not directly update tables owned by Module B (e.g. `enrollment`). Interactions use defined TypeScript interfaces or domain events.
- [ ] **Pure Authorization Policies:** Business permissions are evaluated by pure TypeScript functions that take `(membership, resource)` and return `boolean`.
- [ ] **No Premature Microservices:** No unnecessary HTTP calls between local modules, and no external message brokers (Kafka/RabbitMQ) introduced for in-process tasks.

---

## 4. Gate 3: Radical Simplicity & Anti-Bloat (Ponytail Check)

- [ ] **No Generic Repositories:** Rejects `BaseRepository<T>` or `AbstractEntityService` patterns. Drizzle queries are written directly and cleanly in domain services or route handlers.
- [ ] **No Redundant Wrappers:** Rejects single-line wrapper functions that merely wrap standard library or Drizzle functions without adding domain value.
- [ ] **No Unapproved Dependencies:** Checks `package.json` to ensure no unapproved packages were added (e.g., Redux, Prisma, tRPC, NestJS, Docker Compose for production).
- [ ] **YAGNI Compliance:** Code implements only the current vertical slice; speculative features, generic plugin architectures, or premature caching layers are eliminated.

---

## 5. Gate 4: Triple Contract Alignment

- [ ] **Single Source of Truth:** Request validation schemas, query parameters, and response DTOs are defined in `packages/contracts` using Zod.
- [ ] **Fastify Type Provider:** Routes are registered with `fastify.withTypeProvider<ZodTypeProvider>()` and reference schemas from `@learnsphere/contracts`.
- [ ] **Client Form Validation:** Frontend forms use `react-hook-form` with `@hookform/resolvers/zod` referencing the exact same contract schema.
- [ ] **OpenAPI / Scalar Synchronization:** Route schemas include `tags`, `summary`, and explicit response codes (`200`, `201`, `400`, `401`, `403`, `404`).

---

## 6. Gate 5: TypeScript Strictness & Code Hygiene

- [ ] **Zero `any` Types:** No `any`, `as any`, or `as unknown as T` casts in application code.
- [ ] **Explicit Nullability:** Optional fields handled with proper TypeScript narrowing; non-null assertion operator (`!`) avoided.
- [ ] **Consistent Naming:**
  - Files: kebab-case (`course-policy.ts`, `tenant-context.ts`)
  - Identifiers: camelCase (`canPublishCourse`, `membershipId`)
  - Types/Components: PascalCase (`CourseResponse`, `CourseCard`)
  - DB Columns: snake_case (`tenant_id`, `created_at`)
- [ ] **Zero Lint/Formatting Errors:** Biome/ESLint passes with 0 errors and 0 warnings.

---

## 7. Gate 6: Database Migration & Persistence Safety

- [ ] **Additive Migrations:** Migration SQL files are strictly additive. Previously applied migration files have not been edited.
- [ ] **Indexes on Query Paths:** Queries filtering on `tenant_id` and another column (e.g., `status`, `created_at`) have matching composite indexes.
- [ ] **History & Soft Deletion:** Entities with historical records (grades, quiz attempts, enrollments) do not perform hard physical deletion; soft deletion or status transitions are used.
- [ ] **Local DB Reset Verified:** `pnpm db:reset` succeeds from scratch and cleanly seeds demo data.

---

## 8. Gate 7: Automated Testing & Verification Rigor

- [ ] **4-Point Isolation Matrix Verified:** Test suite includes:
  1. Authorized Success ($\rightarrow 200/201$)
  2. Role Denied ($\rightarrow 403$)
  3. Cross-Tenant IDOR ($\rightarrow 404$)
  4. Suspended / Inactive Actor ($\rightarrow 401/403$)
- [ ] **Real Execution Output Provided:** Terminal output showing passing test runner summary (e.g., `Tests: 14 passed, 14 total`) is attached.
- [ ] **Zero Silent Error Suppression:** No empty `catch {}` blocks or unhandled promise rejections in test or application code.
- [ ] **No Fragile Tooling:** Tests run fast locally with `fastify.inject()` without requiring external cloud test infrastructure or brittle visual snapshot tests.

---

## 9. Gate 8: User Interface & Visual States (If UI in Scope)

- [ ] **5 Mandatory UI States Handled:**
  1. Loading skeleton (no CLS / layout shift)
  2. Empty state (helpful message + primary CTA)
  3. Error state (user-friendly message + retry trigger)
  4. Populated data state
  5. Submitting state (spinner + disabled button)
- [ ] **Tenant Switcher Hygiene:** Tenant switching cleanly invalidates React Query cache (`queryClient.clear()`) and redirects to `/t/[newSlug]/dashboard`.
- [ ] **Accessibility (a11y):** Keyboard navigable, proper focus trap in modals, valid ARIA labels, WCAG AA color contrast.

---

## 10. Review Sign-Off Template

Reviewers copy and fill this sign-off block in the PR comments:

```markdown
### Code Review Assessment

- **Feature / Slice:** [e.g. C01 - Course Publishing]
- **Review Status:** [APPROVED / CHANGES REQUESTED]

#### Quality Gates Audit:
- [x] Multi-Tenant Isolation & IDOR Defense (Gate 1)
- [x] Architecture & Modular Monolith Boundaries (Gate 2)
- [x] Radical Simplicity & Anti-Bloat (Gate 3)
- [x] Triple Contract Alignment (Gate 4)
- [x] TypeScript Strictness & Zero `any` (Gate 5)
- [x] Database Migration & Reset Safety (Gate 6)
- [x] 4-Point Isolation Tests & Real Output (Gate 7)
- [x] 5 UI States & Tenant Switcher Hygiene (Gate 8)

#### Findings / Feedback:
- None. Clean vertical slice following all 16 core directives.
```
