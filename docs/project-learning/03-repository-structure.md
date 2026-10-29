# 03 — Complete Repository Structure & File Inventory

> **Audience:** Senior Full-Stack Engineers, Code Reviewers, and Onboarding Developers  
> **Source of Truth:** Verified directly from file system trees across `apps/api`, `apps/web`, `packages/db`, and `packages/shared`.

---

## 1. Monorepo Architecture Overview

LearnSphere is structured as a **Modular Monolith** managed by **Turborepo** and **pnpm workspaces**. It consists of 2 deployable applications and 2 shared internal packages:

```
LMS/
├── apps/
│   ├── api/                   # Fastify 5 REST API (Port 4000)
│   └── web/                   # Next.js 15 App Router Frontend (Port 3000)
├── packages/
│   ├── db/                    # PostgreSQL 16 schemas, Drizzle client, migrations 0000-0010
│   └── shared/                # Shared Zod validation contracts, DTO types, enums
├── docs/                      # Architectural specifications, roadmaps, ADRs
├── AGENTS.md                  # Non-negotiable agent coding directives
├── LMS_AGENT_MASTER_BLUEPRINT.md # Master blueprint and specifications
├── package.json               # Monorepo root scripts & dev dependencies
├── pnpm-workspace.yaml        # Workspace package definitions
├── turbo.json                 # Turborepo task pipeline definitions
└── tsconfig.base.json         # Base strict TypeScript compiler options
```

---

## 2. Shared Workspaces (`packages/`)

### 2.1 `packages/shared` (Data Contracts & Zod Schemas)

**Core Responsibility:** The single source of truth for runtime validation contracts, request schemas, response DTOs, and TypeScript interfaces shared between the Fastify backend and the Next.js frontend.

