# Feature Specification: FEAT-RBAC-01 Roles & Permissions Enforcement

> **Feature ID:** `FEAT-RBAC-01`  
> **Related Blueprint IDs:** `I02`  
> **Module:** `memberships`  
> **Priority:** `BUILD NOW`  

---

## 1. Feature Name & Purpose
- **Feature Name:** Two-Tiered Role-Based Access Control (RBAC)
- **Purpose:** Enforce perimeter role gates at the Fastify route layer and resource-ownership policies at the domain service layer to ensure users execute only authorized actions within their organization.

---

## 2. Priority & Phase
- **Priority:** `BUILD NOW (Priority 0 / Milestone M1)`
- **Implementation Status:** `PLANNED`

---

## 3. Actors & Required Permissions
- **All Actors:** Platform Super Admin, Org Owner, Org Admin, Instructor, Student, Mentor.
- **Enforcement:** Evaluated per route and per resource mutation.

---

## 4. Functional Requirements
1. **FR-RBAC-01.1:** Separate platform-level authorization (`users.platform_role`) from tenant-level authorization (`member.role`).
2. **FR-RBAC-01.2:** Tier 1: Fastify `preHandler` hook enforces minimum required role (e.g. `requireRole(['OWNER', 'ADMIN', 'INSTRUCTOR'])`).
3. **FR-RBAC-01.3:** Tier 2: Pure TypeScript domain policy functions evaluate contextual resource ownership (e.g. `canEditCourse(membership, course)`).
4. **FR-RBAC-01.4:** Non-permitted roles receive `403 Forbidden` (`INSUFFICIENT_PERMISSIONS`).
5. **FR-RBAC-01.5:** Instructors are restricted to editing only their assigned courses.

---

## 5. Detailed User Workflow
1. Instructor dispatches `PATCH /api/v1/tenants/northstar/courses/course-123`.
2. Tier 1 Guard: Fastify checks if `req.membership.role` is in `['OWNER', 'ADMIN', 'INSTRUCTOR']` → Passes.
3. Controller retrieves course record from database.
4. Tier 2 Policy: Service invokes `canEditCourse(req.membership, course)`.
5. Checks if `course.instructorMembershipId === req.membership.id`.
6. If true, mutation executes. If false, returns `403 Forbidden` (`COURSE_NOT_OWNED`).

---

## 6. UI Interactions & Component Behavior
- **Role-Aware Rendering:** Action buttons (e.g. "Edit Course", "Publish", "Delete") are conditionally rendered based on the client capability hook `useTenantPermissions()`.
- **Authoritative Backend:** A hidden button is never an authorization rule; direct API dispatches are strictly validated by Fastify.

---

## 7. Backend Business Rules
1. Platform Super Admin does not bypass tenant policies by default.
2. Tenant Admins and Owners can edit any course in their organization.
3. Students can never author or edit courses.

---

## 8. Database Relationships
- Evaluates `member.role` on the active membership.
- Checks `courses.instructor_membership_id` against `member.id`.

---

## 9. Proposed APIs
- Middleware hook: `requireRole(allowedRoles: TenantRole[])`.
- Domain policy functions in `apps/api/src/modules/*/policies/`.

---

## 10. Input Validation (Zod)
- Handled at route definition layer via `fastify-type-provider-zod`.

---

## 11. Loading, Empty, Error, & Success States
- **Error (Role Denial):** `403 Forbidden` with standardized error envelope:
  ```json
  { "error": { "code": "FORBIDDEN", "message": "You do not have permission to perform this action." } }
  ```

---

## 12. Edge Cases
- **Privilege Escalation:** If a student attempts to update their own role via body payload, the payload field is ignored or rejected by strict Zod schema parsing.

---

## 13. Tenant Isolation Requirements
- Roles are strictly scoped to the active organization. An Admin role in Organization A grants zero elevated privileges in Organization B.

---

## 14. Test Scenarios
1. Instructor edits owned course → 200 OK.
2. Instructor attempts to edit colleague's course → 403 Forbidden.
3. Student attempts to call course creation route → 403 Forbidden.
4. Tenant Admin edits any course in tenant → 200 OK.

---

## 15. Acceptance Criteria
- [ ] Two-tiered authorization model implemented.
- [ ] Instructor course assignment checks enforced.
- [ ] Privilege escalation strictly prevented.
- [ ] Automated authorization test matrix passes.

---

## 16. Dependencies
- Prerequisites: `FEAT-MEM-01` (Memberships).

---

## 17. Deferred Enhancements
- Fine-grained custom RBAC permission matrices — Phase `LATER (P2)`.
