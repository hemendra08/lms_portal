# LearnSphere LMS — Modular Monolith Backend Architecture

> **Document Version:** 1.0  
> **Status:** Ratified Backend Architecture Specification  
> **Author:** Senior Backend Architect  
> **Core Frameworks:** Fastify 5, TypeScript 5.7+, PostgreSQL 16, Drizzle ORM, Better Auth  

---

## 1. Architectural Philosophy: Why a Modular Monolith?

LearnSphere adopts a **Modular Monolith** architecture for its backend engine. 

```mermaid
flowchart TD
    subgraph FastifyEngine ["Fastify 5 Modular Monolith Server (Port 4000)"]
        HOOKS["Global Request Lifecycle Hooks\n(onRequest, preHandler, onError)"]
        ROUTER["Hierarchical Route Tree\n(/api/v1/...)"]
        
        subgraph InternalModules ["Encapsulated Domain Modules"]
            M_ID["Identity & Auth"]
            M_TEN["Tenancy & Orgs"]
            M_MEM["Members & RBAC"]
            M_CAT["Courses & Lessons"]
            M_ENR["Enrollment"]
            M_ASM["Assessments"]
            M_PRG["Progress"]
            M_REP["Analytics & Reports"]
            M_AUD["Audit Logger"]
        end

        EVENTS["In-Memory Typed Domain Event Bus\n(Zero Network / Broker Overhead)"]
    end

    subgraph DataTier ["PostgreSQL 16 (Port 5432)"]
        DB[(Shared DB with Engine Composite Keys)]
    end

    HOOKS --> ROUTER
    ROUTER --> InternalModules
    InternalModules <--> EVENTS
    InternalModules --> DB
```

### Key Architectural Advantages:
1. **Zero Premature Distributed Overhead:** No microservice network serialization, latency hops, distributed tracing overhead, or complex multi-repo orchestration.
2. **Strict Module Boundaries:** Modules are self-contained folders with explicit public interfaces. Cross-module imports bypass private module internals and communicate exclusively via typed domain service contracts.
3. **Transactional Integrity:** Multiple domain aggregates can participate in atomic PostgreSQL ACID transactions without distributed 2-phase commit (2PC) or eventual-consistency sagas.
4. **Future-Proof Extraction Path:** If a module (e.g. `assessment` or `analytics`) requires independent scaling in Phase FUTURE, its clean boundaries allow it to be carved out into a standalone service with minimal refactoring.

---

## 2. Fastify Request Lifecycle Architecture

Every incoming HTTP request traverses an orchestrated 7-stage Fastify lifecycle pipeline:

```mermaid
sequenceDiagram
    autonumber
    participant Client
    participant Fastify as Fastify Engine
    participant AuthHook as onRequest (Auth)
    participant TenantHook as preHandler (Tenant)
    participant Validator as Route Validator (Zod)
    participant Controller as Domain Controller
    participant Service as Domain Service
    participant DB as PostgreSQL (Drizzle)
    participant Serializer as onSend (Serialization)

    Client->>Fastify: POST /api/v1/tenants/northstar/courses
    Fastify->>AuthHook: Stage 1: Authenticate Session (Better Auth)
    alt Session Missing / Expired
        AuthHook-->>Client: 401 Unauthorized
    else Valid Session
        AuthHook->>Fastify: Attach req.user
    end

    Fastify->>TenantHook: Stage 2: Tenant Resolution & Membership Check
    TenantHook->>DB: Resolve 'northstar' slug + check active membership
    alt Tenant Not Found / Suspended / No Membership
        TenantHook-->>Client: 404 Not Found (Prevent Probing)
    else Active Membership
        TenantHook->>Fastify: Attach req.tenant & req.membership
    end

    Fastify->>Validator: Stage 3: Perimeter Validation (Zod TypeProvider)
    alt Payload Schema Invalid
        Validator-->>Client: 400 Bad Request (Validation Errors)
    else Valid Payload
        Fastify->>Controller: Stage 4: Thin Route Handler
        Controller->>Service: Stage 5: Domain Service Business Logic
        Service->>DB: Stage 6: Drizzle Query (Enforces tenant_id)
        DB-->>Service: Return Entity Result
        Service-->>Controller: Return Typed Domain DTO
        Controller-->>Fastify: Reply 201 Created
        Fastify->>Serializer: Stage 7: JSON Serialization & Header Scrubbing
        Serializer-->>Client: 201 Created (Sanitized DTO)
    end
```

