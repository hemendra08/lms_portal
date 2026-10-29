# 15 — Complete Request-to-Database Flow Traces

> **Audience:** Senior Full-Stack Engineers, System Architects, and Technical Interviewees  
> **Source of Truth:** Traced directly from actual source code across `apps/web`, `packages/shared`, `apps/api`, and `packages/db`.

---

## 1. Flow Trace 1: Student Course Self-Enrollment

Trace what happens when an enrolled learner clicks **"Enroll Now"** on a published course.

```mermaid
sequenceDiagram
    autonumber
    actor Alice as Student (Alice)
    participant UI as Course Overview Page<br/>(courses/[courseId]/page.tsx)
    participant Hook as useEnrollCourse Mutation<br/>(enrollment-query.ts)
    participant Proxy as Next.js API Proxy<br/>(next.config.ts)
    participant Fastify as Fastify Server (Port 4000)
    participant Auth as onRequest Hook<br/>(auth-context.ts)
    participant Tenant as preHandler Hook<br/>(tenant-context.ts)
    participant Handler as Enrollment Route<br/>(routes/enrollment.ts)
    participant DB as PostgreSQL 16 (Port 5432)

    Alice->>UI: Clicks "Enroll Now"
    UI->>Hook: mutate({ courseId: "c_1" })
    Hook->>Proxy: POST /api/v1/t/apex/courses/c_1/enroll
    Proxy->>Fastify: Forward to http://localhost:4000/api/v1/t/apex/courses/c_1/enroll
    
    Fastify->>Auth: authenticateSession()
    Auth->>DB: Query session & user by token
    DB-->>Auth: User record (Alice)
    Auth-->>Fastify: Set request.user
    
    Fastify->>Tenant: verifyTenantContext()
    Tenant->>DB: Query org WHERE slug = 'apex'
    DB-->>Tenant: Organization 'apex' (id: 'org_apex')
    Tenant->>DB: Query tenant_memberships WHERE org_id = 'org_apex' AND user_id = Alice.id
    DB-->>Tenant: Active membership (role: 'STUDENT')
    Tenant-->>Fastify: Set request.tenant & request.membership
    
    Fastify->>Handler: Execute Route Handler
    Handler->>DB: Query course WHERE tenant_id = 'org_apex' AND id = 'c_1'
    DB-->>Handler: Course row (status: 'PUBLISHED', capacity: 50)
    Handler->>DB: Count existing active enrollments: count = 12
    Handler->>Handler: canSelfEnroll policy check: PASSED
    
    Handler->>DB: INSERT INTO course_enrollments (id, tenant_id, course_id, learner_id, status='ACTIVE')
    Handler->>DB: INSERT INTO enrollment_history (fromStatus: null, toStatus: 'ACTIVE')
    Handler->>DB: INSERT INTO audit_events (action: 'COURSE_ENROLLED')
    DB-->>Handler: Enrollment row created
    
    Handler-->>Fastify: 201 Created { id, status: 'ACTIVE', enrolledAt }
    Fastify-->>Proxy: 201 Created JSON
    Proxy-->>Hook: 201 Created JSON
    Hook->>UI: invalidateQueries(['courses', 'apex'])
    UI-->>Alice: Replaces "Enroll Now" with green "Resume Learning" button!
```

### Detailed Operation Specifications:
- **UI File:** [`apps/web/src/app/t/[tenantSlug]/courses/[courseId]/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/courses/[courseId]/page.tsx)
- **Mutation Hook:** `useEnrollCourse(tenantSlug, courseId)` in [`apps/web/src/lib/enrollment-query.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/lib/enrollment-query.ts)
- **HTTP Method & Endpoint:** `POST /api/v1/t/:tenantSlug/courses/:courseId/enroll`
- **Request Headers:**
  - `Cookie: better-auth.session_token=<token>.<sig>`
  - `Content-Type: application/json`
