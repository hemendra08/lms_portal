# LearnSphere LMS — Navigation Map & Route Architecture

> **Document Version:** 1.0  
> **Status:** Ratified Navigation & Routing Specification  
> **Framework:** Next.js 15 App Router  

---

## 1. Global Sitemap & Route Hierarchy

```mermaid
graph TD
    ROOT["/ (Landing or Redirect to /login)"] --> AUTH["/login (Authentication)"]
    AUTH --> ORG_PICKER["/select-organization (Tenant Switcher)"]
    
    %% Platform Tier
    AUTH --> PLATFORM["/platform/* (Platform Super Admin)"]
    PLATFORM --> PLT_DASH["/platform/dashboard"]
    PLATFORM --> PLT_TENANTS["/platform/tenants"]
    PLT_TENANTS --> PLT_NEW["/platform/tenants/new"]
    PLT_TENANTS --> PLT_DETAIL["/platform/tenants/:id"]
    PLATFORM --> PLT_USERS["/platform/users (P1)"]
    
    %% Tenant Tier
    ORG_PICKER --> TENANT["/t/:tenantSlug/* (Tenant Scope)"]
    
    %% Admin Routes
    TENANT --> T_DASH["/t/:slug/dashboard (Role-Aware)"]
    TENANT --> T_MEMBERS["/t/:slug/members"]
    TENANT --> T_COURSES["/t/:slug/admin/courses"]
    TENANT --> T_REPORTS["/t/:slug/reports (P1)"]
    TENANT --> T_SETTINGS["/t/:slug/settings"]
    
    %% Instructor Routes
    TENANT --> T_INS_DASH["/t/:slug/instructor/dashboard"]
    TENANT --> T_COURSE_NEW["/t/:slug/courses/new"]
    TENANT --> T_COURSE_EDIT["/t/:slug/courses/:id/edit"]
    T_COURSE_EDIT --> T_CURRICULUM["/t/:slug/courses/:id/curriculum"]
    T_COURSE_EDIT --> T_STUDENTS["/t/:slug/courses/:id/students"]
    T_CURRICULUM --> T_QUIZ_EDIT["/t/:slug/quizzes/:id/edit"]
    
    %% Student Routes
    TENANT --> T_CATALOG["/t/:slug/catalog"]
    T_CATALOG --> T_COURSE_VIEW["/t/:slug/courses/:id"]
    TENANT --> T_MY_LEARN["/t/:slug/my-learning"]
    T_MY_LEARN --> T_LEARN["/t/:slug/courses/:id/learn/:lessonId"]
    T_LEARN --> T_QUIZ_ATTEMPT["/t/:slug/quizzes/:id/attempt"]
    TENANT --> T_PROGRESS["/t/:slug/my-progress"]
```

---

## 2. Next.js App Router Folder Structure

The frontend route tree directly matches this navigation model in `apps/web/app/`:

```text
apps/web/app/
├── (auth)/
│   ├── login/
│   │   └── page.tsx               # SCR-COM-01: Global Login
│   └── select-organization/
│       └── page.tsx               # SCR-COM-02: Organization Selection
├── platform/                      # Platform Super Admin Realm
│   ├── layout.tsx                 # Platform Shell Layout (Role Guard)
│   ├── dashboard/
│   │   └── page.tsx               # SCR-PLT-01: Platform Dashboard
│   └── tenants/
│       ├── page.tsx               # SCR-PLT-02: Organization Directory
│       ├── new/
│       │   └── page.tsx           # SCR-PLT-03: Onboarding
│       └── [tenantId]/
│           └── page.tsx           # SCR-PLT-04: Tenant Detail
├── t/
│   └── [tenantSlug]/              # Dynamic Tenant Realm
│       ├── layout.tsx             # Tenant Shell Layout (preHandler Context Injection)
│       ├── dashboard/
│       │   └── page.tsx           # SCR-ORG-01 / SCR-STU-01: Role-Aware Dashboard
│       ├── members/
│       │   └── page.tsx           # SCR-ORG-02: Members Roster
│       ├── settings/
│       │   └── page.tsx           # SCR-ORG-07: Settings & Theming
│       ├── catalog/
│       │   └── page.tsx           # SCR-STU-02: Published Course Catalog
│       ├── my-learning/
│       │   └── page.tsx           # SCR-STU-04: Active Student Courses
│       ├── courses/
│       │   ├── new/
│       │   │   └── page.tsx       # SCR-INS-02: Create Course
│       │   └── [courseId]/
│       │       ├── page.tsx       # SCR-STU-03: Course Detail & Enrollment
│       │       ├── edit/
│       │       │   └── page.tsx   # SCR-INS-02: Course Metadata
│       │       ├── curriculum/
│       │       │   └── page.tsx   # SCR-INS-03: Section & Lesson Editor
│       │       ├── students/
│       │       │   └── page.tsx   # SCR-INS-05: Enrolled Student Roster
│       │       └── learn/
│       │           └── [lessonId]/
│       │               └── page.tsx # SCR-STU-05: Distraction-Free Lesson Player
│       ├── quizzes/
│       │   └── [quizId]/
│       │       ├── edit/
│       │       │   └── page.tsx   # SCR-INS-04: Quiz Authoring
│       │       └── attempt/
│       │           └── page.tsx   # SCR-STU-06: Quiz Taking & Evaluation
│       └── invite/
│           └── page.tsx           # SCR-COM-03: Invitation Acceptance
├── not-found.tsx                  # SCR-COM-04: 404 Error Boundary
└── error.tsx                      # 500 Unhandled Error Boundary
```

---

## 3. Dynamic Navigation Guards & Redirection Rules

```mermaid
flowchart TD
    REQUEST["User requests /t/:slug/..."] --> CHECK_SESSION{"Is User Authenticated?"}
    CHECK_SESSION -->|"No"| REDIRECT_LOGIN["Redirect to /login?callbackUrl=..."]
    CHECK_SESSION -->|"Yes"| CHECK_MEMBERSHIP{"Does user have ACTIVE membership in :slug?"}
    CHECK_MEMBERSHIP -->|"No"| NOT_FOUND["Render 404 Not Found (Prevent Tenant Probing)"]
    CHECK_MEMBERSHIP -->|"Yes"| CHECK_ROUTE_ROLE{"Does user role meet route requirement?"}
    CHECK_ROUTE_ROLE -->|"No"| FORBIDDEN["Render 403 Forbidden Screen"]
    CHECK_ROUTE_ROLE -->|"Yes"| RENDER_PAGE["Render Requested Page"]
```

### Core Navigation Guard Rules:
1. **Unauthenticated Redirect:** Any private route accessed without an active session cookie redirects immediately to `/login?callbackUrl=...`.
2. **Missing Tenant Membership = 404:** If User A attempts to navigate to `/t/horizon/dashboard` without an active membership in Horizon Corp, the server renders a `404 Not Found` page (never `403` or a redirect to login), ensuring Horizon's existence or absence is not leaked to User A.
3. **Role-Aware Dashboard Routing:** When accessing `/t/:slug/dashboard`:
   - Role `OWNER` or `ADMIN`: Renders Executive Management Dashboard (`SCR-ORG-01`).
   - Role `INSTRUCTOR`: Renders Instructor Authoring Dashboard (`SCR-INS-01`).
   - Role `STUDENT`: Renders Learning Progress Dashboard (`SCR-STU-01`).
