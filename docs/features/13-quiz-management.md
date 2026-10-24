# Feature Specification: FEAT-ASM-01 Quiz Management & Authoring

> **Feature ID:** `FEAT-ASM-01`  
> **Related Blueprint IDs:** `Q01`, `Q02`  
> **Module:** `assessment`  
> **Priority:** `BUILD NOW`  

---

## 1. Feature Name & Purpose
- **Feature Name:** Assessment Authoring & Quiz Settings
- **Purpose:** Enable instructors and administrators to create multiple-choice quizzes, define point values, configure passing thresholds, set attempt limits, and establish answer keys.

---

## 2. Priority & Phase
- **Priority:** `BUILD NOW (Priority 0 / Milestone M4)`
- **Implementation Status:** `PLANNED`

---

## 3. Actors & Required Permissions
- **Tenant Admin / Assigned Instructor:** Create, edit, and configure quizzes (`assessments:author`, `assessments:view_answer_key`).

---

## 4. Functional Requirements
1. **FR-ASM-01.1:** Quizzes can be attached to a course or optionally to a specific module section.
2. **FR-ASM-01.2:** Instructors can set passing score percentage (`0 - 100%`) and attempts allowed (`1 - 10`, or `0` for unlimited).
3. **FR-ASM-01.3:** Quizzes support multiple questions; questions support 2 to 6 multiple-choice options.
4. **FR-ASM-01.4:** Instructors designate the correct option (`is_correct = true`).
5. **FR-ASM-01.5:** Quizzes support `DRAFT` and `PUBLISHED` states.

---

## 5. Detailed User Workflow
1. Instructor opens Quiz Editor (`/t/northstar/quizzes/:id/edit`).
2. Configures passing score (70%) and attempts allowed (3).
3. Clicks "Add Question" -> enters prompt: "What is the speed of light in vacuum?".
4. Adds 4 options: A) 300,000 km/s, B) 150,000 km/s, C) 3,000 km/s, D) Infinite.
5. Clicks radio toggle on Option A to set `is_correct = true`.
6. Sets question point value = 5.
7. Saves question; quiz auto-calculates total points.
8. Clicks "Publish Quiz".

---

## 6. UI Interactions & Component Behavior
- **Screen:** `SCR-INS-04` (Quiz Builder).
- **Question Cards:** Collapsible cards showing prompt and designated correct answer.
- **Answer Selection:** Radio button list with clear green highlight on the selected correct answer for instructors.

---

## 7. Backend Business Rules
1. A question must have at least 2 options.
2. Exactly one option must be marked correct for single-choice questions.
3. Once student attempts exist for a quiz, questions cannot be deleted to protect evaluation integrity.

---

## 8. Database Relationships
- Table: `quizzes`
  - PK: `(tenant_id, id)`
  - Composite FK: `(tenant_id, course_id)` references `courses(tenant_id, id)` ON DELETE CASCADE
- Table: `quiz_questions`
  - PK: `(tenant_id, id)`
  - Composite FK: `(tenant_id, quiz_id)` references `quizzes(tenant_id, id)` ON DELETE CASCADE
- Table: `question_options`
  - PK: `(tenant_id, id)`
  - Composite FK: `(tenant_id, question_id)` references `quiz_questions(tenant_id, id)` ON DELETE CASCADE

---

## 9. Proposed APIs
- `POST /api/v1/tenants/:slug/courses/:courseId/quizzes` — Create quiz.
- `GET /api/v1/tenants/:slug/quizzes/:quizId` — Get quiz authoring details (with answer keys for instructors).
- `PATCH /api/v1/tenants/:slug/quizzes/:quizId` — Update quiz settings.
- `POST /api/v1/tenants/:slug/quizzes/:quizId/questions` — Add question with options.
- `DELETE /api/v1/tenants/:slug/questions/:questionId` — Remove question.

---

## 10. Input Validation (Zod)
```typescript
export const CreateQuestionSchema = z.object({
  prompt: z.string().trim().min(5).max(2000),
  points: z.number().int().min(1).max(100).default(1),
  options: z.array(z.object({
    optionText: z.string().trim().min(1).max(1000),
    isCorrect: z.boolean(),
  })).min(2).max(6).refine(
    (opts) => opts.filter(o => o.isCorrect).length === 1,
    { message: "Exactly one correct option must be selected." }
  ),
});
```

---

## 11. Loading, Empty, Error, & Success States
- **Loading:** Question skeletons.
- **Error:** Validation message if no correct answer selected.
- **Success:** Question added with updated total points tally.

---

## 12. Edge Cases
- **Editing Quiz with Active Submissions:** Attempting to alter point values or delete questions when student attempts exist returns `422 Unprocessable Entity`.

---

## 13. Tenant Isolation Requirements
- Quizzes, questions, and options enforce composite keys matching `tenant_id`. Quizzes cannot be linked across tenants.

---

## 14. Test Scenarios
1. Instructor creates quiz with questions and correct options → 201 Created.
2. Question with zero correct options fails validation (400 Bad Request).
3. Student attempts to access instructor quiz endpoint → 403 Forbidden.
4. Cross-tenant quiz query returns 404 Not Found.

---

## 15. Acceptance Criteria
- [ ] Quiz authoring complete with questions and options.
- [ ] Answer keys validated server-side.
- [ ] Composite foreign keys enforced.
- [ ] Isolation tests pass.

---

## 16. Dependencies
- Prerequisites: `FEAT-CAT-01` (Course Management).

---

## 17. Deferred Enhancements
- Randomized question pools & time limits — Phase `BUILD NEXT (P1)`.
- Multi-select and short-answer question types — Phase `BUILD NEXT (P1)`.
