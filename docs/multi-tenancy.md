# LearnSphere LMS — Multi-Tenancy Architecture Specification

> **Document Version:** 1.0  
> **Status:** Ratified Architectural Specification  
> **Author:** Senior SaaS Multi-Tenancy Architect & Application Security Engineer  
> **Core Invariant:** Multi-tenancy is a **Day-1 architectural invariant**. Absolute isolation across organizations is mandatory at the data-access, business logic, and API perimeter layers.

---

## 1. Architectural Model & Multi-Tenancy Philosophy

LearnSphere serves independent organizations—universities, colleges, corporate academies, and tutoring institutes—from a single unified application and shared database infrastructure.

### 1.1 Organizational Model
- **Tenant = Organization:** An autonomous administrative realm with dedicated branding, custom course catalog, instructors, learners, assessments, grading policies, and audit logs.
- **Global User Identity:** A user possesses a single global identity (`users` table) authenticated across the platform, but holds independent, strictly scoped **memberships** (`tenant_memberships` table) with distinct roles in different organizations.
- **Zero Cross-Tenant Leakage:** A tenant admin, instructor, or learner in Organization A must have zero visibility into Organization B's data. Even the existence of an entity in Organization B must not be confirmed or denied through error codes.

---

## 2. Multi-Tenant Persistence Architecture (PostgreSQL)

### 2.1 Database Architecture Pattern: Shared Database, Shared Schema
LearnSphere implements a **Shared Database with Discriminator Column (`tenant_id`)** combined with **Engine-Level Composite Keys**:

```mermaid
erDiagram
    TENANTS ||--o{ TENANT_MEMBERSHIPS : has
    USERS ||--o{ TENANT_MEMBERSHIPS : holds
    TENANTS ||--o{ COURSES : owns
    COURSES ||--o{ COURSE_MODULES : contains
    COURSE_MODULES ||--o{ LESSONS : contains
    COURSES ||--o{ ENROLLMENTS : registers
    TENANT_MEMBERSHIPS ||--o{ ENROLLMENTS : registers
    ENROLLMENTS ||--o{ LESSON_PROGRESS : tracks
    LESSONS ||--o{ LESSON_PROGRESS : logs
    COURSES ||--o{ QUIZZES : contains
    QUIZZES ||--o{ QUIZ_ATTEMPTS : receives
    ENROLLMENTS ||--o{ QUIZ_ATTEMPTS : submits

    TENANTS {
        uuid id PK
        varchar slug UK
        varchar name
        varchar status
    }
    TENANT_MEMBERSHIPS {
        uuid id PK
        uuid tenant_id FK
        uuid user_id FK
        varchar role
        varchar status
    }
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
    }
    LESSONS {
        uuid id PK
        uuid tenant_id FK
        uuid module_id FK
        varchar title
    }
```

### 2.2 Composite Foreign Keys: Enforcing Isolation at the Storage Engine
Relying exclusively on application-level `WHERE tenant_id = ?` clauses is an anti-pattern that permits developer mistakes (e.g., creating a module with Tenant A's `tenant_id` pointing to Tenant B's `course_id`).

LearnSphere enforces **Composite Foreign Keys** in PostgreSQL:
```sql
-- 1. Base Tenant Table
CREATE TABLE tenants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug VARCHAR(64) UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE', -- 'DRAFT', 'ACTIVE', 'SUSPENDED', 'ARCHIVED'
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Tenant-Scoped Courses
CREATE TABLE courses (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    slug VARCHAR(128) NOT NULL,
    instructor_membership_id UUID NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'DRAFT',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (tenant_id, id),
    UNIQUE (tenant_id, slug)
);

-- 3. Tenant-Scoped Course Modules
CREATE TABLE course_modules (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    course_id UUID NOT NULL,
    title VARCHAR(255) NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (tenant_id, id),
    -- Storage Engine Invariant: Module's tenant_id must match Course's tenant_id
    CONSTRAINT fk_module_course 
        FOREIGN KEY (tenant_id, course_id) 
        REFERENCES courses(tenant_id, id) 
        ON DELETE CASCADE
);

-- 4. Tenant-Scoped Lessons
CREATE TABLE lessons (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    module_id UUID NOT NULL,
    title VARCHAR(255) NOT NULL,
    content_type VARCHAR(32) NOT NULL DEFAULT 'TEXT',
    body TEXT NOT NULL DEFAULT '',
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (tenant_id, id),
    -- Storage Engine Invariant: Lesson's tenant_id must match Module's tenant_id
    CONSTRAINT fk_lesson_module 
        FOREIGN KEY (tenant_id, module_id) 
        REFERENCES course_modules(tenant_id, id) 
        ON DELETE CASCADE
);
```

