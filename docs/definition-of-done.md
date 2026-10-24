# LearnSphere LMS — Definition of Done (DoD)

> **Mandate:** A feature or vertical slice is **NOT DONE** until every item in this checklist is satisfied and factually verified.  
> **Core Invariant:** Never claim a test passes, an API responds, or a migration succeeds without executing the CLI command and inspecting the output. Fabricated test results and silent error suppression are strictly forbidden.

---

## 1. Feature Completion Criteria Matrix

Before any feature slice can be merged or marked `DONE` in `docs/feature-roadmap.md`, it must fulfill all eight quality dimensions:

### 1.1 Multi-Tenancy & Authorization Invariants (CRITICAL - P0)
- [ ] **Immutable Tenant Key:** The entity schema explicitly contains a non-nullable `tenant_id` foreign key.
- [ ] **Engine-Level Composite Constraint:** Child entities enforce composite foreign keys `(tenant_id, parent_id)` in PostgreSQL.
- [ ] **Server-Verified Context:** The endpoint derives `tenant_id` exclusively from server-verified session context (`req.tenant.id`), never from untrusted client request bodies.
- [ ] **Cross-Tenant Attack Test (IDOR):** An automated test confirms that requesting this resource using a valid token from a different tenant returns `404 Not Found` (never 200, never 403).
- [ ] **Role Authorization:** Non-permitted roles receive `403 Forbidden` at the route boundary or policy check with deterministic error code.
- [ ] **Suspended Organization Check:** Suspended or archived tenants cannot execute mutations or view private resources.

### 1.2 Triple Contract Alignment
- [ ] **Shared Zod Contract:** Input parameters, query strings, and body payloads have strict Zod schemas defined in `packages/contracts`.
- [ ] **Output DTO:** Endpoints return explicit, typed DTOs. Internal database secrets, password hashes, and raw answer keys are stripped from responses.
- [ ] **OpenAPI / Scalar Registration:** Route is documented with `fastify-type-provider-zod` with tags, summaries, and schemas, viewable in Scalar docs (`/docs`).
- [ ] **Deterministic Error Envelopes:** Error responses match standard JSON structure (`code`, `message`, optional `errors`).

### 1.3 Persistence, Migration & Database Safety
- [ ] **Drizzle Schema:** Entity defined in `apps/api/src/db/schema.ts` with correct field types, nullable constraints, and indexes on `(tenant_id, ...)`.
- [ ] **Additive Migration:** Clean SQL migration file generated via `pnpm db:generate` and safely applied via `pnpm db:migrate`.
- [ ] **Seed Synchronization:** Local seed script (`pnpm db:seed`) updated if the feature introduces new baseline entities.
- [ ] **Soft Deletion / History Preservation:** Entities with historical attempts, grades, or enrollments use status flags (`status = 'ARCHIVED'`) or soft deletion rather than physical deletion.
- [ ] **Reset Verification:** Database resets cleanly from zero using `pnpm db:reset` without migration errors.

### 1.4 Automated Testing & Fact-Based Verification
- [ ] **Unit Tests:** Pure TypeScript domain policies tested in isolation with 100% policy branch coverage.
- [ ] **4-Point Isolation Matrix:** Automated integration tests passing:
  1. Authorized Success ($\rightarrow 200/201$)
  2. Role Denied ($\rightarrow 403$)
  3. Cross-Tenant IDOR ($\rightarrow 404$)
  4. Inactive / Suspended ($\rightarrow 401/403$)
- [ ] **Command Execution Transparency:** Test runner command executed (`pnpm test`), and the actual terminal output (test count, duration, exit code 0) is documented in the pull request or task report.
- [ ] **Zero Silent Errors:** No empty `catch {}` blocks or unhandled promise rejections exist in production or test code.

### 1.5 User Interface & Interactivity (If UI is in scope)
- [ ] **5 Core Interactive States Handled:** Component includes distinct, accessible states for:
  - 🔄 **Loading State:** Accessible skeleton loader matching layout.
  - 📭 **Empty State:** Descriptive message, icon, and actionable primary CTA.
  - ❌ **Error State:** Human-readable error banner with retry option; no raw stack traces.
  - ✅ **Populated State:** Real data rendered cleanly with responsive tables/cards.
  - ⏳ **Submitting State:** Buttons show loading spinners and are `disabled` to prevent duplicate clicks.
- [ ] **Form Validation:** Client forms use `react-hook-form` + Zod from `@learnsphere/contracts`, displaying inline field-level errors.
- [ ] **Tenant Switcher Hygiene:** Switching tenants invalidates TanStack Query caches, preventing stale visual leakage.
- [ ] **Accessibility (a11y):** Keyboard navigable, proper ARIA labels, semantic HTML elements, WCAG AA color contrast.

### 1.6 Code Quality, Strictness & Radical Simplicity
- [ ] **TypeScript Strictness:** Code compiles with zero TypeScript errors under strict mode (`pnpm typecheck`). Absolutely zero `any` types.
- [ ] **Zero Premature Bloat:** No generic repository layers (`BaseRepository<T>`), unnecessary service wrappers, or microservice message brokers.
- [ ] **Clean Linting:** Biome/ESLint passes with 0 errors and 0 warnings (`pnpm lint`).
- [ ] **No Hardcoded Secrets:** No secrets, test tokens, or credentials checked into git.

### 1.7 Documentation & Tracking
- [ ] **Roadmap Updated:** Feature row in `docs/feature-roadmap.md` updated from `PLANNED` or `IN_PROGRESS` to `DONE`.
- [ ] **Feature Spec Synced:** Target specification in `docs/features/` updated with actual endpoint paths and schema details.
- [ ] **ADR Recorded:** If an architectural change or new dependency was introduced, an ADR is committed in `docs/decisions/`.

### 1.8 Git Hygiene
- [ ] **Conventional Commit:** Commit message follows `feat(scope): ...` or `fix(scope): ...` format with scope matching workspace.
- [ ] **Atomic Changeset:** Changes are small, focused, and free of unrelated formatting or dependency changes.

---

## 2. Feature Acceptance & Sign-Off Template

When an AI agent or engineer finishes a vertical slice, they must produce the following verification summary:

```markdown
### Vertical Slice Sign-Off Report

- **Feature ID & Name:** [e.g. C01 - Course Lifecycle Management]
- **Target Roles:** [Tenant Admin, Instructor]
- **Changed Files:**
  - `packages/contracts/src/catalog/course.ts`
  - `apps/api/src/db/schema/courses.ts`
  - `apps/api/src/modules/catalog/policies/course-policy.ts`
  - `apps/api/src/modules/catalog/routes/courses.ts`
  - `apps/api/test/integration/catalog/course-isolation.test.ts`
  - `apps/web/src/app/t/[tenantSlug]/courses/page.tsx`
- **Database Migration:** `0004_add_courses_table.sql` (Verified composite FK)
- **Commands Executed & Results:**
  - `pnpm typecheck`: Exit Code 0 (0 errors)
  - `pnpm lint`: Exit Code 0 (0 errors)
  - `pnpm test apps/api/test/integration/catalog/course-isolation.test.ts`: Exit Code 0 (4/4 tests passed in 312ms)
- **Isolation Verification:** Confirmed cross-tenant request returns 404 Not Found.
- **5 UI States Tested:** Loading, Empty, Error, Populated, Submitting verified.
- **Roadmap Status:** `docs/feature-roadmap.md` updated to `DONE`.
```
