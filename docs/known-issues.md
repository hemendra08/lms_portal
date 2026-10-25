# LearnSphere LMS — Known Issues & Technical Debt Registry

> **Document Version:** 1.0  
> **Status:** Active Tracking Registry  
> **Audience:** Core Engineering, Security Reviewers, QA Leads  
> **Maintenance Rule:** Every unresolved finding identified during architectural audits or testing must be recorded here with an assigned resolution milestone.

---

## 1. Active Issues Summary

| Issue ID | Severity | Area | Title | Scheduled Resolution | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **SEC-001** | **High** | Tenancy API | Non-atomic organization creation & initial owner membership insert | M08 (Immediate) | `RESOLVED` |
| **SEC-002** | **High** | Tenancy API | Non-atomic invitation acceptance & membership creation | M08 (Immediate) | `RESOLVED` |
| **SEC-003** | **Medium** | Invitations | Missing duplicate pending invitation check & rate limiting | Batch 1 | `RESOLVED` |
| **API-001** | **Medium** | Tenancy API | Unhandled PostgreSQL 23505 error on concurrent organization creation | Batch 1 | `RESOLVED` |
| **API-002** | **Medium** | API Docs | Root metadata advertises `/docs` but Scalar/Swagger UI is not mounted | Batch 1 | `RESOLVED` |
| **UI-001** | **Medium** | Navigation | Mobile viewports (<768px) hide sidebar without a hamburger drawer | Batch 1 | `RESOLVED` |
| **UI-002** | **Medium** | Navigation | Sidebar exposes active links to unimplemented milestone routes | Batch 1 | `RESOLVED` |
| **UI-003** | **Low** | Accessibility | Roster search input lacks explicit `aria-label` attribute | Batch 2 | `OPEN` |
| **OBS-001** | **Low** | Observability | Audit service uses `console.error` instead of Pino structured logging | Batch 2 | `OPEN` |
| **DB-001** | **Low** | Database | Redundant column `active_organization_id` in `sessions` table | Backlog | `DOCUMENTED` |

---

## 2. Issue Details & Mitigation Strategies

### SEC-001: Non-Atomic Organization Creation & Ownership Assignment
- **Severity:** High
- **Status:** **RESOLVED** (Milestone 08)
- **Component:** [`apps/api/src/modules/tenancy/routes/tenants.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/tenancy/routes/tenants.ts)
- **Resolution:** Refactored organization creation and owner membership creation to execute inside `await db.transaction(async (tx) => ...)`. Atomic rollback guarantees zero orphaned organizations.

---

### SEC-002: Non-Atomic Invitation Acceptance
- **Severity:** High
- **Status:** **RESOLVED** (Milestone 08)
- **Component:** [`apps/api/src/modules/tenancy/routes/tenants.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/tenancy/routes/tenants.ts)
- **Resolution:** Refactored invitation acceptance, membership upsert, and invitation status update to run inside `await db.transaction(...)`. Tokens cannot be reused or left in an inconsistent state.

---

### SEC-003: Missing Duplicate Pending Invitation Guard
- **Severity:** Medium
- **Status:** **RESOLVED** (Batch 1 Fix)
- **Component:** [`apps/api/src/modules/tenancy/routes/tenants.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/tenancy/routes/tenants.ts)
- **Impact:** Admins can send multiple invitations to the same email address, producing multiple pending tokens for one user.
- **Root Cause:** Validation only inspected active `tenantMemberships`, neglecting pending rows in `tenantInvitations`.
- **Resolution:** Added query checking for active pending invitation for `(organizationId, email)` where `status = 'PENDING'` and `gt(expiresAt, new Date())`. Dispatches `409 Conflict` (`INVITATION_ALREADY_PENDING`) if a duplicate invitation is attempted. Verified via automated regression test.

---

### API-001: Unhandled PostgreSQL 23505 Error on Concurrent Creation
- **Severity:** Medium
- **Status:** **RESOLVED** (Batch 1 Fix)
- **Component:** [`apps/api/src/modules/tenancy/routes/tenants.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/tenancy/routes/tenants.ts)
- **Impact:** Concurrent requests attempting to register the exact same organization slug previously returned 500 Internal Server Error instead of 409 Conflict.
- **Root Cause:** Check-then-act pattern without error boundary handling PostgreSQL unique constraint violations (`code === '23505'`).
- **Resolution:** Wrapped `db.transaction(...)` in an exception boundary that intercepts PostgreSQL error code `23505` and returns `409 Conflict` (`SLUG_ALREADY_EXISTS`). Verified with concurrent execution regression test.

