# LearnSphere LMS — User Journeys & End-to-End Scenarios

> **Document Version:** 1.0  
> **Status:** Ratified UX & Product Flow Specification  
> **Author:** Senior UX Architect & Product Analyst  
> **Target Audience:** Product Teams, QA Engineers, Full-Stack Developers  

---

## 1. Journey Index

1. **Journey 1: Platform Admin Provisions Tenant & Onboards Owner**
2. **Journey 2: Organization Admin Invites Members & Configures Branding**
3. **Journey 3: Instructor Authors Curriculum & Publishes Course**
4. **Journey 4: Student Enrolls, Studies Lessons, & Passes Quiz**
5. **Journey 5: Multi-Organization User Switches Context Seamlessly**
6. **Journey 6: Cross-Tenant Attack & Defense (Security Journey)**

---

## 2. Journey 1: Platform Admin Provisions Tenant & Onboards Owner

```mermaid
sequenceDiagram
    autonumber
    actor PSA as Platform Super Admin
    actor Owner as Organization Owner
    participant Web as Web Application
    participant API as Fastify Backend
    participant DB as PostgreSQL Database

    PSA->>Web: Logs in at /login
    Web->>API: POST /api/auth/sign-in/email
    API-->>Web: Sets session cookie (platformRole: PLATFORM_SUPER_ADMIN)
    Web->>PSA: Redirects to /platform/dashboard
    
    PSA->>Web: Navigates to /platform/tenants/new
    PSA->>Web: Enters Tenant Name ("Northstar Academy"), Slug ("northstar"), Owner Email ("dean@northstar.edu")
    Web->>API: POST /api/v1/platform/tenants
    API->>DB: INSERT INTO organization (name, slug, status='ACTIVE')
    API->>DB: INSERT INTO user (email, name) + member (role='OWNER')
    API-->>Web: 201 Created ({ tenant, ownerMembership })
    Web->>PSA: Displays Success Modal with Onboarding Link
    
    Note over Owner,Web: Owner receives onboarding link / invitation
    Owner->>Web: Opens /t/northstar/invite?token=...
    Owner->>Web: Sets secure password & logs in
    Web->>Owner: Renders Organization Dashboard (/t/northstar/dashboard)
```

---

## 3. Journey 2: Organization Admin Invites Members & Configures Branding

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Tenant Admin
    actor Instructor as Invited Instructor
    participant Web as Web App
    participant API as Fastify Backend
    participant DB as PostgreSQL

    Admin->>Web: Opens /t/northstar/members
    Admin->>Web: Clicks "Invite Member" -> Enters "prof@northstar.edu", Role = INSTRUCTOR
    Web->>API: POST /api/v1/tenants/northstar/invitations
    API->>DB: Hash token & INSERT INTO invitation (expires_at = NOW() + 7 days)
    API-->>Web: 201 Created ({ invitationUrl })
    Web->>Admin: Displays link copied confirmation toast

    Note over Instructor,Web: Instructor accepts invitation
    Instructor->>Web: Clicks invite URL (/t/northstar/invite?token=...)
    Web->>API: GET /api/v1/tenants/northstar/invitations/validate?token=...
    API-->>Web: 200 OK (Valid invitation for prof@northstar.edu)
    Instructor->>Web: Signs in / Sets password
    Web->>API: POST /api/v1/tenants/northstar/invitations/accept
    API->>DB: Update invitation status='ACCEPTED' & INSERT member (role='INSTRUCTOR')
    API-->>Web: 200 OK
    Web->>Instructor: Redirects to Instructor Dashboard (/t/northstar/instructor/dashboard)
```

---

## 4. Journey 3: Instructor Authors Curriculum & Publishes Course

```mermaid
sequenceDiagram
    autonumber
    actor Inst as Instructor
    participant Web as Web App
    participant API as Fastify Backend
    participant DB as PostgreSQL

    Inst->>Web: Opens /t/northstar/instructor/dashboard
    Inst->>Web: Clicks "Create Course"
    Inst->>Web: Enters Title ("Astrophysics 101"), Description, and Slug
    Web->>API: POST /api/v1/tenants/northstar/courses
    API->>DB: INSERT INTO courses (tenant_id, instructor_membership_id, status='DRAFT')
    API-->>Web: 201 Created ({ courseId })
    Web->>Inst: Redirects to Curriculum Builder (/t/northstar/courses/:id/curriculum)

    Inst->>Web: Adds Module ("Module 1: Celestial Mechanics")
    Web->>API: POST /api/v1/tenants/northstar/courses/:id/modules
    API->>DB: INSERT INTO course_modules (tenant_id, course_id, title)
    API-->>Web: 201 Created

    Inst->>Web: Adds Lesson ("Lesson 1: Planetary Orbits") with Markdown text
    Web->>API: POST /api/v1/tenants/northstar/modules/:moduleId/lessons
    API->>DB: INSERT INTO lessons (tenant_id, module_id, body)
    API-->>Web: 201 Created

    Inst->>Web: Adds MCQ Quiz with 2 questions & options
    Web->>API: POST /api/v1/tenants/northstar/quizzes
    API->>DB: INSERT INTO quizzes & quiz_questions & question_options
    API-->>Web: 201 Created

    Inst->>Web: Clicks "Publish Course"
    Web->>API: POST /api/v1/tenants/northstar/courses/:id/publish
    API->>API: Policy Check (Verify course has published lessons & ownership)
    API->>DB: UPDATE courses SET status = 'PUBLISHED'
    API-->>Web: 200 OK
    Web->>Inst: Updates Course Status Badge to "PUBLISHED"
