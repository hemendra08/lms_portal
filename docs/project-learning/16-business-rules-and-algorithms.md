# 16 — Business Rules, Mathematical Formulas & Algorithms

> **Audience:** Senior Full-Stack Engineers, Algorithm Interviewees, and Software Architects  
> **Source of Truth:** Verified directly from policy engines and route handlers across `apps/api/src/modules/`.

---

## 1. Algorithm 1: Course Progress Percentage & Completion Logic

### 1.1 Inputs:
- `courseId` (UUID string)
- `enrollmentId` (UUID string)
- Database tables: `lessons`, `lesson_progress`, `course_enrollments`

### 1.2 Step-by-Step Logic:
1. Query the total count of lessons associated with the course:
   $$N_{\text{total}} = \text{count}(\text{lessons WHERE courseId} = c)$$
2. Query the count of distinct lessons marked as completed for this student's enrollment:
   $$N_{\text{completed}} = \text{count}(\text{lesson\_progress WHERE enrollmentId} = e \text{ AND completed} = \text{true})$$
3. Compute progress percentage:
   $$\text{progressPercentage} = \begin{cases} 0 & \text{if } N_{\text{total}} = 0 \\ \text{round}\left(\frac{N_{\text{completed}}}{N_{\text{total}}} \times 100\right) & \text{if } N_{\text{total}} > 0 \end{cases}$$
4. Evaluate completion threshold:
   $$\text{isCompleted} = (N_{\text{completed}} \ge N_{\text{total}}) \land (N_{\text{total}} > 0)$$
5. **State Transition:**
   - If $\text{isCompleted} = \text{true}$ and $\text{enrollment.status} \ne \text{'COMPLETED'}$, transition `enrollment.status` to `'COMPLETED'` and record `completedAt = NOW()`.
   - If $\text{isCompleted} = \text{false}$ and $\text{enrollment.status} = \text{'COMPLETED'}$ (student unchecked a previously finished lesson), revert `enrollment.status` to `'ACTIVE'` and clear `completedAt`.

### 1.3 Pseudocode:
```text
FUNCTION calculateCourseProgress(totalLessons, completedLessons):
    IF totalLessons <= 0 THEN
        RETURN { percentage: 0, isCompleted: FALSE }
    
    percentage = ROUND((completedLessons / totalLessons) * 100)
    isCompleted = (completedLessons >= totalLessons)
    
    RETURN { percentage, isCompleted }
```

### 1.4 Actual Source Implementation:
In [`apps/api/src/modules/enrollment/routes/progress.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/enrollment/routes/progress.ts):
```typescript
const totalLessons = courseLessonList.length;
const completedLessons = completedLessonIds.length;
const remainingLessons = Math.max(0, totalLessons - completedLessons);
const progressPercentage =
  totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;
const isCompleted = completedLessons >= totalLessons && totalLessons > 0;
```

### 1.5 Sample Walkthrough:
- **Sample Input:** $N_{\text{total}} = 7$, $N_{\text{completed}} = 5$.
- **Calculation:** $\frac{5}{7} \times 100 = 71.42857\dots \xrightarrow{\text{round}} 71\%$.
- **Sample Output:** `{ progressPercentage: 71, isCompleted: false, remainingLessons: 2 }`.

### 1.6 Edge Cases:
- **Zero Lessons in Course:** If a course has 0 lessons, progress is defined as `0%` and `isCompleted = false` to prevent division-by-zero errors.
- **Unchecking a Lesson:** Reverts enrollment from `COMPLETED` back to `ACTIVE`, keeping progress math completely synchronized.

### 1.7 Complexity:
- Time Complexity: $\mathcal{O}(L)$ where $L$ is total lessons in course (indexed query).
- Space Complexity: $\mathcal{O}(L)$ array of lesson IDs in memory.

---

## 2. Algorithm 2: Deterministic Server-Side Quiz Grading

### 2.1 Inputs:
- `quiz`: Object containing `passingScorePercentage` (integer).
- `questionsWithOptions`: Array of questions, each with an array of options containing boolean `isCorrect` and integer `points`.
- `answersMap`: Map of `questionId` $\rightarrow$ `selectedOptionIds[]`.

### 2.2 Step-by-Step Logic:
For each question $q$:
1. Add $q.\text{points}$ to $\text{totalPoints}$.
2. Extract correct option IDs from master options: $\text{correctIds} = \{ o.\text{id} \mid o.\text{isCorrect} = \text{true} \}$.
3. Retrieve student's selected option IDs: $\text{selectedIds} = \text{answersMap}.\text{get}(q.\text{id}) \lor [\,]$.
4. **Evaluate Correctness:**
   - If $q.\text{questionType} = \text{'SINGLE\_CHOICE'}$:
     Correct if and only if:
     $$|\text{selectedIds}| = 1 \land |\text{correctIds}| = 1 \land \text{selectedIds}[0] = \text{correctIds}[0]$$
   - If $q.\text{questionType} = \text{'MULTIPLE\_CHOICE'}$:
     Correct if and only if:
     $$|\text{selectedIds}| = |\text{correctIds}| \land (\text{selectedIds} \subseteq \text{correctIds}) \land (\text{correctIds} \subseteq \text{selectedIds})$$
5. If correct, award $q.\text{points}$; otherwise award $0$.
6. Calculate overall percentage and passing verdict:
   $$\text{scorePercentage} = \begin{cases} 0 & \text{if } \text{totalPoints} = 0 \\ \text{round}\left(\frac{\text{score}}{\text{totalPoints}} \times 100\right) & \text{if } \text{totalPoints} > 0 \end{cases}$$
   $$\text{passed} = (\text{scorePercentage} \ge \text{quiz.passingScorePercentage})$$

### 2.3 Actual Source Implementation:
In [`apps/api/src/modules/assessment/policies/quiz-policy.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/assessment/policies/quiz-policy.ts):
```typescript
export function gradeQuestion(
  question: QuizQuestion,
  options: QuizQuestionOption[],
  selectedOptionIds: string[],
): QuestionGradeResult {
  const correctOptionIds = options.filter((o) => o.isCorrect).map((o) => o.id);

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

  // MULTIPLE_CHOICE: Must match all correct option IDs and no extra incorrect options
  const isCorrect =
    selectedOptionIds.length === correctOptionIds.length &&
    correctOptionIds.every((id) => selectedOptionIds.includes(id)) &&
    selectedOptionIds.every((id) => correctOptionIds.includes(id));

  return {
    questionId: question.id,
    pointsEarned: isCorrect ? question.points : 0,
    isCorrect,
  };
}
```

