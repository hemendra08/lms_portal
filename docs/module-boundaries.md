# LearnSphere LMS — Domain Module Boundaries & Responsibilities

> **Document Version:** 1.0  
> **Status:** Ratified Architecture Specification  
> **Architecture Pattern:** Decoupled Modular Monolith  
> **Cardinal Rule:** A module owns its database tables exclusively. Cross-module database writes are strictly prohibited.

---

## 1. Domain Module Architecture Overview

LearnSphere is partitioned into ten cohesive domain modules residing under `apps/api/src/modules/`:

```mermaid
flowchart TD
    subgraph CorePlatform ["Core Identity & Governance"]
        MOD_ID["1. identity\n(Global Users, Sessions)"]
        MOD_TEN["2. tenancy\n(Tenants, Organizations)"]
        MOD_MEM["3. memberships\n(Members, Roles, Invites)"]
    end

    subgraph AcademicCore ["Academic & Learning Core"]
        MOD_CAT["4. catalog\n(Courses, Modules, Lessons)"]
        MOD_ENR["5. enrollment\n(Registrations, Rosters)"]
        MOD_PRG["6. progress\n(Lesson & Course Completion)"]
        MOD_ASM["7. assessment\n(Quizzes, Questions, Attempts)"]
    end

    subgraph OperationsReports ["Operations & Intelligence"]
        MOD_REP["8. analytics\n(Aggregates, CSV Exports)"]
        MOD_CERT["9. certificates\n(Credentials - Deferred P1)"]
        MOD_NOTIF["10. notifications\n(In-App Alerts - Deferred P1)"]
    end

    MOD_ID --> MOD_MEM
    MOD_TEN --> MOD_MEM
    MOD_MEM --> MOD_CAT
    MOD_MEM --> MOD_ENR
    MOD_CAT --> MOD_ENR
    MOD_ENR --> MOD_PRG
    MOD_CAT --> MOD_ASM
    MOD_ENR --> MOD_ASM
    MOD_ASM --> MOD_PRG
    MOD_PRG --> MOD_REP
```

---

## 2. Module Specifications

### 2.1 Identity Module (`identity`)
- **Responsibility:** Global user identity, credential verification, session management, and password hashing via Better Auth.
- **Owned Tables:** `"user"`, `"session"`, `"account"`, `"verification"`.
- **Public API:** `getUserById(userId)`, `validateSession(token)`.
- **Allowed Outward Dependencies:** None (foundational infrastructure).
- **Prohibitions:** Must not know about tenant courses, enrollments, or grading.

---

### 2.2 Tenancy Module (`tenancy`)
- **Responsibility:** Tenant lifecycle, organization slug uniqueness, status transitions (`DRAFT`, `ACTIVE`, `SUSPENDED`, `ARCHIVED`), and organization metadata.
- **Owned Tables:** `organization`, `tenant_settings`.
- **Public API:** `resolveTenantBySlug(slug)`, `getTenantById(id)`, `updateTenantStatus(id, status)`.
- **Allowed Outward Dependencies:** `audit`.
- **Prohibitions:** Must not query student grades or course contents.

---

### 2.3 Memberships Module (`memberships`)
- **Responsibility:** Connects users to organizations. Enforces tenant-scoped RBAC roles (`OWNER`, `ADMIN`, `INSTRUCTOR`, `STUDENT`), issues invitations, and verifies active membership.
- **Owned Tables:** `member`, `invitation`.
- **Public API:** `getActiveMembership(tenantId, userId)`, `requireRole(allowedRoles)`, `createInvitation(...)`.
- **Allowed Outward Dependencies:** `identity`, `tenancy`, `audit`.
- **Prohibitions:** Must not create courses or register enrollments.

---

