---
name: backend-implementation
description: >-
  Use this skill when developing Fastify routes, domain services, authorization policies,
  or database access logic in apps/api and packages/contracts.
---

# Backend Implementation Skill

## 1. When to Use
Activate this skill when executing the backend slice of an approved feature plan in `apps/api/` and `packages/contracts/`.

## 2. Required Inputs & Documentation
- Approved feature plan from `feature-planning`.
- [`docs/backend-architecture.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/backend-architecture.md) — Fastify request lifecycle & transaction boundaries.
- [`docs/module-boundaries.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/module-boundaries.md) — Table ownership & forbidden cross-module writes.
- [`docs/api-conventions.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/api-conventions.md) — REST URL taxonomy & response envelopes.

## 3. Step-by-Step Implementation Workflow
1. **Contract Definition (`packages/contracts`):**
   - Define input schema and output DTO using Zod.
   - Export typed inference types (`z.infer<...>`).
2. **Database Layer (`apps/api/src/db`):**
   - Add/update table schema in `apps/api/src/db/schema/` using Drizzle ORM.
   - Ensure `tenant_id` and composite foreign keys are defined.
3. **Pure Domain Policy (`apps/api/src/modules/<module>/policies/`):**
   - Write pure TypeScript functions evaluating ownership (e.g. `canEditCourse(membership, course)`).
4. **Fastify Route & Handler (`apps/api/src/modules/<module>/routes.ts`):**
   - Register route with `fastify-type-provider-zod`.
   - Apply `verifyTenantContext` preHandler on all `/api/v1/tenants/:tenantSlug/*` routes.
   - Apply role gate `requireRole([...])`.
5. **Transactional Integrity:**
   - Wrap multi-table operations (e.g., scoring quiz, publishing course) inside `db.transaction(async (tx) => { ... })`.
6. **Automated Verification:**
   - Write integration tests in `apps/api/test/` asserting `200/201` for authorized success, `403` for role denial, and `404` for cross-tenant access.

## 4. Quality & Security Checkpoints
- [ ] Route handler is thin; domain rules reside in policies/services.
- [ ] All inputs validated via Zod schemas at route perimeter.
- [ ] Cross-tenant entity lookup returns `404 Not Found`.
- [ ] Answer keys or password hashes strictly omitted from response payloads.
- [ ] High-risk mutations write to `audit_events`.

## 5. Expected Outputs
- Zod contracts in `packages/contracts/`.
- Schema definitions and migration files in `apps/api/`.
- Route, policy, and service files in `apps/api/src/modules/<module>/`.
- Passing Vitest integration tests in `apps/api/test/`.

## 6. Completion Criteria
- Code compiles with zero TypeScript errors (`pnpm lint`).
- Automated tests pass with verified terminal output (`pnpm test`).

## 7. Actions the Agent Must Avoid
- ❌ Do NOT execute SQL mutations on tables owned by a different domain module.
- ❌ Do NOT trust `tenantId` from request bodies.
- ❌ Do NOT return `403 Forbidden` when a cross-tenant resource is requested (must return `404`).
- ❌ Do NOT claim tests passed without executing them.