- **Backend Handler:** `enrollRoutes` in [`apps/api/src/modules/enrollment/routes/enrollment.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/enrollment/routes/enrollment.ts)
- **Database Tables Modified:** `course_enrollments`, `enrollment_history`, `audit_events`
- **Error Cases Handled:**
  - `401 Unauthorized`: No active session cookie.
  - `404 Not Found`: Organization does not exist, or caller has no active membership in tenant.
  - `400 Bad Request`: Course is `DRAFT`, or capacity exceeded, or prerequisite incomplete.
  - `409 Conflict`: User is already enrolled in this course (`idx_course_enrollments_unique`).

---

## 2. Flow Trace 2: Instructor Creating a Lesson

Trace what happens when an instructor adds a Markdown lesson to a course section.

```mermaid
sequenceDiagram
    autonumber
    actor Bob as Instructor (Bob)
    participant UI as Curriculum Builder<br/>(courses/[id]/builder/page.tsx)
    participant Hook as useCreateLesson Mutation<br/>(curriculum-query.ts)
    participant Fastify as Fastify API (Port 4000)
    participant Auth as onRequest (authenticateSession)
    participant Tenant as preHandler (verifyTenantContext)
    participant Handler as Curriculum Route<br/>(routes/curriculum.ts)
    participant DB as PostgreSQL 16 (Port 5432)

    Bob->>UI: Enters title "Introduction to Fastify", clicks "Add Lesson"
    UI->>Hook: mutate({ title, contentType: 'MARKDOWN', moduleId: 'm_1' })
    Hook->>Fastify: POST /api/v1/t/apex/courses/c_1/modules/m_1/lessons
    
    Fastify->>Auth: Authenticate session -> request.user = Bob
    Fastify->>Tenant: verifyTenantContext -> request.tenant, request.membership
    
    Fastify->>Fastify: Zod perimeter validation (CreateLessonSchema)
    Fastify->>Handler: Execute handler
    Handler->>DB: Query course WHERE tenant_id = 'apex' AND id = 'c_1'
    DB-->>Handler: Course (instructorMembershipId: Bob.membershipId)
    Handler->>Handler: canManageCurriculum policy check: PASSED
    
    Handler->>DB: Query module WHERE tenant_id = 'apex' AND id = 'm_1' AND course_id = 'c_1'
    DB-->>Handler: Module verified
    
    Handler->>DB: Compute next sortOrder: SELECT coalesce(max(sort_order), -1) + 1
    Handler->>DB: INSERT INTO lessons (id, tenant_id, course_id, module_id, title, sort_order, status='DRAFT')
    DB-->>Handler: Lesson created
    
    Handler-->>Fastify: 201 Created { id, title, contentType: 'MARKDOWN', sortOrder }
    Fastify-->>Hook: 201 Created JSON
    Hook->>UI: invalidateQueries(['curriculum', 'apex', 'c_1'])
    UI-->>Bob: Lesson appears in section with drag handle and "Draft" badge!
```

### Detailed Operation Specifications:
- **UI File:** [`apps/web/src/app/t/[tenantSlug]/courses/[courseId]/builder/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/courses/[courseId]/builder/page.tsx)
- **Backend Handler:** [`apps/api/src/modules/catalog/routes/curriculum.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/catalog/routes/curriculum.ts)
- **Engine-Level FK Enforcement:** `lessons` requires:
  - `(tenant_id, module_id) REFERENCES course_modules(tenant_id, id)`
  - `(tenant_id, course_id) REFERENCES courses(tenant_id, id)`
- **Error Cases Handled:**
  - `403 Forbidden`: Caller is an instructor, but not the assigned instructor for this course.
  - `404 Not Found`: Module does not exist in this course.

---

## 3. Flow Trace 3: Student Submitting a Quiz Attempt & Server-Side Grading

Trace what happens when a student submits their completed quiz answers.

```mermaid
sequenceDiagram
    autonumber
    actor Alice as Student (Alice)
    participant UI as Quiz Runner<br/>(quizzes/[id]/take/[attemptId]/page.tsx)
    participant Hook as useSubmitQuizAttempt Mutation<br/>(quiz-query.ts)
    participant Fastify as Fastify API (Port 4000)
    participant Handler as Attempt Route<br/>(routes/attempts.ts)
    participant DB as PostgreSQL 16 (Port 5432)

    Alice->>UI: Clicks "Submit Quiz"
    UI->>Hook: mutate({ attemptId: "att_123" })
    Hook->>Fastify: POST /api/v1/t/apex/quizzes/q_1/attempts/att_123/submit
    
    Fastify->>Fastify: authenticateSession & verifyTenantContext
    Fastify->>Handler: Execute handler
    Handler->>DB: Query quiz_attempts WHERE tenant_id='apex' AND id='att_123' AND learner_id=Alice.membershipId
    DB-->>Handler: Attempt row (status: 'IN_PROGRESS', attemptNumber: 1)
    
    Handler->>DB: Query all quiz_questions & quiz_question_options WITH is_correct
    DB-->>Handler: Master questions & answer keys
    Handler->>DB: Query student's saved quiz_attempt_answers
    DB-->>Handler: Alice's selected option IDs
    
    Note over Handler: Execute gradeQuizSubmission():<br/>Evaluate each question, sum points, compute % score, check pass threshold
    
    Handler->>DB: BEGIN TRANSACTION
    Handler->>DB: Upsert pointsEarned & isCorrect on all quiz_attempt_answers
    Handler->>DB: UPDATE quiz_attempts SET status='SUBMITTED', score=9, total_points=10, score_percentage=90, passed=true, submitted_at=NOW()
    Handler->>DB: INSERT INTO audit_events (action: 'QUIZ_ATTEMPT_SUBMITTED')
    Handler->>DB: COMMIT TRANSACTION
    
    Handler-->>Fastify: 200 OK { id, score: 9, scorePercentage: 90, passed: true }
    Fastify-->>Hook: 200 OK JSON
    Hook->>UI: router.push('/t/apex/quizzes/q_1/attempts/att_123')
    UI-->>Alice: Renders Results Page showing 90% score, "PASSED" badge, and question review!
```

### Detailed Operation Specifications:
- **UI File:** [`apps/web/src/app/t/[tenantSlug]/quizzes/[quizId]/take/[attemptId]/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/quizzes/[quizId]/take/[attemptId]/page.tsx)
- **Backend Handler:** `submitAttempt` in [`apps/api/src/modules/assessment/routes/attempts.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/assessment/routes/attempts.ts)
- **Transaction Boundary:** Wrapping answer grades and attempt state in `db.transaction()` guarantees that partial grading never occurs.
- **Idempotency:** If called repeatedly, returns the existing graded result safely.

---

## 4. Flow Trace 4: Inviting a Member & Secure Acceptance

Trace what happens when an organization admin invites a teacher.

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Tenant Admin (Org A)
    participant UI as Member Management<br/>(members/page.tsx)
    participant Fastify as Fastify API (Port 4000)
    participant DB as PostgreSQL 16 (Port 5432)
    actor Bob as Invited User (Bob)

    Admin->>UI: Enters "bob@example.com", selects role "INSTRUCTOR"
    UI->>Fastify: POST /api/v1/t/org-a/members/invite { email, role: 'INSTRUCTOR' }
    Fastify->>DB: Verify caller is OWNER or ADMIN
    Fastify->>DB: Check Bob is not already an ACTIVE member (409)
    Fastify->>DB: Check no active pending invite exists (SEC-003)
    Fastify->>Fastify: Generate raw 32-byte hex token; compute SHA-256 hash
    Fastify->>DB: INSERT INTO tenant_invitations (tokenHash, email, role, 7-day TTL)
    Fastify-->>UI: 201 Created { token: rawToken }
    UI-->>Admin: Displays copyable link: /invite/[rawToken]

    Note over Admin,Bob: Bob receives link and navigates to /invite/[rawToken]
    Bob->>Fastify: POST /api/v1/invitations/accept { token: rawToken }
    Fastify->>Fastify: Hash token: tokenHash = sha256(rawToken)
    Fastify->>DB: Query tenant_invitations by tokenHash & PENDING & unexpired
    Note over Fastify: Security Invariant: Verify Bob's session email == invite email!
    Fastify->>DB: BEGIN TRANSACTION
    Fastify->>DB: UPSERT tenant_memberships (org_id, user_id, role='INSTRUCTOR', status='ACTIVE')
    Fastify->>DB: UPDATE tenant_invitations SET status='ACCEPTED'
    Fastify->>DB: COMMIT TRANSACTION
    Fastify-->>Bob: 200 OK { message: "Joined organization successfully" }
```

---

## 5. Flow Trace 5: Organization Switching & Cache Flush

Trace what happens when a user switches organizations in the UI header.

```mermaid
sequenceDiagram
    autonumber
    actor User as User (Hemen)
    participant Switcher as TenantSwitcher Component<br/>(tenant-switcher.tsx)
    participant Cache as TanStack Query Cache<br/>(queryClient)
    participant Router as Next.js Router
    participant Dashboard as Dashboard Page<br/>(/t/[tenantSlug]/dashboard)
    participant Fastify as Fastify API (Port 4000)

    User->>Switcher: Selects "Nexus University" from dropdown
    Switcher->>Cache: queryClient.clear()
    Note over Cache: All in-memory queries (courses, quizzes, rosters, analytics) are PURGED!
    Switcher->>Router: router.push('/t/nexus-edu/dashboard')
    Router->>Dashboard: Mounts dashboard for 'nexus-edu'
    Dashboard->>Fastify: GET /api/v1/t/nexus-edu/dashboard
    Fastify-->>Dashboard: 200 OK [Exclusively Nexus University data]
    Dashboard-->>User: Renders pristine Nexus dashboard with zero Apex data bleed!
```

---

## 6. Summary & Next Step

You now have a complete, end-to-end understanding of how real user actions travel across Next.js, Fastify, Drizzle, and PostgreSQL.

To review the exact mathematical formulas and algorithms governing progress, grading, and timers, proceed to [`16-business-rules-and-algorithms.md`](./16-business-rules-and-algorithms.md)!
