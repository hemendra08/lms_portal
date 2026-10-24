# ADR-0001 — Modern Multi-Tenant Full-Stack Technology Selection

Status: Accepted  
Date: 2026-10-23  

---

## 1. Context

LearnSphere is being developed as an advanced, multi-tenant Learning Management System (LMS) serving independent academies, colleges, and corporate organizations from a single shared application codebase. 

The primary business and architectural requirements demand:
1. **Day-1 Multi-Tenancy Invariant:** Zero data leakage across tenant boundaries, enforced at the database and API layer.
2. **Local Development Simplicity:** The platform must run completely on a local developer machine without cloud dependencies, Kubernetes, or complex infrastructure.
3. **Decoupled Yet Integrated Architecture:** A clean modular monolith backend paired with a high-performance, accessible frontend, sharing end-to-end type safety.
4. **Maintenance Velocity:** Avoiding premature microservices, heavy ORMs with high connection-pool overhead, and fragmented authentication solutions.

We must select and standardize a core technology stack across the frontend, backend, persistence, authentication, and inter-process communication layers.

---

## 2. Decision

We adopt a **TypeScript-First Decoupled Modular Monolith** managed in a native `pnpm` monorepo with Turborepo task execution.

The ratified technology stack comprises:
- **Language:** TypeScript 5.7+ (Strict Mode) across all packages.
- **Backend API:** Fastify 5.x with `fastify-type-provider-zod` for strict runtime and compile-time request validation.
- **Persistence Layer:** PostgreSQL 16 with `drizzle-orm` (using `postgres.js` driver) and `drizzle-kit` for SQL migrations. Multi-tenancy is enforced via a shared database with a mandatory discriminator column (`tenant_id`) and engine-level composite foreign keys.
- **Authentication & Multi-Organization:** Better Auth 1.1+ with its organization plugin, using the native Drizzle adapter to persist users, sessions, and memberships directly into PostgreSQL.
- **Frontend Framework:** Next.js 15.x (App Router) with React 19.
- **UI Design System:** Tailwind CSS 3.4 (pinned for stability) with `shadcn/ui` accessible component primitives (Radix UI).
- **Client State & Cache:** TanStack Query (React Query v5) with query-cache purge on tenant context switching.
- **Contract & Validation Layer:** Zod 3.24+ in a shared `@learnsphere/contracts` workspace package.
- **Local Inter-Service Proxy:** Next.js API Rewrites (`next.config.ts`) routing `/api/*` to Fastify on `http://localhost:4000`, creating a single-origin developer environment that eliminates CORS and simplifies secure `HttpOnly; SameSite=Lax` cookies.
- **Auxiliary Tooling:**
  - Forms: `react-hook-form` + `@hookform/resolvers` + `zod`
  - Tables: `@tanstack/react-table`
  - Analytics (NEXT): `recharts`
  - Rich Text (NEXT): `@tiptap/react`
  - Drag-and-Drop (NEXT): `@dnd-kit`
  - API Documentation: `@fastify/swagger` + `@scalar/fastify-api-reference`

---

## 3. Alternatives Considered

### 3.1 Backend Engine: Fastify vs. Express vs. NestJS
- **Express:** Legacy middleware model, lack of native async/await lifecycle hooks, and poor static typing integration. Rejected.
- **NestJS:** Excessive abstraction, heavy decorator magic, Java/Spring-like boilerplate, and high cognitive overhead for small vertical slices. Rejected.
- **Fastify (Chosen):** Minimal overhead, schema-driven serialization, clean plugin encapsulation, and first-class request lifecycle hooks (`onRequest`, `preHandler`) ideal for tenant scoping.

### 3.2 Database Access: Drizzle ORM vs. Prisma ORM vs. Kysely
- **Prisma:** Uses a compiled Rust engine binary, imposes heavy connection pool overhead when scaling multi-tenant queries, and obscures generated SQL. Rejected.
- **Kysely:** Excellent SQL query builder, but lacks an integrated migration toolkit and official adapter ecosystem matching Better Auth.
- **Drizzle ORM (Chosen):** Lightweight, zero-engine overhead, SQL-native syntax, native composite foreign key support, and seamless integration with Better Auth's Drizzle adapter.

### 3.3 Authentication: Better Auth vs. NextAuth.js vs. Custom JWT Auth
- **NextAuth.js (Auth.js):** Historically unstable during v5 transitions; heavily coupled to Next.js route handlers rather than standalone Fastify backends; lacks native multi-tenant organization models. Rejected.
- **Custom JWT Solution:** High implementation risk, reinventing session revocation, password hashing, and membership lifecycle from scratch. Rejected.
- **Better Auth (Chosen):** Clean modular design; first-class organization plugin mapping directly to our tenant membership requirements; supports standalone Fastify handlers and Next.js client integration natively.

### 3.4 API Architecture: REST + OpenAPI + Zod vs. tRPC vs. GraphQL
- **GraphQL:** Excessive schema complexity, N+1 query challenges, and unnecessary tooling overhead for a local prototype. Rejected.
- **tRPC:** Excellent type-safety but tightly couples frontend to backend, cannot easily produce standard OpenAPI specs for external tools, and complicates testing via standalone tools like Bruno or Postman. Rejected.
- **REST + OpenAPI + Zod (Chosen):** Standard HTTP semantics, portable contracts, automatic OpenAPI generation via Scalar, and clean architectural separation.

---

## 4. Consequences & Risk Mitigation

### Positive Consequences
1. **End-to-End Type Safety:** Schemas defined in `packages/contracts` via Zod are reused in Fastify route validators, Next.js forms, and API client DTOs.
2. **Deterministic Multi-Tenancy:** PostgreSQL composite foreign keys physically prevent cross-tenant data corruption at the database level.
3. **Frictionless Local Development:** Next.js rewrites allow frontend and backend to appear as a single origin (`localhost:3000`), completely resolving CORS and local cookie security constraints.
4. **Interactive Exploration:** Developers and AI agents can immediately test endpoints at `http://localhost:4000/docs` via Scalar.

### Negative Consequences & Mitigations
1. **Fastify Catch-All Handler Conversion:** Better Auth expects Web API `Request` objects, whereas Fastify uses Node HTTP streams.  
   *Mitigation:* Use Better Auth's official `fromNodeHeaders` helper in a standardized Fastify catch-all route plugin.
2. **Next.js & React 19 Peer Dependency Warnings:** Some third-party UI packages may emit peer dependency warnings with React 19.  
   *Mitigation:* Pinned Tailwind to 3.4 and shadcn/ui components directly in repository source code; fallback configuration for React 18 is documented if required.
3. **Database Migration Synchronization:** Running migrations across multiple developers/agents must remain deterministic.  
   *Mitigation:* Drizzle Kit generates declarative SQL migration files in `apps/api/drizzle` that are checked into source control and run via a simple `pnpm db:migrate` command.