```

---

## 5. Journey 4: Student Enrolls, Studies Lessons, & Passes Quiz

```mermaid
sequenceDiagram
    autonumber
    actor Stu as Student (Alice)
    participant Web as Web App
    participant API as Fastify Backend
    participant DB as PostgreSQL

    Stu->>Web: Opens Course Catalog (/t/northstar/catalog)
    Stu->>Web: Clicks "Astrophysics 101" -> Clicks "Enroll Now"
    Web->>API: POST /api/v1/tenants/northstar/courses/:id/enrollments
    API->>DB: INSERT INTO enrollments (tenant_id, course_id, learner_membership_id, status='ACTIVE')
    API-->>Web: 201 Created
    Web->>Stu: Redirects to Lesson Player (/t/northstar/courses/:id/learn/:lesson1Id)

    Stu->>Web: Reads lesson -> Clicks "Mark as Complete & Next"
    Web->>API: PUT /api/v1/tenants/northstar/lessons/:lesson1Id/complete
    API->>DB: INSERT INTO lesson_progress (tenant_id, enrollment_id, lesson_id)
    API->>API: Compute new progress percentage (50%)
    API-->>Web: 200 OK ({ progressPercentage: 50 })
    Web->>Stu: Progress bar advances to 50% -> Next lesson loads

    Stu->>Web: Reaches Quiz -> Clicks "Start Quiz"
    Web->>API: POST /api/v1/tenants/northstar/quizzes/:quizId/attempts
    API->>DB: INSERT INTO quiz_attempts (status='STARTED')
    API-->>Web: 201 Created (Questions & Options WITHOUT answer keys!)
    
    Stu->>Web: Selects options -> Clicks "Submit Quiz"
    Web->>API: POST /api/v1/tenants/northstar/attempts/:attemptId/submit
    API->>DB: Transactional evaluation against question_options.is_correct
    API->>DB: UPDATE quiz_attempts SET status='GRADED', score_percentage=100, result='PASSED'
    API->>DB: UPDATE enrollments SET status='COMPLETED' (100% course progress)
    API-->>Web: 200 OK ({ result: "PASSED", score: 100 })
    Web->>Stu: Displays Success Celebration Banner & 100% Completed Badge
```

---

## 6. Journey 5: Multi-Organization User Switches Context Seamlessly

```mermaid
sequenceDiagram
    autonumber
    actor User as Multi-Org User (Charlie)
    participant Web as Web App
    participant QueryCache as TanStack Query Cache
    participant API as Fastify Backend
    participant DB as PostgreSQL

    Note over User,Web: Charlie is INSTRUCTOR in Northstar, STUDENT in Horizon
    User->>Web: Working on Northstar Course (/t/northstar/instructor/dashboard)
    User->>Web: Opens Topbar Tenant Switcher -> Clicks "Horizon Corp"
    
    Note over Web,QueryCache: Cache Purge Phase
    Web->>QueryCache: queryClient.removeQueries({ queryKey: ['tenant'] })
    Web->>Web: Route transition to /t/horizon/dashboard
    
    Web->>API: GET /api/v1/tenants/horizon/dashboard
    API->>API: PreHandler verifies Charlie has ACTIVE membership in Horizon
    API->>DB: Fetch Horizon-specific data (Charlie's enrolled courses)
    API-->>Web: 200 OK (Horizon data only)
    Web->>User: Renders Horizon Student Dashboard (Northstar courses are 100% hidden)
```

---

## 7. Journey 6: Cross-Tenant Attack & Defense (Security Journey)

```mermaid
sequenceDiagram
    autonumber
    actor Attacker as Malicious User (Bob from Horizon)
    participant Web as Web App
    participant API as Fastify Backend
    participant DB as PostgreSQL

    Note over Attacker,Web: Bob knows UUID of Northstar's private Course A1
    Attacker->>Web: Manually types /t/horizon/courses/a1a1a1a1-uuid/edit
    Web->>API: GET /api/v1/tenants/horizon/courses/a1a1a1a1-uuid
    API->>DB: SELECT * FROM courses WHERE tenant_id = 'horizon-id' AND id = 'a1a1a1a1-uuid'
    DB-->>API: 0 Rows Returned (Course belongs to Northstar!)
    API-->>Web: 404 Not Found ({ code: "NOT_FOUND" })
    Web->>Attacker: Displays Universal "Resource Not Found" Screen
    
    Note over Attacker,Web: Attacker attempts slug spoofing in API call
    Attacker->>API: GET /api/v1/tenants/northstar/courses/a1a1a1a1-uuid<br/>Header: Cookie (Bob's Horizon Session)
    API->>DB: Check membership for Bob's user_id in 'northstar'
    DB-->>API: No membership found
    API-->>Attacker: 404 Not Found (Preserves organization privacy)
```
