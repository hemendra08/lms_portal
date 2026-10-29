# 06 — Multi-Tenancy Architecture Deep Dive (HIGHEST PRIORITY)

> **Audience:** Senior Architects, Lead Security Reviewers, and Staff Full-Stack Interviewees  
> **Core Mandate:** Multi-Tenancy is a **Day-1 Architectural Invariant**. Strict isolation is maintained at the database engine, routing, service, and cache layers.

---

## 1. Core Terminology & Tenancy Models

### 1.1 Organization vs. Tenant
In LearnSphere, the words **Organization** and **Tenant** refer to the exact same architectural entity:
- **Business Concept:** An **Organization** is a school, university, company, or coding bootcamp (e.g. "Apex Academy", "Nexus University") that purchases and uses LearnSphere.
- **Architectural Concept:** A **Tenant** is an isolated data partition within our shared software and database infrastructure.
- Every organization has a unique **`id`** (UUID) and a URL-friendly **`slug`** (e.g., `apex-academy`, `nexus-edu`).

---

### 1.2 Tenancy Strategy Comparison: Why Shared Tables + Composite Keys?

There are three classic ways to build multi-tenant databases:

```mermaid
flowchart TD
    subgraph S1 ["1. Database-Per-Tenant"]
        DB1[("PostgreSQL DB 1\n(Tenant A)")]
        DB2[("PostgreSQL DB 2\n(Tenant B)")]
    end

    subgraph S2 ["2. Schema-Per-Tenant"]
        PG[("Single PostgreSQL DB")]
        S_A["Schema: tenant_a"]
        S_B["Schema: tenant_b"]
        PG --> S_A
        PG --> S_B
    end

    subgraph S3 ["3. Shared Tables + Composite Keys (LearnSphere)"]
        SharedDB[("Single PostgreSQL DB")]
        Table["Table: courses\nColumns: (tenant_id, id, title...)"]
        SharedDB --> Table
    end
```

| Dimension | 1. Database-per-Tenant | 2. Schema-per-Tenant | 3. Shared Tables + Composite Keys (LearnSphere) |
| :--- | :--- | :--- | :--- |
| **Data Isolation** | Physical separation | Namespace separation | Logical separation via composite engine constraints |
| **Migration Cost** | Run migrations $N$ times (slow, error-prone) | Run migrations $N$ times across schemas | **Single migration across all tables in milliseconds** |
| **Connection Pooling** | Separate pool per tenant (exhausts RAM/ports) | Complex search_path switching | **Single unified connection pool (`max: 10`)** |
| **Onboarding Speed** | Minutes to provision DB | Seconds to `CREATE SCHEMA` | **Instantaneous (`INSERT INTO organizations`)** |
| **Cross-Tenant Analytics**| Nightly ETL required | Nightly ETL required | **Instant real-time aggregations for platform admins** |
| **Cost at 500 Tenants**| Extremely expensive | High connection overhead | **Ultra-low resource usage; highly scalable** |

> **Architectural Decision:**  
> LearnSphere uses **Shared Tables with Composite Foreign Keys**. We get instant tenant onboarding, lean resource usage, and a single connection pool, while enforcing isolation at the database engine level via multi-column constraints.

---

## 2. Global Identity & Multi-Organization Membership Model

A single human being has **one global user account**, but can hold **different roles across multiple organizations**:

```mermaid
erDiagram
    users ||--o{ tenant_memberships : "has"
    organizations ||--o{ tenant_memberships : "belongs to"
    organizations ||--o{ courses : "owns"
    tenant_memberships ||--o{ courses : "instructs"
    courses ||--o{ course_modules : "contains"
    course_modules ||--o{ lessons : "contains"

    users {
        text id PK
        varchar email UK
        varchar name
    }

    organizations {
        text id PK
        varchar slug UK
        varchar name
        varchar status
    }

    tenant_memberships {
        text id PK
        text organization_id FK
        text user_id FK
        varchar role "OWNER | ADMIN | INSTRUCTOR | STUDENT"
        varchar status "ACTIVE | SUSPENDED"
    }

    courses {
        text tenant_id PK,FK
        text id PK
        varchar slug
        varchar title
    }
```

