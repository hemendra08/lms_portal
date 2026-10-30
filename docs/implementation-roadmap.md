# LearnSphere LMS — Implementation Roadmap

> **Program Lead:** Technical Program Manager & Software Architect  
> **Source of Truth:** `LMS_AGENT_MASTER_BLUEPRINT.md`, `AGENTS.md`, and `docs/`  
> **Core Mandate:** Multi-tenancy is a Day-1 architectural invariant. Milestones are delivered in short, testable, vertical slices with zero unverified assumptions.

---

## 1. Roadmap Architecture & Tiered Scope

The implementation plan is structured into four sequential priority tiers, establishing a dependency-aware path from the completed multi-tenant foundation to full educational delivery:

```mermaid
flowchart TD
    subgraph Phase1 ["BUILD NOW (P0) — Phase 1: Foundation & Multi-Tenancy (COMPLETED)"]
        M01["M01: Repository Foundation"] --> M02["M02: Database & Auth Foundations"]
        M02 --> M03["M03: Organization Lifecycle"]
        M03 --> M04["M04: Membership Management"]
        M04 --> M05["M05: Tenant Context & Switching"]
        M05 --> M06["M06: Isolation Security Suite"]
        M06 --> M07["M07: App Shell & Tenancy Dashboard"]
    end

    subgraph Phase2 ["BUILD NOW (P0) — Phase 2: Core Educational LMS (REMAINING)"]
        M07 -.->|"Pre-req: Fix H-01/H-02"| M08["M08: Course & Section Management"]
        M08 --> M09["M09: Lessons & Learning Content"]
        M09 --> M10["M10: Course Enrollment & Access"]
        M10 --> M11["M11: Student Learning & Progress"]
        M11 --> M12["M12: Assessments & Quiz Engine"]
        M12 --> M13["M13: Role Dashboards & Mobile UX"]
    end

    subgraph Phase3 ["BUILD NEXT (P1) — Post-MVP Educational Enhancements"]
        M13 --> M14["M14: Org Configuration & Management"]
        M14 --> M15["M15: Assignments & Rubrics"]
        M15 --> M16["M16: Analytics & CSV Reports"]
        M16 --> M17["M17: Notifications & Certificates"]
        M17 --> M21["M21: Org Discovery & Membership Requests"]
    end

    subgraph Phase4 ["LATER (P2) & FUTURE (P3) — Commercial SaaS & Infrastructure"]
        M17 --> M18["LATER: Stripe, SSO, Custom Domains, SCORM"]
        M18 --> M19["FUTURE: Cloud Infra, Kubernetes, CI/CD, AI"]
    end
```

---

## 2. Milestone Execution Index

### 2.1 Completed Foundation Milestones (Phase 1 — Delivered & Verified)

| Milestone ID | Title | Scope | Deliverables & Verification | Status |
| :--- | :--- | :--- | :--- | :--- |
| **M01** | Repository Foundation | BUILD NOW | Turborepo, pnpm workspaces, strict TypeScript, Biome, Vitest | `DONE` |
| **M02** | Database & Auth Foundations | BUILD NOW | PostgreSQL 16 schema, Better Auth adapter, session cookies | `DONE` |
| **M03** | Organization Lifecycle | BUILD NOW | Tenant CRUD, slug reservation, status management, audit events | `DONE` |
| **M04** | Membership Management | BUILD NOW | Composite unique index, tokenized invitations, domain RBAC | `DONE` |
| **M05** | Tenant Context & Switching | BUILD NOW | `verifyTenantContext` hook, switcher with cache invalidation | `DONE` |
| **M06** | Isolation Security Suite | BUILD NOW | 4-point isolation matrix tests, cross-tenant IDOR 404 defense | `DONE` |
| **M07** | App Shell & Tenancy Dashboard | BUILD NOW | Responsive Next.js shell, 5 UI states, member roster table | `DONE` |

---

### 2.2 Remaining BUILD NOW Milestones (Phase 2 — Educational Core)

Every remaining BUILD NOW milestone represents a standalone, testable vertical slice that can be independently built and verified.

