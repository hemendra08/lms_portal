# 13 — Assessments, Quiz Engine & Server-Side Grading

> **Audience:** Senior Full-Stack Engineers, Assessment Specialists, and Lead Security Architects  
> **Source of Truth:** Verified directly from `apps/api/src/modules/assessment/`, `packages/db/src/schema/quizzes.ts`, and `apps/web/src/app/t/[tenantSlug]/quizzes/`.

---

## 1. Assessment Architecture & Tamper-Proof Design

The LearnSphere Assessment Engine is built on a single, uncompromising principle: **Never Trust the Client for Grading**.

In poorly architected LMS platforms, quiz answers are often sent to the browser or graded via client-side JavaScript. Students can open Chrome DevTools, inspect network responses, or read JavaScript variables to view the answer key.

In LearnSphere:
1. **Answer Keys are Stripped Server-Side:** When a student fetches a quiz or starts an attempt, Fastify strips all `isCorrect` flags and question explanations from the JSON payload.
2. **Server-Side Deterministic Grading:** When the student submits their attempt, the backend loads the master answer key directly from PostgreSQL, evaluates each question, tallies points, computes percentage scores, and marks pass/fail inside an **atomic PostgreSQL transaction**.

```mermaid
flowchart TD
    subgraph Browser ["Client Browser (Student View)"]
        UI["Quiz Runner\n(/take/[attemptId])"]
        Timer["Countdown Timer\n(Local synced to expiresAt)"]
        Answers["Selected Option IDs"]
    end

    subgraph Backend ["Fastify 5 Server"]
        Sanitize["Sanitizer: Strip isCorrect booleans"]
        GradingEngine["Deterministic Server-Side Grading Engine\n(gradeQuizSubmission)"]
        Tx["Atomic Transaction Boundary"]
    end

    subgraph Database [("PostgreSQL 16")]
        MasterKey[("quiz_question_options\n(Protected Answer Key)")]
        AttemptRecord[("quiz_attempts & quiz_attempt_answers")]
    end

    MasterKey --> Sanitize
    Sanitize -->|Tamper-Proof JSON| UI
    UI -->|PUT .../answers| AttemptRecord
    UI -->|POST .../submit| GradingEngine
    MasterKey --> GradingEngine
    GradingEngine --> Tx
    Tx --> AttemptRecord
```

---

## 2. In-Depth Feature Breakdown (Framework A through P)

### A. What the Feature Does
Provides instructors with a comprehensive **Quiz Builder** to author single-choice and multiple-choice questions, set point values, shuffle options, configure passing scores, enforce time limits, and restrict max attempts. Provides students with an interactive **Quiz Runner** with live countdown timers, auto-saving of answers, instant grading upon submission, and detailed result review.

### B. Why This Functionality is Needed
Formal education and employee training require objective verification of student knowledge. Automated, tamper-proof assessments allow instructors to evaluate hundreds of students with zero manual grading labor.

### C. Which Users Can Perform the Action
- **Create / Edit / Publish Quizzes:** `OWNER`, `ADMIN`, or the assigned `INSTRUCTOR`.
- **Take Quiz & View Results:** Any enrolled student in the course.

### D. Actual Frontend Files & Components
- [`apps/web/src/app/t/[tenantSlug]/quizzes/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/quizzes/page.tsx): Quiz directory with status badges (`PUBLISHED`, `DRAFT`) and metadata.
- [`apps/web/src/app/t/[tenantSlug]/quizzes/new/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/quizzes/new/page.tsx): Quiz authoring wizard (time limits, passing scores, attempt limits).
- [`apps/web/src/app/t/[tenantSlug]/quizzes/[quizId]/edit/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/quizzes/[quizId]/edit/page.tsx): **Interactive Question Bank & Option Editor**.
- [`apps/web/src/app/t/[tenantSlug]/quizzes/[quizId]/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/quizzes/[quizId]/page.tsx): Quiz overview, instructions, and past attempt history.
- [`apps/web/src/app/t/[tenantSlug]/quizzes/[quizId]/take/[attemptId]/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/quizzes/[quizId]/take/[attemptId]/page.tsx): **Quiz Runner** with sticky timer and pagination.
- [`apps/web/src/app/t/[tenantSlug]/quizzes/[quizId]/attempts/[attemptId]/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/quizzes/[quizId]/attempts/[attemptId]/page.tsx): Results review showing score breakdown, passing badges, and explanations.

