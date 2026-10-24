# Feature Specification: FEAT-ENR-01 Course Enrollment Lifecycle

> **Feature ID:** `FEAT-ENR-01`  
> **Related Blueprint IDs:** `E01`  
> **Module:** `enrollment`  
> **Priority:** `BUILD NOW`  

---

## 1. Feature Name & Purpose
- **Feature Name:** Course Enrollment & Roster Management
- **Purpose:** Enable students to self-enroll in published courses and administrators/instructors to directly assign learners, creating the authoritative learning entitlement record.

---

## 2. Priority & Phase
- **Priority:** `BUILD NOW (Priority 0 / Milestone M3)`
- **Implementation Status:** `PLANNED`

---

## 3. Actors & Required Permissions
- **Student:** Self-enroll in published courses (`enrollment:self_enroll`).
- **Tenant Admin / Instructor:** Directly assign learners to courses (`enrollment:assign`).

---

## 4. Functional Requirements
1. **FR-ENR-01.1:** Students can self-enroll in any `PUBLISHED` course in their active organization if self-enrollment is enabled in tenant settings.
2. **FR-ENR-01.2:** Instructors and Admins can directly enroll any active tenant student into a course.
3. **FR-ENR-01.3:** Duplicate active enrollments for the same `(tenant_id, course_id, learner_membership_id)` are strictly prohibited.
4. **FR-ENR-01.4:** Students cannot enroll in `DRAFT` or `ARCHIVED` courses.
5. **FR-ENR-01.5:** Cross-tenant enrollments are physically blocked at the database engine level.

---

## 5. Detailed User Workflow
1. Student visits `/t/northstar/catalog`.
2. Clicks "Astrophysics 101" to open Course Landing Page (`SCR-STU-03`).
3. Clicks "Enroll Now".
4. Fastify backend validates that course is `PUBLISHED` and tenant allows self-enrollment.
5. System inserts row into `enrollments` (`status = 'ACTIVE'`, `enrolled_at = NOW()`).
6. UI transitions button to "Go to Course" and redirects student to Lesson 1 (`SCR-STU-05`).

---

## 6. UI Interactions & Component Behavior
- **Screen:** `SCR-STU-03` (Course Detail), `SCR-INS-05` (Course Student Roster).
- **Enroll Button:** Single-click action with optimistic loading spinner.
- **Roster Table:** Admin/Instructor view showing student name, email, enrollment date, and progress percentage.

---

## 7. Backend Business Rules
1. A student cannot enroll in a course belonging to another organization.
2. Unique composite constraint `(tenant_id, course_id, learner_membership_id)` prevents race conditions and duplicate enrollments.

---

## 8. Database Relationships
- Table: `enrollments`
  - PK: `(tenant_id, id)`
  - Composite FK: `(tenant_id, course_id)` references `courses(tenant_id, id)` ON DELETE CASCADE
  - Composite FK: `(tenant_id, learner_membership_id)` references `member(organization_id, id)` ON DELETE CASCADE
  - Unique Constraint: `(tenant_id, course_id, learner_membership_id)`

---

## 9. Proposed APIs
- `POST /api/v1/tenants/:slug/courses/:courseId/enrollments` — Self-enroll or assign student.
- `GET /api/v1/tenants/:slug/me/enrollments` — List current user's active enrollments.
- `GET /api/v1/tenants/:slug/courses/:courseId/students` — List enrolled students in course (Admin/Instructor).
- `DELETE /api/v1/tenants/:slug/courses/:courseId/enrollments/:enrollmentId` — Withdraw enrollment.

---

## 10. Input Validation (Zod)
```typescript
export const AssignEnrollmentSchema = z.object({
  learnerMembershipId: z.string().uuid().optional(), // Omitted for self-enrollment
});
```

---

## 11. Loading, Empty, Error, & Success States
- **Loading:** Enrollment button shows spinner; roster table shows skeletons.
- **Error:** 409 Conflict if already enrolled ("You are already enrolled in this course.").
- **Success:** Immediate enrollment with redirection to lesson player.

---

## 12. Edge Cases
- **Cross-Tenant Enrollment Attack:** An Admin from Northstar attempts to pass a `learnerMembershipId` belonging to Horizon Corp. Composite foreign key constraint `fk_enrollment_member` fails with code `23503`.

---

## 13. Tenant Isolation Requirements
- A student from Horizon cannot be enrolled in a Northstar course. Even with valid UUIDs, the composite foreign key enforces that `tenant_id` must match across course, enrollment, and membership.

---

## 14. Test Scenarios
1. Student self-enrolls in published course → 201 Created.
2. Student attempts duplicate enrollment in same course → 409 Conflict.
3. Student attempts to enroll in DRAFT course → 403 Forbidden.
4. Cross-tenant enrollment attack is blocked by database constraint.

---

## 15. Acceptance Criteria
- [ ] Self-enrollment and admin assignment work seamlessly.
- [ ] Duplicate active enrollments prevented.
- [ ] Cross-tenant enrollments strictly rejected.
- [ ] Automated security tests pass.

---

## 16. Dependencies
- Prerequisites: `FEAT-CAT-01` (Course Management), `FEAT-MEM-01` (Memberships).

---

## 17. Deferred Enhancements
- Enrollment capacity limits & waitlists — Phase `BUILD NEXT (P1)`.
- Cohort/team-based bulk enrollment — Phase `BUILD NEXT (P1)`.