| File Path | Key Exports | Primary Responsibilities | Who Imports It | Risk if Modified |
| :--- | :--- | :--- | :--- | :--- |
| [`src/index.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/shared/src/index.ts) | Barrel export | Re-exports all contract modules | All apps & packages | Compile break if exports renamed |
| [`src/tenancy.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/shared/src/tenancy.ts) | `CreateOrganizationSchema`, `InviteMemberSchema`, `AcceptInvitationSchema`, `MemberResponseSchema` | Validates organization creation, member invites, token schemas | Fastify `tenants.ts`, Next.js `invite/[token]` | Bad requests or validation mismatches |
| [`src/catalog.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/shared/src/catalog.ts) | `CreateCourseSchema`, `UpdateCourseSchema`, `CourseResponseSchema` | Validates course creation, slug generation, category enums | Fastify `courses.ts`, Next.js course forms | Incompatible course payloads |
| [`src/curriculum.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/shared/src/curriculum.ts) | `CreateModuleSchema`, `CreateLessonSchema`, `ReorderCurriculumSchema` | Validates sections, lessons, drag-and-drop sort order | Fastify `curriculum.ts`, Next.js builder | Broken drag-and-drop or curriculum edits |
| [`src/resources.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/shared/src/resources.ts) | `CreateResourceSchema`, `ResourceResponseSchema` | Validates lesson file uploads and external video/document links | Fastify `resources.ts`, Next.js player | Media upload failures |
| [`src/enrollments.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/shared/src/enrollments.ts) | `EnrollCourseSchema`, `AssignEnrollmentSchema`, `EnrollmentResponseSchema` | Validates self/assigned enrollments, capacity rules | Fastify `enrollment.ts`, Next.js roster | Broken student enrollments |
| [`src/progress.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/shared/src/progress.ts) | `ToggleLessonProgressSchema`, `CourseProgressResponseSchema` | Validates lesson completion flags and progress DTOs | Fastify `progress.ts`, Next.js player | Progress math or UI sync breaks |
| [`src/quizzes.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/shared/src/quizzes.ts) | `CreateQuizSchema`, `SaveQuizAnswerInputSchema`, `QuizAttemptResponseSchema` | Validates quiz authoring, question options, attempt responses | Fastify `quizzes.ts`, Next.js runner | Quiz submission failure |
| [`src/assignments.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/shared/src/assignments.ts) | `CreateAssignmentSchema`, `SubmitAssignmentSchema`, `GradeSubmissionSchema` | Validates assignment authoring, rubric criteria, file submission | Fastify `assignments.ts`, Next.js views | Assignment grading queue break |
| [`src/instructor.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/shared/src/instructor.ts) | `InstructorDashboardResponseSchema` | Aggregated metrics schema for instructors | Fastify `dashboard.ts`, Next.js views | Dashboard data rendering crashes |
| [`src/analytics.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/shared/src/analytics.ts) | `OrganizationDashboardResponseSchema` | Aggregated organization metrics schema for Tenant Admins | Fastify `analytics.ts`, Next.js admin view | Organization overview crashes |

---

### 2.2 `packages/db` (PostgreSQL Schemas, Migrations & Drizzle Client)

**Core Responsibility:** Manages database connection pooling, table definitions, composite engine-level foreign keys, unique constraints, and schema migrations.

| File Path | Key Exports | Primary Responsibilities | Who Imports It | Risk if Modified |
| :--- | :--- | :--- | :--- | :--- |
| [`src/client.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/db/src/client.ts) | `db`, `queryClient`, `checkDatabaseConnection()` | Connection pool initialization (`max: 10`), ping health check | Fastify `app.ts`, `health.ts`, all routes | Database connection drops |
| [`src/schema/auth.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/db/src/schema/auth.ts) | `users`, `sessions`, `accounts`, `verifications` | Better Auth tables (passwords, session tokens, user identity) | Fastify `auth.ts`, `auth-context.ts` | Complete authentication failure |
| [`src/schema/organizations.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/db/src/schema/organizations.ts) | `organizations` | Tenant records (`id`, `name`, `slug`, `status`, `metadata`) | Fastify `tenant-context.ts`, routes | Multi-tenant resolution failure |
| [`src/schema/memberships.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/db/src/schema/memberships.ts) | `tenantMemberships` | Links users to organizations (`role`, `status`, composite unique) | Fastify `tenant-context.ts`, policies | Role-based authorization fails |
| [`src/schema/invitations.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/db/src/schema/invitations.ts) | `tenantInvitations` | Pending tenant invitations (`tokenHash`, `role`, 7-day TTL) | Fastify `tenants.ts` | Member invitation acceptance fails |
| [`src/schema/courses.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/db/src/schema/courses.ts) | `courses` | Course catalog with composite PK `(tenant_id, id)` | Fastify `courses.ts`, policies | Course catalog corruption |
| [`src/schema/modules.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/db/src/schema/modules.ts) | `courseModules` | Sections/Chapters with composite FK `(tenant_id, course_id)` | Fastify `curriculum.ts` | Curriculum builder corruption |
| [`src/schema/lessons.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/db/src/schema/lessons.ts) | `lessons` | Lessons (`MARKDOWN`, `VIDEO_EMBED`, `PDF_DOCUMENT`) | Fastify `curriculum.ts`, `progress.ts` | Lesson playback or progress fails |
| [`src/schema/resources.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/db/src/schema/resources.ts) | `lessonResources` | Uploaded attachments and media files | Fastify `resources.ts` | File downloads broken |
| [`src/schema/enrollments.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/db/src/schema/enrollments.ts) | `courseEnrollments`, `enrollmentHistory` | Student enrollments with composite unique `(tenant, course, learner)` | Fastify `enrollment.ts`, `progress.ts` | Double enrollments, roster leaks |
| [`src/schema/progress.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/db/src/schema/progress.ts) | `lessonProgress`, `learningHistory` | Lesson completion flags and immutable action timeline | Fastify `progress.ts` | Incorrect progress calculation |
| [`src/schema/quizzes.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/db/src/schema/quizzes.ts) | `quizzes`, `quizQuestions`, `quizQuestionOptions`, `quizAttempts`, `quizAttemptAnswers` | Quizzes, questions, options, attempts, and submitted answers | Fastify `quizzes.ts`, `attempts.ts` | Grading engine or attempts fail |
| [`src/schema/assignments.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/db/src/schema/assignments.ts) | `assignments`, `assignmentSubmissions` | Homework assignments, student submissions, and rubric grades | Fastify `assignments.ts` | Assignment submissions fail |
| [`src/schema/audit.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/db/src/schema/audit.ts) | `auditEvents` | Immutable security audit trail | Fastify `audit.ts` service | Compliance audit logging lost |

---

## 3. Backend Application (`apps/api`)

**Core Responsibility:** High-speed REST API server handling request validation, session authentication, tenant resolution, authorization policies, and database transactions.

### 3.1 Core Architecture & Hooks
- [`src/app.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/app.ts): Constructs Fastify instance, registers plugins (Helmet, CORS, Cookie, Multipart, Swagger, Scalar `/docs`), attaches `authenticateSession`, and mounts all module routes under `/api/v1`.
- [`src/index.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/index.ts): Process entry point; reads port (default `4000`), binds host `0.0.0.0`, and handles graceful shutdown signals (`SIGINT`, `SIGTERM`).
- [`src/plugins/auth.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/plugins/auth.ts): Configures Better Auth with Drizzle adapter and email/password authentication.
- [`src/hooks/auth-context.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/hooks/auth-context.ts):
  - `authenticateSession`: `onRequest` hook that extracts Bearer token or cookie, queries active unexpired session, and decorates `request.user`.
  - `requireAuth`: `preHandler` hook enforcing 401 Unauthorized if `request.user` is missing.
- [`src/hooks/tenant-context.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/hooks/tenant-context.ts):
  - `verifyTenantContext`: `preHandler` hook resolving `:tenantSlug`. Verifies organization status and active user membership. Returns `404 Not Found` for nonexistent or unauthorized tenants. Decorates `request.tenant` and `request.membership`.

