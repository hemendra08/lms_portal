# LearnSphere LMS — Relational Database Architecture & Design

> **Document Version:** 1.0  
> **Status:** Ratified Database Architecture Specification  
> **Author:** Senior PostgreSQL Database Architect  
> **Core Invariant:** Multi-tenancy is enforced at the database engine level via non-nullable `tenant_id` columns and composite foreign keys.

---

## 1. Global vs. Tenant-Scoped Classification

To maintain absolute multi-tenant data isolation, the database entities are bifurcated into two distinct operational scopes:

```mermaid
flowchart TD
    subgraph GlobalScope ["1. Platform & Global Scope (Shared Infrastructure)"]
        U["users (Global Account Identity)"]
        S["sessions (Better Auth Active Sessions)"]
        A["accounts (Auth Credentials & Passwords)"]
        V["verifications (Token Verifications)"]
        T["tenants / organizations (Tenant Metadata & Lifecycle)"]
    end

    subgraph TenantScope ["2. Tenant Scope (Partitioned by tenant_id)"]
        TM["tenant_memberships / members"]
        TI["tenant_invitations / invitations"]
        TS["tenant_settings (Branding, Policies)"]
        C["courses"]
        CM["course_modules (Sections)"]
        L["lessons"]
        CR["content_resources"]
        E["enrollments"]
        LP["lesson_progress"]
        Q["quizzes"]
        QQ["quiz_questions"]
        QO["question_options"]
        QA["quiz_attempts"]
        AA["attempt_answers"]
        ASG["assignments (Deferred P1)"]
        SUB["assignment_submissions (Deferred P1)"]
        CERT["certificates (Deferred P1)"]
        NOTIF["notifications (Deferred P1)"]
        AUD["audit_events"]
    end

    U --> TM
    T --> TM
    T --> C
    C --> CM
    CM --> L
    C --> E
    TM --> E
    E --> LP
    C --> Q
    Q --> QA
    E --> QA
```

### Classification Invariants:
1. **Global Entities:** Have no `tenant_id`. They manage system-wide authentication identities and tenant registrations.
2. **Tenant-Scoped Entities:** **Must** contain a non-nullable `tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE`.
3. **Audit Events:** Globally partitioned by `tenant_id`, where `tenant_id` is nullable **only** for platform-level events.

---

## 2. Compatibility with Better Auth Schema

Better Auth provides native PostgreSQL authentication with its Drizzle adapter and Organization plugin. LearnSphere maps domain concepts 1:1 to Better Auth's physical tables to avoid synchronization overhead:

| Domain Entity | Better Auth Physical Table | Description |
| :--- | :--- | :--- |
| **`User`** | `user` | Global user identity, email, hashed credentials reference, `platformRole`. |
| **`Session`** | `session` | User active session token, IP, user-agent, `activeOrganizationId`. |
| **`Account`** | `account` | Password hash, OAuth provider tokens, credential metadata. |
| **`Verification`**| `verification` | Ephemeral email/magic link verification tokens. |
| **`Tenant`** | `organization` | Organization identity (`id`, `name`, `slug`, `logo`, `metadata`, `status`). |
| **`Membership`** | `member` | Tenant membership (`organizationId`, `userId`, `role`, `status`). |
| **`Invitation`** | `invitation` | Pending invitations (`organizationId`, `email`, `role`, `status`). |

---

## 3. Comprehensive Entity & Table Catalog

### 3.1 Authentication & Global Identity (Better Auth Compatible)

#### Table: `user` (Global User Account)
- **Scope:** Global
- **Description:** Central identity record for all individuals across the platform.

```sql
CREATE TABLE "user" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    email_verified BOOLEAN NOT NULL DEFAULT FALSE,
    image TEXT,
    platform_role VARCHAR(32) NOT NULL DEFAULT 'USER', -- 'USER', 'PLATFORM_SUPER_ADMIN'
    status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',       -- 'ACTIVE', 'SUSPENDED'
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_user_email ON "user"(email);
CREATE INDEX idx_user_platform_role ON "user"(platform_role) WHERE platform_role != 'USER';
```

