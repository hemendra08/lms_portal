# Feature Specification: FEAT-ASM-03 Assignments & Manual Grading

> **Feature ID:** `FEAT-ASM-03`  
> **Related Blueprint IDs:** `Q03`  
> **Module:** `assessment`  
> **Priority:** `BUILD NEXT`  

---

## 1. Feature Name & Purpose
- **Feature Name:** Assignments & Instructor Rubric Grading
- **Purpose:** Enable instructors to assign open-ended student submissions, manage submission deadlines, review work, provide qualitative rubric feedback, and award manual grades.

---

## 2. Priority & Phase
- **Priority:** `BUILD NEXT (Priority 1 / Milestone M5)`
- **Implementation Status:** `PLANNED`

---

## 3. Actors & Required Permissions
- **Instructor / Admin:** Create assignments, review submissions, assign grades, leave feedback (`assessments:grade`).
- **Enrolled Student:** Submit assignment text/files, view instructor feedback (`assessments:attempt`).

---

## 4. Functional Requirements
1. **FR-ASM-03.1:** Instructors can create assignments with instructions, maximum points, and optional due dates.
2. **FR-ASM-03.2:** Enrolled students can submit text or attachment URLs before or on the due date.
3. **FR-ASM-03.3:** Submission state machine: `SUBMITTED` → `GRADED` (or `RESUBMIT_REQUESTED`).
4. **FR-ASM-03.4:** Instructors can grade submissions and enter rich qualitative feedback.
5. **FR-ASM-03.5:** Awarded points factor into overall course completion calculations.

---

## 5. Detailed User Workflow
1. Instructor creates an assignment ("Essay on General Relativity", Max points: 100).
2. Student views assignment in course curriculum and writes submission.
3. Student clicks "Submit Assignment".
4. Submission appears in Instructor's "Pending Grading" queue.
5. Instructor reviews essay, enters grade (92/100) and feedback ("Excellent mathematical derivation.").
6. System marks submission as `GRADED` and notifies student.

---

## 6. UI Interactions & Component Behavior
- **Screen:** `SCR-INS-06` (Instructor Grading Workspace), Student Assignment Submission view.
- **Grading Split-Pane:** Submission document on left, rubric score sliders and feedback textarea on right.

---

## 7. Backend Business Rules
1. Only enrolled students can submit assignments.
2. Only assigned course instructors or tenant admins can grade submissions.
3. Late submissions are flagged if submitted after `due_date`.

---

## 8. Database Relationships
- Table: `assignments` (`tenant_id`, `course_id`, `title`, `instructions`, `max_points`, `due_date`).
- Table: `assignment_submissions` (`tenant_id`, `assignment_id`, `enrollment_id`, `submission_text`, `grade`, `feedback`, `graded_by_membership_id`).

---

## 9. Proposed APIs
- `POST /api/v1/tenants/:slug/courses/:courseId/assignments` — Create assignment.
- `POST /api/v1/tenants/:slug/assignments/:assignmentId/submissions` — Submit assignment.
- `PATCH /api/v1/tenants/:slug/submissions/:submissionId/grade` — Grade submission.

---

## 10. Input Validation (Zod)
```typescript
export const GradeSubmissionSchema = z.object({
  grade: z.number().int().min(0),
  feedback: z.string().trim().max(5000),
});
```

---

## 11. Loading, Empty, Error, & Success States
- Standard 5 mandatory states.

---

## 12. Edge Cases
- **Resubmission Flow:** If instructor requests revisions, submission status resets to `RESUBMISSION_REQUESTED`.

---

## 13. Tenant Isolation Requirements
- Submissions and assignments strictly isolated by `tenant_id`.

---

## 14. Test Scenarios
1. Student submits assignment; status transitions to SUBMITTED.
2. Instructor grades submission; grade and feedback recorded.
3. Unenrolled student cannot submit assignment.
4. Cross-tenant submission query returns 404 Not Found.

---

## 15. Acceptance Criteria
- [ ] Assignment creation and submission functional.
- [ ] Manual grading records points and feedback.
- [ ] Role-based grading restrictions enforced.

---

## 16. Dependencies
- Prerequisites: `FEAT-CAT-01` (Course Management), `FEAT-ENR-01` (Enrollment).

---

## 17. Deferred Enhancements
- Plagiarism detection & AI similarity scoring — Phase `FUTURE (P3)`.