**Guaranteed Isolation Behavior:** If an attacker or buggy endpoint attempts to associate a lesson under Tenant A with a module under Tenant B, PostgreSQL aborts the transaction with foreign key violation code `23503`.

---

## 3. Evaluation of PostgreSQL Row-Level Security (RLS)

PostgreSQL Row-Level Security allows database-level filtering based on session variables.

### 3.1 How RLS Operates
```sql
ALTER TABLE courses ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation_policy ON courses
    AS RESTRICTIVE
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::UUID);
```

### 3.2 Evaluation in a Node.js Connection-Pooled Environment
In Node.js applications using connection pools (`pg` or `postgres.js`), database connections are reused across different HTTP requests:

| Dimension | Evaluation & Risk Analysis |
| :--- | :--- |
| **Leakage Hazard** | **High if misconfigured.** If request 1 sets `SET app.current_tenant_id = 'tenant-A'` and finishes without resetting it, request 2 checking out that same pooled connection might run queries in Tenant A context. |
| **Transaction Safety** | **Strict requirement.** To prevent leakage, `SET LOCAL app.current_tenant_id = '...'` must be executed strictly inside an explicit `BEGIN ... COMMIT` transaction. `SET LOCAL` automatically clears on transaction end. |
| **Pooler Incompatibility** | Connection poolers like PgBouncer in *Transaction Pooling* mode support `SET LOCAL`, but break if session-level `SET` is used. |
| **Performance Overhead** | Executing `SET LOCAL` at the beginning of every query or transaction adds one extra round-trip latency per checkout. |
| **Superuser Bypass** | Database connections running as PostgreSQL `SUPERUSER` bypass RLS by default unless `FORCE ROW LEVEL SECURITY` is set. |

### 3.3 Ratified Architecture Decision on RLS:
1. **Milestones M0–M4 (Phase NOW):** Do **NOT** rely on RLS as the primary boundary. Enforce tenant isolation deterministically through:
   - Application-layer tenant context injection in Fastify (`req.tenant`).
   - Repository-level query scoping: `WHERE tenant_id = req.tenant.id`.
   - Engine-level composite foreign keys: `(tenant_id, parent_id)`.
2. **Phase LATER (Production SaaS):** RLS will be introduced as an **optional second line of defense (Defense-in-Depth)** wrapped in an explicit transaction middleware using `SET LOCAL app.current_tenant_id`.

---

## 4. Tenant Context Resolution Pipeline

Tenant context must **never** be accepted from client-controlled headers (e.g. `X-Tenant-ID`), cookies, or request bodies.

### 4.1 Resolution Strategy
All tenant-scoped API routes adhere to the uniform path convention:  
`/api/v1/tenants/:tenantSlug/...`

The Next.js frontend matches this with `/t/:tenantSlug/...`.

```mermaid
sequenceDiagram
    autonumber
    participant Client as Client Browser
    participant Fastify as Fastify HTTP Engine
    participant AuthHook as onRequest (Auth Hook)
    participant TenantHook as preHandler (Tenant Hook)
    participant DB as PostgreSQL
    participant Controller as Domain Controller

    Client->>Fastify: GET /api/v1/tenants/northstar/courses
    Note over Fastify,AuthHook: Step 1: Authenticate Session
    Fastify->>AuthHook: Execute auth.api.getSession()
    AuthHook->>DB: Validate session token from Cookie
    alt Session Invalid / Missing
        AuthHook-->>Client: 401 Unauthorized
    else Session Valid
        AuthHook->>Fastify: Decorate req.user = session.user
    end

    Note over Fastify,TenantHook: Step 2: Resolve & Validate Tenant
    Fastify->>TenantHook: Extract :tenantSlug ('northstar')
    TenantHook->>DB: Query tenant WHERE slug = 'northstar'
    alt Tenant Not Found or status != 'ACTIVE'
        TenantHook-->>Client: 404 Not Found (Prevent Probing)
    else Tenant Active
        TenantHook->>Fastify: Attach req.tenant
    end

    Note over Fastify,TenantHook: Step 3: Verify User Membership
    TenantHook->>DB: Query tenant_memberships WHERE tenant_id = req.tenant.id AND user_id = req.user.id
    alt Membership Missing or status != 'ACTIVE'
        TenantHook-->>Client: 404 Not Found (Do NOT return 403)
    else Membership Active
        TenantHook->>Fastify: Decorate req.membership (role, permissions)
    end

    Note over Fastify,Controller: Step 4: Execute Business Logic
    Fastify->>Controller: Route to controller with verified context
    Controller->>DB: SELECT * FROM courses WHERE tenant_id = req.tenant.id
    DB-->>Controller: Return Tenant Records Only
    Controller-->>Client: 200 OK (Scoped DTO)
```