#### Table: `session` (Active User Sessions)
```sql
CREATE TABLE "session" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
    token VARCHAR(255) NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    ip_address VARCHAR(45),
    user_agent TEXT,
    active_organization_id UUID, -- Holds currently selected tenant UUID
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_session_token ON "session"(token);
CREATE INDEX idx_session_user_id ON "session"(user_id);
```

#### Table: `account` (Security Credentials)
```sql
CREATE TABLE "account" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
    account_id VARCHAR(255) NOT NULL,
    provider_id VARCHAR(64) NOT NULL,
    password TEXT,                                       -- Secure bcrypt/argon2 hash
    access_token TEXT,
    refresh_token TEXT,
    access_token_expires_at TIMESTAMPTZ,
    refresh_token_expires_at TIMESTAMPTZ,
    scope TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (provider_id, account_id)
);

CREATE INDEX idx_account_user_id ON "account"(user_id);
```

---

### 3.2 Tenancy & Organizational Governance

#### Table: `organization` / `tenants` (Tenants)
- **Scope:** Global Registration
- **Description:** Autonomous customer organization (e.g. University, Bootcamp, Enterprise).

```sql
CREATE TABLE organization (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(64) NOT NULL UNIQUE,
    logo TEXT,
    primary_color TEXT,
    description TEXT,
    organization_type TEXT NOT NULL DEFAULT 'ONLINE_ACADEMY',
    visibility TEXT NOT NULL DEFAULT 'PUBLIC', -- 'PUBLIC', 'UNLISTED', 'PRIVATE'
    default_language TEXT NOT NULL DEFAULT 'en',
    timezone TEXT NOT NULL DEFAULT 'UTC',
    date_format TEXT NOT NULL DEFAULT 'YYYY-MM-DD',
    membership_policy TEXT NOT NULL DEFAULT 'REQUEST_APPROVAL', -- 'INVITE_ONLY', 'REQUEST_APPROVAL', 'OPEN_JOIN'
    is_discoverable BOOLEAN NOT NULL DEFAULT TRUE,
    features JSONB NOT NULL DEFAULT '{"quizzes": true, "assignments": true, "resources": true, "selfEnrollment": true, "progressTracking": true}'::JSONB,
    status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE', -- 'DRAFT', 'ACTIVE', 'SUSPENDED', 'ARCHIVED'
    metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_organization_slug ON organization(slug);
CREATE INDEX idx_organization_status ON organization(status);
CREATE INDEX idx_organizations_visibility ON organization(visibility);
CREATE INDEX idx_organizations_type ON organization(organization_type);
```

#### Table: `member` / `tenant_memberships` (Memberships)
- **Scope:** Tenant-Scoped (`organization_id`)
- **Description:** Connects global users to specific organizations with an authoritative role.

```sql
CREATE TABLE member (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
    role VARCHAR(32) NOT NULL DEFAULT 'STUDENT', -- 'OWNER', 'ADMIN', 'INSTRUCTOR', 'STUDENT', 'MENTOR_MANAGER'
    status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE', -- 'ACTIVE', 'SUSPENDED'
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (organization_id, id),
    UNIQUE (organization_id, user_id)
);

CREATE INDEX idx_member_user ON member(user_id);
CREATE INDEX idx_member_org_role ON member(organization_id, role);
```

#### Table: `invitation` (Tenant Member Invitations)
```sql
CREATE TABLE invitation (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
    email VARCHAR(255) NOT NULL,
    role VARCHAR(32) NOT NULL DEFAULT 'STUDENT',
    status VARCHAR(32) NOT NULL DEFAULT 'PENDING', -- 'PENDING', 'ACCEPTED', 'EXPIRED', 'CANCELED'
    token_hash VARCHAR(64) NOT NULL UNIQUE,         -- SHA-256 of raw secret token
    inviter_id UUID NOT NULL REFERENCES "user"(id),
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (organization_id, id)
);

CREATE INDEX idx_invitation_token ON invitation(token_hash);
CREATE INDEX idx_invitation_org_email ON invitation(organization_id, email);
```

