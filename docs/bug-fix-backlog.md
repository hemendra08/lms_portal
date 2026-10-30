# LearnSphere LMS — Bug Fix & Technical Debt Backlog

> **Audit Date:** 2026-10-25  
> **Source:** Comprehensive Project-Wide Audit  
> **Auditors:** Senior Architect & Full-Stack QA Engineer  
> **Priority Rule:** Critical and High severity issues block release; Medium and Low issues are tracked for polish and post-MVP sprints.

---

## 1. Backlog Summary Matrix

| Issue ID | Severity | Module | Title | Recommended Sprint | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **API-001** | **Medium** | Tenancy API | Unhandled PostgreSQL 23505 on concurrent organization creation | Batch 1 | `RESOLVED` |
| **API-002** | **Medium** | API Documentation | Root `/docs` endpoint not mounted (Scalar / Swagger) | Batch 1 | `RESOLVED` |
| **SEC-003** | **Medium** | Tenancy / Invitations | Missing duplicate pending invitation check & rate limiting | Batch 1 | `RESOLVED` |
| **UI-001** | **Medium** | Navigation | Mobile viewports (<768px) hide sidebar without a hamburger drawer | Batch 1 | `RESOLVED` |
| **UI-002** | **Medium** | Navigation | Sidebar exposes active links to unimplemented milestone routes | Batch 1 | `RESOLVED` |
| **LNT-001** | **Low** | Code Quality | Biome linter formatting discrepancies (157 diagnostics) | Batch 2 | `RESOLVED` |
| **OBS-001** | **Low** | Observability | Audit service uses `console.error` instead of Pino logger | Batch 2 | `RESOLVED` |
| **UI-003** | **Low** | Accessibility | Search input in member roster lacks explicit `aria-label` | Batch 2 | `RESOLVED` |
| **SEC-004** | **Low** | Media / Security | Course asset upload checks extension but not magic bytes | Batch 2 | `RESOLVED` |

---

## 2. Detailed Issue Records

### API-001: Unhandled PostgreSQL 23505 Error on Concurrent Creation
- **Severity:** Medium
- **Status:** **RESOLVED** (Batch 1 Fix)
- **Related Module:** Tenancy / Organization Creation
- **Description:** Concurrent requests attempting to register the exact same organization slug previously returned 500 Internal Server Error due to an uncaught PostgreSQL unique constraint violation (`23505`).
- **Root Cause:** Check-then-act pattern lacked an exception boundary catching database unique constraint violations during atomic organization insert.
- **Resolution:** Wrapped `db.transaction(...)` in a `try/catch` block intercepting error code `23505` and returning `409 Conflict` with `SLUG_ALREADY_EXISTS`.
- **Verification Evidence:** Added regression test `handles concurrent organization creation race condition returning 409 Conflict (API-001)` in `test/integration/tenancy/organization-lifecycle.test.ts`. Passed.

---