#### Prerequisite Zero: Foundation Transaction Hardening (`PRE-M08`)
- **Objective:** Remediate High-severity findings `H-01` and `H-02` (transaction boundaries for organization creation and invitation acceptance).
- **Deliverables:**
  - Wrap organization creation and owner insert in `db.transaction()` in [`tenants.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/tenancy/routes/tenants.ts).
  - Wrap invitation acceptance and status transition in `db.transaction()`.
- **Target Velocity:** Immediate (prior to initial course migrations).

---

#### Milestone 08: Course & Section Management (`M08-COURSE-MANAGEMENT`)
- **Capability IDs:** `C01` (Course Lifecycle), `C02` (Course Hierarchy).
- **Scope:** **BUILD NOW (Priority 0)**
- **Dependencies:** `M07-APP-SHELL-DASHBOARD`, `PRE-M08`.
- **Database Schema:**
  - `courses`: `id` (text/UUID), `tenant_id` (FK -> `organizations.id`), `title` (varchar), `slug` (varchar), `description` (text), `thumbnail_url` (text), `status` (`DRAFT`, `PUBLISHED`, `ARCHIVED`), `instructor_membership_id` (FK -> `tenant_memberships.id`), `created_at`, `updated_at`.
  - Composite constraints: `PRIMARY KEY (tenant_id, id)`, `UNIQUE (tenant_id, slug)`.
  - `course_sections`: `id` (text/UUID), `tenant_id` (text), `course_id` (text), `title` (varchar), `sort_order` (int), `created_at`, `updated_at`.
  - Composite FK: `FOREIGN KEY (tenant_id, course_id) REFERENCES courses(tenant_id, id) ON DELETE CASCADE`.
- **API Contracts:**
  - `POST /api/v1/t/:tenantSlug/courses`: Create draft course (`CreateCourseSchema`).
  - `GET /api/v1/t/:tenantSlug/courses`: List courses (filtered by status and caller role).
  - `GET /api/v1/t/:tenantSlug/courses/:courseId`: Get course details by ID or slug.
  - `PATCH /api/v1/t/:tenantSlug/courses/:courseId`: Update course metadata or status (`DRAFT` $\rightarrow$ `PUBLISHED` $\rightarrow$ `ARCHIVED`).
  - `POST /api/v1/t/:tenantSlug/courses/:courseId/sections`: Add section/module.
  - `PATCH /api/v1/t/:tenantSlug/courses/:courseId/sections/:sectionId`: Update section title/order.
  - `DELETE /api/v1/t/:tenantSlug/courses/:courseId/sections/:sectionId`: Delete section.
- **Permissions & Domain Policies:**
  - `canCreateCourse(membership)`: Only `OWNER`, `ADMIN`, and `INSTRUCTOR`.
  - `canEditCourse(membership, course)`: `OWNER`/`ADMIN` can edit any course; `INSTRUCTOR` can edit only assigned courses (`course.instructor_membership_id === membership.id`).
  - `canPublishCourse(membership)`: `OWNER`, `ADMIN`, or owning `INSTRUCTOR`.
  - Learners can view only `PUBLISHED` courses.
- **Frontend Screens (`apps/web`):**
  - Course Catalog Grid: `/t/[tenantSlug]/courses` (with status filters, role-aware "Create Course" CTA, empty & loading states).
  - Course Creation Modal / Form: Name, slug, description, instructor assignment.
  - Course Detail & Section Structure: `/t/[tenantSlug]/courses/[courseId]`.
- **Testing Requirements:**
  - Authorized instructor can create course and add sections.
  - Instructor B receives `403 Forbidden` attempting to edit Instructor A's draft course.
  - Cross-Tenant Attack: Tenant B actor requesting Tenant A course ID receives `404 Not Found`.
  - Unpublished draft courses are strictly hidden from student catalog listings.
- **Acceptance Criteria:**
  - [ ] Course CRUD and section hierarchy functional with Drizzle composite foreign keys.
  - [ ] Role ownership policy strictly enforced on mutations.
  - [ ] 4-point isolation matrix passes cleanly.

---

#### Milestone 09: Lessons, Learning Content & Curriculum Editor (`M09-LESSONS-CONTENT`)
- **Capability IDs:** `C02` (Ordered Structure), `C03` (Lesson Content).
- **Scope:** **BUILD NOW (Priority 0)**
- **Dependencies:** `M08-COURSE-MANAGEMENT`.
- **Database Schema:**
  - `lessons`: `id` (text/UUID), `tenant_id` (text), `section_id` (text), `title` (varchar), `content_type` (`MARKDOWN`, `VIDEO_EMBED`), `body` (text), `video_url` (text), `sort_order` (int), `status` (`DRAFT`, `PUBLISHED`), `created_at`, `updated_at`.
  - Composite FK: `FOREIGN KEY (tenant_id, section_id) REFERENCES course_sections(tenant_id, id) ON DELETE CASCADE`.
  - `content_resources`: `id` (text/UUID), `tenant_id` (text), `lesson_id` (text), `title` (varchar), `resource_type` (`URL_LINK`, `FILE_METADATA`), `url` (text), `created_at`.
  - Composite FK: `FOREIGN KEY (tenant_id, lesson_id) REFERENCES lessons(tenant_id, id) ON DELETE CASCADE`.
- **API Contracts:**
  - `POST /api/v1/t/:tenantSlug/courses/:courseId/sections/:sectionId/lessons`: Create lesson.
  - `GET /api/v1/t/:tenantSlug/courses/:courseId/lessons/:lessonId`: Get lesson content.
  - `PATCH /api/v1/t/:tenantSlug/courses/:courseId/lessons/:lessonId`: Update content/body.
  - `DELETE /api/v1/t/:tenantSlug/courses/:courseId/lessons/:lessonId`: Remove lesson.
  - `POST /api/v1/t/:tenantSlug/lessons/:lessonId/resources`: Attach reference link.
- **Permissions & Domain Policies:**
  - Inherits course ownership: `canManageLesson(membership, course)`.
  - Content sanitization: Markdown body stripped of dangerous script tags before persistence.
- **Frontend Screens (`apps/web`):**
  - Curriculum Tree Editor: `/t/[tenantSlug]/courses/[courseId]/builder` with section accordions and draggable lesson list.
  - Lesson Editor Screen: Title, content type toggle (Markdown vs Video link), live preview tab.
- **Testing Requirements:**
  - Reordering lessons preserves contiguous `sort_order`.
  - Cross-Tenant Attack: Tenant B cannot append a lesson into Tenant A's section (404).
- **Acceptance Criteria:**
  - [ ] Instructors can author multi-format lessons with live markdown preview.
  - [ ] Content resources can be attached and downloaded.
  - [ ] Database engine rejects orphan lessons via composite foreign keys.

---

#### Milestone 10: Course Enrollment & Access Control (`M10-ENROLLMENT-ACCESS`)
- **Capability IDs:** `E01` (Course Enrollment & Roster Management).
- **Scope:** **BUILD NOW (Priority 0)**
- **Dependencies:** `M08-COURSE-MANAGEMENT`.
- **Database Schema:**
  - `course_enrollments`: `id` (text/UUID), `tenant_id` (text), `course_id` (text), `learner_membership_id` (text), `status` (`ACTIVE`, `COMPLETED`, `DROPPED`), `enrolled_at`, `completed_at`.
  - Composite FK: `FOREIGN KEY (tenant_id, course_id) REFERENCES courses(tenant_id, id) ON DELETE CASCADE`.
  - Composite Unique: `UNIQUE (tenant_id, course_id, learner_membership_id)`.
- **API Contracts:**
  - `POST /api/v1/t/:tenantSlug/courses/:courseId/enroll`: Student self-enrollment.
  - `POST /api/v1/t/:tenantSlug/courses/:courseId/assign`: Admin/Instructor direct student enrollment.
  - `GET /api/v1/t/:tenantSlug/courses/:courseId/roster`: List enrolled learners in course.
  - `GET /api/v1/t/:tenantSlug/my-learning`: List caller's active enrollments.
- **Permissions & Domain Policies:**
  - `canEnroll(membership, course)`: Student must have `status === 'ACTIVE'` in tenant; course must be `PUBLISHED`.
  - `canViewRoster(membership, course)`: `OWNER`, `ADMIN`, or assigned `INSTRUCTOR`.
- **Frontend Screens (`apps/web`):**
  - Course Overview & Enroll CTA: `/t/[tenantSlug]/courses/[courseId]`.
  - "My Learning" Portal: `/t/[tenantSlug]/my-learning` (list of enrolled courses with progress cards).
  - Course Enrollment Roster: `/t/[tenantSlug]/courses/[courseId]/roster`.
- **Testing Requirements:**
  - Duplicate enrollment attempt returns `409 Conflict`.
  - Enrollment into `DRAFT` course rejected (`400 Bad Request`).
  - Cross-tenant enrollment attempt returns `404 Not Found`.
- **Acceptance Criteria:**
  - [ ] Students can self-enroll in published courses.
  - [ ] Enrolled courses immediately populate in "My Learning".
  - [ ] Roster management verified with automated unit and integration tests.

---

#### Milestone 11: Student Learning Player & Progress Tracking (`M11-STUDENT-PROGRESS`)
- **Capability IDs:** `E02` (Lesson Progress & Completion Calculation).
- **Scope:** **BUILD NOW (Priority 0)**
- **Dependencies:** `M09-LESSONS-CONTENT`, `M10-ENROLLMENT-ACCESS`.
- **Database Schema:**
  - `lesson_progress`: `id` (text/UUID), `tenant_id` (text), `enrollment_id` (text), `lesson_id` (text), `completed` (boolean), `completed_at`.
  - Composite FK: `FOREIGN KEY (tenant_id, enrollment_id) REFERENCES course_enrollments(tenant_id, id) ON DELETE CASCADE`.
  - Composite FK: `FOREIGN KEY (tenant_id, lesson_id) REFERENCES lessons(tenant_id, id) ON DELETE CASCADE`.
  - Composite Unique: `UNIQUE (tenant_id, enrollment_id, lesson_id)`.
- **API Contracts:**
  - `GET /api/v1/t/:tenantSlug/courses/:courseId/player`: Fetch syllabus and lesson sequence.
  - `POST /api/v1/t/:tenantSlug/courses/:courseId/lessons/:lessonId/complete`: Toggle lesson completion.
  - `GET /api/v1/t/:tenantSlug/courses/:courseId/progress`: Fetch calculated completion %.
- **Permissions & Domain Policies:**
  - Strict enrollment gate: `canAccessLesson(membership, lessonId)` requires active enrollment in parent course.
- **Frontend Screens (`apps/web`):**
  - Distraction-Free Lesson Player: `/t/[tenantSlug]/learn/[courseId]/lessons/[lessonId]` with collapsible module tree, video embeds, markdown body, and "Mark as Complete & Next" navigation buttons.
- **Testing Requirements:**
  - Un-enrolled learners receive `403 Forbidden` accessing lesson player.
  - Progress calculation is deterministic: `Math.round((completedLessons / totalLessons) * 100)`.
  - Reaching 100% updates `course_enrollments.status` to `'COMPLETED'` and records `completed_at`.
- **Acceptance Criteria:**
  - [ ] Enrolled learners can seamlessly navigate lessons and toggle completion.
  - [ ] Progress bars and completion stats update in real-time.
  - [ ] Cross-tenant progress updates return 404.

---

#### Milestone 12: Assessments, Quiz Engine & Server-Side Grading (`M12-ASSESSMENTS-GRADING`)
- **Capability IDs:** `Q01` (MCQ Quiz Authoring, Attempts & Evaluation).
- **Scope:** **BUILD NOW (Priority 0)**
- **Dependencies:** `M08-COURSE-MANAGEMENT`, `M10-ENROLLMENT-ACCESS`.
- **Database Schema:**
  - `quizzes`: `id`, `tenant_id`, `course_id`, `title`, `description`, `passing_score` (default 70%), `attempts_allowed` (default 3), `status` (`DRAFT`, `PUBLISHED`).
  - `quiz_questions`: `id`, `tenant_id`, `quiz_id`, `prompt`, `question_type` (`MCQ_SINGLE`), `points`, `sort_order`.
  - `question_options`: `id`, `tenant_id`, `question_id`, `option_text`, `is_correct` (boolean).
  - `quiz_attempts`: `id`, `tenant_id`, `quiz_id`, `enrollment_id`, `status` (`IN_PROGRESS`, `SUBMITTED`, `EVALUATED`), `score_pct`, `passed` (boolean), `started_at`, `submitted_at`.
  - `attempt_answers`: `id`, `tenant_id`, `attempt_id`, `question_id`, `selected_option_id`.
- **API Contracts:**
  - `POST /api/v1/t/:tenantSlug/courses/:courseId/quizzes`: Author quiz.
  - `POST /api/v1/t/:tenantSlug/quizzes/:quizId/questions`: Add question and options.
  - `POST /api/v1/t/:tenantSlug/quizzes/:quizId/start`: Start attempt (payload **omits** `is_correct`).
  - `POST /api/v1/t/:tenantSlug/quiz-attempts/:attemptId/submit`: Submit answers and compute score.
  - `GET /api/v1/t/:tenantSlug/quiz-attempts/:attemptId/results`: View graded score and review.
- **Permissions & Security Invariants:**
  - **Zero Answer Leaks:** Student question payloads **never** expose `is_correct` boolean.
  - Grading occurs exclusively server-side in a deterministic evaluation routine.
  - Attempt limit enforcement: Submissions past `attempts_allowed` return `400 Bad Request`.
- **Frontend Screens (`apps/web`):**
  - Quiz Builder: `/t/[tenantSlug]/courses/[courseId]/quizzes/[quizId]/edit`.
  - Quiz Runner: `/t/[tenantSlug]/quizzes/[quizId]/take` with question progression and radio selection.
  - Quiz Results Modal: Score percentage, pass/fail badge, and score breakdown.
- **Testing Requirements:**
  - Answer keys are verified completely absent from network responses for student sessions.
  - Server-side grading produces accurate percentage scores and sets `passed` boolean accurately.
  - Cross-tenant quiz attempt submission rejected with `404 Not Found`.
- **Acceptance Criteria:**
  - [ ] Instructors can author multi-question MCQ quizzes.
  - [ ] Students can take quizzes with tamper-proof server-side evaluation.
  - [ ] Attempt history accurately tracks highest and latest score.

---

#### Milestone 13: Role Dashboards, Analytics & Mobile UX Completion (`M13-DASHBOARDS-UX`)
- **Capability IDs:** `D01` (Role Dashboards), `U01` (UX Completeness), `M-03` (Mobile Drawer), `M-04` (Route Polish), `SCR-ORG-07` (Organization Settings).
- **Scope:** **BUILD NOW (Priority 0)**
- **Status:** **`DONE` (Verified Working)**
- **Dependencies:** `M08`, `M09`, `M10`, `M11`, `M12`.
- **Deliverables:**
  - [x] **Instructor Dashboard:** Populated metrics (courses authored, active student roster, recent quiz attempts).
  - [x] **Learner Dashboard:** "My Learning" overview (in-progress courses, progress bars, quick-resume CTA).
  - [x] **Tenant Admin / Organization Dashboard:** Aggregate tenant metrics (total published courses, total enrollments, active students, completion rates, pass rates, course-by-course breakdown).
  - [x] **Organization Settings:** Workspace branding & metadata editor (`/t/:tenantSlug/settings` with Owner-only guard).
  - [x] **Mobile Navigation Drawer:** Radix Dialog Sheet component enabling navigation on viewports `<768px` (resolving finding `M-03`).
  - [x] **Sidebar Polish:** Clean state transitions replacing unimplemented route 404s (resolving finding `M-04`).

---

### 2.3 Post-MVP Milestone Index (BUILD NEXT — Priority 1)

These features are fully documented and planned for subsequent delivery after BUILD NOW Phase 2 is complete:

| Milestone ID | Title | Scope | Core Capabilities | Status |
| :--- | :--- | :--- | :--- | :--- |
| **M14** | Org Configuration & Management | BUILD NEXT | 8 Org Types, institutional branding, feature guards, public profiles (`T01`, `T03`, `T05`) | `DONE` |
| **M14b**| Advanced Authoring & Media | BUILD NEXT | Tiptap rich text (`C04`), dnd-kit curriculum drag-and-drop, prerequisite chains | `PLANNED` |
| **M15** | Assignments & Rubrics | BUILD NEXT | Student file submission (`Q03`), instructor grading queue, rubric evaluation | `DONE` |
| **M16** | Analytics & Reporting | BUILD NEXT | Tenant completion analytics (`R01`), CSV roster export, drop-off tracking | `PLANNED` |
| **M17** | Notifications & Announcements | BUILD NEXT | In-app notification feed (`N01`), announcement broadcasting, user preferences | `COMPLETED` |
| **M18** | Forums & Community | BUILD NEXT | Course discussion threads (`F01`), announcements, instructor moderation | `PLANNED` |
| **M19** | Mentors & Cohorts | BUILD NEXT | Corporate cohort manager role (`M01`), scoped team learning reports | `PLANNED` |
| **M20** | Tenant Custom Branding | BUILD NEXT | Custom logo upload, primary/accent color picker, custom theme override (`T05`) | `PLANNED` |
| **M21** | Organization Discovery & Requests | BUILD NEXT | Public directory search, policy enforcement (`T07`), self-service join requests, and admin approval queue (`T08`) | `DONE` |

#### Milestone 14: Organization Configuration & Management (`M14-ORG-CONFIGURATION`)
- **Capability IDs:** `T01` (Tenant Lifecycle), `T03` (Tenant Settings), `T05` (Branding & Feature Toggles).
- **Scope:** **BUILD NEXT (Priority 1)**
- **Status:** **`DONE` (Verified Working)**
- **Database Schema:**
  - Added columns to `organizations`: `organization_type`, `visibility`, `default_language`, `timezone`, `date_format`, `primary_color`, `features` (jsonb).
  - Added indexes: `idx_organizations_visibility`, `idx_organizations_type`.
  - Migration: `0012_calm_sumo.sql`.
- **API Contracts:**
  - `PATCH /api/v1/t/:tenantSlug`: Organization settings mutation (Owner-only).
  - `GET /api/v1/organizations/discover`: Public directory search with `type` filter.
  - `GET /api/v1/organizations/discover/:slug`: Public organization profile with `PUBLIC`/`UNLISTED`/`PRIVATE` rules.
- **Backend Policy & Feature Guards:**
  - `apps/api/src/modules/tenancy/policies/features.ts`: `requireTenantFeature` hook checking tenant features (`quizzes`, `assignments`, `resources`, `selfEnrollment`, `progressTracking`).
- **Frontend Screens (`apps/web`):**
  - Institutional Type Selector on `/organizations/new`.
  - 4-Panel Settings Workspace on `/t/[tenantSlug]/settings` (General Profile, Branding & Localization, Visibility & Joining Policies, Configurable Feature Modules).
  - Public Organization Profile on `/organizations/[slug]`.
  - Directory type filter pills on `/organizations`.
- **Test Evidence:**
  - 11 tests in `apps/api/test/integration/tenancy/organization-configuration.test.ts`.
  - Total 165 automated tests passing monorepo-wide (150 API tests, 11 Web tests, 4 Shared tests).

#### Milestone 21: Organization Discovery & Membership Requests (`M21-ORG-DISCOVERY-REQUESTS`)
- **Capability IDs:** `T07` (Organization Discovery), `T08` (Membership Request Lifecycle).
- **Scope:** **BUILD NEXT (Priority 1)**
- **Database Schema:**
  - Alter `organizations`: Add `is_discoverable` (boolean, default true), `membership_policy` (varchar(32), default 'REQUEST_APPROVAL'), `description` (text).
  - Create `tenant_membership_requests`: `id` (text PK), `organization_id` (FK -> `organizations.id`), `user_id` (FK -> `users.id`), `status` (`PENDING`, `APPROVED`, `REJECTED`, `CANCELLED`), `message` (text), `applied_role` (varchar(32)), `reviewed_by_user_id` (FK -> `users.id`), `reviewed_at` (timestamp), `review_notes` (text), `created_at`, `updated_at`.
  - Partial Unique Index: `idx_pending_requests_org_user` on `(organization_id, user_id) WHERE status = 'PENDING'`.
- **API Contracts:**
  - `GET /api/v1/organizations/discover`: Public directory search and listing.
  - `POST /api/v1/organizations/:organizationId/requests`: Submit join request.
  - `GET /api/v1/users/me/membership-requests`: List caller's submitted requests.
  - `POST /api/v1/users/me/membership-requests/:requestId/cancel`: Cancel pending request.
  - `GET /api/v1/t/:tenantSlug/membership-requests`: Admin pending review queue.
  - `POST /api/v1/t/:tenantSlug/membership-requests/:requestId/approve`: Approve applicant and create active membership.
  - `POST /api/v1/t/:tenantSlug/membership-requests/:requestId/reject`: Reject applicant with feedback note.
- **Frontend Screens (`apps/web`):**
  - Personal Workspaces Hub / Discovery Tab (`/organizations` -> Discover tab).
  - "My Requests" personal status tracking tab.
  - Organization Admin Request Queue (`/t/[tenantSlug]/members` -> Requests tab).
  - Join Request Modal with applicant message input.
- **Verification:**
  - 4-point isolation matrix: Cross-tenant IDOR returns 404, duplicate requests return 409, concurrency race condition returns 409.
  - Zero course enrollment invariant: Approving membership creates zero course enrollments.

---

### 2.4 Commercial SaaS & Enterprise Roadmap (LATER & FUTURE)

- **LATER (Priority 2):**
  - `T06`: Tenant custom domains (`learn.client.com`) & dedicated database routing.
  - `I04`: Enterprise SSO (SAML 2.0 / OIDC, SCIM provisioning, MFA).
  - `P01`: Course monetization & checkout (Stripe Connect, coupons, tax receipts).
  - `V01`: Cloud object storage & CDN (AWS S3/Cloudflare R2, HLS video transcoding).
  - `L01`: Live classroom integration (Zoom / LiveKit embedded sessions).
  - `S01`: Standards compliance (SCORM 1.2/2004, LTI 1.3 Advantage, xAPI).
  - `J01`: Asynchronous background processing (Redis + BullMQ).
- **FUTURE (Priority 3):**
  - Cloud infrastructure automation (Terraform, AWS ECS/EKS).
  - Kubernetes production cluster configurations.
  - CI/CD deployment pipelines.
  - Autonomous AI tutors and generative quiz generators.

---

## 3. Database Migration Order & Constraint Blueprint

All planned database changes strictly enforce the **Day-1 Multi-Tenancy Invariant**:

```mermaid
flowchart TD
    M0000["0000: Base Tenancy & Auth\n(users, sessions, accounts, organizations, memberships, invites, audit)"]
    M0001["0001: Better Auth Account Fields\n(access_token, refresh_token, scope)"]
    M0002["0002: Catalog Module (M08, M09)\n(courses, course_sections, lessons, content_resources)"]
    M0003["0003: Enrollment Module (M10, M11)\n(course_enrollments, lesson_progress)"]
    M0004["0004: Assessment Module (M12)\n(quizzes, quiz_questions, question_options, quiz_attempts, attempt_answers)"]

    M0000 --> M0001 --> M0002 --> M0003 --> M0004
```

### Composite Foreign Key Enforcement Standard:
```sql
-- Engine-Level Tenant Isolation Standard
ALTER TABLE course_sections 
  ADD CONSTRAINT fk_sections_course 
  FOREIGN KEY (tenant_id, course_id) 
  REFERENCES courses(tenant_id, id) ON DELETE CASCADE;

ALTER TABLE lessons 
  ADD CONSTRAINT fk_lessons_section 
  FOREIGN KEY (tenant_id, section_id) 
  REFERENCES course_sections(tenant_id, id) ON DELETE CASCADE;

ALTER TABLE course_enrollments 
  ADD CONSTRAINT fk_enrollments_course 
  FOREIGN KEY (tenant_id, course_id) 
  REFERENCES courses(tenant_id, id) ON DELETE CASCADE;

ALTER TABLE lesson_progress 
  ADD CONSTRAINT fk_progress_enrollment 
  FOREIGN KEY (tenant_id, enrollment_id) 
  REFERENCES course_enrollments(tenant_id, id) ON DELETE CASCADE;

ALTER TABLE quizzes 
  ADD CONSTRAINT fk_quizzes_course 
  FOREIGN KEY (tenant_id, course_id) 
  REFERENCES courses(tenant_id, id) ON DELETE CASCADE;
```

---

## 4. Reusable Architectural Assets

The remaining milestones will directly leverage the approved, verified foundation components:

1. **Backend Infrastructure (`apps/api`):**
   - [`apps/api/src/hooks/tenant-context.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/hooks/tenant-context.ts): `verifyTenantContext` preHandler resolving `:tenantSlug` and returning 404 for cross-tenant access.
   - [`apps/api/src/hooks/auth-context.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/hooks/auth-context.ts): `requireAuth` preHandler checking active session.
   - [`apps/api/src/modules/tenancy/services/audit.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/tenancy/services/audit.ts): `logAuditEvent` for recording mutations.
   - [`apps/api/src/app.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/app.ts): Zod type provider, cookie authentication, CORS.

2. **Frontend UI Shell (`apps/web`):**
   - [`apps/web/src/app/t/[tenantSlug]/layout.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/layout.tsx): Modular tenant shell catching 404 IDOR attacks.
   - [`apps/web/src/components/navigation/sidebar.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/components/navigation/sidebar.tsx): Role-aware navigation filtering.
   - [`apps/web/src/components/navigation/tenant-switcher.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/components/navigation/tenant-switcher.tsx): Organization switching with `queryClient.clear()`.
   - UI Components: `<Button>`, `<Input>`, `<Card>`, `<Badge>`, `<Dialog>`, `<Select>`, `<Skeleton>`, `<Avatar>`.
   - Data Transport: `apiFetch` in [`apps/web/src/lib/api-client.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/lib/api-client.ts) transmitting session cookies.
