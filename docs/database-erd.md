# LearnSphere LMS — Entity-Relationship Diagrams (ERD)

> **Document Version:** 1.0  
> **Status:** Ratified Database Schema Diagrams  
> **Notation:** Mermaid ERD Specification  

---

## 1. Master System ERD (Core Prototype)

```mermaid
erDiagram
    %% ==========================================
    %% GLOBAL IDENTITY & AUTHENTICATION
    %% ==========================================
    USER ||--o{ SESSION : has
    USER ||--o{ ACCOUNT : credentials
    USER ||--o{ MEMBER : joins
    ORGANIZATION ||--o{ MEMBER : employs
    ORGANIZATION ||--o{ INVITATION : issues
    ORGANIZATION ||--|| TENANT_SETTINGS : configures

    %% ==========================================
    %% TENANT-SCOPED CATALOG & CONTENT
    %% ==========================================
    ORGANIZATION ||--o{ COURSES : owns
    COURSES ||--o{ COURSE_MODULES : contains
    COURSE_MODULES ||--o{ LESSONS : contains
    LESSONS ||--o{ CONTENT_RESOURCES : attaches

    %% ==========================================
    %% ENROLLMENT & PROGRESS TRACKING
    %% ==========================================
    COURSES ||--o{ ENROLLMENTS : registers
    MEMBER ||--o{ ENROLLMENTS : enrolls
    ENROLLMENTS ||--o{ LESSON_PROGRESS : tracks
    LESSONS ||--o{ LESSON_PROGRESS : logs

    %% ==========================================
    %% ASSESSMENT & EVALUATION ENGINE
    %% ==========================================
    COURSES ||--o{ QUIZZES : contains
    QUIZZES ||--o{ QUIZ_QUESTIONS : contains
    QUIZ_QUESTIONS ||--o{ QUESTION_OPTIONS : provides
    QUIZZES ||--o{ QUIZ_ATTEMPTS : receives
    ENROLLMENTS ||--o{ QUIZ_ATTEMPTS : submits
    QUIZ_ATTEMPTS ||--o{ ATTEMPT_ANSWERS : records
    QUIZ_QUESTIONS ||--o{ ATTEMPT_ANSWERS : answers
    QUESTION_OPTIONS ||--o{ ATTEMPT_ANSWERS : selects

    %% ==========================================
    %% AUDIT TRAILS
    %% ==========================================
    ORGANIZATION ||--o{ AUDIT_EVENTS : records
    USER ||--o{ AUDIT_EVENTS : acts

    %% ==========================================
    %% ENTITY DEFINITIONS & ATTRIBUTES
    %% ==========================================
    USER {
        uuid id PK
        varchar name
        varchar email UK
        boolean email_verified
        varchar platform_role
        varchar status
        timestamptz created_at
    }

    SESSION {
        uuid id PK
        uuid user_id FK
        varchar token UK
        uuid active_organization_id
        timestamptz expires_at
    }

    ORGANIZATION {
        uuid id PK
        varchar name
        varchar slug UK
        varchar status
        jsonb metadata
        timestamptz created_at
    }

    MEMBER {
        uuid id PK
        uuid organization_id FK
        uuid user_id FK
        varchar role
        varchar status
    }

    COURSES {
        uuid id PK
        uuid tenant_id FK
        varchar title
        varchar slug UK
        varchar status
        uuid instructor_membership_id
    }

    COURSE_MODULES {
        uuid id PK
        uuid tenant_id FK
        uuid course_id FK
        varchar title
        int sort_order
    }

    LESSONS {
        uuid id PK
        uuid tenant_id FK
        uuid module_id FK
        varchar title
        varchar content_type
        text body
        int sort_order
    }

    ENROLLMENTS {
        uuid id PK
        uuid tenant_id FK
        uuid course_id FK
        uuid learner_membership_id FK
        varchar status
        timestamptz enrolled_at
    }

    LESSON_PROGRESS {
        uuid id PK
        uuid tenant_id FK
        uuid enrollment_id FK
        uuid lesson_id FK
        timestamptz completed_at
    }

    QUIZZES {
        uuid id PK
        uuid tenant_id FK
        uuid course_id FK
        varchar title
        int passing_score
        int attempts_allowed
        varchar status
    }

    QUIZ_QUESTIONS {
        uuid id PK
        uuid tenant_id FK
        uuid quiz_id FK
        text prompt
        varchar question_type
        int points
    }

    QUESTION_OPTIONS {
        uuid id PK
        uuid tenant_id FK
        uuid question_id FK
        text option_text
        boolean is_correct
    }

    QUIZ_ATTEMPTS {
        uuid id PK
        uuid tenant_id FK
        uuid quiz_id FK
        uuid enrollment_id FK
        int attempt_number
        varchar status
        decimal score_percentage
        varchar result
    }

    ATTEMPT_ANSWERS {
        uuid id PK
        uuid tenant_id FK
        uuid attempt_id FK
        uuid question_id FK
        uuid selected_option_id FK
        boolean is_correct
        int points_awarded
    }

    AUDIT_EVENTS {
        uuid id PK
        uuid tenant_id FK
        uuid actor_user_id FK
        varchar action
        varchar entity_type
        uuid entity_id
        jsonb metadata
        timestamptz created_at
    }
```

---

## 2. Deferred Entities ERD (BUILD NEXT / Phase 1)

These entities represent future milestones and will extend the core prototype without breaking existing schemas:

```mermaid
erDiagram
    COURSES ||--o{ ASSIGNMENTS : contains
    ASSIGNMENTS ||--o{ ASSIGNMENT_SUBMISSIONS : receives
    ENROLLMENTS ||--o{ ASSIGNMENT_SUBMISSIONS : submits
    ENROLLMENTS ||--o| CERTIFICATES : awards
    MEMBER ||--o{ NOTIFICATIONS : receives

    ASSIGNMENTS {
        uuid id PK
        uuid tenant_id FK
        uuid course_id FK
        varchar title
        text instructions
        int max_points
        timestamptz due_date
    }

    ASSIGNMENT_SUBMISSIONS {
        uuid id PK
        uuid tenant_id FK
        uuid assignment_id FK
        uuid enrollment_id FK
        text submission_text
        text attachment_url
        varchar status
        int grade
        text feedback
        uuid graded_by_membership_id
    }

    CERTIFICATES {
        uuid id PK
        uuid tenant_id FK
        uuid enrollment_id FK
        varchar certificate_code UK
        timestamptz issued_at
        text pdf_url
    }

    NOTIFICATIONS {
        uuid id PK
        uuid tenant_id FK
        uuid recipient_membership_id FK
        varchar title
        text message
        boolean is_read
        timestamptz created_at
    }
```
