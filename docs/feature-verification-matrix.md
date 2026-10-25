# LearnSphere LMS — Feature Verification Matrix

> **Audit Date:** 2026-10-25  
> **Source of Truth:** Master Blueprint v2.0  
> **Status:** Fact-Based Verification Record  

---

## 1. Feature Verification Matrix

Below is the exhaustive matrix of all functional modules across the LearnSphere codebase:

### 1.1 Authentication & Session Management (`I01`)
- **Status:** `VERIFIED WORKING`
- **Frontend Files:**
  - [`apps/web/src/app/(auth)/login/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/(auth)/login/page.tsx)
  - [`apps/web/src/app/(auth)/register/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/(auth)/register/page.tsx)
  - [`apps/web/src/lib/auth-client.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/lib/auth-client.ts)
- **Backend Routes & Services:**
  - Fastify Better Auth mount `/api/auth/*` in [`apps/api/src/app.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/app.ts)
  - [`apps/api/src/plugins/auth.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/plugins/auth.ts)
  - [`apps/api/src/hooks/auth-context.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/hooks/auth-context.ts)
- **Database Tables:** `users`, `accounts`, `sessions`, `verifications` in [`packages/db/src/schema/auth.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/db/src/schema/auth.ts)
- **Frontend-to-Backend Flow:** Next.js proxy rewrite routes `/api/auth/*` directly to Fastify port 4000. Session token is stored in HTTP-only cookie `better-auth.session_token`.
- **Data Persistence:** User records, hashed passwords, active sessions persisted to PostgreSQL via Drizzle adapter.
- **Validation & Error Handling:** Email format, password length (minimum 8 chars), duplicate email returns 400/409.
- **Permissions & Isolation:** Global identity scope; users belong to zero, one, or multiple organizations via separate memberships.
- **Automated Tests:** Covered in `test-auth.ts` helper and tested in all 14 integration test suites.
- **Mock / Placeholder Check:** Zero mocks. Real Better Auth authentication.

---

### 1.2 Organization Lifecycle & Provisioning (`T01`, `T03`)
- **Status:** `VERIFIED WORKING`
- **Frontend Files:**
  - [`apps/web/src/app/organizations/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/organizations/page.tsx)
  - [`apps/web/src/app/organizations/new/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/organizations/new/page.tsx)
  - [`apps/web/src/lib/tenancy-query.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/lib/tenancy-query.ts)
- **Backend Routes & Services:**
  - `POST /api/v1/organizations` (create)
  - `GET /api/v1/users/me/organizations` (list user's orgs)
  - `GET /api/v1/t/:tenantSlug` (get organization profile)
  - [`apps/api/src/modules/tenancy/routes/tenants.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/tenancy/routes/tenants.ts)
- **Database Tables:** `organizations` ([`packages/db/src/schema/organizations.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/db/src/schema/organizations.ts)), `audit_events`
- **Frontend-to-Backend Flow:** Form submits `CreateOrganizationInput` via `useCreateOrganization` mutation.
- **Data Persistence:** Organization created with UUID and slug; creator assigned `OWNER` membership inside an atomic `db.transaction()`.
- **Validation & Error Handling:** Slug regex validation `^[a-z0-9]+(?:-[a-z0-9]+)*$`; reserved slugs (`api`, `admin`, `platform`, `login`) blocked; duplicate slug rejected with `409 Conflict`.
- **Permissions & Isolation:** Session authentication required.
- **Automated Tests:** [`apps/api/test/integration/tenancy/organization-lifecycle.test.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/test/integration/tenancy/organization-lifecycle.test.ts) (8 tests pass).
- **Mock / Placeholder Check:** None.

---

### 1.3 Multi-Tenant Membership Management & Invitations (`T04`, `I03`)
- **Status:** `VERIFIED WORKING`
- **Frontend Files:**
  - [`apps/web/src/app/t/[tenantSlug]/members/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/members/page.tsx)
  - [`apps/web/src/app/invite/[token]/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/invite/[token]/page.tsx)
- **Backend Routes & Services:**
  - `GET /api/v1/t/:tenantSlug/members` (roster)
  - `POST /api/v1/t/:tenantSlug/members/invite` (invite member)
  - `POST /api/v1/invitations/accept` (accept invitation)
  - `apps/api/src/modules/tenancy/policies/tenancy.ts` (`canInviteMembers`, `canViewMembers`, `canRemoveMember`)
- **Database Tables:** `tenant_memberships`, `tenant_invitations` ([`packages/db/src/schema/memberships.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/db/src/schema/memberships.ts), [`invitations.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/db/src/schema/invitations.ts))
- **Frontend-to-Backend Flow:** Owner/Admin invites member by email & role. Secure token with 7-day TTL generated. Recipient accepts token, creating active membership.
- **Data Persistence:** Composite unique index on `(organization_id, user_id)`. Atomic transaction transitions invitation to `ACCEPTED` and inserts membership.
- **Validation & Error Handling:** Only valid roles (`ADMIN`, `INSTRUCTOR`, `STUDENT`) allowed; expired or reused token returns `400/404`.
- **Permissions & Isolation:** Students receive `403 Forbidden` attempting to view roster or invite. Non-members receive `404 Not Found`.
- **Automated Tests:** `organization-lifecycle.test.ts` & `cross-tenant-isolation.test.ts` (pass).
- **Mock / Placeholder Check:** None.

---

### 1.4 Tenant Switching & App Shell (`T02`, `U01`)
- **Status:** `VERIFIED WORKING`
- **Frontend Files:**
  - [`apps/web/src/components/navigation/tenant-switcher.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/components/navigation/tenant-switcher.tsx)
  - [`apps/web/src/components/navigation/sidebar.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/components/navigation/sidebar.tsx)
  - [`apps/web/src/components/navigation/mobile-nav.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/components/navigation/mobile-nav.tsx)
  - [`apps/web/src/app/t/[tenantSlug]/layout.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/layout.tsx)
- **Backend Routes & Services:**
  - `verifyTenantContext` preHandler in [`apps/api/src/hooks/tenant-context.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/hooks/tenant-context.ts)
- **Frontend-to-Backend Flow:** Switcher dropdown displays all active tenant memberships. Switching invalidates React Query cache (`queryClient.clear()`) and navigates to `/t/:newSlug/dashboard`.
- **Permissions & Isolation:** Requesting an un-enrolled tenant slug immediately halts request with `404 Not Found`.
- **Automated Tests:** `test/tenancy-frontend.test.ts` (11 tests pass) & `cross-tenant-isolation.test.ts` (5 tests pass).
- **Mock / Placeholder Check:** None. Responsive mobile drawer verified.

---

### 1.5 Course Catalog & Curriculum Builder (`C01`, `C02`, `C03`)
- **Status:** `VERIFIED WORKING`
- **Frontend Files:**
  - [`apps/web/src/app/t/[tenantSlug]/courses/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/courses/page.tsx)
  - [`apps/web/src/app/t/[tenantSlug]/courses/new/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/courses/new/page.tsx)
  - [`apps/web/src/app/t/[tenantSlug]/courses/[courseId]/builder/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/courses/[courseId]/builder/page.tsx)
  - [`apps/web/src/app/t/[tenantSlug]/courses/[courseId]/edit/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/courses/[courseId]/edit/page.tsx)
- **Backend Routes & Services:**
  - `apps/api/src/modules/catalog/routes/courses.ts` (CRUD)
  - `apps/api/src/modules/catalog/routes/curriculum.ts` (Modules & Lessons)
  - `apps/api/src/modules/catalog/routes/resources.ts` (File uploads & downloads)
  - `apps/api/src/modules/catalog/policies/course-policy.ts` (`canCreateCourse`, `canEditCourse`, `canPublishCourse`, `canViewCourse`)
- **Database Tables:** `courses`, `course_modules`, `lessons`, `lesson_resources` ([`packages/db/src/schema/`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/db/src/schema/))
- **Data Persistence:** Composite primary keys `(tenant_id, id)` and composite foreign keys `(tenant_id, course_id) REFERENCES courses(tenant_id, id) ON DELETE CASCADE`.
- **Validation & Error Handling:** Slugs validated per tenant; capacity positive int; category validated by enum.
- **Permissions & Isolation:** Instructors edit only their assigned courses; Admins edit all tenant courses; Students see only `PUBLISHED` courses. Cross-tenant queries return 404.
- **Automated Tests:** `course-lifecycle.test.ts` (10 tests), `curriculum-builder.test.ts` (10 tests), `resources-and-content.test.ts` (7 tests).
- **Mock / Placeholder Check:** None.

---

### 1.6 Course Enrollment & Access Control (`E01`)
- **Status:** `VERIFIED WORKING`
- **Frontend Files:**
  - [`apps/web/src/app/t/[tenantSlug]/courses/[courseId]/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/courses/[courseId]/page.tsx)
  - [`apps/web/src/app/t/[tenantSlug]/courses/[courseId]/roster/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/courses/[courseId]/roster/page.tsx)
  - [`apps/web/src/app/t/[tenantSlug]/my-learning/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/my-learning/page.tsx)
- **Backend Routes & Services:**
  - `apps/api/src/modules/enrollment/routes/enrollment.ts` (`/enroll`, `/assign`, `/drop`, `/status`, `/roster`)
  - `apps/api/src/modules/enrollment/policies/enrollment-policy.ts` (`canEnroll`, `canManageEnrollments`, `canViewRoster`)
- **Database Tables:** `course_enrollments` ([`packages/db/src/schema/enrollments.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/db/src/schema/enrollments.ts))
- **Data Persistence:** Composite key `(tenant_id, id)`, unique index `(tenant_id, course_id, learner_membership_id)`.
- **Validation & Error Handling:** Duplicate enrollments return `409 Conflict`; un-published courses blocked; capacity limits enforced; prerequisite completion enforced.
- **Permissions & Isolation:** Cross-tenant enrollments strictly return `404 Not Found`. Roster viewing restricted to course instructors and admins (`403 Forbidden` for learners).
- **Automated Tests:** [`apps/api/test/integration/enrollment/course-enrollment.test.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/test/integration/enrollment/course-enrollment.test.ts) (10 tests pass).
- **Mock / Placeholder Check:** None.

---

### 1.7 Student Learning Experience & Progress Tracking (`E02`)
- **Status:** `VERIFIED WORKING`
- **Frontend Files:**
  - [`apps/web/src/app/t/[tenantSlug]/courses/[courseId]/learn/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/courses/[courseId]/learn/page.tsx)
- **Backend Routes & Services:**
  - `apps/api/src/modules/enrollment/routes/progress.ts` (`/progress`, `/history`, `/me/learning`)
  - `apps/api/src/modules/enrollment/policies/progress-policy.ts` (`canUpdateProgress`, `canViewProgress`)
- **Database Tables:** `lesson_progress`, `learning_history` ([`packages/db/src/schema/progress.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/db/src/schema/progress.ts))
- **Data Persistence:** Per-lesson completion status in `lesson_progress`; chronological audit events in `learning_history`; last accessed lesson pointer in `course_enrollments`.
- **Validation & Error Handling:** Active enrollment required. Idempotent toggle updates recalculate overall completion percentage `(completedLessons / totalLessons) * 100` and automatically transition course enrollment to `COMPLETED` at 100%.
- **Permissions & Isolation:** Learners can only modify their own progress. Non-members receive `404 Not Found`.
- **Automated Tests:** [`apps/api/test/integration/enrollment/learning-progress.test.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/test/integration/enrollment/learning-progress.test.ts) (14 tests pass).
- **Mock / Placeholder Check:** None.

---

### 1.8 Assessment & Quiz Engine (`Q01a`, `Q01b`)
- **Status:** `VERIFIED WORKING`
- **Frontend Files:**
  - [`apps/web/src/app/t/[tenantSlug]/quizzes/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/quizzes/page.tsx)
  - [`apps/web/src/app/t/[tenantSlug]/quizzes/new/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/quizzes/new/page.tsx)
  - [`apps/web/src/app/t/[tenantSlug]/quizzes/[quizId]/edit/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/quizzes/[quizId]/edit/page.tsx)
  - [`apps/web/src/app/t/[tenantSlug]/quizzes/[quizId]/take/[attemptId]/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/quizzes/[quizId]/take/[attemptId]/page.tsx)
  - [`apps/web/src/app/t/[tenantSlug]/quizzes/[quizId]/attempts/[attemptId]/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/quizzes/[quizId]/attempts/[attemptId]/page.tsx)
- **Backend Routes & Services:**
  - `apps/api/src/modules/assessment/routes/quizzes.ts` (Authoring, Question bank)
  - `apps/api/src/modules/assessment/routes/attempts.ts` (Runner, Evaluation)
  - `apps/api/src/modules/assessment/policies/quiz-policy.ts` (`canAuthorQuiz`, `canStartAttempt`, `canReviewAttempt`)
- **Database Tables:** `quizzes`, `quiz_questions`, `quiz_question_options`, `quiz_attempts`, `quiz_attempt_answers` ([`packages/db/src/schema/quizzes.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/db/src/schema/quizzes.ts))
- **Data Persistence:** Real attempt session records, elapsed time calculations, auto-graded score percentages.
- **Validation & Error Handling:** Publish gate requires minimum 1 question, minimum 2 options, at least 1 correct option. Timer enforcement; attempt limit enforcement.
- **Permissions & Isolation:** Answer keys (`isCorrect`) strictly stripped from student payloads before permitted review. Cross-tenant quiz attempts return `404 Not Found`.
- **Automated Tests:** `quiz-builder.test.ts` (10 tests) & `quiz-attempt.test.ts` (12 tests).
- **Mock / Placeholder Check:** None.

---

### 1.9 Role Dashboards & Aggregations (`D01`)
- **Status:** `VERIFIED WORKING`
- **Frontend Files:**
  - [`apps/web/src/app/t/[tenantSlug]/dashboard/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/dashboard/page.tsx)
  - [`apps/web/src/components/dashboard/instructor-dashboard-view.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/components/dashboard/instructor-dashboard-view.tsx)
  - [`apps/web/src/components/dashboard/organization-dashboard-view.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/components/dashboard/organization-dashboard-view.tsx)
- **Backend Routes & Services:**
  - `GET /api/v1/t/:tenantSlug/instructor/dashboard` ([`dashboard.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/instructor/routes/dashboard.ts))
  - `GET /api/v1/t/:tenantSlug/organization/dashboard` ([`analytics.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/tenancy/routes/analytics.ts))
- **Database Tables:** Computed over `courses`, `course_enrollments`, `lesson_progress`, `quizzes`, `quiz_attempts`, `tenant_memberships`, `learning_history`.
- **Data Persistence:** Aggregations computed directly via grouped SQL queries; zero mock data.
- **Validation & Error Handling:** Zero division protection handles empty organizations/courses gracefully.
- **Permissions & Isolation:** Organization dashboard strictly restricted to `OWNER` and `ADMIN` (`403 Forbidden` for students/instructors). Instructor dashboard scoped to assigned courses. Cross-tenant requests return `404 Not Found`.
- **Automated Tests:** `instructor-dashboard.test.ts` (4 tests) & `organization-dashboard.test.ts` (6 tests).
- **Mock / Placeholder Check:** None.

---

### 1.10 Organization Settings (`SCR-ORG-07`)
- **Status:** `VERIFIED WORKING`
- **Frontend Files:**
  - [`apps/web/src/app/t/[tenantSlug]/settings/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/settings/page.tsx)
- **Backend Routes & Services:**
  - `PATCH /api/v1/t/:tenantSlug/settings` ([`tenants.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/tenancy/routes/tenants.ts))
  - Policy: `canManageOrganization` in `tenancy.ts`
- **Database Tables:** `organizations`, `audit_events`
- **Data Persistence:** Updates `organizations.name` and `organizations.logo`; logs audit event.
- **Validation & Error Handling:** Logo URL format validation; name min 3 chars.
- **Permissions & Isolation:** Restricted to `OWNER` only. Non-owners receive `403 Forbidden`. Cross-tenant probes return `404 Not Found`.
- **Automated Tests:** [`apps/api/test/integration/tenancy/organization-settings.test.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/test/integration/tenancy/organization-settings.test.ts) (5 tests pass).
- **Mock / Placeholder Check:** None.

---

### 1.11 Assignments & Rubrics (`Q03` — M15)
- **Status:** `VERIFIED WORKING`
- **Frontend Files:**
  - [`apps/web/src/app/t/[tenantSlug]/courses/[courseId]/assignments/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/courses/[courseId]/assignments/page.tsx)
  - [`apps/web/src/app/t/[tenantSlug]/courses/[courseId]/assignments/[assignmentId]/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/courses/[courseId]/assignments/[assignmentId]/page.tsx)
- **Backend Routes & Services:**
  - `apps/api/src/modules/assessment/routes/assignments.ts` (CRUD, submit, grade, download)
  - `apps/api/src/modules/assessment/policies/assignment-policy.ts` (`canCreateAssignment`, `canSubmitAssignment`, `canGradeSubmission`)
- **Database Tables:** `assignments`, `assignment_submissions` ([`packages/db/src/schema/assignments.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/db/src/schema/assignments.ts))
- **Data Persistence:** File uploads stored in tenant-isolated directories; submission metadata and instructor feedback persisted to PostgreSQL.
- **Validation & Error Handling:** File size limits, deadline gating, resubmission rules.
- **Permissions & Isolation:** Cross-tenant submissions blocked with 404; non-instructors cannot grade (403).
- **Automated Tests:** [`apps/api/test/integration/assessment/assignments.test.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/test/integration/assessment/assignments.test.ts) (10 tests pass).
- **Mock / Placeholder Check:** None.
