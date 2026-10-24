# Feature Specification: FEAT-ORG-01 Organization Management

> **Feature ID:** `FEAT-ORG-01`  
> **Related Blueprint IDs:** `T01`, `T03`  
> **Module:** `tenancy`  
> **Priority:** `BUILD NOW`  

---

## 1. Feature Name & Purpose
- **Feature Name:** Organization Lifecycle & Tenant Management
- **Purpose:** Enable Platform Super Administrators to create, configure, inspect, suspend, and archive customer organizations (tenants), providing the root administrative boundary for multi-tenancy.

---

## 2. Priority & Phase
- **Priority:** `BUILD NOW (Priority 0 / Milestone M1)`
- **Implementation Status:** `PLANNED`

---

## 3. Actors & Required Permissions
- **Platform Super Admin:** Full platform-level governance (`platform:tenants:create`, `platform:tenants:list`, `platform:tenants:update_status`).
- **Organization Owner:** View own organization metadata (`tenant:settings:read`, `tenant:settings:update`).
- **Other Roles:** No platform access.

---

## 4. Functional Requirements
1. **FR-ORG-01.1:** Platform Super Admin can provision a new tenant with a display name, unique URL slug, and an initial Owner account.
2. **FR-ORG-01.2:** System validates that tenant slug is globally unique, URL-safe, and lowercase.
3. **FR-ORG-01.3:** System manages tenant status transitions: `DRAFT` → `ACTIVE` → `SUSPENDED` → `ARCHIVED`.
4. **FR-ORG-01.4:** When a tenant is `SUSPENDED`, all API access to that tenant's routes immediately returns `404 Not Found`.
5. **FR-ORG-01.5:** Organization records must never be hard-deleted if they contain course, user, or audit history.

---

## 5. Detailed User Workflow
1. Platform Super Admin logs in and navigates to `/platform/tenants`.
2. Admin clicks "New Organization" and enters "Northstar Academy of Science" and slug "northstar".
3. Admin supplies the Owner's email (`dean@northstar.edu`) and name.
4. System executes a single database transaction:
   - Inserts `organization` row with status `ACTIVE`.
   - Provisions or links global `user` record.
   - Inserts `member` row with role `OWNER`.
   - Inserts default `tenant_settings`.
   - Writes an append-only audit event (`TENANT_CREATED`).
5. System displays the created tenant and generates a secure onboarding invitation link for the owner.

---

## 6. UI Interactions & Component Behavior
- **Screen:** `SCR-PLT-02` (Directory) & `SCR-PLT-03` (Creation).
- **Slug Input:** Live typing in Name auto-populates slug; debounced slug availability indicator displays green checkmark or red warning.
- **Status Badges:** `ACTIVE` (Emerald), `SUSPENDED` (Amber), `ARCHIVED` (Slate).
- **Action Menu:** "Suspend Organization" triggers a confirmation dialog requiring the admin to type the organization slug to confirm.

---

## 7. Backend Business Rules
1. Slug format must match `^[a-z0-9]+(?:-[a-z0-9]+)*$` (length: 3–64 characters).
2. Reserved slugs are blocked: `api`, `admin`, `platform`, `login`, `logout`, `settings`, `support`.
3. Inactive/Suspended organizations immediately fail closed at the Fastify `preHandler` hook.

---

## 8. Database Relationships
- Table: `organization` (PK: `id UUID`)
- Parent to: `member`, `courses`, `enrollments`, `quizzes`, `tenant_settings`, `audit_events`.
- Invariant: Cascade deletion is strictly disabled on production environments.

---

## 9. Proposed APIs
- `GET /api/v1/platform/tenants` — List organizations (paginated, filterable by status).
- `POST /api/v1/platform/tenants` — Create organization.
- `GET /api/v1/platform/tenants/:id` — Inspect organization metadata.
- `PATCH /api/v1/platform/tenants/:id/status` — Update lifecycle status (`ACTIVE`, `SUSPENDED`, `ARCHIVED`).

---

## 10. Input Validation (Zod)
```typescript
export const CreateTenantSchema = z.object({
  name: z.string().trim().min(3).max(255),
  slug: z.string().trim().toLowerCase().min(3).max(64).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  ownerEmail: z.string().trim().email().toLowerCase(),
  ownerName: z.string().trim().min(2).max(255),
});
```

---

## 11. Loading, Empty, Error, & Success States
- **Loading:** Skeleton rows on table; pending spinner on submit button.
- **Empty:** Clean vector icon + "No organizations found".
- **Error:** 409 Conflict if slug taken ("The organization slug 'northstar' is already in use").
- **Success:** Green toast confirmation + redirection to organization detail view.

---

## 12. Edge Cases
- **Simultaneous Creation with Same Slug:** PostgreSQL unique constraint `uq_organization_slug` guarantees atomicity; second transaction receives 409.
- **Owner Already Has an Account:** User record is re-used; a new `member` record with role `OWNER` is attached to the new organization.

---

## 13. Tenant Isolation Requirements
- This is a **Platform-Scoped** feature. Tenant members (even Tenant Admins) receive `403 Forbidden` if attempting to query platform tenant management endpoints.

---

## 14. Test Scenarios
1. Super Admin successfully provisions tenant with valid slug and owner.
2. Provisioning fails with 409 when slug already exists.
3. Tenant Admin from Organization A attempts to call `GET /api/v1/platform/tenants` → receives `403 Forbidden`.
4. Suspended organization member attempts API call → receives `404 Not Found`.

---

## 15. Acceptance Criteria
- [ ] Platform admin can create organizations through UI and API.
- [ ] Database enforces unique slug constraint.
- [ ] Owner membership is provisioned atomically in the same transaction.
- [ ] Suspending a tenant instantly blocks all student/instructor actions in that tenant.
- [ ] Automated security tests pass verifying role restriction.

---

## 16. Dependencies
- Prerequisites: Milestone M0 Database setup & Better Auth base tables.

---

## 17. Deferred Enhancements
- Custom domain mapping (`learn.client.com`) — Phase `LATER (P2)`.
- Self-service credit card tenant sign-up — Phase `LATER (P2)`.