### Lifecycle Stage Breakdown:
- **Stage 1: `onRequest` (Authentication):** Fastify extracts session cookies or Authorization headers via `better-auth/node`. Attaches `req.user`. Fails with `401 Unauthorized` if session is invalid.
- **Stage 2: `preHandler` (Tenant Resolution & Role Gate):** Extracts `:tenantSlug` from route params. Resolves internal tenant record and verifies that `req.user.id` has an `ACTIVE` membership. Attaches `req.tenant` and `req.membership`. Fails with `404 Not Found` if tenant does not exist or user is not a member.
- **Stage 3: `preValidation` / Schema Validation:** Fastify Zod TypeProvider (`fastify-type-provider-zod`) validates headers, params, query strings, and body payloads against Zod schemas. Fails with `400 Bad Request` with structured error messages.
- **Stage 4: Route Handler (Controller):** Kept ultra-thin. Extracts validated input, passes `req.tenant` and `req.membership` context into domain service, and sends output.
- **Stage 5: Domain Service:** Evaluates domain policies (`canEditCourse`), business invariants, and calculations.
- **Stage 6: Persistence (Drizzle ORM):** Queries database using scoped `tenant_id` and composite keys inside transactions when necessary.
- **Stage 7: `onSend` & Error Handling:** Strips internal database fields, scrubs error stacks, and injects security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`).

---

## 3. Database Transaction Boundaries

Transactions must be explicit, targeted, and minimal in duration. Long-running or open-ended transactions holding database locks are strictly prohibited.

### 3.1 Transactional Guidelines
- **Single-Table Reads:** Do **not** wrap in transactions. Standard `SELECT` queries execute in autocommit mode.
- **Single-Table Updates:** Execute as direct statements unless coupled with audit logging.
- **Multi-Table Business Mutations:** **Must** execute inside `db.transaction(async (tx) => { ... })`:
  1. **Course Publishing:** Verify course completeness → update course status → record audit event.
  2. **Quiz Submission & Grading:** Lock attempt row (`FOR UPDATE`) → verify attempt status is `STARTED` → evaluate answers against option answer keys → insert `attempt_answers` → calculate score percentage → update `quiz_attempts` status to `GRADED` → check course completion progress → write audit event.
  3. **Tenant Onboarding:** Insert tenant → insert owner membership → insert default tenant settings → record audit event.

### 3.2 Transaction Pattern Example
```typescript
// apps/api/src/modules/assessment/services/quiz-submission-service.ts
export async function submitQuizAttempt(
  tenant: TenantContext,
  membership: TenantMembership,
  attemptId: string,
  answers: SubmitAnswerInput[]
) {
  return await db.transaction(async (tx) => {
    // 1. Fetch and Lock Attempt Record
    const attempt = await tx.query.quizAttempts.findFirst({
      where: (a, { eq, and }) => and(eq(a.tenantId, tenant.id), eq(a.id, attemptId)),
    });

    if (!attempt || attempt.status !== "STARTED") {
      throw new DomainError("ATTEMPT_NOT_ACTIVE", "Quiz attempt is not active or already submitted", 400);
    }

    // 2. Fetch Questions with Answer Keys (Server-Side Only)
    const questions = await tx.query.quizQuestions.findMany({
      where: (q, { eq }) => eq(q.tenantId, tenant.id),
      with: { options: true },
    });

    // 3. Score Attempt & Insert Answers
    let totalPoints = 0;
    let awardedPoints = 0;
    // ... scoring algorithm ...

    // 4. Update Attempt Record Atomically
    await tx.update(quizAttempts)
      .set({
        status: "GRADED",
        scoreAwarded: awardedPoints,
        submittedAt: new Date(),
      })
      .where(and(eq(quizAttempts.tenantId, tenant.id), eq(quizAttempts.id, attemptId)));

    // 5. Transaction commits automatically
    return { status: "GRADED", scoreAwarded: awardedPoints };
  });
}
```

---

## 4. In-Process Inter-Module Communication

To maintain clean separation without message brokers (Kafka/RabbitMQ) or inter-service HTTP hops, modules communicate through two ratified patterns:

```mermaid
flowchart LR
    subgraph ModuleA ["Catalog Module"]
        CAT_SVC["CourseService"]
    end

    subgraph ModuleB ["Enrollment Module"]
        ENR_SVC["EnrollmentService"]
    end

    subgraph EventBus ["In-Memory Domain Event Bus"]
        BUS["TypedEventEmitter"]
    end

    subgraph ModuleC ["Analytics Module"]
        ANL_SVC["AnalyticsListener"]
    end

    CAT_SVC -->|"Direct Synchronous Query\n(Public Service Interface)"| ENR_SVC
    CAT_SVC -->|"Emit CoursePublishedEvent\n(Decoupled Asynchronous)"| BUS
    BUS -->|"Consume Event"| ANL_SVC
