# Feature Specification: FEAT-CAT-01 Course Management & Lifecycle

> **Feature ID:** `FEAT-CAT-01`  
> **Related Blueprint IDs:** `C01`  
> **Module:** `catalog`  
> **Priority:** `BUILD NOW`  

---

## 1. Feature Name & Purpose
- **Feature Name:** Course Aggregate Management & Ownership
- **Purpose:** Allow instructors and administrators to create, edit metadata, archive, and govern courses within their organization, maintaining strict tenant ownership.

---

## 2. Priority & Phase
- **Priority:** `BUILD NOW (Priority 0 / Milestone M2)`
- **Implementation Status:** `PLANNED`

---

## 3. Actors & Required Permissions
- **Tenant Admin / Owner:** Create, edit, and archive any course in tenant (`courses:create`, `courses:edit_all`, `courses:archive`).
- **Instructor:** Create and edit assigned/owned courses (`courses:create`, `courses:edit_owned`).
- **Student:** View published courses in catalog (`courses:read_published`).

---

## 4. Functional Requirements
1. **FR-CAT-01.1:** Authorized user can create a course in `DRAFT` status with title, unique tenant slug, and description.
2. **FR-CAT-01.2:** Course carries an immutable `tenant_id` and an assigned `instructor_membership_id`.
3. **FR-CAT-01.3:** Course status lifecycle: `DRAFT` → `PUBLISHED` → `ARCHIVED`.
4. **FR-CAT-01.4:** Courses support optional thumbnail image URL and rich course description.
5. **FR-CAT-01.5:** Archiving a course prevents new enrollments while preserving historical student progress.

---

## 5. Detailed User Workflow
1. Instructor visits `/t/northstar/courses/new`.
2. Enters Course Title ("Quantum Physics Fundamentals").
3. System automatically generates candidate slug `quantum-physics-fundamentals`.
4. Instructor adds description and optional thumbnail URL.
5. Clicks "Create Course".
6. System inserts row into `courses` with `tenant_id = req.tenant.id` and `instructor_membership_id = req.membership.id`.
7. System redirects instructor to Curriculum Builder (`SCR-INS-03`).

---

## 6. UI Interactions & Component Behavior
- **Screen:** `SCR-INS-02` (Course Builder Overview), `SCR-ORG-04` (Admin Course Roster).
- **Slug Verification:** Debounced API check confirms slug is unique within the active tenant.
- **Status Indicator:** Visible badge on top right of editor (`DRAFT`, `PUBLISHED`, `ARCHIVED`).

---

## 7. Backend Business Rules
1. `tenant_id` is always derived from server context (`req.tenant.id`).
2. Slug must be unique within the tenant (`UNIQUE (tenant_id, slug)`). Two different tenants may each have a course with slug `intro-python`.
3. Archiving requires confirmation; physical deletion is prohibited once enrollments exist.

---

## 8. Database Relationships
- Table: `courses`
  - PK: `(tenant_id, id)`
  - FK: `tenant_id` references `organization(id)` ON DELETE CASCADE
  - FK: `instructor_membership_id` references `member(id)`

---

## 9. Proposed APIs
- `GET /api/v1/tenants/:slug/courses` — List courses (students see published; instructors/admins see all).
- `POST /api/v1/tenants/:slug/courses` — Create new course.
- `GET /api/v1/tenants/:slug/courses/:id` — Get course details.
- `PATCH /api/v1/tenants/:slug/courses/:id` — Update course metadata.
- `DELETE /api/v1/tenants/:slug/courses/:id` — Archive course.

---

## 10. Input Validation (Zod)
```typescript
export const CreateCourseSchema = z.object({
  title: z.string().trim().min(3).max(255),
  slug: z.string().trim().toLowerCase().min(3).max(128).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  description: z.string().trim().max(5000).optional(),
  thumbnailUrl: z.string().url().optional(),
});
```

---

## 11. Loading, Empty, Error, & Success States
- **Loading:** Course card skeleton grid.
- **Empty:** "No courses created yet. Click 'Create Course' to start authoring."
- **Error:** 409 Conflict if course slug is already used in this tenant.
- **Success:** Redirect to curriculum editor with success banner.

---

## 12. Edge Cases
- **Instructor Reassignment:** An Admin can reassign `instructor_membership_id` to another instructor in the same organization. Cross-tenant instructor assignment is blocked by composite foreign keys.

---

## 13. Tenant Isolation Requirements
- A course created in Northstar Academy is strictly invisible to Horizon Corp. Querying `/tenants/horizon/courses/:northstar-course-id` returns `404 Not Found`.

---

## 14. Test Scenarios
1. Instructor creates course in Tenant A; verify `tenant_id` matches Tenant A.
2. User from Tenant B queries course in Tenant A by UUID → receives 404 Not Found.
3. Two tenants successfully create courses with the exact same slug (`intro-ai`).
4. Instructor attempts to edit another instructor's course in same tenant → receives 403 Forbidden.

---

## 15. Acceptance Criteria
- [ ] Courses created with mandatory `tenant_id`.
- [ ] Composite primary key `(tenant_id, id)` enforced.
- [ ] Slugs unique per tenant.
- [ ] Instructor assignment checks enforced.
- [ ] Isolation tests pass.

---

## 16. Dependencies
- Prerequisites: `FEAT-ORG-01` (Organization Management), `FEAT-RBAC-01` (RBAC).

---

## 17. Deferred Enhancements
- Course cloning / templating — Phase `BUILD NEXT (P1)`.
- Course pricing & payment options — Phase `LATER (P2)`.