---

## 5. Defense-in-Depth: The 10 Invariants of LearnSphere Isolation

1. **Server-Side Derivation Only:** `tenant_id` is always derived from the verified database record of `:tenantSlug`, never from request payloads.
2. **Unified 404 Denial Policy:** Any request attempting to access a resource belonging to another tenant returns `404 Not Found`, completely preventing IDOR resource enumeration.
3. **Composite Storage Invariants:** All nested tables use composite primary keys `(tenant_id, id)` and composite foreign keys.
4. **Context-Enforced Writes:** `INSERT` statements automatically inject `tenant_id = req.tenant.id` from the verified request context.
5. **No Cross-Tenant Relationships:** Users cannot enroll in a course belonging to Tenant A using a membership from Tenant B.
6. **Scoped Unique Constraints:** Slugs and identifiers are unique per tenant (`UNIQUE(tenant_id, slug)`), allowing different tenants to have courses with identical friendly names.
7. **Complete Cache Purging on Tenant Switch:** The frontend TanStack Query cache is purged upon tenant context changes to eliminate UI state bleed.
8. **Suspension Immediate Revocation:** When a tenant's status transitions to `SUSPENDED`, all existing sessions for that tenant are denied on the subsequent request.
9. **Platform vs. Tenant Separation:** Platform Admin APIs (`/api/v1/platform/...`) are entirely separate routes protected by dedicated platform role guards. Platform admins do not implicitly bypass tenant boundaries.
10. **Immutable Audit Trails:** Sensitive tenant actions record immutable audit events tagged with both `tenant_id` and `actor_user_id`.

---

## 6. Audit Logging Architecture

Every security-sensitive mutation records an immutable audit log entry in the `audit_events` table:

```sql
CREATE TABLE audit_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID REFERENCES tenants(id) ON DELETE SET NULL, -- Nullable only for Platform events
    actor_user_id UUID NOT NULL REFERENCES users(id),
    action VARCHAR(64) NOT NULL,                              -- 'COURSE_PUBLISHED', 'MEMBER_ROLE_UPDATED', etc.
    entity_type VARCHAR(64) NOT NULL,                         -- 'COURSE', 'TENANT_MEMBERSHIP', 'QUIZ'
    entity_id UUID NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::JSONB,              -- Contextual data (IP, User-Agent, diffs)
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_tenant_created ON audit_events(tenant_id, created_at DESC);
```

---

## 7. Security Assumptions & Unresolved Questions

### 7.1 Security Assumptions
- The database connection pool user operates with least privileges necessary (no unrestricted DDL in runtime).
- Session cookies are protected with `HttpOnly; SameSite=Lax; Secure` flags.
- Reverse proxy headers (`X-Forwarded-For`, `X-Forwarded-Proto`) are trusted only when originating from verified loopback/gateway IPs.

### 7.2 Open Questions & Proposed Defaults
1. **Platform Admin Impersonation:** Should platform admins have "Login as Tenant Admin" capability?  
   *Default:* **No for prototype.** Support access will be modeled in Phase LATER with explicit time-bound, tenant-approved audit tokens.
2. **Tenant Data Export & Deletion:** What occurs when a tenant is deleted?  
   *Default:* Soft-delete (`status = 'ARCHIVED'`). Hard cascades are prohibited to protect compliance and financial audit records.