### E. Actual Backend Routes & Services
- **Authoring Routes:** [`apps/api/src/modules/assessment/routes/quizzes.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/assessment/routes/quizzes.ts)
  - `POST /t/:tenantSlug/quizzes` — Create quiz
  - `GET /t/:tenantSlug/quizzes/:quizId` — Quiz detail (includes answer key for instructors; stripped for students)
  - `POST /t/:tenantSlug/quizzes/:quizId/publish` — Publish quiz (Readiness gate validation)
  - `POST /t/:tenantSlug/quizzes/:quizId/questions` — Add question
  - `PUT /t/:tenantSlug/quizzes/:quizId/questions/:questionId` — Update question & options
  - `DELETE /t/:tenantSlug/quizzes/:quizId/questions/:questionId` — Delete question
- **Attempt & Grading Routes:** [`apps/api/src/modules/assessment/routes/attempts.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/assessment/routes/attempts.ts)
  - `POST /t/:tenantSlug/quizzes/:quizId/attempts` — Start new attempt (calculates `expiresAt`)
  - `PUT /t/:tenantSlug/quizzes/:quizId/attempts/:attemptId/answers` — Save answer for a question
  - `POST /t/:tenantSlug/quizzes/:quizId/attempts/:attemptId/submit` — Submit & execute grading engine
  - `GET /t/:tenantSlug/quizzes/:quizId/attempts/:attemptId` — Attempt details & review

### F. Database Tables & Composite Keys
- **`quizzes`:** Primary key `(tenant_id, id)`, foreign key `courses(tenant_id, id)`.
- **`quiz_questions`:** Primary key `(tenant_id, id)`, foreign key `quizzes(tenant_id, id)`.
- **`quiz_question_options`:** Primary key `(tenant_id, id)`, foreign key `quiz_questions(tenant_id, id)`. Contains `is_correct` (boolean).
- **`quiz_attempts`:** Primary key `(tenant_id, id)`, foreign key `quizzes(tenant_id, id)`, `tenant_memberships(id)`.
  - Composite Unique: `idx_quiz_attempts_unique` on `(tenant_id, quiz_id, learner_id, attempt_number)`.
- **`quiz_attempt_answers`:** Primary key `(tenant_id, id)`, foreign key `quiz_attempts(tenant_id, id)`, `quiz_questions(tenant_id, id)`.
  - Composite Unique: `idx_quiz_attempt_answers_unique` on `(tenant_id, attempt_id, question_id)`.
  - Stores: `selectedOptionIds` (JSONB array), `pointsEarned`, `isCorrect`.

---

## 3. Step-by-Step Execution Flow: The Attempt Lifecycle

```mermaid
sequenceDiagram
    autonumber
    actor Bob as Student (Bob)
    participant Web as Next.js Quiz Runner
    participant API as Fastify (/attempts)
    participant DB as PostgreSQL (quizzes, attempts, answers)

    Bob->>Web: Clicks "Start Quiz Attempt"
    Web->>API: POST /api/v1/t/apex/quizzes/q1/attempts
    API->>API: 1. Verify caller active membership & enrollment
    API->>DB: 2. Count existing completed attempts
    Note over API: Check maxAttempts limit: completedCount < quiz.maxAttempts
    API->>API: 3. Compute expiration: expiresAt = NOW() + quiz.timeLimitMinutes
    API->>DB: 4. INSERT INTO quiz_attempts (status: 'IN_PROGRESS', attemptNumber: N+1)
    API-->>Web: 201 Created { attemptId, expiresAt, questions (sanitized without isCorrect) }

    Bob->>Web: Selects options for Question 1
    Web->>API: PUT /attempts/:id/answers { questionId: "q_1", selectedOptionIds: ["opt_b"] }
    API->>DB: UPSERT quiz_attempt_answers (saves progress safely)

    Bob->>Web: Clicks "Submit Quiz"
    Web->>API: POST /attempts/:id/submit
    Note over API: Idempotent check: If status == 'SUBMITTED', return existing grade
    API->>DB: Query master questions + options WITH is_correct
    API->>API: Run gradeQuizSubmission(): evaluate each question
    API->>DB: BEGIN TRANSACTION
    API->>DB: Upsert pointsEarned & isCorrect on all quiz_attempt_answers
    API->>DB: UPDATE quiz_attempts SET status='SUBMITTED', score=8, scorePercentage=80, passed=true
    API->>DB: COMMIT TRANSACTION
    API-->>Web: 200 OK { score: 8, totalPoints: 10, scorePercentage: 80, passed: true }
    Web-->>Bob: Renders Congratulations banner & question review
```

