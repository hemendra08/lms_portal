# 12 — Course Enrollment, Learning Progress & Student Player

> **Audience:** Senior Full-Stack Engineers, Product Architects, and Code Reviewers  
> **Source of Truth:** Verified from `apps/api/src/modules/enrollment/`, `apps/web/src/app/t/[tenantSlug]/courses/[courseId]/learn/`, and `packages/db/src/schema/enrollments.ts` & `progress.ts`.

---

## 1. Domain Overview & State Machine

Course enrollment is not a static database flag; it is a **dynamic lifecycle** governed by prerequisites, classroom capacity limits, and deterministic progress tracking:

```mermaid
stateDiagram-v2
    [*] --> Active: Self-Enroll or Assigned by Instructor
    Active --> Dropped: Learner drops course or Instructor cancels
    Dropped --> Active: Learner re-enrolls or Admin reactivates
    Active --> Completed: 100% of lessons completed
    Completed --> Active: Learner unchecks a lesson (< 100%)
```

---

## 2. In-Depth Feature Breakdown (Framework A through P)

### A. What the Feature Does
Enables students to self-enroll in published courses, allows instructors/admins to directly assign students, tracks each student's progress as they check off lessons, remembers their resume point (`lastAccessedLessonId`), calculates percentage completion, and automatically marks the course as `COMPLETED` when the student finishes all lessons.

### B. Why This Functionality is Needed
Students need clear visibility into their learning journey (which lessons are done, what is next), while educational institutions require accurate completion records for grading, compliance, and accreditation.

### C. Which Users Can Perform the Action
- **Self-Enroll:** Any active student in the tenant (provided course is `PUBLISHED`, capacity is not exceeded, and prerequisites are met).
- **Direct Assign / Drop Student:** `OWNER`, `ADMIN`, or the assigned `INSTRUCTOR`.
- **Toggle Lesson Completion:** The enrolled student themselves.
- **Inspect Student Progress Breakdown:** The enrolled student, or the assigned instructor via the Course Roster view.

### D. Actual Frontend Files & Components
- [`apps/web/src/app/t/[tenantSlug]/my-learning/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/my-learning/page.tsx): Student learning hub with tabs ("In Progress", "Completed", "Dropped").
- [`apps/web/src/app/t/[tenantSlug]/courses/[courseId]/learn/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/courses/[courseId]/learn/page.tsx): Distraction-free **Student Learning Player** with collapsable syllabus sidebar, video player, Markdown viewer, and "Mark Complete" toggle.
- [`apps/web/src/app/t/[tenantSlug]/courses/[courseId]/roster/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/courses/[courseId]/roster/page.tsx): Instructor roster table displaying all students, enrollment dates, status badges, and progress percentages.

### E. Actual Backend Routes & Services
- **Enrollment Routes:** [`apps/api/src/modules/enrollment/routes/enrollment.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/enrollment/routes/enrollment.ts)
  - `POST /t/:tenantSlug/courses/:courseId/enroll` — Student self-enrollment
  - `POST /t/:tenantSlug/courses/:courseId/assign` — Instructor direct student assignment
  - `POST /t/:tenantSlug/courses/:courseId/drop` — Drop enrollment (updates status to `DROPPED`)
  - `GET /t/:tenantSlug/courses/:courseId/roster` — Course roster for instructors
  - `GET /t/:tenantSlug/my-learning` — List caller's enrollments with progress