---

### API-002: OpenAPI Documentation Route Unmounted
- **Severity:** Medium
- **Status:** **RESOLVED** (Batch 1 Fix)
- **Component:** [`apps/api/src/app.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/app.ts)
- **Impact:** Visiting `http://localhost:4000/docs` previously returned `404 Not Found`.
- **Root Cause:** `@fastify/swagger` and `@scalar/fastify-api-reference` were planned in the blueprint but not registered in `buildApp()`.
- **Resolution:** Registered `@fastify/swagger` and `@scalar/fastify-api-reference` in `buildApp()`. Verified via automated tests checking 301 redirect and 200 HTML response at `/docs/`.

---

### UI-001: Mobile Navigation Drawer Absence
- **Severity:** Medium
- **Status:** **RESOLVED** (Audited & Verified)
- **Component:** [`apps/web/src/components/navigation/header.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/components/navigation/header.tsx), [`apps/web/src/components/navigation/mobile-nav.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/components/navigation/mobile-nav.tsx)
- **Resolution:** Implemented and mounted `MobileNav` Radix UI Dialog slide-out drawer inside `Header`. Provides complete navigation access with role-based link filtering for mobile screens (<768px).

---

### UI-002: Active Links for Unimplemented Milestones
- **Severity:** Medium
- **Status:** **RESOLVED** (Audited & Verified)
- **Component:** [`apps/web/src/components/navigation/sidebar.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/components/navigation/sidebar.tsx)
- **Resolution:** All 6 sidebar navigation links point to fully implemented, active Next.js App Router pages (`/dashboard`, `/my-learning`, `/courses`, `/quizzes`, `/members`, `/settings`) with proper role filters. No dead links remain.

---

### UI-003: Accessibility: Search Input Lacks Explicit Accessible Label
- **Severity:** Low
- **Component:** [`apps/web/src/app/t/[tenantSlug]/members/page.tsx#L168`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/members/page.tsx#L168)
- **Impact:** Screen readers do not announce an accessible name for the search input in the member roster table.
- **Root Cause:** Missing `aria-label` attribute on `<Input>`.
- **Resolution Plan:** Add `aria-label="Search members by name or email"`.

---

### OBS-001: Audit Service Uses Unstructured Console Logging
- **Severity:** Low
- **Component:** [`apps/api/src/modules/tenancy/services/audit.ts#L29`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/tenancy/services/audit.ts#L29)
- **Impact:** Audit failure messages are printed as raw text instead of structured JSON via Pino.
- **Root Cause:** Standalone function does not receive Fastify logger instance.
- **Resolution Plan:** Inject logger instance into `logAuditEvent`.

---

### DB-001: Redundant `activeOrganizationId` Column in Sessions
- **Severity:** Low
- **Component:** [`packages/db/src/schema/auth.ts#L29`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/db/src/schema/auth.ts#L29)
- **Impact:** Column remains `NULL` for all sessions; zero functional impact.
- **Root Cause:** Standard Better Auth session column from initial template; LearnSphere intentionally resolves tenant context from `:tenantSlug` to support multi-tab tenant access.
- **Resolution Plan:** Keep as optional or deprecate in future migration cleanup.
