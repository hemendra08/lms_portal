# 04 — System Architecture: The Modular Monolith

> **Audience:** Principal Architects, Full-Stack Engineers, and System Designers  
> **Core Architectural Paradigm:** Decoupled Modular Monolith with Same-Origin Proxying

---

## 1. Why a Modular Monolith? (The Strategic Decision)

A common mistake in modern software engineering is jumping straight to microservices. For a SaaS platform at our stage, microservices introduce:
- Distributed transaction complexity (two-phase commits, saga patterns)
- Network latency overhead between internal services
- Massive operational burden (Kubernetes clusters, service meshes, distributed tracing)
- Data inconsistency risks across split databases

LearnSphere adopts a **Modular Monolith**:
1. **Single Git Monorepo:** Everything is in one repository, allowing atomic commits and synchronized TypeScript types across frontend and backend.
2. **Independent Domain Modules:** Code inside `apps/api/src/modules/` is partitioned into distinct domains (`tenancy`, `catalog`, `enrollment`, `assessment`, `instructor`).
3. **No Direct Module Leaking:** The `assessment` module does not reach into internal private helpers of `catalog`; it accesses shared tables through well-defined Drizzle queries and shared contracts.
4. **Single Shared Database with Strict Engine Constraints:** One PostgreSQL database handles all data, providing instant ACID transactions and zero-latency joins, while multi-tenant isolation is enforced via composite foreign keys.

```mermaid
flowchart TD
    subgraph Monorepo ["LearnSphere Monorepo"]
        subgraph Frontend ["apps/web (Next.js 15)"]
            Router["App Router\n/t/[tenantSlug]/..."]
            Query["TanStack Query Cache"]
        end

        subgraph Backend ["apps/api (Fastify 5)"]
            AuthMod["Auth Plugin\nBetter Auth"]
            TenancyMod["Tenancy Module"]
            CatalogMod["Catalog Module"]
            EnrollMod["Enrollment Module"]
            AssessMod["Assessment Module"]
        end

        subgraph Contracts ["packages/shared"]
            ZodSchemas["Zod Request & Response Contracts"]
        end

        subgraph DatabasePkg ["packages/db"]
            DrizzleSchema["PostgreSQL Tables & Composite FKs"]
        end
    end

    Frontend -->|Shared Types & Contracts| Contracts
    Backend -->|Validation & OpenAPI| Contracts
    Backend -->|Typed Models| DatabasePkg
    Frontend -->|Same-Origin HTTP Proxy| Backend
```

---

## 2. Decoupled Communication & The Development Proxy Architecture

One of the greatest headaches in full-stack web development is coordinating **session cookies and cross-origin requests (CORS)** between a frontend running on port 3000 and an API running on port 4000.

### The Problem
If the browser makes requests directly to `http://localhost:4000`, the browser treats it as a cross-origin request.
- The browser requires CORS preflight requests (`OPTIONS`).
- Modern browsers often block third-party cookies or restrict `SameSite=Lax` cookies across different ports.

### The LearnSphere Solution: Same-Origin Reverse Proxy
In [`apps/web/next.config.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/next.config.ts), we configured a Next.js rewrite rule:
```typescript
const nextConfig: NextConfig = {
  reactStrictMode: true,
  async rewrites() {
    const apiBaseUrl = process.env.API_BASE_URL || 'http://localhost:4000';
    return [
      {
        source: '/api/:path*',
        destination: `${apiBaseUrl}/api/:path*`,
      },
    ];
  },
};
```

```mermaid
sequenceDiagram
    autonumber
    actor User as Client Browser (localhost:3000)
    participant Next as Next.js Server (Port 3000)
    participant Fastify as Fastify Server (Port 4000)
    participant DB as PostgreSQL 16 (Port 5432)

    User->>Next: fetch('/api/v1/t/apex/courses') with cookie
    Note over User,Next: Same-origin! Cookie automatically sent. Zero CORS preflight.
    Next->>Fastify: Proxy request to http://localhost:4000/api/v1/t/apex/courses
    Note over Next,Fastify: Headers & Cookies forwarded seamlessly
    Fastify->>DB: Query tenant courses
    DB-->>Fastify: Return course rows
    Fastify-->>Next: 200 OK + JSON
    Next-->>User: 200 OK + JSON
```

### Architectural Benefits:
1. **Zero CORS Friction:** The browser believes it is talking solely to `localhost:3000`. No preflight `OPTIONS` requests are needed for same-origin GET/POST calls.
2. **Cookie Security:** The Better Auth session cookie is set with `Path=/`, `HttpOnly`, and `SameSite=Lax`. It travels automatically with every request.
3. **Seamless Production Deployment:** In production, this can be handled by Next.js rewrites or an Nginx/Cloudflare reverse proxy with zero changes to application code.

---

## 3. Layered Separation of Concerns in Backend Design

Inside `apps/api`, every request flows through five distinct layers of responsibility:

```
[ Incoming Request ]
         │
         ▼
[ 1. Transport & Security Layer ]     ──> Helmet, CORS, Cookie Parser
         │
         ▼
[ 2. Authentication & Tenant Layer ]  ──> authenticateSession, verifyTenantContext
         │
         ▼
[ 3. Validation & Perimeter Layer ]   ──> Zod Schema Type Provider
         │
         ▼
[ 4. Domain Policy Layer ]            ──> Pure TypeScript functions (canEditCourse)
         │
         ▼
[ 5. Persistence & Transaction Layer] ──> Drizzle ORM + PostgreSQL ACID Transactions
```

### 1. Transport & Security Layer
- Registered in [`apps/api/src/app.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/app.ts).
- Enforces HTTP headers via `@fastify/helmet`.
- Parses cookies via `@fastify/cookie` using `BETTER_AUTH_SECRET`.
- Restricts file upload sizes to 25 MB via `@fastify/multipart`.

