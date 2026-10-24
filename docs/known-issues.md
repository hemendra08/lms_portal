# LearnSphere LMS — Known Issues & Technical Debt Registry

> **Document Version:** 1.0  
> **Status:** Active Tracking Registry  
> **Audience:** Core Engineering, Security Reviewers, QA Leads  
> **Maintenance Rule:** Every unresolved finding identified during architectural audits or testing must be recorded here with an assigned resolution milestone.

---

## 1. Active Issues Summary

| Issue ID | Severity | Area | Title | Scheduled Resolution | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **SEC-001** | **High** | Tenancy API | Non-atomic organization creation & initial owner membership insert | M08 (Immediate) | `SCHEDULED` |
| **SEC-002** | **High** | Tenancy API | Non-atomic invitation acceptance & membership creation | M08 (Immediate) | `SCHEDULED` |
| **SEC-003** | **Medium** | Invitations | Missing duplicate pending invitation check & rate limiting | M08 | `OPEN` |
| **API-001** | **Medium** | Tenancy API | Unhandled PostgreSQL 23505 error on concurrent organization creation | M08 | `OPEN` |
| **API-002** | **Medium** | API Docs | Root metadata advertises `/docs` but Scalar/Swagger UI is not mounted | M08 | `OPEN` |
| **UI-001** | **Medium** | Navigation | Mobile viewports (<768px) hide sidebar without a hamburger drawer | M08 | `OPEN` |
| **UI-002** | **Medium** | Navigation | Sidebar exposes active links to unimplemented milestone routes (`/courses`, `/settings`) | M08 | `OPEN` |
| **UI-003** | **Low** | Accessibility | Roster search input lacks explicit `aria-label` attribute | M08 | `OPEN` |
| **OBS-001** | **Low** | Observability | Audit service uses `console.error` instead of Pino structured logging | Backlog | `OPEN` |
| **DB-001** | **Low** | Database | Redundant column `active_organization_id` in `sessions` table | Backlog | `DOCUMENTED` |

---

## 2. Issue Details & Mitigation Strategies

### SEC-001: Non-Atomic Organization Creation & Ownership Assignment
- **Severity:** High
- **Component:** [`apps/api/src/modules/tenancy/routes/tenants.ts#L71-L89`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/tenancy/routes/tenants.ts#L71-L89)
- **Impact:** An uncaught failure during the membership insert after creating an organization leaves an orphaned tenant with no owner and no active members.
- **Root Cause:** Multiple Drizzle database calls executed sequentially outside an explicit `db.transaction()` block.
- **Workaround:** Currently, local development has low concurrency and rare network partitions; database state can be cleaned manually via SQL if an insert aborts.
- **Resolution Plan:** Refactor route handler to wrap `tx.insert(organizations)` and `tx.insert(tenantMemberships)` in `db.transaction()`.

---

### SEC-002: Non-Atomic Invitation Acceptance
- **Severity:** High
- **Component:** [`apps/api/src/modules/tenancy/routes/tenants.ts#L450-L473`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/tenancy/routes/tenants.ts#L450-L473)
- **Impact:** If `tenantInvitations` status update fails, membership is granted but the invitation token remains `'PENDING'`, allowing theoretical replay.
- **Root Cause:** Membership upsert and invitation status update are not wrapped in a database transaction.
- **Workaround:** Invitations are checked for user email matching and token hash uniqueness, reducing exploitability.
- **Resolution Plan:** Wrap both queries in `db.transaction()` during Milestone 08 kickoff.

---

### SEC-003: Missing Duplicate Pending Invitation Guard
- **Severity:** Medium
- **Component:** [`apps/api/src/modules/tenancy/routes/tenants.ts#L324-L365`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/tenancy/routes/tenants.ts#L324-L365)
- **Impact:** Admins can send multiple invitations to the same email address, producing multiple pending tokens for one user.
- **Root Cause:** Validation only inspects active `tenantMemberships`, neglecting pending rows in `tenantInvitations`.
- **Workaround:** Membership acceptance uses `onConflictDoUpdate` so accepting any token safely updates the single membership row.
- **Resolution Plan:** Add query checking for active pending invitation for `(organizationId, email)` before inserting.

---

### API-001: Unhandled PostgreSQL 23505 Error on Concurrent Creation
- **Severity:** Medium
- **Component:** [`apps/api/src/modules/tenancy/routes/tenants.ts#L53-L65`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/tenancy/routes/tenants.ts#L53-L65)
- **Impact:** Concurrent requests attempting to register the exact same organization slug return 500 Internal Server Error instead of 409 Conflict.
- **Root Cause:** Check-then-act pattern without error boundary handling PostgreSQL unique constraint violations (`code === '23505'`).
- **Workaround:** Slug collision pre-check handles standard serial requests accurately.
- **Resolution Plan:** Add database error handler intercepting PostgreSQL error `23505` and converting it to `409 Conflict`.

---

### API-002: OpenAPI Documentation Route Unmounted
- **Severity:** Medium
- **Component:** [`apps/api/src/app.ts#L57-L64`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/app.ts#L57-L64)
- **Impact:** Visiting `http://localhost:4000/docs` yields `404 Not Found`.
- **Root Cause:** `@fastify/swagger` and `@scalar/fastify-api-reference` were planned in the blueprint but not yet registered in `buildApp()`.
- **Workaround:** Fastify route schemas and Zod contracts are strictly maintained in code and visible in `packages/shared/src/tenancy.ts`.
- **Resolution Plan:** Register `@fastify/swagger` and `@scalar/fastify-api-reference` plugin in `apps/api/src/app.ts`.

---

### UI-001: Mobile Navigation Drawer Absence
- **Severity:** Medium
- **Component:** [`apps/web/src/components/navigation/sidebar.tsx#L48`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/components/navigation/sidebar.tsx#L48)
- **Impact:** On mobile devices (<768px), the sidebar is hidden, leaving users on `/t/[slug]/dashboard` without a direct way to navigate to `/t/[slug]/members`.
- **Root Cause:** Mobile navigation drawer/sheet was deferred during initial shell scaffolding.
- **Workaround:** Users can access members via the "Manage Members" CTA button on the dashboard.
- **Resolution Plan:** Add Radix UI Sheet component for mobile viewport navigation in `Header`.

---

### UI-002: Active Links for Unimplemented Milestones
- **Severity:** Medium
- **Component:** [`apps/web/src/components/navigation/sidebar.tsx#L27-L45`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/components/navigation/sidebar.tsx#L27-L45)
- **Impact:** Clicking "Course Catalog" or "Organization Settings" navigates to the 404 page.
- **Root Cause:** Sidebar links were added in anticipation of Milestone 08.
- **Workaround:** Noted as expected until M08 delivery.
- **Resolution Plan:** Provide milestone placeholder cards or append a "(Coming Soon)" badge to upcoming routes.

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
