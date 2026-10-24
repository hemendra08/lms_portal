# LearnSphere LMS — Detailed Milestone Specifications

> **Audience:** Senior Engineers, AI Coding Agents, and QA Architects  
> **Source of Truth:** `LMS_AGENT_MASTER_BLUEPRINT.md` and `docs/`  
> **Core Mandate:** Multi-tenancy is a Day-1 architectural invariant. Each milestone must be executed sequentially with zero unverified assumptions.

---

## Table of Contents
1. [M01: Repository Foundation (BUILD NOW)](#m01-repository-foundation)
2. [M02: Database & Authentication Foundations (BUILD NOW)](#m02-database--authentication-foundations)
3. [M03: Organization (Tenant) Lifecycle & Management (BUILD NOW)](#m03-organization-creation--tenant-management)
4. [M04: Multi-Tenant Membership Management (BUILD NOW)](#m04-multi-tenant-membership-management)
5. [M05: Tenant Context Resolution & Switching (BUILD NOW)](#m05-tenant-context-resolution--switching)
6. [M06: Authorization & Isolation Testing Suite (BUILD NOW)](#m06-authorization--isolation-testing-suite)
7. [M07: Interactive Dashboard Foundation & App Shell (BUILD NOW)](#m07-interactive-dashboard-foundation--app-shell)
8. [M08: Course & Lesson Management (BUILD NEXT)](#m08-course--lesson-management)
9. [M09: Enrollment & Access Control (BUILD NEXT)](#m09-enrollment--access-control)
10. [M10: Student Learning Experience & Progress Tracking (BUILD NEXT)](#m10-student-learning-experience--progress-tracking)
11. [M11: Assessments & Grading Engine (BUILD NEXT)](#m11-assessments--grading-engine)
12. [M12: Extended LMS Capabilities (LATER)](#m12-extended-lms-capabilities)

---

## M01: Repository Foundation

- **Milestone ID:** `M01-REPO-FOUNDATION`
- **Scope:** **BUILD NOW (Priority 0)**
- **Required Features:** Core Monorepo scaffolding, Turborepo orchestration, shared packages.
- **Dependencies:** None.
- **Database Changes:** None.
- **APIs:** None.
- **UI Screens:** None.
- **Testing Requirements:**
  - `pnpm test` executes across monorepo workspace without errors.
  - TypeScript compilation `pnpm typecheck` succeeds under strict configuration.
- **Security Requirements:**
  - `.gitignore` prevents checking in `.env`, secrets, or `node_modules`.
  - Workspace boundaries prevent frontend from accessing backend modules directly.
- **Acceptance Criteria:**
  - [ ] Monorepo structure setup (`apps/web`, `apps/api`, `packages/contracts`, `packages/config`).
  - [ ] Turborepo configured with pipeline tasks (`dev`, `build`, `lint`, `typecheck`, `test`).
  - [ ] Shared TypeScript strict configuration working across all packages.
  - [ ] `packages/contracts` compiles pure Zod schemas without circular references.
- **Deliverables:**
  - `package.json`, `pnpm-workspace.yaml`, `turbo.json`.
  - Base `tsconfig.json` and linter configurations in `packages/config`.
  - Empty `@learnsphere/contracts` package ready for schema exports.
- **Out-of-Scope:** Dockerfiles, CI/CD runners, production deployment scripts.

---

## M02: Database & Authentication Foundations

- **Milestone ID:** `M02-AUTH-DB-FOUNDATION`
- **Scope:** **BUILD NOW (Priority 0)**
- **Required Features:** `I01` (Local Authentication via Better Auth), PostgreSQL schema baseline, Drizzle ORM setup.
- **Dependencies:** `M01-REPO-FOUNDATION`.
- **Database Changes:**
  - `users`: `id`, `name`, `email` (unique), `email_verified`, `image`, `created_at`, `updated_at`.
  - `sessions`: `id`, `user_id` (FK $\rightarrow$ `users.id`), `token`, `expires_at`, `ip_address`, `user_agent`.
  - `accounts`: `id`, `user_id`, `account_id`, `provider_id`, `password_hash`, `created_at`.
  - `verifications`: `id`, `identifier`, `value`, `expires_at`.
- **APIs:**
  - `POST /api/auth/sign-in/email`: User authentication with password.
  - `POST /api/auth/sign-up/email`: User registration.
  - `POST /api/auth/sign-out`: Session invalidation.
  - `GET /api/auth/get-session`: Returns active user identity.
- **UI Screens:**
  - Login Screen (`/login`)
  - Registration Screen (`/register`)
- **Testing Requirements:**
  - User can register with valid credentials.
  - Duplicate email returns `400 Bad Request`.
  - Session cookies set with `HttpOnly`, `SameSite=Lax`.
- **Security Requirements:**
  - Password hashing via Argon2id / Bcrypt with high work factor.
  - No plain-text passwords or hashes returned in API payloads or logs.
- **Acceptance Criteria:**
  - [ ] Local PostgreSQL database connects cleanly via Drizzle ORM.
  - [ ] Better Auth initialized and mounted in Fastify plugin.
  - [ ] Migrations run cleanly via `pnpm db:migrate`.
  - [ ] Sign-up and login workflows functional with cookie-based sessions.
- **Deliverables:**
  - `apps/api/src/db/` (Drizzle client, connection pool, initial schema).
  - `apps/api/src/plugins/auth.ts` (Better Auth Fastify plugin).
  - Next.js Auth pages in `apps/web/src/app/(auth)/`.
- **Out-of-Scope:** Social OAuth providers (Google, GitHub), MFA/TOTP, SAML SSO.

---

## M03: Organization (Tenant) Lifecycle & Management

- **Milestone ID:** `M03-TENANCY-MGMT`
- **Scope:** **BUILD NOW (Priority 0)**
- **Required Features:** `T01` (Tenant Onboarding & Management), `T03` (Tenant Settings).
- **Dependencies:** `M02-AUTH-DB-FOUNDATION`.
- **Database Changes:**
  - `tenants`: `id` (UUID), `name`, `slug` (unique), `status` (`ACTIVE`, `SUSPENDED`, `ARCHIVED`), `created_at`, `updated_at`.
  - `tenant_settings`: `tenant_id` (PK, FK $\rightarrow$ `tenants.id`), `allowed_auth_methods`, `primary_color`, `logo_url`.
- **APIs:**
  - `POST /api/v1/platform/tenants`: Platform Super Admin creates organization.
  - `GET /api/v1/platform/tenants`: Platform Super Admin lists all organizations with pagination.
  - `GET /api/v1/platform/tenants/:id`: Platform Super Admin fetches organization details.
  - `PATCH /api/v1/platform/tenants/:id`: Update tenant status or branding.
- **UI Screens:**
  - Platform Admin Tenant Directory (`/platform/tenants`)
  - Platform Admin Onboarding Dialog / Screen (`/platform/tenants/new`)
- **Testing Requirements:**
  - Super Admin can create a tenant with unique slug.
  - Duplicate slug creation is rejected with `409 Conflict`.
  - Non-platform users receive `403 Forbidden` on platform routes.
- **Security Requirements:**
  - Route guarded by `isPlatformSuperAdmin` check.
  - Slugs sanitized against reserved paths (`api`, `login`, `admin`, `assets`, `platform`).
- **Acceptance Criteria:**
  - [ ] Platform Super Admin can provision organizations with custom slugs.
  - [ ] Tenant table migrated with unique slug index.
  - [ ] API endpoints verified with automated integration tests.
- **Deliverables:**
  - `apps/api/src/modules/tenancy/routes/platform-tenants.ts`.
  - Contracts in `packages/contracts/src/tenancy/tenant.ts`.
  - Next.js Platform Admin tenant views.
- **Out-of-Scope:** Custom vanity domains (`tenant.com`), multi-region database routing.

---

## M04: Multi-Tenant Membership Management

- **Milestone ID:** `M04-MEMBERSHIP-ROLES`
- **Scope:** **BUILD NOW (Priority 0)**
- **Required Features:** `T04` (Multi-Tenant Memberships), `I02` (Tenant RBAC), `I03` (Invitations).
- **Dependencies:** `M03-TENANCY-MGMT`.
- **Database Changes:**
  - `tenant_memberships`: `id` (UUID), `tenant_id` (FK), `user_id` (FK), `role` (`TENANT_ADMIN`, `INSTRUCTOR`, `LEARNER`), `status` (`ACTIVE`, `SUSPENDED`), `created_at`. Unique constraint `(tenant_id, user_id)`.
  - `tenant_invitations`: `id` (UUID), `tenant_id` (FK), `email`, `role`, `token` (unique), `expires_at`, `accepted_at`, `created_at`.
- **APIs:**
  - `POST /api/v1/t/:tenantSlug/members/invite`: Invite user to organization.
  - `GET /api/v1/t/:tenantSlug/members`: List members with search and role filters.
  - `PATCH /api/v1/t/:tenantSlug/members/:id/role`: Update member role.
  - `DELETE /api/v1/t/:tenantSlug/members/:id`: Remove member from organization.
  - `POST /api/v1/invitations/:token/accept`: Accept invitation and join organization.
- **UI Screens:**
  - Member Management View (`/t/[tenantSlug]/members`)
  - Invite Member Modal
  - Invitation Acceptance Page (`/invite/[token]`)
- **Testing Requirements:**
  - Single user successfully holds different roles across two distinct tenants (e.g. Instructor in Tenant A, Learner in Tenant B).
  - Invitation tokens expire after configured TTL (7 days).
  - Expired or revoked invitations cannot be accepted.
- **Security Requirements:**
  - Role escalation prevention: Tenant Admins cannot grant Platform Super Admin roles.
  - Only Tenant Admins can invite or modify member roles within their own tenant.
- **Acceptance Criteria:**
  - [ ] Multi-tenant membership schema implemented with composite unique constraint.
  - [ ] Invitation workflow functional from issuance to acceptance.
  - [ ] Role-permission checks enforced at the route boundary.
- **Deliverables:**
  - `apps/api/src/modules/tenancy/routes/members.ts` & `invitations.ts`.
  - Next.js Member management UI and invite acceptance views.
- **Out-of-Scope:** Bulk CSV invitations, SCIM automated identity provisioning.

---

## M05: Tenant Context Resolution & Switching

- **Milestone ID:** `M05-TENANT-SWITCHING`
- **Scope:** **BUILD NOW (Priority 0)**
- **Required Features:** `T02` (Server-Side Tenant Resolution), `U01` (Tenant Switcher UI).
- **Dependencies:** `M04-MEMBERSHIP-ROLES`.
- **Database Changes:** None.
- **APIs:**
  - `GET /api/v1/users/me/memberships`: Returns all active organizations and roles for current user.
  - `POST /api/v1/users/me/switch-tenant`: Sets active tenant context cookie.
- **UI Screens:**
  - Tenant Switcher Dropdown in Top Navigation Bar.
  - Tenant Switch Landing / Hub (`/organizations`).
- **Testing Requirements:**
  - Accessing `/t/:tenantSlug/*` resolves tenant and verifies membership before reaching handler.
  - Request with un-enrolled tenant slug returns `404 Not Found` (or redirects to access request).
  - Switching tenants clears React Query caches, preventing stale visual bleed.
- **Security Requirements:**
  - Never trust client-provided `tenantId` in request bodies.
  - Active tenant resolved purely from URL slug and validated against session memberships.
- **Acceptance Criteria:**
  - [ ] Fastify `verifyTenantContext` preHandler decorates `req.tenant` and `req.membership`.
  - [ ] Multi-tenant user can switch between Tenant A and Tenant B seamlessly.
  - [ ] Query cache invalidated immediately upon tenant switch.
- **Deliverables:**
  - `apps/api/src/hooks/tenant-context.ts`.
  - Next.js Tenant Switcher component in `apps/web/src/components/navigation/tenant-switcher.tsx`.
- **Out-of-Scope:** Wildcard subdomain routing (`tenant.learnsphere.local`).

---

## M06: Authorization & Isolation Testing Suite

- **Milestone ID:** `M06-ISOLATION-SECURITY`
- **Scope:** **BUILD NOW (Priority 0)**
- **Required Features:** `X01` (Automated Cross-Tenant Security Suite).
- **Dependencies:** `M05-TENANT-SWITCHING`.
- **Database Changes:** None.
- **APIs:** Test harness endpoints.
- **UI Screens:** None.
- **Testing Requirements:**
  - Full automated execution of the **Mandatory 4-Point Isolation Matrix**.
  - Negative tests verify cross-tenant IDOR attack returns `404 Not Found` (never 200, never 403).
  - Suspended member requests immediately rejected (`401/403`).
- **Security Requirements:**
  - Absolute data isolation verified across `Apex Institute` and `Nexus Corp`.
- **Acceptance Criteria:**
  - [ ] Vitest test suite runs locally via `pnpm test:isolation`.
  - [ ] All cross-tenant probe attack vectors confirmed returning 404.
  - [ ] Zero leakage of tenant metadata across boundaries.
- **Deliverables:**
  - `apps/api/test/integration/tenancy/isolation.test.ts`.
  - Test helper fixtures and seed utilities in `apps/api/test/helpers/`.
- **Out-of-Scope:** Penetration testing by external 3rd-party audit firms.

---

## M07: Interactive Dashboard Foundation & App Shell

- **Milestone ID:** `M07-APP-SHELL-DASHBOARD`
- **Scope:** **BUILD NOW (Priority 0)**
- **Required Features:** `D01` (Role-Specific Dashboards), `U01` (Application Shell & 5 States).
- **Dependencies:** `M06-ISOLATION-SECURITY`.
- **Database Changes:** None.
- **APIs:**
  - `GET /api/v1/t/:tenantSlug/dashboard`: Returns role-scoped overview statistics.
- **UI Screens:**
  - Platform Super Admin Dashboard (`/platform/dashboard`)
  - Tenant Admin Dashboard (`/t/[tenantSlug]/admin/dashboard`)
  - Instructor Dashboard (`/t/[tenantSlug]/instructor/dashboard`)
  - Learner Dashboard (`/t/[tenantSlug]/dashboard`)
- **Testing Requirements:**
  - Each role sees only permitted navigation links in sidebar.
  - All 5 states (Loading, Empty, Error, Populated, Submitting) render correctly.
  - Responsive layouts render cleanly on Mobile (375px), Tablet (768px), and Desktop (1280px).
- **Security Requirements:**
  - Navigation menus omit links to unauthorized routes.
  - Backend re-verifies permissions if unauthorized URL is entered directly.
- **Acceptance Criteria:**
  - [ ] Unified application shell with collapsible sidebar, header, and breadcrumbs.
  - [ ] Role-based screen rendering operational for all four target roles.
  - [ ] 5 interactive UI states verified without console errors.
- **Deliverables:**
  - Next.js layout shell in `apps/web/src/app/t/[tenantSlug]/layout.tsx`.
  - Role-specific dashboard views in `apps/web/src/app/t/[tenantSlug]/`.
- **Out-of-Scope:** Real-time WebSocket live-updating dashboard counters.

---

## M08: Course & Lesson Management

- **Milestone ID:** `M08-COURSE-LESSON-MGMT`
- **Scope:** **BUILD NEXT (Priority 1)**
- **Required Features:** `C01` (Course Lifecycle), `C02` (Course Hierarchy), `C03` (Lesson Content).
- **Dependencies:** `M07-APP-SHELL-DASHBOARD`.
- **Database Changes:**
  - `courses`: `id` (UUID), `tenant_id` (FK), `title`, `slug`, `description`, `status` (`DRAFT`, `PUBLISHED`, `ARCHIVED`), `instructor_membership_id` (FK), `created_at`, `updated_at`. Composite unique `(tenant_id, slug)`.
  - `course_sections`: `id` (UUID), `tenant_id` (FK), `course_id` (FK), `title`, `order_index`. Composite FK `(tenant_id, course_id)`.
  - `lessons`: `id` (UUID), `tenant_id` (FK), `section_id` (FK), `title`, `content_type` (`TEXT`, `VIDEO_EMBED`), `content_body`, `order_index`. Composite FK `(tenant_id, section_id)`.
- **APIs:**
  - `POST /api/v1/t/:tenantSlug/courses`: Create course (Draft).
  - `GET /api/v1/t/:tenantSlug/courses`: List courses (filtered by status/role).
  - `GET /api/v1/t/:tenantSlug/courses/:id`: Get course details.
  - `PATCH /api/v1/t/:tenantSlug/courses/:id`: Update course info or publish status.
  - `POST /api/v1/t/:tenantSlug/courses/:id/sections`: Add section.
  - `POST /api/v1/t/:tenantSlug/courses/:id/sections/:sectionId/lessons`: Add lesson.
- **UI Screens:**
  - Course Directory / Catalog (`/t/[tenantSlug]/courses`)
  - Course Builder (`/t/[tenantSlug]/courses/[courseId]/builder`)
  - Lesson Editor Screen
- **Testing Requirements:**
  - Instructors can only edit courses assigned to their membership.
  - Tenant Admins can edit and publish any course in their tenant.
  - Cross-tenant course access returns `404 Not Found`.
- **Security Requirements:**
  - Composite foreign keys enforce tenant isolation at database level.
  - Draft courses hidden from learner catalog.
- **Acceptance Criteria:**
  - [ ] Course $\rightarrow$ Section $\rightarrow$ Lesson CRUD hierarchy fully functional.
  - [ ] Course publishing lifecycle workflow operational.
  - [ ] 4-point isolation tests pass for all catalog endpoints.
- **Deliverables:**
  - `apps/api/src/modules/catalog/`.
  - Catalog Zod contracts in `packages/contracts/src/catalog/`.
  - Course builder UI in `apps/web/src/app/t/[tenantSlug]/courses/`.
- **Out-of-Scope:** Cloud video transcoding (HLS/DASH), WYSIWYG rich text plugins.

---

## M09: Enrollment & Access Control

- **Milestone ID:** `M09-ENROLLMENT-COHORTS`
- **Scope:** **BUILD NEXT (Priority 1)**
- **Required Features:** `E01` (Course Enrollment & Roster Management).
- **Dependencies:** `M08-COURSE-LESSON-MGMT`.
- **Database Changes:**
  - `course_enrollments`: `id` (UUID), `tenant_id` (FK), `course_id` (FK), `user_id` (FK), `membership_id` (FK), `status` (`ACTIVE`, `COMPLETED`, `DROPPED`), `enrolled_at`, `completed_at`. Composite unique `(tenant_id, course_id, user_id)`. Composite FK `(tenant_id, course_id)`.
- **APIs:**
  - `POST /api/v1/t/:tenantSlug/courses/:id/enroll`: Learner self-enrolls in published course.
  - `POST /api/v1/t/:tenantSlug/courses/:id/assign`: Admin/Instructor directly assigns learner.
  - `GET /api/v1/t/:tenantSlug/courses/:id/roster`: Get enrolled student roster.
  - `GET /api/v1/t/:tenantSlug/my-learning`: Get current learner's active enrollments.
- **UI Screens:**
  - Course Details & Enrollment Page (`/t/[tenantSlug]/courses/[courseId]`)
  - My Learning Dashboard (`/t/[tenantSlug]/my-learning`)
  - Instructor Course Roster View (`/t/[tenantSlug]/courses/[courseId]/roster`)
- **Testing Requirements:**
  - Duplicate enrollment rejected cleanly.
  - Cannot enroll in `DRAFT` or `ARCHIVED` courses.
  - Cross-tenant enrollment attempt rejected with `404 Not Found`.
- **Security Requirements:**
  - Enrollment strictly binds `tenant_id` matching both course and user membership.
- **Acceptance Criteria:**
  - [ ] Student can browse catalog and self-enroll in published courses.
  - [ ] Enrolled courses appear immediately in "My Learning".
  - [ ] Roster management verified with automated tests.
- **Deliverables:**
  - `apps/api/src/modules/enrollment/`.
  - Contracts in `packages/contracts/src/enrollment/`.
  - Enrollment UI flows in `apps/web/`.
- **Out-of-Scope:** Paid course checkout via Stripe, waitlist queues.

---

## M10: Student Learning Experience & Progress Tracking

- **Milestone ID:** `M10-STUDENT-LEARNING-PROGRESS`
- **Scope:** **BUILD NEXT (Priority 1)**
- **Required Features:** `E02` (Lesson Progress & Completion Calculation).
- **Dependencies:** `M09-ENROLLMENT-COHORTS`.
- **Database Changes:**
  - `lesson_progress`: `id` (UUID), `tenant_id` (FK), `enrollment_id` (FK), `lesson_id` (FK), `completed` (boolean), `completed_at`. Composite unique `(tenant_id, enrollment_id, lesson_id)`.
- **APIs:**
  - `GET /api/v1/t/:tenantSlug/courses/:id/player`: Get course content for enrolled student.
  - `POST /api/v1/t/:tenantSlug/lessons/:id/complete`: Toggle lesson completion status.
  - `GET /api/v1/t/:tenantSlug/courses/:id/progress`: Returns overall completion percentage.
- **UI Screens:**
  - Distraction-Free Lesson Player (`/t/[tenantSlug]/learn/[courseId]/lessons/[lessonId]`)
- **Testing Requirements:**
  - Un-enrolled learners cannot access lesson player (`403 Forbidden`).
  - Completing all lessons updates enrollment status to `COMPLETED`.
  - Progress % is strictly deterministic: $(\text{completed lessons} / \text{total lessons}) \times 100$.
- **Security Requirements:**
  - Cross-tenant progress updates return `404 Not Found`.
- **Acceptance Criteria:**
  - [ ] Responsive lesson player with collapsible syllabus sidebar.
  - [ ] Mark as complete advances to next lesson smoothly.
  - [ ] Course progress accurately reflected across UI.
- **Deliverables:**
  - Lesson player page in `apps/web/src/app/t/[tenantSlug]/learn/[courseId]/`.
  - Progress service in `apps/api/src/modules/enrollment/services/progress.ts`.
- **Out-of-Scope:** SCORM runtime tracking, offline video playback.

---

## M11: Assessments & Grading Engine

- **Milestone ID:** `M11-ASSESSMENTS-GRADING`
- **Scope:** **BUILD NEXT (Priority 1)**
- **Required Features:** `Q01` (MCQ Quiz Authoring, Attempts & Server-Side Grading).
- **Dependencies:** `M10-STUDENT-LEARNING-PROGRESS`.
- **Database Changes:**
  - `quizzes`: `id` (UUID), `tenant_id` (FK), `course_id` (FK), `title`, `passing_score_pct`, `max_attempts`. Composite FK `(tenant_id, course_id)`.
  - `quiz_questions`: `id` (UUID), `tenant_id` (FK), `quiz_id` (FK), `prompt`, `points`, `order_index`.
  - `question_options`: `id` (UUID), `tenant_id` (FK), `question_id` (FK), `option_text`, `is_correct` (boolean).
  - `quiz_attempts`: `id` (UUID), `tenant_id` (FK), `quiz_id` (FK), `user_id` (FK), `enrollment_id` (FK), `status` (`IN_PROGRESS`, `SUBMITTED`, `EVALUATED`), `score_pct`, `passed` (boolean), `started_at`, `submitted_at`.
  - `attempt_answers`: `id` (UUID), `tenant_id` (FK), `attempt_id` (FK), `question_id` (FK), `selected_option_id` (FK).
- **APIs:**
  - `POST /api/v1/t/:tenantSlug/quizzes`: Create quiz.
  - `POST /api/v1/t/:tenantSlug/quizzes/:id/questions`: Add MCQ question and options.
  - `POST /api/v1/t/:tenantSlug/quizzes/:id/start`: Start a new attempt (strips `is_correct`).
  - `POST /api/v1/t/:tenantSlug/quiz-attempts/:attemptId/submit`: Submit answers and compute grade.
  - `GET /api/v1/t/:tenantSlug/quiz-attempts/:attemptId/result`: View graded score and review.
- **UI Screens:**
  - Quiz Builder (`/t/[tenantSlug]/courses/[courseId]/quizzes/[quizId]/edit`)
  - Quiz Runner / Attempt Interface (`/t/[tenantSlug]/quizzes/[quizId]/take`)
  - Quiz Results Summary
- **Testing Requirements:**
  - Learner API payloads **NEVER** expose `is_correct` flags.
  - Server-side grading evaluates score accurately and sets `passed` boolean based on passing threshold.
  - Attempt exceeding `max_attempts` is rejected.
- **Security Requirements:**
  - Cross-tenant attempt submissions rejected with `404 Not Found`.
- **Acceptance Criteria:**
  - [ ] Instructors can author MCQ quizzes with flexible options.
  - [ ] Learners can take quizzes with clean countdown and question progression.
  - [ ] Instant server-side evaluation with tamper-proof grading.
- **Deliverables:**
  - `apps/api/src/modules/assessment/`.
  - Contracts in `packages/contracts/src/assessment/`.
  - Quiz UI components and views in `apps/web/`.
- **Out-of-Scope:** Essay grading, proctoring webcam feeds, external question banks.

---

## M12: Extended LMS Capabilities

- **Milestone ID:** `M12-EXTENDED-LMS-CAPABILITIES`
- **Scope:** **LATER (Priority 2)**
- **Required Features:** `Q03` (Assignments & Grading), `B01` (Certificates), `N01` (In-App Notifications), `R01` (Analytics & CSV Export), `A01` (Audit Logs).
- **Dependencies:** `M11-ASSESSMENTS-GRADING`.
- **Database Changes:**
  - `assignments`, `assignment_submissions`, `certificates`, `notifications`, `audit_events`.
- **APIs:**
  - Assignment submission and grading routes.
  - Certificate issuance and public verification endpoint (`/verify/:certificateNumber`).
  - Notification feeds and mark-as-read endpoints.
  - Tenant analytics summary and CSV export endpoints.
- **UI Screens:**
  - Assignment submission dialog and instructor grading queue.
  - Certificate view and PDF download.
  - In-app notification drawer.
  - Tenant analytics reporting tab.
- **Testing Requirements:**
  - Certificate verification code is globally verifiable but scoped to tenant.
  - CSV export streams securely without memory spikes.
- **Security Requirements:**
  - Audit logs are strictly immutable (append-only, zero updates/deletions).
- **Acceptance Criteria:**
  - [ ] Assignments, certificates, notifications, and basic analytics verified end-to-end.
- **Deliverables:**
  - Extended modules in `apps/api` and corresponding views in `apps/web`.
- **Out-of-Scope:** Stripe payment processing, enterprise SAML SSO, Kubernetes deployment.