### 3.2 Domain Routes & Policies
- **Tenancy Module:**
  - [`src/modules/tenancy/routes/tenants.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/tenancy/routes/tenants.ts): Create organization, list user's organizations, get tenant profile, update organization, list members, invite member, accept invitation.
  - [`src/modules/tenancy/routes/analytics.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/tenancy/routes/analytics.ts): Real PostgreSQL aggregate metrics for Tenant Admins / Owners.
  - [`src/modules/tenancy/policies/tenancy.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/tenancy/policies/tenancy.ts): Pure policy functions (`canManageOrganization`, `canInviteMembers`, `canRemoveMember`).
  - [`src/modules/tenancy/services/audit.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/tenancy/services/audit.ts): Appends immutable audit records to `audit_events`.
- **Catalog Module:**
  - [`src/modules/catalog/routes/courses.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/catalog/routes/courses.ts): Course CRUD, publish readiness gate, category listing.
  - [`src/modules/catalog/routes/curriculum.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/catalog/routes/curriculum.ts): Sections and lessons CRUD, atomic reordering.
  - [`src/modules/catalog/routes/resources.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/catalog/routes/resources.ts): File uploads, streaming downloads, external resource links.
  - [`src/modules/catalog/policies/course-policy.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/catalog/policies/course-policy.ts): Pure policy functions (`canEditCourse`, `canPublishCourse`, `canViewCourse`).
- **Enrollment & Progress Module:**
  - [`src/modules/enrollment/routes/enrollment.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/enrollment/routes/enrollment.ts): Self-enrollment, instructor assignment, drop/reactivate, course roster.
  - [`src/modules/enrollment/routes/progress.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/enrollment/routes/progress.ts): Student Learning Player syllabus, lesson access tracking, progress toggle, 100% completion auto-transition.
  - [`src/modules/enrollment/policies/enrollment-policy.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/enrollment/policies/enrollment-policy.ts): Capacity checks, prerequisite checks, player access rules.
- **Assessment Module:**
  - [`src/modules/assessment/routes/quizzes.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/assessment/routes/quizzes.ts): Quiz authoring, questions, options, publish gate.
  - [`src/modules/assessment/routes/attempts.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/assessment/routes/attempts.ts): Attempt runner, answer saving, server-side grading, answer-key stripping.
  - [`src/modules/assessment/routes/assignments.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/assessment/routes/assignments.ts): Assignment creation, student submissions, instructor grading queue.
  - [`src/modules/assessment/policies/quiz-policy.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/assessment/policies/quiz-policy.ts): Validation and grading policies.
  - [`src/modules/assessment/policies/assignment-policy.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/assessment/policies/assignment-policy.ts): Submission and grading permissions.
