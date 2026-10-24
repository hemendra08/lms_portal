# LearnSphere LMS — System Architecture Specification

> **Status:** Ratified  
> **Version:** 1.0  
> **Role:** Master System Architecture Reference  

---

## 1. Architectural Philosophy & Principles

LearnSphere is designed as a **TypeScript-first Decoupled Modular Monolith** optimized for local developer productivity, high maintainability, and enterprise-grade multi-tenancy.

### Core Architectural Invariants:
1. **Multi-Tenancy is Day-1 Non-Negotiable:** Every tenant-owned database record carries an immutable `tenant_id`. Every API query and mutation filters strictly by tenant context.
2. **Database Engine Enforcement:** Isolation does not rely solely on application code; PostgreSQL composite foreign keys physically prevent cross-tenant parent-child links.
3. **No Cross-Tenant Enumeration:** If an authenticated user in Tenant A attempts to access an entity belonging to Tenant B by ID, the API returns `404 Not Found` (never `403 Forbidden` or `200 OK`).
4. **Decoupled Frontend and Backend:** Next.js 15 App Router handles presentation and interactive client state; Fastify 5 provides high-throughput, schema-validated REST APIs.
5. **Single-Origin Local Development:** Next.js rewrites `/api/*` to Fastify locally, ensuring reliable, secure `HttpOnly; SameSite=Lax` session cookies without CORS friction.

---

## 2. System Architecture Diagram

```mermaid
flowchart TD
    subgraph Browser ["Client Web Browser (http://localhost:3000)"]
        CLIENT["Next.js App Shell\nTanStack Query + Better Auth Client"]
    end

    subgraph WebServer ["Web Layer: Next.js 15 (Port 3000)"]
        UI_ROUTES["App Router: /t/[tenantSlug]/..."]
        DEV_PROXY["Next.js API Rewrites Proxy\n/api/* -> http://localhost:4000/api/*"]
    end

    subgraph ApiServer ["API Layer: Fastify 5 (Port 4000)"]
        HOOK_AUTH["1. onRequest: Better Auth Session Hook"]
        HOOK_TENANT["2. preHandler: Tenant Resolution & Membership Hook"]
        
        subgraph Modules ["Domain Modules"]
            MOD_PLATFORM["Platform Admin Module"]
            MOD_TENANT["Tenancy & Memberships Module"]
            MOD_CATALOG["Course & Lesson Catalog Module"]
            MOD_ENROLL["Enrollment & Progress Module"]
            MOD_ASSESS["Quiz & Assessment Module"]
            MOD_AUDIT["Audit Logging Module"]
        end
        
        OPENAPI["OpenAPI 3.1 & Scalar Docs (/docs)"]
    end

    subgraph Database ["Persistence Layer: PostgreSQL 16 (Port 5432)"]
        SCHEMA_AUTH["better_auth tables\n(user, session, organization, member)"]
        SCHEMA_LMS["learnsphere business tables\n(courses, modules, lessons, enrollments, quizzes)"]
    end

    CLIENT -->|"User Interaction"| UI_ROUTES
    CLIENT -->|"API Queries & Mutations"| DEV_PROXY
    DEV_PROXY -->|"Forwarded Request"| HOOK_AUTH
    HOOK_AUTH --> HOOK_TENANT
    HOOK_TENANT --> Modules
    Modules --> SCHEMA_AUTH
    Modules --> SCHEMA_LMS
```

---

## 3. Domain Modules & Internal Boundaries

The backend is structured into distinct, decoupled domain modules located under `apps/api/src/modules/`. Modules communicate via explicit service interfaces rather than raw database cross-queries.

```text
apps/api/src/modules/
├── platform/       # Global tenant provisioning, platform health, tenant status
├── tenancy/        # Tenant slug resolution, membership lifecycle, member roles
├── catalog/        # Courses, modules, lessons, drafting, and publishing
├── enrollment/     # Course registration, eligibility, and lesson progress tracking
├── assessment/     # MCQ quizzes, questions, options, attempt scoring, answer keys
└── audit/          # Structured immutable audit logging of critical mutations
```

### Module Responsibilities:
- **`platform`:** Governs the global lifecycle of organizations (`tenants`). Only accessible by users with the platform super-admin role.
- **`tenancy`:** Resolves incoming tenant slugs, manages tenant-specific member invitations, and validates active memberships.
- **`catalog`:** Manages learning content hierarchy: `Course → CourseModule → Lesson`. Controls publishing state transitions (`DRAFT` → `PUBLISHED` → `ARCHIVED`).
- **`enrollment`:** Manages student access to published courses and tracks individual lesson completion records idempotently. Computes overall course progress percentages.
- **`assessment`:** Powers MCQ quizzes. Strips answer keys (`is_correct`) from learner DTOs during active attempts; evaluates submissions in transactional operations.
- **`audit`:** Records append-only event entries for all sensitive mutations (tenant status changes, role assignments, publishing, grading).

---

## 4. Multi-Tenant Data Isolation Architecture

### 4.1 Persistence Isolation Model
LearnSphere uses a **Shared Database with Discriminator Column (`tenant_id`)** strategy, reinforced by **PostgreSQL Composite Foreign Keys**:

