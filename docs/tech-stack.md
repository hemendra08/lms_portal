# LearnSphere LMS — Technology Stack Specification

> **Document Version:** 1.0  
> **Status:** Finalized & Approved for Milestone M0  
> **Author:** Senior TypeScript Full-Stack Architect  
> **Target Audience:** Engineering Team, AI Agents, Technical Reviewers  

---

## 1. Executive Summary & Stack Philosophy

LearnSphere is an advanced, multi-tenant Learning Management System (LMS) architected as a **modular monolith** with a decoupled frontend and backend. The primary architectural invariant is **strict multi-tenant data isolation from Day 1**.

The technology stack is deliberately curated according to five core engineering principles:
1. **Type Safety Across Boundaries:** Strict TypeScript across database schemas, HTTP contracts, and frontend components to eliminate serialization errors.
2. **Minimal Runtime Overhead:** Fastify over Express, Drizzle ORM over Prisma, and native Web APIs over bloated helper packages.
3. **Pragmatic Stability Over Bleeding-Edge Hype:** Pinning battle-tested, compatible major versions rather than chasing unstable prereleases that break peer dependencies.
4. **Development Simplicity in Local Iteration:** Running frontend (`localhost:3000`) and API (`localhost:4000`) with a same-origin reverse proxy to eliminate CORS and complex cookie-sharing hacks during development.
5. **Zero Premature Infrastructure:** No Kubernetes, Kafka, microservices, or cloud orchestration until scale and business requirements demand them.

---

## 2. Technology Stack & Pinned Version Matrix

The matrix below defines the core dependencies, their recommended stable versions, and their operational responsibilities:

| Layer | Technology | Recommended Version | Responsibility | Stability / Compatibility Justification |
| :--- | :--- | :--- | :--- | :--- |
| **Runtime** | Node.js | `22.x LTS` (or `20.x LTS`) | Execution runtime | Active Long Term Support (LTS) with native `fetch`, Web Crypto, and stable ESM. |
| **Package Manager**| `pnpm` | `9.15.x` | Monorepo dependency management | Strict dependency isolation via content-addressable storage; prevents phantom dependencies. |
| **Monorepo Engine** | Turborepo (`turbo`)| `2.3.x` | Workspace pipeline orchestration | Lightweight task runner with zero-config caching for parallel linting, building, and testing. |
| **Language** | TypeScript | `5.7.x` | Static typing & compilation | Strict mode (`"strict": true`, `"noUncheckedIndexedAccess": true`) shared via `packages/config`. |
| **Backend Framework**| Fastify | `5.2.x` | Modular HTTP REST API | Extremely low overhead, robust plugin encapsulation, and lifecycle hooks (`onRequest`, `preHandler`) for tenant scoping. |
| **Database** | PostgreSQL | `16.x` | Relational multi-tenant persistence | ACID compliance, robust indexing, composite unique/foreign keys, and future RLS support. |
| **Database Driver**| `postgres` (postgres.js) | `3.4.x` | High-performance PostgreSQL driver | Fastest Node.js PostgreSQL driver with native promises, streaming, and first-class Drizzle integration. |
| **ORM / Migrations**| Drizzle ORM & Kit | `drizzle-orm@^0.39.x`<br>`drizzle-kit@^0.30.x` | Typed SQL schema & migrations | Zero-overhead SQL generation, code-first migrations, and direct visibility into executed SQL. |
| **Authentication** | Better Auth | `1.1.x` | Auth, sessions & multi-org | Clean modular architecture; built-in organization/membership support; native Drizzle adapter. |
| **Frontend Framework**| Next.js (App Router)| `15.1.x` | Frontend SSR & UI routing | Modern App Router hierarchy matching `/t/[tenantSlug]/...`; built-in local development proxy rewrites. |
| **UI Library** | React | `19.0.x` (or `18.3.x`)| Declarative UI rendering | React 19 is standard in Next.js 15. Fallback to 18.3 is supported if peer dependencies require it. |
| **Styling** | Tailwind CSS | `3.4.x` | Utility-first CSS styling | Pinned to 3.4 for 100% stable compatibility with `shadcn/ui` components and Tailwind typography/animate plugins. |
| **UI Primitives** | shadcn/ui + Radix | Latest component code | Accessible design system | Unstyled, fully accessible Radix UI primitives with copy-paste ownership in `apps/web/components/ui`. |
| **Data Fetching** | TanStack Query | `^5.66.x` | Client-side cache & mutations | Automatic query deduplication, loading/error state management, and explicit cache-invalidation on tenant switch. |
| **Contract Validation**| Zod | `3.24.x` | Runtime schema validation | Single source of truth for API contracts, Fastify route validation, and React Hook Form schemas. |
| **Testing** | Vitest | `^3.0.x` | Unit & integration testing | Ultra-fast Vite-native runner with Jest-compatible API and ESM/TypeScript support out of the box. |