### The Invariant Constraint in `packages/db/src/schema/memberships.ts`:
```typescript
orgUserUnique: uniqueIndex('idx_memberships_org_user').on(
  table.organizationId, 
  table.userId
)
```
A user can only have **one** membership record per organization. However, a user can have rows in `tenant_memberships` for Organization A, Organization B, and Organization C simultaneously!

#### Real-World Example:
Consider user `hemen@example.com` (`user_123`):
- In **Apex Academy** (`org_apex`): `role = 'INSTRUCTOR'`
- In **Nexus University** (`org_nexus`): `role = 'STUDENT'`
- In **Hemen Code Labs** (`org_hemen`): `role = 'OWNER'`

When Hemen visits `/t/apex-academy`, the backend treats him as an Instructor. When he switches to `/t/nexus-edu`, the backend treats him as a Student!

---

## 3. Tenant Context Resolution (`verifyTenantContext`)

### The Perimeter Golden Rule:
> [!CAUTION]
> **NEVER trust `tenantId` from client request bodies or query parameters!**  
> If an API endpoint accepts `POST /courses` with `{ tenantId: "tenant_b" }`, a malicious actor in Tenant A could forge the payload and inject courses into Tenant B.

### How LearnSphere Resolves Tenant Context:
In [`apps/api/src/hooks/tenant-context.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/hooks/tenant-context.ts), the Fastify `preHandler` hook executes the following 4-step sequence:

```mermaid
flowchart TD
    Req["Incoming HTTP Request\nRoute: /t/:tenantSlug/..."] --> Step1["1. Extract :tenantSlug from URL parameters"]
    Step1 --> Step2["2. Query organizations table by slug\nWHERE slug = :tenantSlug"]
    Step2 --> CheckOrg{"Org exists and status is ACTIVE?"}
    CheckOrg -- No --> Ret404A["Return 404 Not Found\n(ORGANIZATION_NOT_FOUND)"]
    CheckOrg -- Yes --> Step3["3. Verify authenticated user\nrequest.user from session"]
    Step3 --> CheckUser{"User authenticated?"}
    CheckUser -- No --> Ret401["Return 401 Unauthorized"]
    CheckUser -- Yes --> Step4["4. Query tenant_memberships\nWHERE org_id = org.id\nAND user_id = user.id\nAND status = 'ACTIVE'"]
    Step4 --> CheckMem{"Active membership exists?"}
    CheckMem -- No --> Ret404B["Return 404 Not Found\n(IDOR Defense — NEVER 403!)"]
    CheckMem -- Yes --> Decorate["Decorate Fastify Request Context:\nrequest.tenant = org\nrequest.membership = membership"]
    Decorate --> Handler["Execute Route Handler with Verified Context"]
```

---

## 4. Why Return `404 Not Found` Instead of `403 Forbidden`? (IDOR Defense)

In traditional web applications, if an unauthorized user attempts to access a resource, servers often respond with `403 Forbidden`.

### The Vulnerability with `403 Forbidden` (Resource Enumeration):
Suppose an attacker in Organization A wants to know if Organization B is working on a confidential course called `secret-ai-project`:
1. Attacker sends `GET /t/org-b/courses/secret-ai-project`.
2. If the server returns `403 Forbidden`, the attacker learns: **"This course exists, but I am not allowed to view it."**
3. If the attacker sends `GET /t/org-b/courses/non-existent-course` and the server returns `404 Not Found`, the attacker has successfully enumerated which courses exist in Organization B!

### The LearnSphere Defense (Standardized `404 Not Found`):
If an attacker attempts to probe another organization's tenant slug or any resource belonging to another organization, LearnSphere **always returns `404 Not Found`**.
- The response is completely indistinguishable from a non-existent URL.
- The attacker learns **zero information** about whether the organization, course, quiz, or member exists.

---

## 5. The Engine-Level Invariant: Composite Foreign Keys

Application code can have bugs. A junior developer might accidentally write:
```typescript
// DANGEROUS BUG: Forgetting to filter by tenant_id!
const lesson = await db.select().from(lessons).where(eq(lessons.id, requestedId));
```
If the database only uses simple foreign keys (`course_id REFERENCES courses(id)`), a lesson could point to a course in a completely different organization!

### How LearnSphere Eliminates This Risk at the Database Engine Level:
In [`packages/db/src/schema/`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/db/src/schema), every parent table has a **composite primary key `(tenant_id, id)`**:
```typescript
// courses.ts
pk: primaryKey({ columns: [table.tenantId, table.id] }),
```

Every child table enforces a **composite engine-level foreign key**:
```typescript
// modules.ts
courseTenantFk: foreignKey({
  columns: [table.tenantId, table.courseId],
  foreignColumns: [courses.tenantId, courses.id],
  name: 'fk_course_modules_course_tenant',
}).onDelete('cascade'),
```
```typescript
// lessons.ts
moduleTenantFk: foreignKey({
  columns: [table.tenantId, table.moduleId],
  foreignColumns: [courseModules.tenantId, courseModules.id],
  name: 'fk_lessons_module_tenant',
}).onDelete('cascade'),
```

### What Happens if Code Attempts a Cross-Tenant Link?
Suppose a bug or an attacker tries to insert a lesson with:
- `tenant_id = 'tenant_apex'`
- `course_id = 'course_belonging_to_nexus'`

PostgreSQL itself halts execution and throws error `23503: foreign_key_violation`!
**The database engine physically refuses to write the row.**

---

## 6. Tenant Switching & Browser Cache Invalidation

When a user switches organizations in the Next.js UI via the header dropdown, how do we guarantee that data from Organization A does not linger on screen in Organization B?

In [`apps/web/src/components/navigation/tenant-switcher.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/components/navigation/tenant-switcher.tsx):
```typescript
const handleSwitch = (newSlug: string) => {
  if (newSlug === currentTenantSlug) return;
  // Critical Requirement: Flush all cached queries across the browser
  queryClient.clear();
  router.push(`/t/${newSlug}/dashboard`);
};
```
1. `queryClient.clear()` immediately purges all in-memory TanStack Query caches (courses, roster lists, quizzes, grades, settings).
2. `router.push('/t/' + newSlug + '/dashboard')` triggers a clean navigation.
3. The browser fetches freshly authorized data exclusively for the new tenant.