---

## 4. The Server-Side Grading Algorithm

In [`apps/api/src/modules/assessment/policies/quiz-policy.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/assessment/policies/quiz-policy.ts):

### 4.1 Single-Choice Evaluation
A single-choice question requires exactly one selected option that exactly matches the single correct option:
```typescript
if (question.questionType === 'SINGLE_CHOICE') {
  const isCorrect =
    selectedOptionIds.length === 1 &&
    correctOptionIds.length === 1 &&
    selectedOptionIds[0] === correctOptionIds[0];

  return {
    questionId: question.id,
    pointsEarned: isCorrect ? question.points : 0,
    isCorrect,
  };
}
```

### 4.2 Multiple-Choice Evaluation
A multiple-choice question requires the student to select **all** correct options and **zero** incorrect options:
```typescript
const isCorrect =
  selectedOptionIds.length === correctOptionIds.length &&
  correctOptionIds.every((id) => selectedOptionIds.includes(id)) &&
  selectedOptionIds.every((id) => correctOptionIds.includes(id));

return {
  questionId: question.id,
  pointsEarned: isCorrect ? question.points : 0,
  isCorrect,
};
```

### 4.3 Percentage & Pass Calculation
$$\text{Score \%} = \text{round}\left(\frac{\text{Score}}{\text{Total Points}} \times 100\right)$$
$$\text{Passed} = (\text{Score \%} \ge \text{quiz.passingScorePercentage})$$

---

## 5. Security & Edge Case Defenses

### 1. Tamper-Proof Answer Key Stripping
In [`attempts.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/assessment/routes/attempts.ts), when serving questions to a student taking an active quiz:
```typescript
const revealAnswers = attempt.status === 'SUBMITTED' && quiz.showCorrectAnswersOnSubmission;

options: q.options.map((opt) => ({
  id: opt.id,
  optionText: opt.optionText,
  sortOrder: opt.sortOrder,
  isCorrect: revealAnswers ? opt.isCorrect : undefined,
  explanation: revealAnswers ? opt.explanation : undefined,
}))
```
While `status === 'IN_PROGRESS'`, `isCorrect` and `explanation` are `undefined` and completely omitted from the JSON serialized across the wire!

### 2. Time Limit Expiration
If a student's timer expires (`Date.now() > attempt.expiresAt.getTime()`):
- When they attempt to save an answer, Fastify marks `status = 'EXPIRED'` and rejects the answer with `400 Bad Request` (`code: 'ATTEMPT_EXPIRED'`).
- The student cannot submit answers past the deadline.

### 3. Idempotent Duplicate Submission Protection
If a student experiences network stutter and double-clicks "Submit":
```typescript
if (attempt.status === 'SUBMITTED') {
  return reply.status(200).send(existingAttemptResult);
}
```
The server detects the attempt is already submitted and immediately returns the existing score safely without double-grading or throwing an error.

---

## 6. Automated Test Coverage

Verified via Vitest:
- [`apps/api/test/integration/assessment/quiz-builder.test.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/test/integration/assessment/quiz-builder.test.ts) (10 tests)
- [`apps/api/test/integration/assessment/quiz-attempt.test.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/test/integration/assessment/quiz-attempt.test.ts) (12 tests)

---

## 7. Summary & Next Step

You now understand:
- Why grading must execute strictly server-side.
- How answer keys are stripped from student payloads.
- The single-choice and multiple-choice evaluation algorithms.
- How time limits and max attempt restrictions prevent exam tampering.

To see how homework assignments, student file submissions, and administrative analytics dashboards work, proceed to [`14-assignments-and-dashboards.md`](./14-assignments-and-dashboards.md)!