---

## 3. Specialized Functional Libraries

To avoid dependency bloat and incompatible community plugins, the following specialized libraries are selected for upcoming milestones:

### 3.1 Forms & Validation (BUILD NOW)
- **Selection:** `react-hook-form` (`^7.54.x`) + `@hookform/resolvers` (`^3.10.x`) + `zod` (`^3.24.x`)
- **Responsibility:** High-performance, uncontrolled form management with client-side schema validation matching Fastify backend contracts.
- **Why it won:** Native integration with `shadcn/ui` form components; zero unnecessary re-renders compared to Formik or native controlled state.

### 3.2 Data Tables & Grid (BUILD NOW)
- **Selection:** `@tanstack/react-table` (`^8.21.x`)
- **Responsibility:** Headless sorting, filtering, and pagination for Platform Admin and Tenant Admin member/course tables.
- **Why it won:** Headless architecture gives 100% control over Tailwind styling without injecting heavy grid DOM trees.

### 3.3 Analytics & Dashboards (BUILD NEXT)
- **Selection:** `recharts` (`^2.15.x`)
- **Responsibility:** Visualizing completion trends, quiz score distributions, and tenant enrollment volumes on admin dashboards.
- **Why it won:** Declarative React SVG charting; lightweight bundle footprint compared to Chart.js or D3; clean responsive containers.

### 3.4 Rich-Text Course Authoring (BUILD NEXT)
- **Selection:** `@tiptap/react` (`^2.11.x`) + `@tiptap/starter-kit` + `@tiptap/extension-link`
- **Responsibility:** Headless markdown and rich-text authoring for lesson descriptions and learning content.
- **Why it won:** Headless ProseMirror-based architecture. Unlike Quill or Draft.js, Tiptap integrates cleanly with Tailwind and outputs clean, sanitizeable HTML or JSON.
- **Local P0 Fallback:** In Phase NOW (P0), lessons authoring will use standard validated multiline text/markdown areas with `react-markdown` preview.

### 3.5 Drag-and-Drop Curriculum Ordering (BUILD NEXT)
- **Selection:** `@dnd-kit/core` (`^6.3.x`) + `@dnd-kit/sortable` (`^10.0.x`) + `@dnd-kit/utilities`
- **Responsibility:** Drag-and-drop reordering for Course Modules and Lessons.
- **Why it won:** Built specifically for modern React with keyboard accessibility and touch device support. Far more reliable than obsolete `react-beautiful-dnd`.
- **Local P0 Fallback:** Explicit numeric `sortOrder` inputs and "Move Up / Move Down" buttons for Milestone M2.