---

## 7. Member Invitation & Cryptographic Token Security

How do organizations invite instructors and students without exposing security vulnerabilities?

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Tenant Admin (Org A)
    participant API as Fastify API (/members/invite)
    participant DB as PostgreSQL (tenant_invitations)
    actor Invite as Invited User (Bob)

    Admin->>API: POST /t/org-a/members/invite { email: "bob@example.com", role: "INSTRUCTOR" }
    API->>API: 1. Verify caller has OWNER or ADMIN role
    API->>DB: 2. Check bob is not already an ACTIVE member in Org A (409 Conflict)
    API->>DB: 3. Check no active PENDING invite exists (SEC-003 defense)
    API->>API: 4. Generate random 32-byte hex token (rawToken)
    API->>API: 5. Compute SHA-256 hash: tokenHash = sha256(rawToken)
    API->>DB: 6. INSERT INTO tenant_invitations (tokenHash, email, role, 7-day TTL)
    API-->>Admin: 201 Created { token: rawToken, expiresAt }

    Note over Admin,Invite: Admin shares invite link: /invite/[rawToken]

    Invite->>API: POST /invitations/accept { token: rawToken }
    API->>API: Hash token: tokenHash = sha256(rawToken)
    API->>DB: SELECT * FROM tenant_invitations WHERE tokenHash = ? AND status = 'PENDING' AND expiresAt > NOW()
    Note over API: Invariant: Authenticated user.email MUST equal invitation.email!
    API->>DB: BEGIN TRANSACTION
    API->>DB: UPSERT tenant_memberships (orgId, userId, role, status='ACTIVE')
    API->>DB: UPDATE tenant_invitations SET status = 'ACCEPTED'
    API->>DB: COMMIT TRANSACTION
    API-->>Invite: 200 OK { message: "Joined organization successfully" }
```

### Cryptographic Invariants:
1. **Zero Raw Tokens in the Database:** The raw random token is sent to the client once. The database stores **only the SHA-256 hash**. Even if an attacker gains full read access to the database, they cannot forge or accept pending invitations!
2. **Email Match Invariant:** When accepting an invite, `apps/api/src/modules/tenancy/routes/tenants.ts` strictly checks:
   ```typescript
   if (invitation.email.toLowerCase() !== user.email.toLowerCase()) {
     return reply.status(403).send({
       code: 'INVITATION_EMAIL_MISMATCH',
       message: 'This invitation was addressed to a different email address.',
     });
   }
   ```
   If Mallory intercepts Bob's invitation link, Mallory cannot join using her own account.
3. **Atomic Acceptance:** Inserting the membership and marking the invitation as `ACCEPTED` executes inside an atomic `db.transaction()`.

---

## 8. Trace of 3 Real Tenant-Sensitive Backend Operations

### Trace 1: Listing Courses (`GET /t/:tenantSlug/courses`)
- **File:** [`apps/api/src/modules/catalog/routes/courses.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/catalog/routes/courses.ts)
- **Tenant Isolation Check:**
  ```typescript
  const [tenant] = [request.tenant]; // Guaranteed active by verifyTenantContext
  const query = db.select().from(courses).where(eq(courses.tenantId, tenant.id));
  ```