- **Instructor Module:**
  - [`src/modules/instructor/routes/dashboard.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/instructor/routes/dashboard.ts): Instructor metrics and assigned courses.

---

## 4. Frontend Application (`apps/web`)

**Core Responsibility:** Next.js 15 App Router client application providing role-tailored views, tenant switching, TanStack Query caching, and accessible UI components.

### 4.1 Routing & Views (`src/app/`)
- `layout.tsx`: Root layout with TanStack Query provider and global fonts.
- `page.tsx`: Marketing landing page / redirect to user organizations.
- `(auth)/login/page.tsx` & `(auth)/register/page.tsx`: Login and registration views using Better Auth React client.
- `invite/[token]/page.tsx`: Token acceptance workflow for invited members.
- `organizations/page.tsx` & `organizations/new/page.tsx`: Organization directory and creation view.
- `t/[tenantSlug]/layout.tsx`: **Tenant App Shell** containing persistent Header, Sidebar, and Tenant Switcher.
- `t/[tenantSlug]/dashboard/page.tsx`: Dynamic dashboard switching between Student, Instructor, and Organization views.
- `t/[tenantSlug]/courses/page.tsx`: Course catalog grid with search and category filters.
- `t/[tenantSlug]/courses/new/page.tsx`: Course creation wizard with Zod validation.
- `t/[tenantSlug]/courses/[courseId]/builder/page.tsx`: **Course Curriculum Editor** with dnd-kit drag-and-drop reordering.
- `t/[tenantSlug]/courses/[courseId]/learn/page.tsx`: **Student Learning Player** with syllabus sidebar, Markdown renderer, and video embed.
- `t/[tenantSlug]/courses/[courseId]/roster/page.tsx`: Instructor roster management and student progress modal.
- `t/[tenantSlug]/my-learning/page.tsx`: Student learning portal showing active and completed enrollments.
- `t/[tenantSlug]/quizzes/`: Quiz listing, creation, builder, test runner (`/take/[attemptId]`), and attempt review (`/attempts/[attemptId]`).
- `t/[tenantSlug]/courses/[courseId]/assignments/`: Assignment list, submission view, and instructor grading queue.
- `t/[tenantSlug]/members/page.tsx`: Member directory and invite dialog.
- `t/[tenantSlug]/settings/page.tsx`: Organization metadata and settings (Owner-only).

### 4.2 Data Fetching & Query Hooks (`src/lib/`)
- `api-client.ts`: Custom `apiFetch` wrapper with `credentials: 'include'` and structured `ApiError`.
- `auth-client.ts`: Better Auth React client (`signIn`, `signUp`, `signOut`, `useSession`).
- `tenancy-query.ts`: `useUserOrganizations`, `useTenantProfile`, `useTenantMembers`, `useInviteMember`.
- `catalog-query.ts`: `useTenantCourses`, `useCourseDetails`, `useCreateCourse`, `useUpdateCourse`.
- `curriculum-query.ts`: `useCurriculum`, `useCreateModule`, `useCreateLesson`, `useReorderCurriculum`.
- `enrollment-query.ts`: `useMyLearning`, `useEnrollCourse`, `useCourseRoster`.
- `progress-query.ts`: `useCoursePlayer`, `useCourseProgress`, `useToggleProgress`.
- `quiz-query.ts`: `useTenantQuizzes`, `useQuizDetails`, `useQuizAttempt`, `useSubmitQuizAttempt`.
- `assignment-query.ts`: `useAssignments`, `useSubmitAssignment`, `useGradeSubmission`.
- `instructor-query.ts`: `useInstructorDashboard`.

---

## 5. Summary & Next Step

Every single file in LearnSphere has a well-defined boundary: contracts live in `packages/shared`, database models in `packages/db`, business logic and security in `apps/api`, and user presentation in `apps/web`.

To see how these architectural boundaries communicate as a high-performance system, proceed to [`04-system-architecture.md`](./04-system-architecture.md)!
