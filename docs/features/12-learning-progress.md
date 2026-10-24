# Feature Specification: FEAT-PRG-01 Learning Progress & Course Completion

> **Feature ID:** `FEAT-PRG-01`  
> **Related Blueprint IDs:** `E02`  
> **Module:** `progress`  
> **Priority:** `BUILD NOW`  

---

## 1. Feature Name & Purpose
- **Feature Name:** Idempotent Progress Tracking & Completion Engine
- **Purpose:** Record individual lesson completion events idempotently, calculate overall course completion percentages, and update course status upon curriculum completion.

---

## 2. Priority & Phase
- **Priority:** `BUILD NOW (Priority 0 / Milestone M3)`
- **Implementation Status:** `PLANNED`

---

## 3. Actors & Required Permissions
- **Enrolled Student:** Mark own lessons complete (`progress:mark_lesson`, `progress:view_own`).
- **Instructor / Admin:** View student course completion rosters (`progress:view_course_learners`).

---

## 4. Functional Requirements
1. **FR-PRG-01.1:** Students can mark any lesson in an enrolled course as completed.
2. **FR-PRG-01.2:** Lesson completion is idempotent; clicking multiple times does not create duplicate rows.
3. **FR-PRG-01.3:** System computes course progress percentage using formula:
   $$\text{Progress \%} = \left(\frac{\text{Completed Lessons} + \text{Passed Quizzes}}{\text{Total Required Items}}\right) \times 100$$
4. **FR-PRG-01.4:** Reaching 100% progress transitions `enrollments.status` to `COMPLETED` and records `completed_at`.
5. **FR-PRG-01.5:** Unmarking a lesson recalculates progress and reverts `enrollments.status` to `ACTIVE`.

---

## 5. Detailed User Workflow
1. Student reads lesson on `SCR-STU-05`.
2. Student clicks "Mark as Complete".
3. Fastify backend checks active enrollment and lesson relation.
4. Inserts row into `lesson_progress` (`ON CONFLICT DO NOTHING`).
5. Evaluates total lessons vs. completed lessons in the course.
6. Returns new progress percentage (`e.g. 75%`).
7. UI updates progress bar in header and sidebar without full reload.

---

## 6. UI Interactions & Component Behavior
- **Screen:** `SCR-STU-05` (Lesson Player), `SCR-STU-01` (Dashboard).
- **Progress Bar:** Animated emerald progress bar (`<Progress value={progress} />`).
- **Completion Banner:** Confetti or celebration dialog when course reaches 100%.

---

## 7. Backend Business Rules
1. A student cannot mark a lesson complete if they are not actively enrolled.
2. If tenant settings mandate `require_quiz_pass_for_completion = true`, course cannot reach 100% until all mandatory course quizzes have `status = 'PASSED'`.

---

## 8. Database Relationships
- Table: `lesson_progress`
  - PK: `(tenant_id, id)`
  - Composite FK: `(tenant_id, enrollment_id)` references `enrollments(tenant_id, id)` ON DELETE CASCADE
  - Composite FK: `(tenant_id, lesson_id)` references `lessons(tenant_id, id)` ON DELETE CASCADE
  - Unique Constraint: `(tenant_id, enrollment_id, lesson_id)`

---

## 9. Proposed APIs
- `PUT /api/v1/tenants/:slug/lessons/:lessonId/complete` — Mark lesson completed.
- `DELETE /api/v1/tenants/:slug/lessons/:lessonId/complete` — Unmark lesson.
- `GET /api/v1/tenants/:slug/courses/:courseId/progress` — Get course progress summary.

---

## 10. Input Validation (Zod)
- Parameters: `lessonId` (UUID). Empty body.

---

## 11. Loading, Empty, Error, & Success States
- **Loading:** Small spinner inside button while marking complete.
- **Success:** Instant visual checkmark and updated percentage counter.

---

## 12. Edge Cases
- **New Lesson Added to Completed Course:** If an instructor adds a new lesson to a course that Alice completed yesterday, Alice's progress drops below 100% and status reverts to `IN_PROGRESS` (or remains completed based on tenant grandfathering policy).

---

## 13. Tenant Isolation Requirements
- A lesson progress record in Northstar Academy cannot reference an enrollment or lesson in Horizon Corp. Enforced via composite keys.

---

## 14. Test Scenarios
1. Student marks lesson complete → progress percentage increments correctly.
2. Duplicate completion requests are idempotent (returns 200 OK without database error).
3. Completing all required lessons transitions enrollment to `COMPLETED`.
4. Cross-tenant progress injection returns 404 Not Found.

---

## 15. Acceptance Criteria
- [ ] Idempotent progress recording verified.
- [ ] Percentage calculations mathematically accurate.
- [ ] Enrollment status transitions to COMPLETED at 100%.
- [ ] Isolation tests pass.

---

## 16. Dependencies
- Prerequisites: `FEAT-ENR-01` (Enrollment), `FEAT-CAT-02` (Lesson Hierarchy).

---

## 17. Deferred Enhancements
- Video timestamp watch percentage (e.g. require 90% video watch) — Phase `LATER (P2)`.