- **Attack Prevented:** A user from Tenant A cannot see courses from Tenant B because `tenant.id` is derived from the validated URL slug and verified against the caller's membership.

### Trace 2: Starting a Quiz Attempt (`POST /t/:tenantSlug/quizzes/:quizId/attempts`)
- **File:** [`apps/api/src/modules/assessment/routes/attempts.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/assessment/routes/attempts.ts)
- **Tenant Isolation Check:**
  ```typescript
  // 1. Fetch quiz strictly within active tenant
  const [quiz] = await db
    .select()
    .from(quizzes)
    .where(and(eq(quizzes.tenantId, tenant.id), eq(quizzes.id, quizId)))
    .limit(1);

  if (!quiz) return reply.status(404).send({ code: 'QUIZ_NOT_FOUND' });
  ```
- **Attack Prevented:** If a student knows a valid `quizId` from a rival school, querying with `eq(quizzes.tenantId, tenant.id)` guarantees the quiz is not found (404), completely preventing cross-tenant exam attempts.

### Trace 3: Creating a Lesson in a Section (`POST /t/:tenantSlug/courses/:courseId/modules/:moduleId/lessons`)
- **File:** [`apps/api/src/modules/catalog/routes/curriculum.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/catalog/routes/curriculum.ts)
- **Tenant Isolation Check:**
  ```typescript
  // Verify module belongs to this tenant and this course
  const [module] = await db
    .select()
    .from(courseModules)
    .where(
      and(
        eq(courseModules.tenantId, tenant.id),
        eq(courseModules.courseId, course.id),
        eq(courseModules.id, moduleId),
      ),
    )
    .limit(1);

  if (!module) return reply.status(404).send({ code: 'MODULE_NOT_FOUND' });
  ```
- **Attack Prevented:** Prevents an instructor from injecting lessons into sections belonging to other courses or other organizations.

---

## 9. Interview Masterclass: Multi-Tenancy Defense Questions

### Question 1: "Why not use PostgreSQL Row-Level Security (RLS) instead of application-level checks and composite keys?"
**Answer:**
*"Row-Level Security (RLS) is an excellent PostgreSQL feature, but relying solely on RLS with connection pooling presents serious architectural challenges. When using connection pooling (like `postgres.js` or PgBouncer in transaction mode), setting a session variable (e.g. `SET LOCAL app.current_tenant = 'xyz'`) on every single query introduces connection-state leakage risks if a connection is recycled without being properly reset.*

*In LearnSphere, we chose **defense-in-depth**: our application enforces tenant isolation explicitly through verified Fastify hooks and composite primary/foreign keys `(tenant_id, id)`. Because foreign keys are composite at the engine level, even if application code omitted a where clause, the database physically rejects cross-tenant references. In future enterprise tiers, PostgreSQL RLS can easily be layered on top as an additional safety net without changing our schema."*

### Question 2: "What happens if an organization is SUSPENDED for non-payment?"
**Answer:**
*"In [`apps/api/src/hooks/tenant-context.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/hooks/tenant-context.ts), before checking user membership, the hook inspects `org.status`. If `org.status === 'SUSPENDED'`, the hook immediately halts the request and returns `404 Not Found` with message `'Organization not found or currently unavailable'`. Every single route under `/t/[tenantSlug]` is immediately disabled without needing to update individual course or student records."*

---

## 10. Summary & Next Step

You have now explored the core architectural invariant of LearnSphere: how organizations are partitioned, how composite keys enforce engine-level safety, and how IDOR attacks are systematically defeated.

To understand how user roles and permissions are enforced within a tenant, proceed to [`07-roles-and-permissions.md`](./07-roles-and-permissions.md)!