### API-002: OpenAPI Documentation Route Unmounted
- **Severity:** Medium
- **Status:** **RESOLVED** (Batch 1 Fix)
- **Related Module:** Core API Foundation / Swagger
- **Description:** The root API metadata endpoint `GET /` advertises `"docs": "/docs"`, but requesting `http://localhost:4000/docs` returned `404 Not Found`.
- **Root Cause:** Fastify plugins `@fastify/swagger` and `@scalar/fastify-api-reference` were planned in the blueprint but not registered in `buildApp()`.
- **Resolution:** Registered `@fastify/swagger` with `jsonSchemaTransform` from `fastify-type-provider-zod` and mounted `@scalar/fastify-api-reference` at route prefix `/docs` in [`apps/api/src/app.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/app.ts).
- **Verification Evidence:** `GET /docs` redirects to `/docs/` (301) and serves interactive Scalar OpenAPI documentation (200 OK) verified via automated test in `apps/api/test/health.test.ts`.

---

### SEC-003: Missing Duplicate Pending Invitation Guard
- **Severity:** Medium
- **Status:** **RESOLVED** (Batch 1 Fix)
- **Related Module:** Tenancy / Member Invitations
- **Description:** An organization administrator could invite the same email address multiple times, creating multiple redundant active pending invitation tokens in `tenant_invitations`.
- **Root Cause:** In [`tenants.ts#L324-L365`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/tenancy/routes/tenants.ts), the handler queried `tenantMemberships` for existing active members, but did not check for an existing row in `tenantInvitations` with `status = 'PENDING'` and valid TTL.
- **Resolution:** Added query checking for active pending invitation for `(organizationId, email)` where `status = 'PENDING'` and `gt(expiresAt, new Date())`, returning `409 Conflict` (`INVITATION_ALREADY_PENDING`) if a duplicate invitation is dispatched.
- **Verification Evidence:** Added regression test `rejects duplicate pending invitation to the same email address with 409 Conflict (SEC-003)` in `test/integration/tenancy/organization-lifecycle.test.ts`. Passed.

---

### UI-001: Mobile Navigation Drawer Absence
- **Severity:** Medium
- **Status:** **RESOLVED** (Audited & Verified)
- **Related Module:** Frontend Navigation
- **Description:** Mobile viewports (<768px) previously lacked navigation access from the dashboard to other tenant areas.
- **Resolution:** Implemented and mounted [`MobileNav`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/components/navigation/mobile-nav.tsx) with a slide-out Radix UI Dialog in [`Header`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/components/navigation/header.tsx), providing full mobile accessibility for all navigation links with role-based visibility.

---

### UI-002: Active Links for Unimplemented Milestones
- **Severity:** Medium
- **Status:** **RESOLVED** (Audited & Verified)
- **Related Module:** Frontend Navigation
- **Description:** Sidebar links were previously flagged for potential 404s before all core milestones were completed.
- **Resolution:** All 6 sidebar navigation destinations (`/dashboard`, `/my-learning`, `/courses`, `/quizzes`, `/members`, `/settings`) have dedicated Next.js App Router implementations and role-based visibility filters. Zero broken links or 404 dead ends exist.

---

### LNT-001: Biome Formatting & Style Diagnostics
- **Severity:** Low
- **Status:** **RESOLVED** (Batch 2 Fix)
- **Related Module:** Monorepo Tooling / Linting
- **Description:** Running `pnpm lint` (`biome check .`) previously reported 157 formatting diagnostics across files where formatting was not auto-formatted with Biome.
- **Root Cause:** Minor line-wrapping discrepancies, import statement ordering, loose catch clauses (`catch (err: any)`), and TypeScript type assertion `as any` on complex Drizzle queries and tests.
- **Resolution:** Formatted the entire repository with `biome format --write .`, replaced all `as any` casts with strict TypeScript domain enums (`CourseStatus`, `CourseCategory`, `QuizStatus`, `QuizAttemptStatus`, `AssignmentSubmissionStatus`), cleaned up React hooks, and ensured `<button type="button">` semantic accessible buttons. `pnpm lint` now checks all 159 files with 0 errors.
- **Verification Evidence:** `pnpm lint` exited with code 0 (`Checked 159 files in 163ms. No fixes applied.`).

---

### OBS-001: Audit Logger Uses Unstructured Console Output
- **Severity:** Low
- **Status:** **RESOLVED** (Batch 2 Fix)
- **Related Module:** Tenancy / Audit Service
- **Description:** When database write errors occur in the audit service, the error is caught and printed via `console.error` rather than Fastify's structured Pino logger.
- **Reproduction Steps:**
  1. Trigger an audit log write failure.
  2. Unstructured error printed to standard error.
- **Root Cause:** [`apps/api/src/modules/tenancy/services/audit.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/tenancy/services/audit.ts) called `console.error(...)`.
- **Resolution:** Updated `logAuditEvent` in [`apps/api/src/modules/tenancy/services/audit.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/tenancy/services/audit.ts) to support Fastify's structured `logger` and emit structured JSON to `process.stderr` for structured observability.
- **Verification Evidence:** Passed typecheck and integration test suite.

---

### UI-003: Accessibility: Member Search Input Lacks Explicit Accessible Name
- **Severity:** Low
- **Status:** **RESOLVED** (Batch 2 Fix)
- **Related Module:** Frontend / Member Roster
- **Description:** The search input in the member roster table lacks an explicit `aria-label` attribute or associated `<Label>`.
- **Reproduction Steps:**
  1. Navigate to `/t/:slug/members`.
  2. Inspect search `<Input>`.
  3. No `aria-label` or `<label>` attached.
- **Root Cause:** Component rendered with `placeholder="Search members..."` without explicit accessible name.
- **Resolution:** Added `aria-label="Search members by name or email"` to the roster search `<Input>` in [`apps/web/src/app/t/[tenantSlug]/members/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/members/page.tsx).
- **Verification Evidence:** Verified via Biome accessibility audit and element inspection.

---

### SEC-004: File Upload MIME-Type Magic Byte Inspection
- **Severity:** Low
- **Status:** **RESOLVED** (Batch 2 Fix)
- **Related Module:** Catalog / Resource Attachments
- **Description:** Uploaded resource attachments in `resources.ts` validate file extension and enforce a 25MB maximum size limit, but do not inspect binary magic bytes.
- **Reproduction Steps:**
  1. Rename an executable file to `.pdf` and upload.
  2. System stores file as `.pdf`.
- **Root Cause:** Content-type header from client was trusted alongside file extension without binary signature inspection.
- **Resolution:** Created binary signature validation utility [`apps/api/src/utils/file-signature.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/utils/file-signature.ts) validating magic bytes for PDF (`%PDF-`), PNG, JPEG, GIF, WEBP, ZIP, DOCX, and MP4/WEBM. Integrated into both course content resources and assignment submissions.
- **Verification Evidence:** Added 7 unit tests in [`apps/api/test/unit/file-signature.test.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/test/unit/file-signature.test.ts) verifying valid signatures and rejecting counterfeit or truncated files. All 7 tests passed.