### 2.4 Sample Walkthrough:
- Multiple-choice question with options A (correct), B (correct), C (incorrect), D (incorrect).
- Student selects `[A, B]`:
  - `selectedOptionIds.length === 2`, `correctOptionIds.length === 2`.
  - Both conditions match: `isCorrect = true`, points earned = 5.
- Student selects `[A, B, C]`:
  - Length is 3 vs 2. `isCorrect = false`, points earned = 0.

### 2.5 Complexity:
- Time Complexity: $\mathcal{O}(Q \cdot O)$ where $Q$ is questions count and $O$ is options per question.
- Space Complexity: $\mathcal{O}(Q)$ results array.

---

## 3. Algorithm 3: Cryptographic Token Hashing for Member Invitations

### 3.1 Step-by-Step Logic:
1. Generate 32 bytes of cryptographically secure pseudorandom entropy:
   $$\text{rawToken} = \text{randomBytes}(32).\text{toString('hex')}$$
2. Compute the cryptographic SHA-256 digest:
   $$\text{tokenHash} = \text{SHA256}(\text{rawToken}).\text{digest('hex')}$$
3. Store `tokenHash` in `tenant_invitations` along with `expiresAt = NOW() + 7 \text{ days}`.
4. Transmit `rawToken` to the client.
5. When the user submits `/invitations/accept`:
   - Compute $\text{submittedHash} = \text{SHA256}(\text{submittedRawToken})$.
   - Query: `WHERE tokenHash = submittedHash AND status = 'PENDING' AND expiresAt > NOW()`.

### 3.2 Actual Source Implementation:
In [`apps/api/src/modules/tenancy/routes/tenants.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/tenancy/routes/tenants.ts):
```typescript
const rawToken = randomBytes(32).toString('hex');
const tokenHash = createHash('sha256').update(rawToken).digest('hex');
const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days
```

### 3.3 Security Invariant:
Even if a SQL injection or backup leak exposes the `tenant_invitations` table, SHA-256 is a **one-way cryptographic hash function**. An attacker cannot reverse the hash to generate valid invite links!

---

## 4. Algorithm 4: Course Capacity & Prerequisite Verification

### 4.1 Step-by-Step Logic:
```text
FUNCTION canSelfEnroll(membership, course, activeEnrollmentCount, hasCompletedPrerequisite):
    IF membership.status != 'ACTIVE' THEN
        RETURN { allowed: FALSE, reason: "Active membership required" }
        
    IF course.status != 'PUBLISHED' THEN
        RETURN { allowed: FALSE, reason: "Course not published" }
        
    IF course.capacity != NULL AND activeEnrollmentCount >= course.capacity THEN
        RETURN { allowed: FALSE, reason: "Course capacity reached" }
        
    IF course.prerequisiteCourseId != NULL AND NOT hasCompletedPrerequisite THEN
        RETURN { allowed: FALSE, reason: "Prerequisite not completed" }
        
    RETURN { allowed: TRUE }
```

---

## 5. Summary & Next Step

You now understand:
- The exact mathematical formulas powering progress percentage and completion.
- The single-choice and multiple-choice grading algorithms.
- Cryptographic SHA-256 token hashing.
- Capacity and prerequisite gating logic.

To explore our complete threat model and security defense strategies, proceed to [`17-security-explained.md`](./17-security-explained.md)!
