# Feature Specification: FEAT-CAT-03 Content Publishing Lifecycle

> **Feature ID:** `FEAT-CAT-03`  
> **Related Blueprint IDs:** `C01`, `C04`  
> **Module:** `catalog`  
> **Priority:** `BUILD NOW`  

---

## 1. Feature Name & Purpose
- **Feature Name:** Course Publishing & Readiness Gate
- **Purpose:** Provide an atomic publishing workflow that validates course completeness before transitioning from `DRAFT` to `PUBLISHED`, ensuring students only see complete learning material.

---

## 2. Priority & Phase
- **Priority:** `BUILD NOW (Priority 0 / Milestone M2)`
- **Implementation Status:** `PLANNED`

---

## 3. Actors & Required Permissions
- **Tenant Admin / Owner:** Can publish any course in tenant (`courses:publish`).
- **Instructor:** Can publish assigned courses if allowed by tenant policy (`courses:publish`).

---

## 4. Functional Requirements
1. **FR-CAT-03.1:** A course cannot be published unless it contains at least one module and at least one published lesson.
2. **FR-CAT-03.2:** Publishing transitions `courses.status` from `DRAFT` to `PUBLISHED`.
3. **FR-CAT-03.3:** Published courses immediately appear in the student-facing catalog (`/t/:slug/catalog`).
4. **FR-CAT-03.4:** Instructors can unpublish (revert to `DRAFT`) only if no active student enrollments exist.
5. **FR-CAT-03.5:** Course publishing is recorded in the immutable audit log.

---

## 5. Detailed User Workflow
1. Instructor reviews course in Course Builder (`/t/northstar/courses/:id/edit`).
2. Readiness checklist shows:
   - [x] Course title & description present
   - [x] At least 1 module present
   - [x] At least 1 lesson present
3. Instructor clicks "Publish Course".
4. System executes transactional validation:
   - Verifies completeness criteria.
   - Updates `status = 'PUBLISHED'`.
   - Inserts audit log entry.
5. Header status badge updates to `PUBLISHED` (Emerald).
6. Students in Northstar can now view and enroll in the course.

---

## 6. UI Interactions & Component Behavior
- **Screen:** `SCR-INS-02` (Course Builder Overview).
- **Publish Button:** If checklist is incomplete, button is disabled with tooltip explaining missing requirements (e.g. "Add at least one lesson before publishing").
- **Confirmation Modal:** Displays summary of modules and lessons before final confirmation.

---

## 7. Backend Business Rules
1. Unpublishing an active course with existing student enrollments is blocked with `422 Unprocessable Entity` (`CANNOT_UNPUBLISH_WITH_ACTIVE_ENROLLMENTS`). The course must be archived instead.
2. Publishing is idempotent. Calling publish on an already published course returns 200 OK without side effects.

---

## 8. Database Relationships
- Table: `courses` (`status` column).
- Writes to: `audit_events`.

---

## 9. Proposed APIs
- `POST /api/v1/tenants/:slug/courses/:id/publish` — Publish course.
- `POST /api/v1/tenants/:slug/courses/:id/unpublish` — Revert to draft (if permitted).

---

## 10. Input Validation (Zod)
- Empty body or optional publishing options (e.g. notification dispatch flags in P1).

---

## 11. Loading, Empty, Error, & Success States
- **Submitting:** Button disabled with spinner.
- **Error:** 422 Unprocessable Entity ("Course requires at least one lesson before publishing").
- **Success:** Status badge changes to "Published" + green toast notification.

---

## 12. Edge Cases
- **Concurrent Publishing:** Wrapped in a database transaction with row-level locking (`FOR UPDATE`) to prevent race conditions.

---

## 13. Tenant Isolation Requirements
- Only authorized tenant members can publish courses. Even with valid IDs, users cannot publish courses belonging to other organizations.

---

## 14. Test Scenarios
1. Empty course cannot be published (returns 422).
2. Valid course transitions to PUBLISHED and appears in catalog.
3. Student cannot publish course (returns 403 Forbidden).
4. Cross-tenant publish attempt returns 404 Not Found.

---

## 15. Acceptance Criteria
- [ ] Completeness readiness checklist enforced.
- [ ] Publishing transitions status to PUBLISHED.
- [ ] Published courses appear in catalog.
- [ ] Audit event recorded.

---

## 16. Dependencies
- Prerequisites: `FEAT-CAT-01` (Course Management), `FEAT-CAT-02` (Curriculum Hierarchy).

---

## 17. Deferred Enhancements
- Scheduled publishing / release dates — Phase `BUILD NEXT (P1)`.
- Peer review / admin approval workflows — Phase `BUILD NEXT (P1)`.