- **Progress Routes:** [`apps/api/src/modules/enrollment/routes/progress.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/enrollment/routes/progress.ts)
  - `GET /t/:tenantSlug/courses/:courseId/player` — Syllabus tree and lesson completion state
  - `GET /t/:tenantSlug/courses/:courseId/progress` — Detailed progress statistics
  - `POST /t/:tenantSlug/courses/:courseId/lessons/:lessonId/access` — Record lesson access for resume learning
  - `PUT /t/:tenantSlug/courses/:courseId/lessons/:lessonId/progress` — Toggle lesson completed state

### F. Database Tables & Composite Keys
- **`course_enrollments`:**
  - Composite Primary Key: `(tenant_id, id)`
  - Composite Unique: `idx_course_enrollments_unique` on `(tenant_id, course_id, learner_membership_id)`
  - Composite FK: `(tenant_id, course_id) REFERENCES courses(tenant_id, id) ON DELETE CASCADE`
  - Tracks: `status` (`ACTIVE`, `COMPLETED`, `DROPPED`), `lastAccessedLessonId`, `lastAccessedAt`, `completedAt`
- **`enrollment_history`:** Immutable log of status transitions (`fromStatus`, `toStatus`, `reason`, `actorMembershipId`)
- **`lesson_progress`:**
  - Composite Unique: `(tenant_id, enrollment_id, lesson_id)`
  - Tracks: `completed` (boolean), `completedAt`
- **`learning_history`:** Immutable timeline of learner actions (`COMPLETED`, `UNCOMPLETED`, `ACCESSED`)

---

## 3. Step-by-Step Execution Flow: Lesson Completion & Auto-Graduation

```mermaid
sequenceDiagram
    autonumber
    actor Alice as Student (Alice)
    participant Web as Next.js Learning Player
    participant API as Fastify (/lessons/:id/progress)
    participant DB as PostgreSQL (lesson_progress, enrollments)

    Alice->>Web: Clicks "Mark Complete" on final lesson
    Web->>API: PUT /api/v1/t/apex/courses/c1/lessons/l10/progress { completed: true }
    API->>API: 1. verifyTenantContext: caller is active member
    API->>DB: 2. Query active enrollment for Alice in course c1
    API->>DB: 3. Upsert lesson_progress (completed = true, completedAt = NOW())
    API->>DB: 4. Insert into learning_history (action = 'COMPLETED')
    API->>DB: 5. Query total lessons in course: total = 10
    API->>DB: 6. Query completed lessons for Alice: completed = 10
    Note over API: Math: progressPercentage = round((10 / 10) * 100) = 100%<br/>isCompleted = (10 >= 10) -> true!
    alt 100% Reached & Enrollment is ACTIVE
        API->>DB: UPDATE course_enrollments SET status = 'COMPLETED', completed_at = NOW()
        API->>DB: INSERT INTO enrollment_history (from: 'ACTIVE', to: 'COMPLETED')
        API->>DB: INSERT INTO audit_events (action: 'COURSE_COMPLETED')
    end
    API-->>Web: 200 OK { progressPercentage: 100, isCompleted: true, status: 'COMPLETED' }
    Web-->>Alice: Shows celebratory completion banner!
```

---

## 4. Business Rules & Algorithms

### 4.1 Duplicate Enrollment Protection
In [`packages/db/src/schema/enrollments.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/db/src/schema/enrollments.ts):
```typescript
uniqueLearnerCourse: uniqueIndex('idx_course_enrollments_unique').on(
  table.tenantId,
  table.courseId,
  table.learnerMembershipId,
)
```
If an active student attempts to enroll again, the database rejects the duplicate with error `23505: unique_violation`. Fastify catches this and returns `409 Conflict` with:
```json
{
  "code": "ALREADY_ENROLLED",
  "message": "You are already enrolled in this course."
}
```

### 4.2 Capacity Enforcement
Before inserting an enrollment, the backend counts existing active enrollments:
```sql
SELECT count(*)::int FROM course_enrollments 
WHERE tenant_id = $1 AND course_id = $2 AND status = 'ACTIVE';
```
If `course.capacity !== null && activeCount >= course.capacity`, enrollment is rejected with `400 Bad Request`:
```json
{
  "code": "CAPACITY_EXCEEDED",
  "message": "Course has reached maximum student capacity."
}
```

### 4.3 Prerequisite Course Completion Gating
If a course defines `prerequisiteCourseId`:
1. Fastify inspects the student's enrollments.
2. It verifies that an enrollment exists for the prerequisite course with `status === 'COMPLETED'`.
3. If not completed, enrollment is blocked with `400 Bad Request`.

### 4.4 Resume Learning (`lastAccessedLessonId`)
Whenever a student accesses a lesson in the player, [`progress.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/enrollment/routes/progress.ts) updates:
```typescript
await db.update(courseEnrollments).set({
  lastAccessedLessonId: lesson.id,
  lastAccessedAt: new Date(),
});
```
On the dashboard hero card, the student sees a **"Resume Learning"** button that links directly to `/courses/:courseId/learn?lesson=${lastAccessedLessonId}`, allowing them to pick up exactly where they left off!

---

## 5. Security & Isolation Matrix

- **Cross-Tenant IDOR:** If an attacker attempts `GET /t/tenant-b/courses/:id/player`, `verifyTenantContext` returns `404 Not Found`.
- **Enrollment Gating:** An un-enrolled student attempting to call `/player` receives `403 Forbidden` (`code: 'ENROLLMENT_REQUIRED'`).
- **Instructor Roster Scope:** An instructor can only view the student roster for courses they are explicitly assigned to teach (`course.instructorMembershipId === membership.id`).

---

## 6. Automated Test Coverage

Verified via Vitest:
- [`apps/api/test/integration/enrollment/course-enrollment.test.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/test/integration/enrollment/course-enrollment.test.ts) (10 tests)
- [`apps/api/test/integration/enrollment/learning-progress.test.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/test/integration/enrollment/learning-progress.test.ts) (14 tests)

---

## 7. Summary & Next Step

You now understand:
- The enrollment state machine (`ACTIVE`, `DROPPED`, `COMPLETED`).
- How capacity limits and prerequisite gates protect course enrollment.
- How lesson completion calculates deterministic percentages.
- How `lastAccessedLessonId` delivers seamless resume-learning capabilities.

To see how quizzes, multiple-choice tests, and server-side grading work, proceed to [`13-quizzes-and-grading.md`](./13-quizzes-and-grading.md)!