### 3.6 API Contracts, Type Provider, & Interactive Docs (BUILD NOW)
- **Selection:** `fastify-type-provider-zod` (`^4.0.x`) + `@fastify/swagger` (`^9.4.x`) + `@scalar/fastify-api-reference` (`^1.25.x`)
- **Responsibility:** 
  1. Compile-time static typing for Fastify routes directly derived from Zod schemas.
  2. Automatic generation of OpenAPI 3.1 specifications.
  3. Embedded interactive API documentation viewable locally at `http://localhost:4000/docs`.
- **Why it won:** Scalar provides a clean, modern API reference UI without the clunky styling and legacy bloat of Swagger UI.

---

## 4. Cross-Component Integration Architecture

A major challenge in decoupled full-stack architectures is coordinating session state, cross-origin cookies, and tenant context across Next.js and Fastify.

```mermaid
flowchart TD
    subgraph Browser ["Client Browser (localhost:3000)"]
        UI["Next.js App Shell\nTanStack Query + Better Auth React"]
    end

    subgraph NextServer ["Next.js Server (Port 3000)"]
        PROXY["Next.js API Rewrites Proxy\n/api/:path* -> :4000/api/:path*"]
        PAGES["App Router Segments\n/t/[tenantSlug]/..."]
    end

    subgraph FastifyServer ["Fastify API Engine (Port 4000)"]
        HOOK["Fastify Lifecycle Hooks\n1. onRequest: Better Auth Session\n2. preHandler: Tenant Resolution"]
        AUTH_ROUTER["Better Auth Catch-All Router\n/api/auth/*"]
        DOMAIN_ROUTER["Tenant Domain Routes\n/api/v1/tenants/:tenantSlug/*"]
    end

    subgraph Database ["PostgreSQL (Port 5432)"]
        PG_AUTH["better_auth tables\nuser, session, organization, member"]
        PG_LMS["learnsphere domain tables\ncourses, modules, lessons, enrollments, quizzes"]
    end

    UI -->|"Fetch /api/..."| PROXY
    UI -->|"Navigate /t/alpha/courses"| PAGES
    PROXY -->|"Internal HTTP Proxy\nPreserves Cookie Header"| HOOK
    HOOK -->|"Path: /api/auth/*"| AUTH_ROUTER
    HOOK -->|"Path: /api/v1/tenants/*"| DOMAIN_ROUTER
    AUTH_ROUTER --> PG_AUTH
    DOMAIN_ROUTER --> PG_LMS
```

### 4.1 Same-Origin Paradigm: Solving Cookies & CORS Locally
During local development:
- **Next.js** runs at `http://localhost:3000`.
- **Fastify** runs at `http://localhost:4000`.

To avoid brittle cross-origin cookie configurations (`SameSite=None; Secure`), which fail on non-HTTPS local environments, Next.js acts as a **local reverse proxy** via `next.config.ts`:

```typescript
// apps/web/next.config.ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: "http://127.0.0.1:4000/api/:path*",
      },
    ];
  },
};

export default nextConfig;
```

**Architectural Benefits:**
1. The browser only communicates with `http://localhost:3000`. All cookies are issued for `localhost:3000` with `SameSite=Lax; HttpOnly; Path=/`.
2. No CORS preflight (`OPTIONS`) latency on API calls.
3. Completely mirrors production infrastructure where a reverse proxy (e.g. Nginx, Cloudflare, or AWS ALB) fronts both the web client and API.

### 4.2 Better Auth + Fastify Lifecycle Integration
Better Auth runs directly inside the Fastify process, sharing the same PostgreSQL database via the Drizzle adapter:

```typescript
// apps/api/src/plugins/auth.ts
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { organization } from "better-auth/plugins";
import { db } from "../db";
import * as schema from "../db/schema";

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
  }),
  emailAndPassword: {
    enabled: true,
  },
  plugins: [
    organization({
      allowUserToCreateOrganization: false, // Governed by Platform Admin
    }),
  ],
  baseURL: "http://localhost:3000", // Matches the Next.js origin
  secret: process.env.BETTER_AUTH_SECRET,
});
```