### 2.4 Catalog Module (`catalog`)
- **Responsibility:** Hierarchical curriculum management: Courses, Modules, Lessons, and Content Resources. Manages course publishing lifecycle (`DRAFT` → `PUBLISHED` → `ARCHIVED`).
- **Owned Tables:** `courses`, `course_modules`, `lessons`, `content_resources`.
- **Public API:** `getCourseById(tenantId, id)`, `canEditCourse(membership, course)`, `listPublishedCourses(tenantId)`.
- **Allowed Outward Dependencies:** `tenancy`, `memberships`, `audit`.
- **Prohibitions:** Must not evaluate student quiz answers or modify enrollments.

---

### 2.5 Enrollment Module (`enrollment`)
- **Responsibility:** Governs student access to courses. Enforces self-enrollment eligibility, admin assignment, and enrollment withdrawal.
- **Owned Tables:** `enrollments`.
- **Public API:** `enrollStudent(tenantId, courseId, memberId)`, `getEnrollment(tenantId, courseId, memberId)`.
- **Allowed Outward Dependencies:** `catalog`, `memberships`, `audit`.
- **Prohibitions:** Must not modify course content or alter lesson text.

---

### 2.6 Progress Module (`progress`)
- **Responsibility:** Records idempotent completion of individual lessons and computes overall course progress percentage.
- **Owned Tables:** `lesson_progress`.
- **Public API:** `markLessonCompleted(tenantId, enrollmentId, lessonId)`, `calculateCourseProgress(tenantId, enrollmentId)`.
- **Allowed Outward Dependencies:** `enrollment`, `catalog`, `assessment`.
- **Formula Invariant:**
  $$\text{Progress \%} = \left(\frac{\text{Completed Lessons} + \text{Passed Quizzes}}{\text{Total Required Items}}\right) \times 100$$

---

### 2.7 Assessment Module (`assessment`)
- **Responsibility:** Quiz authoring (MCQ questions, options), attempt lifecycle state management (`STARTED` → `SUBMITTED` → `GRADED`), answer key security, and deterministic scoring.
- **Owned Tables:** `quizzes`, `quiz_questions`, `question_options`, `quiz_attempts`, `attempt_answers`.
- **Public API:** `startQuizAttempt(tenantId, quizId, enrollmentId)`, `submitQuizAttempt(tenantId, attemptId, answers)`.
- **Allowed Outward Dependencies:** `catalog`, `enrollment`, `progress`, `audit`.
- **Security Invariant:** Answer keys (`is_correct`) must never be leaked across module boundaries to learner DTOs.

---

### 2.8 Analytics Module (`analytics`)
- **Responsibility:** Read-only aggregation of organization learning metrics, course completion rates, score distributions, and CSV reporting.
- **Owned Tables:** None (pure read-model queries across tenant-scoped tables).
- **Public API:** `getTenantDashboardMetrics(tenantId)`, `generateCourseReportCsv(tenantId, courseId)`.
- **Allowed Outward Dependencies:** `catalog`, `enrollment`, `progress`, `assessment`.
- **Prohibitions:** Zero mutation operations. All methods are strictly read-only.

---

### 2.9 Certificates Module (`certificates` - Deferred Phase 1)
- **Responsibility:** Generates cryptographic completion hashes and PDF certificates upon successful course completion.
- **Owned Tables:** `certificates`.
- **Public API:** `issueCertificate(tenantId, enrollmentId)`, `verifyCertificateCode(code)`.

---

### 2.10 Notifications Module (`notifications` - Deferred Phase 1)
- **Responsibility:** Dispatches in-app notification alerts for enrollments, quiz results, and announcements.
- **Owned Tables:** `notifications`.
- **Public API:** `sendNotification(tenantId, memberId, notificationInput)`.

---

## 3. Communication Patterns & Strict Coupling Prohibitions

1. **No Foreign Table Writes:** A module controller or service may **never** execute `db.insert()`, `db.update()`, or `db.delete()` on a table owned by another module.
2. **Synchronous Facades:** Cross-module data retrieval must call the target module's exported service function (e.g. `catalogService.getCourseById()`), allowing the target module to enforce its own policies and filters.
3. **Circular Dependency Guard:** The dependency graph between modules must remain a **Directed Acyclic Graph (DAG)**. Circular imports between modules are strictly prohibited.