```

### Pattern 1: Direct Service Dependency (Synchronous Facade)
When Module A requires immediate data or verification from Module B, it calls Module B's exported public service contract:
- *Rule:* Module A imports from `../enrollment/service`, never from `../enrollment/internal/repository`.
- *Example:* `CatalogService` calls `EnrollmentService.getActiveEnrollmentCount(tenantId, courseId)`.

### Pattern 2: Typed In-Memory Domain Event Bus (Asynchronous Notification)
When a business action triggers non-critical side effects (e.g., updating aggregated analytics, emitting in-app notifications):
- A lightweight, typed Node.js `EventEmitter` operates within the Fastify instance.
- Handlers run asynchronously after the primary database transaction commits.
- If an event handler fails, it logs an error via Pino without rolling back the user's primary transaction.

---

## 5. Audit Logging Architecture

Every state-altering mutation in an organization must produce an append-only audit log:

### Rules:
1. **Mandatory Audit Scope:**
   - Platform Level: Tenant creation, status change (suspension/archival).
   - Organization Level: Member role update, member deactivation, course publishing, course deletion, quiz grade overrides.
2. **Synchronous Write:** High-risk audit logs are written within the same database transaction as the entity mutation.
3. **Zero PII & Secrets:** Audit metadata records actor ID, target entity ID, IP address, and mutation diffs. **Never** log passwords, session tokens, or sensitive user PII.

---

## 6. Backend Directory Layout

```text
apps/api/
├── src/
│   ├── app.ts                     # Fastify application bootstrap & plugin registration
│   ├── server.ts                  # Server entry point (starts Fastify on Port 4000)
│   ├── config/                    # Environment variable parsing (Zod verified)
│   ├── plugins/                   # Fastify plugins
│   │   ├── auth.ts                # Better Auth initialization & handler
│   │   ├── swagger.ts             # OpenAPI 3.1 & Scalar documentation
│   │   ├── error-handler.ts       # Centralized error mapping & formatting
│   │   └── cors.ts                # Local reverse proxy CORS configuration
│   ├── hooks/                     # Fastify lifecycle hooks
│   │   ├── authenticate.ts        # onRequest session verification hook
│   │   └── tenant-context.ts      # preHandler slug resolution & membership check
│   ├── db/                        # Database layer
│   │   ├── index.ts               # PostgreSQL connection pool (postgres.js)
│   │   └── schema/                # Drizzle schema definitions by domain
│   ├── events/                    # Typed in-memory domain event bus
│   └── modules/                   # Encapsulated domain modules
│       ├── platform/
│       ├── tenancy/
│       ├── memberships/
│       ├── catalog/
│       ├── enrollment/
│       ├── assessment/
│       ├── progress/
│       └── analytics/
│           ├── index.ts           # Public module interface exports
│           ├── routes.ts          # Fastify route registrations with Zod schemas
│           ├── service.ts         # Business logic and use cases
│           └── policies/          # Pure TypeScript authorization rules
└── test/                          # Automated integration & isolation suites
```

---

## 7. Testability & Dependency Management

1. **Lightweight Test Harness (`buildTestApp`):** Integration tests initialize Fastify directly in-memory via `app.inject()`. Tests do not start live HTTP listener ports, executing hundreds of tests in seconds.
2. **Database Test Transactions:** Automated test suites run migrations against a dedicated local test database (`learnsphere_test`).
3. **Deterministic Fixtures:** Test helpers provide standard fixtures (`northstar-academy`, `horizon-corp`) for repeatable cross-tenant isolation verification.