Fastify mounts Better Auth using its native Web Standard handler:
```typescript
// apps/api/src/routes/auth.ts
import type { FastifyInstance } from "fastify";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../plugins/auth";

export async function authRoutes(fastify: FastifyInstance) {
  fastify.all("/api/auth/*", async (req, reply) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const webRequest = new Request(url.toString(), {
      method: req.method,
      headers: fromNodeHeaders(req.headers),
      body: req.method !== "GET" && req.body ? JSON.stringify(req.body) : undefined,
    });

    const response = await auth.handler(webRequest);
    reply.status(response.status);
    response.headers.forEach((val, key) => reply.header(key, val));
    return reply.send(await response.text());
  });
}
```

### 4.3 Tenant Resolution & Context Injection Hook
All tenant-scoped endpoints are prefixed with `/api/v1/tenants/:tenantSlug`. 
A dedicated Fastify `preHandler` hook enforces security before any business controller executes:

```typescript
// apps/api/src/hooks/tenant-context.ts
import type { FastifyRequest, FastifyReply } from "fastify";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../plugins/auth";
import { db } from "../db";

export async function verifyTenantContext(req: FastifyRequest, reply: FastifyReply) {
  // 1. Authenticate Session
  const session = await auth.api.getSession({
    headers: fromNodeHeaders(req.headers),
  });

  if (!session) {
    return reply.status(401).send({ code: "UNAUTHORIZED", message: "Authentication required" });
  }

  const { tenantSlug } = req.params as { tenantSlug?: string };
  if (!tenantSlug) {
    return reply.status(400).send({ code: "BAD_REQUEST", message: "Tenant slug missing from path" });
  }

  // 2. Resolve Tenant by Slug
  const tenant = await db.query.tenants.findFirst({
    where: (t, { eq }) => eq(t.slug, tenantSlug),
  });

  // Return 404 to prevent tenant existence probing
  if (!tenant || tenant.status !== "ACTIVE") {
    return reply.status(404).send({ code: "NOT_FOUND", message: "Organization not found" });
  }

  // 3. Verify Active Membership
  const membership = await db.query.tenantMemberships.findFirst({
    where: (m, { eq, and }) => and(
      eq(m.tenantId, tenant.id),
      eq(m.userId, session.user.id),
      eq(m.status, "ACTIVE")
    ),
  });

  if (!membership) {
    // 404 preserves isolation security
    return reply.status(404).send({ code: "NOT_FOUND", message: "Organization not found" });
  }

  // 4. Inject Verified Context into Fastify Request
  req.user = session.user;
  req.tenant = tenant;
  req.membership = membership;
}
```

---

## 5. Pruned Dependencies & Anti-Bloat Justification

To maintain development velocity and lean architecture, several popular tools were explicitly reviewed and rejected:

| Rejected Technology | What We Are Using Instead | Architectural Rationale for Rejection |
| :--- | :--- | :--- |
| **Prisma ORM** | **Drizzle ORM** | Prisma relies on a heavyweight Rust query engine binary, suffers from high connection pool overhead in multi-tenant contexts, and obscures the generated SQL. Drizzle provides zero-runtime overhead, lightweight SQL transparency, and full support for composite foreign keys. |
| **Redux / Zustand** | **TanStack Query + React Context** | Redux and Zustand introduce global state sprawl. 95% of state in an LMS is server state (courses, enrollments, users) which TanStack Query manages natively with cache invalidation. Local UI state (modals, dropdowns) belongs in React components. |
| **tRPC** | **REST + OpenAPI + Zod** | While tRPC offers rapid full-stack type safety, it tightly couples Next.js to the backend, complicates external API documentation, and creates challenges for standalone API exploration via Bruno/Scalar. REST + Zod gives clean HTTP boundaries and standard OpenAPI contracts. |
| **NextAuth.js (Auth.js)** | **Better Auth** | NextAuth has historically experienced breaking changes during v5 migrations, lacks first-class multi-tenant organization support out of the box, and is heavily coupled to Next.js route handlers rather than standalone Fastify backends. |
| **Axios** | **Native `fetch` + Typed Client** | Modern Node.js 20+ and browsers include native, highly optimized `fetch`. Adding Axios adds duplicate HTTP client abstractions and unnecessary bundle weight. |
| **Tailwind CSS v4** | **Tailwind CSS v3.4** | Tailwind v4 introduces breaking config changes (`@theme` in CSS) and alters post-processing pipelines. Tailwind v3.4 is rock-solid and provides 100% stable compatibility with `shadcn/ui` components without compatibility shims. |
| **Express.js** | **Fastify** | Express is legacy, lacks native TypeScript typing, has poor performance compared to modern engines, and lacks Fastify's structured plugin lifecycle. |

