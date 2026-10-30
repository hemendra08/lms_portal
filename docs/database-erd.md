# LearnSphere LMS — Complete Database Entity-Relationship Diagrams (ERD)

> **Document Status:** Ratified Architecture Specification  
> **Persistence Engine:** PostgreSQL 16  
> **ORM:** Drizzle ORM (`@learnsphere/db`)  
> **Multi-Tenancy Model:** Shared Database, Discriminator Key (`tenant_id`), Composite Foreign Keys with `ON DELETE CASCADE`  

---

## 1. Complete Relational ERD Specification (All 24 Tables)

```mermaid
erDiagram
    %% ==========================================
    %% 1. GLOBAL IDENTITY & BETTER AUTH
    %% ==========================================
    users ||--o{ sessions : "has"
    users ||--o{ accounts : "authenticates via"
    users ||--o{ tenant_memberships : "joins"
    users ||--o{ tenant_membership_requests : "requests"
    users ||--o{ audit_events : "acts as actor"
    users ||--o{ tenant_invitations : "invited by"

    %% ==========================================
    %% 2. TENANCY & GOVERNANCE
    %% ==========================================
    organizations ||--o{ tenant_memberships : "employs"
    organizations ||--o{ tenant_membership_requests : "receives"
    organizations ||--o{ tenant_invitations : "issues"
    organizations ||--o{ audit_events : "scoped to"
    organizations ||--o{ courses : "owns"
    organizations ||--o{ quizzes : "owns"
    organizations ||--o{ assignments : "owns"
    organizations ||--o{ course_enrollments : "scopes"

    %% ==========================================
    %% 3. COURSE CATALOG & CONTENT HIERARCHY
    %% ==========================================
    courses ||--o{ course_modules : "contains"
    course_modules ||--o{ lessons : "contains"
    courses ||--o{ lessons : "hierarchical link"
    lessons ||--o{ content_resources : "attaches"
    courses ||--o{ content_resources : "scopes"
    tenant_memberships ||--o{ courses : "instructs"

    %% ==========================================
    %% 4. ENROLLMENT & LEARNING PROGRESS
    %% ==========================================
    courses ||--o{ course_enrollments : "registers"
    tenant_memberships ||--o{ course_enrollments : "enrolled learner"
    course_enrollments ||--o{ enrollment_history : "audits state"
    course_enrollments ||--o{ lesson_progress : "tracks completion"
    lessons ||--o{ lesson_progress : "completed lesson"
    course_enrollments ||--o{ learning_history : "records telemetry"
    lessons ||--o{ learning_history : "activity target"

    %% ==========================================
    %% 5. QUIZ ASSESSMENT ENGINE
    %% ==========================================
    courses ||--o{ quizzes : "evaluates"
    lessons ||--o{ quizzes : "lesson quiz"
    quizzes ||--o{ quiz_questions : "contains"
    quiz_questions ||--o{ quiz_question_options : "provides"
    quizzes ||--o{ quiz_attempts : "attempted by"
    tenant_memberships ||--o{ quiz_attempts : "learner attempt"
    quiz_attempts ||--o{ quiz_attempt_answers : "records"
    quiz_questions ||--o{ quiz_attempt_answers : "evaluated question"

    %% ==========================================
    %% 6. ASSIGNMENT ENGINE
    %% ==========================================
    courses ||--o{ assignments : "assigns"
    assignments ||--o{ assignment_submissions : "receives"
    course_enrollments ||--o{ assignment_submissions : "submitted under"
    tenant_memberships ||--o{ assignment_submissions : "submitted by"
    tenant_memberships ||--o{ assignment_submissions : "graded by"

    %% ==========================================
    %% TABLE DEFINITIONS
    %% ==========================================

    users {
        text id PK
        text name
        text email UK
        boolean email_verified
        text platform_role
        timestamp created_at
    }

    sessions {
        text id PK
        text user_id FK
        text token UK
        text active_organization_id
        timestamp expires_at
    }

    accounts {
        text id PK
        text user_id FK
        text provider_id
        text password
    }

    verifications {
        text id PK
        text identifier
        text value
        timestamp expires_at
    }

    organizations {
        text id PK
        varchar name
        varchar slug UK
        varchar status
        boolean is_discoverable
        varchar membership_policy
        jsonb metadata
    }

    tenant_memberships {
        text id PK
        text organization_id FK
        text user_id FK
        varchar role
        varchar status
    }

    tenant_membership_requests {
        text id PK
        text organization_id FK
        text user_id FK
        varchar status
        text message
        varchar applied_role
        text reviewed_by_user_id FK
    }

    tenant_invitations {
        text id PK
        text organization_id FK
        varchar email
        varchar role
        varchar token_hash UK
        text invited_by_user_id FK
    }

    audit_events {
        text id PK
        text tenant_id FK
        text actor_user_id FK
        varchar action
        varchar entity_type
        jsonb metadata
    }

    courses {
        text id PK
        text tenant_id PK_FK
        varchar title
        varchar slug UK
        varchar status
        text instructor_membership_id FK
    }

    course_modules {
        text id PK
        text tenant_id PK_FK
        text course_id FK
        varchar title
        integer sort_order
    }

    lessons {
        text id PK
        text tenant_id PK_FK
        text module_id FK
        text course_id FK
        varchar title
        varchar content_type
        integer sort_order
    }

    content_resources {
        text id PK
        text tenant_id PK_FK
        text course_id FK
        text lesson_id FK
        varchar resource_type
        text url
    }

    course_enrollments {
        text id PK
        text tenant_id PK_FK
        text course_id FK
        text learner_membership_id FK
        varchar status
        varchar enrollment_type
    }

    enrollment_history {
        text id PK
        text tenant_id PK_FK
        text enrollment_id FK
        varchar from_status
        varchar to_status
        text actor_membership_id FK
    }

    lesson_progress {
        text id PK
        text tenant_id PK_FK
        text enrollment_id FK
        text lesson_id FK
        boolean completed
        timestamp completed_at
    }

    learning_history {
        text id PK
        text tenant_id PK_FK
        text enrollment_id FK
        text lesson_id FK
        text action
        timestamp created_at
    }

    quizzes {
        text id PK
        text tenant_id PK_FK
        text course_id FK
        varchar title
        varchar slug UK
        integer passing_score_percentage
        varchar status
    }

    quiz_questions {
        text id PK
        text tenant_id PK_FK
        text quiz_id FK
        text question_text
        varchar question_type
        integer points
    }

    quiz_question_options {
        text id PK
        text tenant_id PK_FK
        text question_id FK
        text option_text
        boolean is_correct
    }

    quiz_attempts {
        text id PK
        text tenant_id PK_FK
        text quiz_id FK
        text learner_membership_id FK
        integer attempt_number
        varchar status
        integer score
        boolean passed
    }

    quiz_attempt_answers {
        text id PK
        text tenant_id PK_FK
        text attempt_id FK
        text question_id FK
        jsonb selected_option_ids
        integer points_earned
        boolean is_correct
    }

    assignments {
        text id PK
        text tenant_id PK_FK
        text course_id FK
        varchar title
        varchar slug UK
        integer max_points
        integer passing_points
        varchar status
    }

    assignment_submissions {
        text id PK
        text tenant_id PK_FK
        text assignment_id FK
        text enrollment_id FK
        text learner_membership_id FK
        integer attempt_number
        varchar status
        integer grade_points
        boolean passed
    }
```