### 2. Authentication & Tenant Context Layer
- `authenticateSession` runs on Fastify's `onRequest` hook. It resolves the cryptographic session token, queries `sessions` and `users` in PostgreSQL, and attaches `request.user`.
- `verifyTenantContext` runs on route `preHandler`. It extracts `:tenantSlug` from route parameters, queries `organizations` and `tenant_memberships`, and guarantees the user has an active membership in that organization. If unauthorized or nonexistent, it immediately terminates the request with **404 Not Found**.

### 3. Validation & Perimeter Layer
- Uses `fastify-type-provider-zod`.
- Incoming HTTP params, query strings, and request bodies are validated against shared Zod schemas before handler execution begins.
- Malformed inputs immediately fail with `400 Bad Request` and detailed error descriptions without touching the database.

### 4. Domain Policy Layer
- Located under `apps/api/src/modules/*/policies/`.
- Written as **pure TypeScript functions** that receive domain models and return booleans or reason strings:
  ```typescript
  export function canEditCourse(membership: TenantMembership, course: Course): boolean {
    if (membership.status !== 'ACTIVE') return false;
    if (['OWNER', 'ADMIN'].includes(membership.role)) return true;
    return membership.role === 'INSTRUCTOR' && course.instructorMembershipId === membership.id;
  }
  ```
- **Why this is superior:** Because policies have zero dependencies on Fastify, HTTP requests, or databases, they can be unit-tested with 100% test coverage in microseconds.

### 5. Persistence & Transaction Layer
- Executes typed queries through Drizzle ORM against PostgreSQL 16.
- Complex multi-step operations (e.g. creating an organization and assigning the initial owner, or submitting a quiz and recording all answers) are wrapped in `await db.transaction(async (tx) => { ... })` to ensure atomicity.

---

## 4. Architectural Invariants Matrix

| Invariant | Where Enforced | Failure Outcome if Violated | Attack or Bug Prevented |
| :--- | :--- | :--- | :--- |
| **No Client-Supplied Tenant ID** | Route parameter `:tenantSlug` + `verifyTenantContext` | 400 Bad Request if missing | Malicious user impersonating another organization |
| **Composite Foreign Keys** | PostgreSQL table definitions in `packages/db` | Database error `23503` (Foreign key violation) | A lesson referencing a course module belonging to a different tenant |
| **404 on Cross-Tenant Probes** | `verifyTenantContext` & route query filters | 404 Not Found (Never 403) | IDOR attacks and organization existence enumeration |
| **Tamper-Proof Answer Keys** | `attempts.ts` response mapping | `isCorrect` omitted for student roles | Cheating via browser DevTools inspection |
| **Strict Type Checking** | `tsconfig.base.json` (`strict: true`) | Build compilation fails (`tsc --noEmit`) | Serialization errors and `undefined` crashes |

---

## 5. Summary & Next Step

LearnSphere's modular-monolith architecture provides the ultimate balance: the development speed and simplicity of a single monorepo, paired with the strict domain boundaries and security guarantees of an enterprise multi-tenant platform.

To understand how user identity and sessions are handled, proceed to [`05-authentication-and-sessions.md`](./05-authentication-and-sessions.md)!
