# LearnSphere LMS — Bug Fix & Technical Debt Backlog

> **Audit Date:** 2026-10-25  
> **Source:** Comprehensive Project-Wide Audit  
> **Auditors:** Senior Architect & Full-Stack QA Engineer  
> **Priority Rule:** Critical and High severity issues block release; Medium and Low issues are tracked for polish and post-MVP sprints.

---

## 1. Backlog Summary Matrix

| Issue ID | Severity | Module | Title | Recommended Sprint |
| :--- | :--- | :--- | :--- | :--- |
| **API-002** | **Medium** | API Documentation | Root `/docs` endpoint not mounted (Scalar / Swagger) | Polish Sprint |
| **SEC-003** | **Medium** | Tenancy / Invitations | Missing duplicate pending invitation check & rate limiting | Polish Sprint |
| **LNT-001** | **Low** | Code Quality | Biome linter formatting discrepancies (157 diagnostics) | Polish Sprint |
| **OBS-001** | **Low** | Observability | Audit service uses `console.error` instead of Pino logger | Polish Sprint |
| **UI-003** | **Low** | Accessibility | Search input in member roster lacks explicit `aria-label` | Polish Sprint |
| **SEC-004** | **Low** | Media / Security | Course asset upload checks extension but not magic bytes | Post-MVP |

---

## 2. Detailed Issue Records

### API-002: OpenAPI Documentation Route Unmounted
- **Severity:** Medium
- **Related Module:** Core API Foundation / Swagger
- **Description:** The root API metadata endpoint `GET /` advertises `"docs": "/docs"`, but requesting `http://localhost:4000/docs` returns `404 Not Found`.
- **Reproduction Steps:**
  1. Start Fastify server (`pnpm --filter @learnsphere/api dev`).
  2. Request `curl -i http://localhost:4000/docs`.
  3. Server responds with `{"message":"Route GET:/docs not found","error":"Not Found","statusCode":404}`.
- **Root Cause:** Fastify plugin `@fastify/swagger` and `@scalar/fastify-api-reference` were planned in the blueprint but not registered in `buildApp()`.
- **Recommended Fix:** Register `@fastify/swagger` and `@scalar/fastify-api-reference` in [`apps/api/src/app.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/app.ts).
- **Related Files:** [`apps/api/src/app.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/app.ts).
- **Verification Evidence:** `GET /` returns `{ "name": "LearnSphere API", "version": "0.1.0", "status": "active", "docs": "/docs" }`.

---

### SEC-003: Missing Duplicate Pending Invitation Guard
- **Severity:** Medium
- **Related Module:** Tenancy / Member Invitations
- **Description:** An organization administrator can invite the same email address multiple times, creating multiple active pending invitation tokens in `tenant_invitations`.
- **Reproduction Steps:**
  1. Authenticate as Organization Owner in Tenant A.
  2. Send invitation to `user@example.com` (`POST /api/v1/t/:slug/members/invite`).
  3. Send a second invitation to the exact same email address without waiting for acceptance.
  4. Response returns 201 Created with a second token.
- **Root Cause:** In [`tenants.ts#L324-L365`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/tenancy/routes/tenants.ts), the handler queries `tenantMemberships` for existing active members, but does not check for an existing row in `tenantInvitations` with `status = 'PENDING'`.
- **Recommended Fix:** Add check `eq(tenantInvitations.status, 'PENDING')` for `(organizationId, email)` and return `409 Conflict` if an active invitation already exists.
- **Related Files:** [`apps/api/src/modules/tenancy/routes/tenants.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/tenancy/routes/tenants.ts).

---

### LNT-001: Biome Formatting & Style Diagnostics
- **Severity:** Low
- **Related Module:** Monorepo Tooling / Linting
- **Description:** Running `pnpm lint` (`biome check .`) reports 157 formatting diagnostics across files where formatting was not auto-formatted with Biome.
- **Reproduction Steps:**
  1. Run `pnpm lint`.
  2. Command outputs `Found 157 errors` and fails with exit code 1.
- **Root Cause:** Minor line-wrapping discrepancies, import statement ordering, and TypeScript type assertion `as any` on complex Drizzle queries.
- **Recommended Fix:** Run `pnpm format` (`biome format --write .`) to resolve formatting, and refine Drizzle row types to eliminate `as any`.
- **Related Files:** All monorepo files.

---

### OBS-001: Audit Logger Uses Unstructured Console Output
- **Severity:** Low
- **Related Module:** Tenancy / Audit Service
- **Description:** When database write errors occur in the audit service, the error is caught and printed via `console.error` rather than Fastify's structured Pino logger.
- **Reproduction Steps:**
  1. Trigger an audit log write failure.
  2. Unstructured error printed to standard error.
- **Root Cause:** [`apps/api/src/modules/tenancy/services/audit.ts#L29`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/tenancy/services/audit.ts#L29) calls `console.error(...)`.
- **Recommended Fix:** Pass Fastify instance logger or import Pino logger for structured JSON output.
- **Related Files:** [`apps/api/src/modules/tenancy/services/audit.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/tenancy/services/audit.ts).

---

### UI-003: Accessibility: Member Search Input Lacks Explicit Accessible Name
- **Severity:** Low
- **Related Module:** Frontend / Member Roster
- **Description:** The search input in the member roster table lacks an explicit `aria-label` attribute or associated `<Label>`.
- **Reproduction Steps:**
  1. Navigate to `/t/:slug/members`.
  2. Inspect search `<Input>`.
  3. No `aria-label` or `<label>` attached.
- **Root Cause:** Component rendered with `placeholder="Search members..."` without explicit accessible name.
- **Recommended Fix:** Add `aria-label="Search members by name or email"` to `<Input>`.
- **Related Files:** [`apps/web/src/app/t/[tenantSlug]/members/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/members/page.tsx).

---

### SEC-004: File Upload MIME-Type Magic Byte Inspection
- **Severity:** Low
- **Related Module:** Catalog / Resource Attachments
- **Description:** Uploaded resource attachments in `resources.ts` validate file extension and enforce a 25MB maximum size limit, but do not inspect binary magic bytes.
- **Reproduction Steps:**
  1. Rename an executable file to `.pdf` and upload.
  2. System stores file as `.pdf`.
- **Root Cause:** Content-type header from client is trusted alongside file extension.
- **Recommended Fix:** Add `file-type` package to verify file header magic bytes prior to writing to disk.
- **Related Files:** [`apps/api/src/modules/catalog/routes/resources.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/catalog/routes/resources.ts).
