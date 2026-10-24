# Feature Specification: FEAT-ASM-02 Quiz Attempts & Automatic Grading

> **Feature ID:** `FEAT-ASM-02`  
> **Related Blueprint IDs:** `Q01`  
> **Module:** `assessment`  
> **Priority:** `BUILD NOW`  

---

## 1. Feature Name & Purpose
- **Feature Name:** Secure Quiz Attempt Engine & Transactional Scoring
- **Purpose:** Allow enrolled students to begin quiz attempts, record responses with answer key scrubbing, compute scores transactionally on the server, and update course progress.

---

## 2. Priority & Phase
- **Priority:** `BUILD NOW (Priority 0 / Milestone M4)`
- **Implementation Status:** `PLANNED`

---

## 3. Actors & Required Permissions
- **Enrolled Student:** Start, save, and submit quiz attempts (`assessments:attempt`, `assessments:view_own_results`).
- **Instructor / Admin:** Review student attempt histories and scores (`assessments:grade`).

---

## 4. Functional Requirements
1. **FR-ASM-02.1:** Student can initiate a quiz attempt if active enrollment exists and attempt count < `attempts_allowed`.
2. **FR-ASM-02.2:** CRITICAL SECURITY INVARIANT: Answer keys (`is_correct`) must be completely scrubbed from all question payloads served to students during active attempts.
3. **FR-ASM-02.3:** Submitting an attempt computes scores inside an atomic PostgreSQL transaction.
4. **FR-ASM-02.4:** Attempt state machine: `STARTED` → `SUBMITTED` → `GRADED`.
5. **FR-ASM-02.5:** Passing the quiz updates overall course progress and records attempt result (`PASSED` or `FAILED`).

---

## 5. Detailed User Workflow
1. Student navigates to Quiz Attempt Screen (`/t/northstar/quizzes/:id/attempt`).
2. System checks attempt eligibility:
   - Verifies active enrollment.
   - Verifies prior attempt count < 3.
3. Student clicks "Start Attempt".
4. Fastify backend inserts `quiz_attempts` row (`status = 'STARTED'`, `attempt_number = 1`).
5. Returns questions and options with `is_correct` field completely removed.
6. Student selects answers and clicks "Submit Quiz".
7. System executes transactional evaluation:
   - Compares selected options against database answer keys.
   - Records `attempt_answers` with points awarded.
   - Computes score percentage (e.g. `85.00%`).
   - Marks status as `GRADED` and result as `PASSED`.
   - Triggers course completion check.
8. UI displays score card, pass status badge, and optional feedback explanations.

---

## 6. UI Interactions & Component Behavior
- **Screen:** `SCR-STU-06` (Quiz Attempt).
- **Option Selection:** Full-width clickable card tiles with active focus ring.
- **Results Card:** Clean results container with large score percentage, emerald checkmark for Pass, or amber badge for Fail.
- **Attempt History:** Table displaying prior attempt numbers, timestamps, and scores.

---

## 7. Backend Business Rules
1. Submitting an attempt that is not in `STARTED` status is blocked with `400 Bad Request` (`ATTEMPT_ALREADY_SUBMITTED`).
2. Answers submitted for questions not belonging to that quiz are rejected.
3. Answers cannot be altered once submitted.

---

## 8. Database Relationships
- Table: `quiz_attempts`
  - PK: `(tenant_id, id)`
  - Composite FK: `(tenant_id, quiz_id)` references `quizzes(tenant_id, id)` ON DELETE CASCADE
  - Composite FK: `(tenant_id, enrollment_id)` references `enrollments(tenant_id, id)` ON DELETE CASCADE
- Table: `attempt_answers`
  - PK: `(tenant_id, id)`
  - Composite FK: `(tenant_id, attempt_id)` references `quiz_attempts(tenant_id, id)` ON DELETE CASCADE

---

## 9. Proposed APIs
- `POST /api/v1/tenants/:slug/quizzes/:quizId/attempts` — Start new attempt.
- `POST /api/v1/tenants/:slug/attempts/:attemptId/submit` — Submit answers for grading.
- `GET /api/v1/tenants/:slug/quizzes/:quizId/my-attempts` — List own attempt history.

---

## 10. Input Validation (Zod)
```typescript
export const SubmitQuizAnswersSchema = z.object({
  answers: z.array(z.object({
    questionId: z.string().uuid(),
    selectedOptionId: z.string().uuid(),
  })).min(1),
});
```

---

## 11. Loading, Empty, Error, & Success States
- **Loading:** Skeleton question cards during initialization.
- **Grading:** Submit button displays "Evaluating Answers..." with spinner.
- **Error:** 403 Forbidden if attempt limit exceeded ("Maximum attempts reached for this assessment.").
- **Success:** Instant celebration score card.

---

## 12. Edge Cases
- **Exceeding Allowed Attempts:** If `attempts_allowed = 3` and student attempts to start a 4th attempt, API rejects with `403 Forbidden` (`ATTEMPT_LIMIT_EXCEEDED`).

---

## 13. Tenant Isolation Requirements
- A student from Tenant B cannot submit an attempt for Tenant A's quiz. The endpoint verifies that the quiz, enrollment, and student membership all belong to the active tenant.

---

## 14. Test Scenarios
1. Quiz payload strictly omits `is_correct` from all options.
2. Correct answers produce 100% score and PASSED result.
3. Incorrect answers produce calculated partial score.
4. Second submission on already submitted attempt is rejected.
5. Cross-tenant attempt creation returns 404 Not Found.

---

## 15. Acceptance Criteria
- [ ] Answer keys 100% scrubbed from student payloads.
- [ ] Transactional server-side grading functioning.
- [ ] Attempt limits enforced.
- [ ] Passing score advances course completion.
- [ ] Security test passes.

---

## 16. Dependencies
- Prerequisites: `FEAT-ASM-01` (Quiz Management), `FEAT-ENR-01` (Enrollment).

---

## 17. Deferred Enhancements
- Proctored browser lock & webcam verification — Phase `LATER (P2)`.
- Timed attempt auto-submission via background timer — Phase `BUILD NEXT (P1)`.