---

## 3. Database Schema Summary

| # | Table Name | Cluster | Primary Key | Key Foreign Keys |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `users` | Identity | `id` | - |
| 2 | `sessions` | Identity | `id` | `user_id -> users(id)` |
| 3 | `accounts` | Identity | `id` | `user_id -> users(id)` |
| 4 | `verifications` | Identity | `id` | - |
| 5 | `organizations` | Tenancy | `id` | - |
| 6 | `tenant_memberships` | Tenancy | `id` | `organization_id -> organizations(id)`, `user_id -> users(id)` |
| 7 | `tenant_membership_requests` | Tenancy | `id` | `organization_id -> organizations(id)`, `user_id -> users(id)` |
| 8 | `tenant_invitations` | Tenancy | `id` | `organization_id -> organizations(id)`, `invited_by_user_id -> users(id)` |
| 9 | `audit_events` | Tenancy | `id` | `tenant_id -> organizations(id)`, `actor_user_id -> users(id)` |
| 10 | `courses` | Catalog | `(tenant_id, id)` | `tenant_id -> organizations(id)`, `instructor_membership_id -> tenant_memberships(id)` |
| 11 | `course_modules` | Catalog | `(tenant_id, id)` | `(tenant_id, course_id) -> courses(tenant_id, id)` |
| 12 | `lessons` | Catalog | `(tenant_id, id)` | `(tenant_id, module_id) -> course_modules`, `(tenant_id, course_id) -> courses` |
| 13 | `content_resources` | Catalog | `(tenant_id, id)` | `(tenant_id, lesson_id) -> lessons`, `(tenant_id, course_id) -> courses` |
| 14 | `course_enrollments` | Enrollment | `(tenant_id, id)` | `(tenant_id, course_id) -> courses`, `learner_membership_id -> tenant_memberships(id)` |
| 15 | `enrollment_history` | Enrollment | `(tenant_id, id)` | `(tenant_id, enrollment_id) -> course_enrollments` |
| 16 | `lesson_progress` | Enrollment | `(tenant_id, id)` | `(tenant_id, enrollment_id) -> course_enrollments`, `(tenant_id, lesson_id) -> lessons` |
| 17 | `learning_history` | Enrollment | `(tenant_id, id)` | `(tenant_id, enrollment_id) -> course_enrollments`, `(tenant_id, lesson_id) -> lessons` |
| 18 | `quizzes` | Assessment | `(tenant_id, id)` | `(tenant_id, course_id) -> courses` |
| 19 | `quiz_questions` | Assessment | `(tenant_id, id)` | `(tenant_id, quiz_id) -> quizzes` |
| 20 | `quiz_question_options` | Assessment | `(tenant_id, id)` | `(tenant_id, question_id) -> quiz_questions` |
| 21 | `quiz_attempts` | Assessment | `(tenant_id, id)` | `(tenant_id, quiz_id) -> quizzes`, `learner_membership_id -> tenant_memberships(id)` |
| 22 | `quiz_attempt_answers` | Assessment | `(tenant_id, id)` | `(tenant_id, attempt_id) -> quiz_attempts`, `(tenant_id, question_id) -> quiz_questions` |
| 23 | `assignments` | Assessment | `(tenant_id, id)` | `(tenant_id, course_id) -> courses` |
| 24 | `assignment_submissions` | Assessment | `(tenant_id, id)` | `(tenant_id, assignment_id) -> assignments`, `(tenant_id, enrollment_id) -> course_enrollments` |