#### Table: `tenant_settings` (Organization Preferences & Branding)
```sql
CREATE TABLE tenant_settings (
    tenant_id UUID PRIMARY KEY REFERENCES organization(id) ON DELETE CASCADE,
    primary_color VARCHAR(16) NOT NULL DEFAULT '#0f172a',
    accent_color VARCHAR(16) NOT NULL DEFAULT '#3b82f6',
    custom_domain VARCHAR(255) UNIQUE,
    allow_self_enrollment BOOLEAN NOT NULL DEFAULT TRUE,
    require_quiz_pass_for_completion BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

---

### 3.3 Course Catalog & Content Hierarchy

```mermaid
erDiagram
    COURSES ||--o{ COURSE_MODULES : contains
    COURSE_MODULES ||--o{ LESSONS : contains
    LESSONS ||--o{ CONTENT_RESOURCES : attaches

    COURSES {
        uuid id PK
        uuid tenant_id FK
        varchar title
        varchar slug
        varchar status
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
        text body
    }
```

#### Table: `courses` (Course Aggregates)
```sql
CREATE TABLE courses (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    slug VARCHAR(128) NOT NULL,
    description TEXT,
    thumbnail_url TEXT,
    status VARCHAR(32) NOT NULL DEFAULT 'DRAFT', -- 'DRAFT', 'PUBLISHED', 'ARCHIVED'
    instructor_membership_id UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (tenant_id, id),
    UNIQUE (tenant_id, slug)
);

CREATE INDEX idx_courses_tenant_status ON courses(tenant_id, status);
CREATE INDEX idx_courses_instructor ON courses(tenant_id, instructor_membership_id);
```

#### Table: `course_modules` (Sections / Units)
```sql
CREATE TABLE course_modules (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    course_id UUID NOT NULL,
    title VARCHAR(255) NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (tenant_id, id),
    -- Engine-level Isolation: Module must match Course tenant
    CONSTRAINT fk_module_course
        FOREIGN KEY (tenant_id, course_id)
        REFERENCES courses(tenant_id, id)
        ON DELETE CASCADE
);

CREATE INDEX idx_modules_course_sort ON course_modules(tenant_id, course_id, sort_order ASC);
```

#### Table: `lessons` (Individual Learning Units)
```sql
CREATE TABLE lessons (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    module_id UUID NOT NULL,
    title VARCHAR(255) NOT NULL,
    content_type VARCHAR(32) NOT NULL DEFAULT 'MARKDOWN', -- 'MARKDOWN', 'VIDEO_EMBED', 'RICH_TEXT'
    body TEXT NOT NULL DEFAULT '',
    video_url TEXT,
    sort_order INT NOT NULL DEFAULT 0,
    status VARCHAR(32) NOT NULL DEFAULT 'DRAFT',          -- 'DRAFT', 'PUBLISHED'
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (tenant_id, id),
    -- Engine-level Isolation: Lesson must match Module tenant
    CONSTRAINT fk_lesson_module
        FOREIGN KEY (tenant_id, module_id)
        REFERENCES course_modules(tenant_id, id)
        ON DELETE CASCADE
);

CREATE INDEX idx_lessons_module_sort ON lessons(tenant_id, module_id, sort_order ASC);
```

#### Table: `content_resources` (Downloadable Attachments & Links)
```sql
CREATE TABLE content_resources (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    lesson_id UUID NOT NULL,
    title VARCHAR(255) NOT NULL,
    resource_type VARCHAR(32) NOT NULL, -- 'URL_LINK', 'FILE_ATTACHMENT'
    url TEXT NOT NULL,
    file_size_bytes BIGINT,
    mime_type VARCHAR(128),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (tenant_id, id),
    CONSTRAINT fk_resource_lesson
        FOREIGN KEY (tenant_id, lesson_id)
        REFERENCES lessons(tenant_id, id)
        ON DELETE CASCADE
);
```

---

### 3.4 Enrollment & Learning Progress

#### Table: `enrollments` (Student Registrations)
```sql
CREATE TABLE enrollments (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    course_id UUID NOT NULL,
    learner_membership_id UUID NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE', -- 'ACTIVE', 'COMPLETED', 'WITHDRAWN'
    enrolled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ,
    PRIMARY KEY (tenant_id, id),
    UNIQUE (tenant_id, course_id, learner_membership_id),
    CONSTRAINT fk_enrollment_course
        FOREIGN KEY (tenant_id, course_id)
        REFERENCES courses(tenant_id, id)
        ON DELETE CASCADE,
    CONSTRAINT fk_enrollment_member
        FOREIGN KEY (tenant_id, learner_membership_id)
        REFERENCES member(organization_id, id)
        ON DELETE CASCADE
);

CREATE INDEX idx_enrollment_learner ON enrollments(tenant_id, learner_membership_id);
```

#### Table: `lesson_progress` (Idempotent Lesson Completion)
```sql
CREATE TABLE lesson_progress (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    enrollment_id UUID NOT NULL,
    lesson_id UUID NOT NULL,
    completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (tenant_id, id),
    UNIQUE (tenant_id, enrollment_id, lesson_id),
    CONSTRAINT fk_progress_enrollment
        FOREIGN KEY (tenant_id, enrollment_id)
        REFERENCES enrollments(tenant_id, id)
        ON DELETE CASCADE,
    CONSTRAINT fk_progress_lesson
        FOREIGN KEY (tenant_id, lesson_id)
        REFERENCES lessons(tenant_id, id)
        ON DELETE CASCADE
);

CREATE INDEX idx_progress_enrollment ON lesson_progress(tenant_id, enrollment_id);
```

---

### 3.5 Assessment & Quiz Engine

#### Table: `quizzes` (Assessment Metadata)
```sql
CREATE TABLE quizzes (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    course_id UUID NOT NULL,
    module_id UUID,                                        -- Optional milestone attachment
    title VARCHAR(255) NOT NULL,
    description TEXT,
    passing_score INT NOT NULL DEFAULT 70,                 -- Percentage (0-100)
    attempts_allowed INT NOT NULL DEFAULT 3,               -- 0 indicates unlimited
    show_feedback_after_submission BOOLEAN NOT NULL DEFAULT TRUE,
    status VARCHAR(32) NOT NULL DEFAULT 'DRAFT',           -- 'DRAFT', 'PUBLISHED'
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (tenant_id, id),
    CONSTRAINT fk_quiz_course
        FOREIGN KEY (tenant_id, course_id)
        REFERENCES courses(tenant_id, id)
        ON DELETE CASCADE
);

CREATE INDEX idx_quizzes_course ON quizzes(tenant_id, course_id);
```

#### Table: `quiz_questions` (Assessment Questions)
```sql
CREATE TABLE quiz_questions (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    quiz_id UUID NOT NULL,
    prompt TEXT NOT NULL,
    question_type VARCHAR(32) NOT NULL DEFAULT 'MCQ_SINGLE', -- 'MCQ_SINGLE', 'MCQ_MULTI'
    points INT NOT NULL DEFAULT 1,
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (tenant_id, id),
    CONSTRAINT fk_question_quiz
        FOREIGN KEY (tenant_id, quiz_id)
        REFERENCES quizzes(tenant_id, id)
        ON DELETE CASCADE
);

CREATE INDEX idx_questions_quiz_sort ON quiz_questions(tenant_id, quiz_id, sort_order ASC);
```

#### Table: `question_options` (MCQ Answer Options)
```sql
CREATE TABLE question_options (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    question_id UUID NOT NULL,
    option_text TEXT NOT NULL,
    is_correct BOOLEAN NOT NULL DEFAULT FALSE,             -- CRITICAL: Excluded from learner DTOs
    sort_order INT NOT NULL DEFAULT 0,
    PRIMARY KEY (tenant_id, id),
    CONSTRAINT fk_option_question
        FOREIGN KEY (tenant_id, question_id)
        REFERENCES quiz_questions(tenant_id, id)
        ON DELETE CASCADE
);
```

#### Table: `quiz_attempts` (Learner Submissions)
```sql
CREATE TABLE quiz_attempts (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    quiz_id UUID NOT NULL,
    enrollment_id UUID NOT NULL,
    attempt_number INT NOT NULL DEFAULT 1,
    status VARCHAR(32) NOT NULL DEFAULT 'STARTED',        -- 'STARTED', 'SUBMITTED', 'GRADED', 'ABANDONED'
    score_awarded INT,                                     -- Total points achieved
    score_percentage DECIMAL(5,2),                         -- Computed score (0.00 to 100.00)
    result VARCHAR(32),                                    -- 'PASSED', 'FAILED'
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    submitted_at TIMESTAMPTZ,
    PRIMARY KEY (tenant_id, id),
    UNIQUE (tenant_id, quiz_id, enrollment_id, attempt_number),
    CONSTRAINT fk_attempt_quiz
        FOREIGN KEY (tenant_id, quiz_id)
        REFERENCES quizzes(tenant_id, id)
        ON DELETE CASCADE,
    CONSTRAINT fk_attempt_enrollment
        FOREIGN KEY (tenant_id, enrollment_id)
        REFERENCES enrollments(tenant_id, id)
        ON DELETE CASCADE
);

CREATE INDEX idx_attempts_enrollment ON quiz_attempts(tenant_id, enrollment_id);
```

#### Table: `attempt_answers` (Recorded Learner Selections)
```sql
CREATE TABLE attempt_answers (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    attempt_id UUID NOT NULL,
    question_id UUID NOT NULL,
    selected_option_id UUID NOT NULL,
    is_correct BOOLEAN NOT NULL,                           -- Evaluated server-side on submission
    points_awarded INT NOT NULL DEFAULT 0,
    PRIMARY KEY (tenant_id, id),
    UNIQUE (tenant_id, attempt_id, question_id, selected_option_id),
    CONSTRAINT fk_answer_attempt
        FOREIGN KEY (tenant_id, attempt_id)
        REFERENCES quiz_attempts(tenant_id, id)
        ON DELETE CASCADE,
    CONSTRAINT fk_answer_question
        FOREIGN KEY (tenant_id, question_id)
        REFERENCES quiz_questions(tenant_id, id)
        ON DELETE CASCADE,
    CONSTRAINT fk_answer_option
        FOREIGN KEY (tenant_id, selected_option_id)
        REFERENCES question_options(tenant_id, id)
        ON DELETE CASCADE
);
```

---

### 3.6 Post-MVP / Deferred Entities (BUILD NEXT)

These tables are structurally designed now to guarantee clean forward-compatibility, but will **not** be included in the initial Milestone M0 migrations:

#### Table: `assignments` (Manual Evaluation Assignments - P1)
```sql
CREATE TABLE assignments (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    course_id UUID NOT NULL,
    title VARCHAR(255) NOT NULL,
    instructions TEXT NOT NULL,
    max_points INT NOT NULL DEFAULT 100,
    due_date TIMESTAMPTZ,
    PRIMARY KEY (tenant_id, id),
    CONSTRAINT fk_assignment_course
        FOREIGN KEY (tenant_id, course_id)
        REFERENCES courses(tenant_id, id)
        ON DELETE CASCADE
);
```

#### Table: `assignment_submissions` (Student Uploads - P1)
```sql
CREATE TABLE assignment_submissions (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    assignment_id UUID NOT NULL,
    enrollment_id UUID NOT NULL,
    submission_text TEXT,
    attachment_url TEXT,
    status VARCHAR(32) NOT NULL DEFAULT 'SUBMITTED', -- 'SUBMITTED', 'GRADED', 'RESUBMITTED'
    grade INT,
    feedback TEXT,
    graded_by_membership_id UUID,
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (tenant_id, id),
    CONSTRAINT fk_submission_assignment
        FOREIGN KEY (tenant_id, assignment_id)
        REFERENCES assignments(tenant_id, id)
        ON DELETE CASCADE
);
```

#### Table: `certificates` (Digital Credentials - P1)
```sql
CREATE TABLE certificates (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    enrollment_id UUID NOT NULL UNIQUE,
    certificate_code VARCHAR(64) NOT NULL UNIQUE,  -- Public verification hash/code
    issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    pdf_url TEXT,
    PRIMARY KEY (tenant_id, id),
    CONSTRAINT fk_cert_enrollment
        FOREIGN KEY (tenant_id, enrollment_id)
        REFERENCES enrollments(tenant_id, id)
        ON DELETE CASCADE
);

CREATE INDEX idx_certificates_code ON certificates(certificate_code);
```

#### Table: `notifications` (In-App Notification Feed - Implemented M17)
```sql
CREATE TABLE notifications (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    tenant_id TEXT REFERENCES organizations(id) ON DELETE CASCADE,
    type TEXT NOT NULL,                     -- 'ACADEMIC', 'ANNOUNCEMENT', 'MEMBERSHIP', 'SYSTEM'
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    link_url TEXT,
    resource_type TEXT,                     -- 'COURSE', 'QUIZ', 'ASSIGNMENT', 'ANNOUNCEMENT', 'MEMBERSHIP'
    resource_id TEXT,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    read_at TIMESTAMP WITH TIME ZONE,
    email_sent BOOLEAN NOT NULL DEFAULT FALSE,
    email_sent_at TIMESTAMP WITH TIME ZONE,
    expires_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_notifications_user_tenant_unread ON notifications(user_id, tenant_id, is_read);
```

#### Table: `announcements` (Tenant & Course Broadcast Announcements - Implemented M17)
```sql
CREATE TABLE announcements (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    course_id TEXT,
    author_membership_id TEXT NOT NULL REFERENCES tenant_memberships(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    target_audience TEXT NOT NULL DEFAULT 'ALL_MEMBERS', -- 'ALL_MEMBERS', 'STUDENTS_ONLY', 'INSTRUCTORS_ONLY', 'ENROLLED_STUDENTS'
    status TEXT NOT NULL DEFAULT 'PUBLISHED',           -- 'DRAFT', 'PUBLISHED', 'SCHEDULED', 'ARCHIVED'
    published_at TIMESTAMP WITH TIME ZONE,
    scheduled_for TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    FOREIGN KEY (tenant_id, course_id) REFERENCES courses(tenant_id, id) ON DELETE CASCADE
);

CREATE INDEX idx_announcements_tenant_status ON announcements(tenant_id, status);
CREATE INDEX idx_announcements_course_status ON announcements(tenant_id, course_id, status);
```

#### Table: `user_notification_preferences` (User Notification Preferences - Implemented M17)
```sql
CREATE TABLE user_notification_preferences (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    email_alerts BOOLEAN NOT NULL DEFAULT TRUE,
    announcements BOOLEAN NOT NULL DEFAULT TRUE,
    assignment_updates BOOLEAN NOT NULL DEFAULT TRUE,
    quiz_results BOOLEAN NOT NULL DEFAULT TRUE,
    course_enrollments BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX idx_user_notification_pref ON user_notification_preferences(user_id);
```

---

### 3.7 System Operations & Audit Logging

#### Table: `audit_events` (Append-Only Audit Trail)
```sql
CREATE TABLE audit_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID REFERENCES organization(id) ON DELETE SET NULL, -- Nullable only for platform events
    actor_user_id UUID NOT NULL REFERENCES "user"(id),
    action VARCHAR(64) NOT NULL,                                   -- 'COURSE_PUBLISHED', 'MEMBER_ROLE_CHANGED'
    entity_type VARCHAR(64) NOT NULL,                              -- 'COURSE', 'MEMBER', 'QUIZ'
    entity_id UUID NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_tenant_time ON audit_events(tenant_id, created_at DESC);
```

---

## 4. Deletion, Archival, & Historical Retention Strategy

| Entity | Action | Retention & Deletion Policy |
| :--- | :--- | :--- |
| **`organization`** | Archival | Transitions to `status = 'ARCHIVED'`. Physical deletion is disabled to prevent cascading loss of historical compliance logs. |
| **`member`** | Revocation | Set `status = 'SUSPENDED'`. Row remains intact so past enrollments, grades, and audit footprints retain valid foreign keys. |
| **`courses`** | Deprecation | Set `status = 'ARCHIVED'`. Un-enrollment is not triggered; existing students retain historical completion status. |
| **`enrollments`** | Cancellation | Set `status = 'WITHDRAWN'`. Completed attempts and lesson progress are preserved for educational auditing. |
| **`quiz_attempts`** | Immutable | Never physically deleted once `status = 'SUBMITTED'`. Attempts represent permanent evaluation records. |

---

## 5. Drizzle ORM Migration Strategy

1. **Declarative TypeScript Schema:** All tables are modeled in `apps/api/src/db/schema.ts` using Drizzle's `pgTable` constructs.
2. **Deterministic SQL Migration Generation:** Run `pnpm db:generate`. Drizzle Kit outputs timestamped `.sql` files to `apps/api/drizzle/migrations/`.
3. **Migration Execution:** Run `pnpm db:migrate`. Drizzle executes pending migrations within a PostgreSQL transaction, recording execution in `__drizzle_migrations`.
4. **Zero Manual DB Mutation:** Direct edits to database schemas via GUI tools (pgAdmin, DBeaver) are strictly forbidden.