```sql
-- 1. Tenants Table (Global Scope)
CREATE TABLE tenants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug VARCHAR(64) UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Tenant-Scoped Courses Table
CREATE TABLE courses (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    slug VARCHAR(128) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'DRAFT',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (tenant_id, id),
    UNIQUE (tenant_id, slug)
);

-- 3. Tenant-Scoped Course Modules (Enforcing Engine-Level Isolation)
CREATE TABLE course_modules (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    course_id UUID NOT NULL,
    title VARCHAR(255) NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    PRIMARY KEY (tenant_id, id),
    -- Engine-level guarantee: Module's tenant_id MUST match Course's tenant_id
    CONSTRAINT fk_module_course 
        FOREIGN KEY (tenant_id, course_id) 
        REFERENCES courses(tenant_id, id) 
        ON DELETE CASCADE
);
```

### 4.2 Why Composite Foreign Keys Matter
Standard foreign keys only check that `course_id` exists. If a developer mistakenly inserts a module with Tenant A's `tenant_id` pointing to Tenant B's `course_id`, standard foreign keys accept the row, creating silent cross-tenant data corruption. Composite foreign keys enforce that `(tenant_id, course_id)` must match as a pair, making cross-tenant data linkage physically impossible at the database level.

---

## 5. Request Lifecycle & Tenant Context Resolution

All tenant-scoped requests adhere to an enforced Fastify lifecycle sequence:

```mermaid
sequenceDiagram
    autonumber
    participant Browser
    participant Fastify as Fastify Engine
    participant AuthHook as 1. onRequest (Auth)
    participant TenantHook as 2. preHandler (Tenant)
    participant Controller as 3. Domain Controller
    participant DB as PostgreSQL

    Browser->>Fastify: GET /api/v1/tenants/northstar/courses
    Fastify->>AuthHook: Execute Better Auth Session Verification
    AuthHook->>DB: Check session token from cookie
    DB-->>AuthHook: Valid Session (User: id_123)
    Fastify->>TenantHook: Execute Tenant Resolution
    TenantHook->>DB: Query tenant by slug = 'northstar'
    alt Tenant Not Found or Suspended
        TenantHook-->>Browser: 404 Not Found
    else Tenant Active
        TenantHook->>DB: Check active membership for User id_123 in 'northstar'
        alt Membership Missing or Inactive
            TenantHook-->>Browser: 404 Not Found (Preserves Privacy)
        else Membership Active (Role: INSTRUCTOR)
            TenantHook->>Fastify: Decorate req.user, req.tenant, req.membership
            Fastify->>Controller: Execute Controller with Verified Tenant Context
            Controller->>DB: SELECT * FROM courses WHERE tenant_id = req.tenant.id
            DB-->>Controller: Return Tenant A Courses Only
            Controller-->>Browser: 200 OK (Clean DTO)
        end
    end
```

---

## 6. Authorization & RBAC Architecture

LearnSphere employs a **Two-Tiered Authorization Model**:

### Tier 1: Route-Level Role Gates
Fastify route definitions declare allowed roles using a type-safe guard:
```typescript
fastify.get('/api/v1/tenants/:tenantSlug/courses/:courseId/edit', {
  preHandler: [verifyTenantContext, requireRole(['TENANT_ADMIN', 'INSTRUCTOR'])],
  handler: editCourseHandler,
});
```

### Tier 2: Domain-Level Policy Functions
For actions requiring resource-level ownership (e.g. an Instructor editing only their assigned courses), pure domain policy functions evaluate permissions:
```typescript
export function canMutateCourse(membership: TenantMembership, course: Course): boolean {
  if (membership.role === 'TENANT_ADMIN') return true;
  if (membership.role === 'INSTRUCTOR' && course.instructorMembershipId === membership.id) {
    return true;
  }
  return false;
}
```

---

## 7. Frontend Integration & Client State Lifecycle

### 7.1 Same-Origin Local Proxy
In development, the browser accesses both frontend and backend through `http://localhost:3000`. The Next.js `next.config.ts` configuration proxies `/api/*` to Fastify on port `4000`. This enables:
- Seamless `HttpOnly` session cookie management without cross-site (`SameSite=None`) restrictions.
- Zero CORS preflight overhead.
- Direct alignment with production reverse-proxy topologies.

### 7.2 Tenant Switching & Cache Invalidation
When a user switches organizations in the UI:
1. The client updates the active tenant route segment `/t/[tenantSlug]/...`.
2. TanStack Query's cache is purged for tenant-scoped query keys (`queryClient.removeQueries({ queryKey: ['tenant'] })`).
3. Stale data from previous tenants is never displayed, preventing accidental visual leakage.

---

## 8. Definition of Error Responses

To prevent information disclosure across tenant boundaries, error envelopes follow a strict contract:

| Scenario | HTTP Status | Response Code | Description |
| :--- | :--- | :--- | :--- |
| Unauthenticated request | `401 Unauthorized` | `UNAUTHORIZED` | Session missing or expired. |
| Cross-tenant resource request | `404 Not Found` | `NOT_FOUND` | Resource does not exist in active tenant context. |
| Inactive tenant or membership | `404 Not Found` | `NOT_FOUND` | Organization or membership not active. |
| Role insufficient for route | `403 Forbidden` | `FORBIDDEN` | User is a valid tenant member but lacks required role. |
| Schema validation failure | `400 Bad Request` | `VALIDATION_ERROR` | Request payload fails Zod schema validation. |
| Server runtime exception | `500 Server Error` | `INTERNAL_ERROR` | Unexpected error; secrets and stack traces redacted. |