---

## 6. Minimal Local Development Environment

To ensure every developer and AI coding agent can spin up the environment within 5 minutes without complex container orchestration, the local development setup is minimized:

### 6.1 Prerequisites
- **Node.js:** `v22.x LTS` (or `v20.x LTS`)
- **Package Manager:** `pnpm` (`v9.x`)
- **Database:** Local PostgreSQL 16 instance running on `localhost:5432` (installed natively or via a lightweight local Docker container `docker run -d -p 5432:5432 -e POSTGRES_PASSWORD=postgres postgres:16-alpine`).

### 6.2 Workspace Configuration (`pnpm-workspace.yaml`)
```yaml
packages:
  - "apps/*"
  - "packages/*"
```

### 6.3 Development Scripts (`package.json`)
```json
{
  "name": "learnsphere",
  "private": true,
  "scripts": {
    "dev": "turbo run dev --parallel",
    "build": "turbo run build",
    "lint": "turbo run lint",
    "test": "turbo run test",
    "db:generate": "pnpm --filter @learnsphere/api db:generate",
    "db:migrate": "pnpm --filter @learnsphere/api db:migrate",
    "db:seed": "pnpm --filter @learnsphere/api db:seed"
  },
  "devDependencies": {
    "turbo": "^2.3.4",
    "typescript": "^5.7.3"
  }
}
```

---

## 7. Alternative Technologies Evaluated

| Category | Candidate | Chosen Alternative | Verdict & Trade-off Analysis |
| :--- | :--- | :--- | :--- |
| **Database Driver** | `pg` (`node-postgres`) | `postgres` (postgres.js) | `pg` is the legacy standard, but `postgres.js` has significantly higher throughput, native async iterators, zero dependencies, and cleaner Drizzle integration. |
| **API Documentation** | Swagger UI | Scalar (`@scalar/fastify-api-reference`) | Swagger UI has outdated styling and heavy bundle weight. Scalar is modern, responsive, includes interactive request testing, and supports OpenAPI 3.1 seamlessly. |
| **Rich Text** | Lexical | Tiptap | Lexical (Meta) is powerful but requires substantial boilerplate and custom plugins. Tiptap provides an immediate, battle-tested headless extension ecosystem for markdown and course authoring. |
| **Drag & Drop** | `@hello-pangea/dnd` | `@dnd-kit` | `@hello-pangea/dnd` is an unmaintained fork of `react-beautiful-dnd`. `@dnd-kit` is modern, modular, accessible, and supports arbitrary layout hierarchies. |

---

## 8. Summary of Technical Alignment

This technology stack specification provides the definitive guide for implementing **Milestones M0 and M1**. 

By combining:
1. Fastify + PostgreSQL + Drizzle ORM for the backend core,
2. Next.js + React 19 + Tailwind CSS + shadcn/ui for the frontend interface,
3. Better Auth for unified identity and organization membership, and
4. Next.js proxy rewrites for same-origin local development,

the team achieves maximum developer ergonomics, high performance, and absolute tenant isolation without operational overhead.
