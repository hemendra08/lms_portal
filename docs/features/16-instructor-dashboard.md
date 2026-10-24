# Feature Specification: FEAT-DSH-01 Instructor Dashboard

> **Feature ID:** `FEAT-DSH-01`  
> **Related Blueprint IDs:** `D01`  
> **Module:** `catalog` / `assessment`  
> **Priority:** `BUILD NOW`  

---

## 1. Feature Name & Purpose
- **Feature Name:** Instructor Operational Workspace
- **Purpose:** Provide course authors with an operational overview of authored courses, pending grading tasks, enrollment numbers, and student assessment performance.

---

## 2. Priority & Phase
- **Priority:** `BUILD NOW (Priority 0 / Milestone M2)`
- **Implementation Status:** `PLANNED`

---

## 3. Actors & Required Permissions
- **Instructor / Tenant Admin:** Access workspace (`courses:read_all`, `assessments:grade`).

---

## 4. Functional Requirements
1. **FR-DSH-01.1:** Displays grid of courses owned by or assigned to the authenticated instructor.
2. **FR-DSH-01.2:** Shows aggregate counts: Total Courses, Total Enrolled Students, Completed Courses, Pending Quiz Reviews.
3. **FR-DSH-01.3:** Provides quick action to "Create New Course".
4. **FR-DSH-01.4:** Displays recent student attempt submissions.

---

## 5. Detailed User Workflow
1. Instructor signs in and lands on `/t/northstar/instructor/dashboard`.
2. Inspects KPI metrics and course cards.
3. Clicks on a course card to enter the Curriculum Builder (`SCR-INS-03`).

---

## 6. UI Interactions & Component Behavior
- **Screen:** `SCR-INS-01` (Instructor Dashboard).
- **Course Cards:** Cards display course title, status badge (`DRAFT`, `PUBLISHED`), enrollment counter, and "Edit Course" action button.

---

## 7. Backend Business Rules
1. Metrics and course lists filter strictly to `WHERE tenant_id = req.tenant.id AND instructor_membership_id = req.membership.id` (unless user is Tenant Admin/Owner).

---

## 8. Database Relationships
- Reads from `courses`, `enrollments`, `quiz_attempts`.

---

## 9. Proposed APIs
- `GET /api/v1/tenants/:slug/instructor/overview` — Aggregated instructor dashboard payload.

---

## 10. Input Validation (Zod)
- Empty body; tenant slug in path.

---

## 11. Loading, Empty, Error, & Success States
- **Loading:** 4-card metric skeleton + 3 course card skeletons.
- **Empty:** Empty state with "You haven't authored any courses yet." + Primary CTA.
- **Success:** Dynamic operational dashboard.

---

## 12. Edge Cases
- **Instructor with 0 Assigned Courses:** Renders empty state with prompt to create their first course.

---

## 13. Tenant Isolation Requirements
- Only displays courses and students belonging to the active organization.

---

## 14. Test Scenarios
1. Instructor views own courses in Tenant A.
2. Instructor cannot see another instructor's private courses in the same tenant.
3. Cross-tenant queries return 404 Not Found.

---

## 15. Acceptance Criteria
- [ ] Instructor dashboard queries scoped strictly to owned courses.
- [ ] Responsive grid adapts across viewports.
- [ ] Empty and loading states verified.

---

## 16. Dependencies
- Prerequisites: `FEAT-CAT-01` (Course Management).

---

## 17. Deferred Enhancements
- Student engagement drop-off alerts — Phase `BUILD NEXT (P1)`.
