---
name: code-review-refactoring
description: Performs rigorous code reviews and targeted refactoring, ensuring radical simplicity, modular-monolith boundaries, zero premature bloat, strict TypeScript compliance, and multi-tenancy invariants.
---

# Code Review & Refactoring Skill

## 1. When to Use
Use this skill when:
- Reviewing pull requests, git diffs, or newly implemented vertical slices before merging.
- Conducting anti-bloat audits to eliminate dead code, redundant wrappers, or premature generic abstractions.
- Refactoring complex routines into clean, testable, pure domain policies.
- Ensuring compliance with the 16 Core Operating Directives in `AGENTS.md`.

Do **NOT** use for raw feature planning (use `feature-planning`) or generating initial vertical slices (use `backend-implementation` or `frontend-implementation`).

---

## 2. Required Inputs & Documentation
Agents executing this skill must inspect:
- [AGENTS.md (16 Core Directives)](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/AGENTS.md)
- [Module Boundaries](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/module-boundaries.md)
- [Tech Stack Ratification](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/tech-stack.md)
- [API Conventions](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/api-conventions.md)
- The exact git diff or changed files.

---

## 3. Step-by-Step Workflow

### Step 1: Inspect the Diff & Scope Check
1. Read modified and newly created files using file inspection tools.
2. Confirm scope alignment: Did this change pull in unauthorized dependencies, unratified libraries, or out-of-scope features (e.g. P2/P3 features like Stripe, Docker, K8s, Redis)?
3. Flag any unauthorized npm package additions immediately.

### Step 2: Tenant Isolation & Security Invariant Audit
1. Verify that `tenantId` is **NEVER** accepted from untrusted client bodies or URL query parameters.
2. Verify all database queries include `where(and(eq(table.tenantId, req.tenant.id), ...))`.
3. Verify that non-existent or cross-tenant resource lookups return `404 Not Found` (never 200, never 403).
4. Verify no secret tokens, passwords, or personal credentials are logged to Pino logs or browser console.

### Step 3: Architecture & Module Boundary Verification
1. Ensure the modular-monolith boundaries are preserved:
   - Module `catalog` does not directly mutate tables belonging to `assessment` or `enrollment`.
   - Cross-module interactions occur via exported contract interfaces or lightweight domain events, not tightly coupled database joins across disparate domain roots.
2. Check file placement:
   - Route definitions in `src/modules/<domain>/routes/`
   - Pure authorization policies in `src/modules/<domain>/policies/`
   - DTOs and validation schemas in `packages/contracts/src/`

### Step 4: Simplicity & Anti-Bloat Review (Ponytail Rule)
1. **Generic Repository Check:** Reject generic `BaseRepository<T>` abstractions. Drizzle queries should be written directly in domain services or route handlers using type-safe queries.
2. **Wrapper Elimination:** Remove one-line helper functions that wrap standard standard library or Drizzle functions without adding domain value.
3. **Over-engineering:** Verify microservices, event buses (RabbitMQ, Kafka), or unnecessary Redis caching layers have not been introduced.

### Step 5: Type Safety & Code Quality Check
1. Verify `tsconfig.json` `strict: true` compliance: Zero `any`, zero unvalidated `as unknown as T` type assertions.
2. Ensure all Fastify routes use `fastify.withTypeProvider<ZodTypeProvider>()`.
3. Check naming conventions:
   - kebab-case for file names (`tenant-context.ts`)
   - camelCase for functions and variables (`canEditCourse`)
   - PascalCase for components and types (`CourseCard`, `TenantResponse`)
   - snake_case for database columns (`tenant_id`, `created_at`)

### Step 6: Refactoring Execution (If Approved)
1. Apply targeted edits that simplify the logic without changing behavior.
2. Preserve all existing docstrings, explanatory comments, and test assertions.
3. Run test suite to verify refactored code passes 100% of tests.

---

## 4. Quality & Security Checkpoints
- [ ] **Tenant Isolation Invariant:** Zero raw SQL or queries omitting `tenant_id`.
- [ ] **No Dead Code:** No commented-out blocks, unused variables, or orphan imports.
- [ ] **No Secret Leaks:** No API keys or plain passwords in code or logs.
- [ ] **Tests Pass:** All unit and integration tests pass cleanly after refactoring.

---

## 5. Expected Outputs
A structured Code Review & Refactoring Report:
```markdown
### Code Review & Refactoring Report: <PR / Commit / Feature>
- **Files Reviewed:**
  - `apps/api/src/modules/catalog/routes/courses.ts`
  - `packages/contracts/src/catalog/course.ts`
- **Tenant Isolation Check:** [Pass] All queries scoped by `req.tenant.id`.
- **Anti-Bloat / Simplicity:** [Pass] Direct Drizzle queries used, no generic repository layers.
- **TypeScript / Type Safety:** [Pass] Zero `any`, Zod type provider active.
- **Refactoring Applied:**
  - Extracted inline permission checks to `modules/catalog/policies/course-policy.ts`.
  - Removed redundant `CourseResponseWrapper` class in favor of plain Zod schema.
- **Verification:** Test suite executed; 12/12 integration tests pass.
```

---

## 6. Completion Criteria
- Code adheres to modular-monolith boundaries.
- Zero architectural regressions or security leaks.
- All test suites pass without modification to test expectations.
- Code is simpler, cleaner, and strictly typed.

---

## 7. Actions the Agent Must Avoid
- ❌ Do NOT approve generic repository patterns or over-abstracted layers.
- ❌ Do NOT approve `any` types or suppressed ESLint/TypeScript warnings.
- ❌ Do NOT swap approved libraries (e.g. suggesting Prisma, Redux, tRPC, NestJS).
- ❌ Do NOT alter database schemas or business behavior during a refactoring pass without explicit user permission.
