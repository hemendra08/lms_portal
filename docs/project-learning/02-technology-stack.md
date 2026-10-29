# 02 — Technology Stack Deep Architectural Breakdown

> **Audience:** Senior Full-Stack Engineers, System Architects, and Technical Interviewees  
> **Source of Truth:** Verified directly from root `package.json`, `apps/api/package.json`, `apps/web/package.json`, `packages/db/package.json`, and `packages/shared/package.json`.

---

## 1. Complete Dependency & Version Inventory

Every package in this monorepo is pinned to a ratified, production-tested version to guarantee deterministic builds, avoid peer-dependency conflicts, and prevent runtime regressions.

| Category | Technology | Installed Version | Location in LearnSphere | Core Responsibility |
| :--- | :--- | :--- | :--- | :--- |
| **Language** | TypeScript | `^5.7.3` | Monorepo-wide (`tsconfig.base.json`) | Static typing, compilation, contract enforcement |
| **Monorepo Engine** | Turborepo | `^2.4.4` | Root (`turbo.json`) | Pipeline caching, task orchestration, parallel execution |
| **Package Manager** | pnpm | `12.6.0` (`packageManager`) | Root (`pnpm-workspace.yaml`) | Strict symlinked content-addressable dependency storage |
| **Code Health** | Biome | `^1.9.4` | Root (`biome.json`) | Sub-millisecond formatting, import sorting, linting |
| **Backend Framework**| Fastify | `^5.2.1` | `apps/api` | High-throughput HTTP routing, plugin encapsulation |
| **API Validation** | fastify-type-provider-zod | `^4.0.2` | `apps/api` | Inferred static TypeScript types from Zod route schemas |
| **Interactive Docs** | @scalar/fastify-api-reference | `^1.76.0` | `apps/api` (`/docs`) | Modern OpenAPI 3.1 interactive API viewer |
| **OpenAPI Engine** | @fastify/swagger | `^9.9.2` | `apps/api` | Automatic JSON schema & OpenAPI spec generation |
| **Database Engine** | PostgreSQL | `16.x` | `localhost:5432` | Relational storage, ACID transactions, composite constraints |
| **Database Driver** | postgres (postgres.js) | `^3.4.5` | `packages/db/src/client.ts` | High-speed connection pooling & PostgreSQL protocol communication |
| **ORM & Migrations**| Drizzle ORM / Kit | `^0.39.3` / `^0.30.4` | `packages/db` | Typed SQL query building and code-first SQL migrations |
| **Authentication** | Better Auth | `^1.7.12` | `apps/api` & `apps/web` | Session management, password hashing, organization bridge |
| **Data Contracts** | Zod | `^3.24.2` | `packages/shared` | Runtime validation for HTTP bodies, queries, and responses |
| **Frontend Framework**| Next.js | `15.1.7` | `apps/web` | React App Router, SSR, nested `/t/[tenantSlug]` layouts |
| **UI Library** | React & React DOM | `^19.0.0` | `apps/web` | Component tree rendering, modern hooks, concurrency |
| **CSS Framework** | Tailwind CSS | `^3.4.17` | `apps/web` | Utility-first responsive styling and theme tokens |
| **UI Primitives** | Radix UI / shadcn/ui | Radix `^1.3.x` - `^2.2.x` | `apps/web/src/components/ui` | Accessible unstyled primitives (Dialog, Dropdown, Avatar) |
| **Client State / Cache**| TanStack Query | `^5.66.0` | `apps/web/src/lib/*-query.ts` | Asynchronous server state caching, deduping, cache flush |
| **Drag & Drop** | @dnd-kit/core & sortable | `^6.3.1` / `^10.0.0` | `apps/web` (Curriculum builder) | Accessible keyboard and pointer drag-and-drop reordering |
| **Automated Testing**| Vitest | `^3.0.5` | Monorepo-wide (135 tests) | Lightning-fast ESM unit and integration testing harness |

---

## 2. Deep Dive: Layer-by-Layer Technology Analysis

### 2.1 TypeScript (`^5.7.3`)

- **What it is:** A statically typed superset of JavaScript that compiles down to plain JavaScript.
- **Why it is used:** JavaScript is dynamically typed, meaning a typo like `user.tenatId` would only crash at runtime when an actual customer clicks a button. TypeScript catches this at compile time.
- **Where we use it:** Configured centrally in [`tsconfig.base.json`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/tsconfig.base.json) and extended by all apps and packages with `"strict": true`, `"exactOptionalPropertyTypes": true`, and `"noUncheckedIndexedAccess": true`.
- **What happens without it:** Cross-package contract changes (e.g. changing `isCorrect` to `correct` in quiz schemas) would cause silent API communication failures and runtime 500 errors.
- **Alternatives:** Plain JavaScript, Flow, JSDoc with type-checking.
- **Tradeoffs:** Requires compilation step (`tsc`); minor developer friction when constructing complex generic types.
- **Interview Question:** *"Why enable `exactOptionalPropertyTypes` and `noUncheckedIndexedAccess` in an enterprise LMS?"*  
  *Answer:* Because in multi-tenant systems, distinguishing between `{ field: undefined }` (explicitly set to undefined) and `{}` (omitted key) is critical for partial SQL updates (PATCH endpoints). `noUncheckedIndexedAccess` forces developers to explicitly handle the `undefined` possibility when indexing arrays or maps, preventing catastrophic `Cannot read properties of undefined` crashes.

---

### 2.2 Fastify 5 (`^5.2.1`)

- **What it is:** An enterprise-grade, high-performance Node.js web server framework with a robust plugin architecture.
- **Why it is used:** Standard Express is largely unmaintained, slow, lacks built-in schema compilation, and has cumbersome async error handling. Fastify is up to **4x faster than Express**, natively supports async/await, and provides clean request lifecycle hooks (`onRequest`, `preHandler`, `onResponse`).
- **Where we use it:** [`apps/api/src/app.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/app.ts) creates the Fastify application, registers security plugins (Helmet, CORS, Cookie, Multipart), and mounts domain route modules.
- **How it works conceptually:** Fastify organizes route handling as a state machine pipeline:
  $$\text{Incoming TCP} \rightarrow \text{onRequest} \rightarrow \text{preParsing} \rightarrow \text{preValidation} \rightarrow \text{preHandler} \rightarrow \text{Handler} \rightarrow \text{onSend} \rightarrow \text{onResponse}$$
  We attach our session lookup to `onRequest` and our tenant resolution to `preHandler`.
- **Alternatives:** Express, NestJS, Koa, Hono.
- **Tradeoffs:** Smaller ecosystem than Express, but vastly superior developer ergonomics and speed.
- **Interview Question:** *"Why use Fastify hooks over standard Express middleware for multi-tenancy?"*  
  *Answer:* Fastify's encapsulated plugin architecture allows routes to inherit scoped hooks without leaking into sibling plugins. Furthermore, Fastify lifecycle hooks (`onRequest`, `preHandler`) have explicit execution ordering, guaranteeing that session authentication completes before tenant membership verification runs.

---

### 2.3 PostgreSQL 16 & Drizzle ORM (`^0.39.3`)

- **What it is:** PostgreSQL 16 is a world-class open-source relational database. Drizzle ORM is a lightweight, zero-overhead TypeScript ORM that mirrors pure SQL.
- **Why it is used:** Traditional ORMs like Prisma generate heavy query engines (Rust binaries), run slow hidden queries, and make raw SQL optimization difficult. Drizzle is a **thin TypeScript wrapper over SQL**: if you know SQL, you already know Drizzle.
- **Where we use it:**
  - Client and connection pooling: [`packages/db/src/client.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/db/src/client.ts)
  - Table schemas: [`packages/db/src/schema/*.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/db/src/schema)
  - 11 generated SQL migrations: `packages/db/drizzle/*.sql`
- **Driver Selection (`postgres.js`):** We use `postgres` by porsager rather than `node-postgres` (`pg`) because `postgres.js` is the fastest driver in the Node.js ecosystem, supports pipelining, and natively parses JSONB types.
- **Tradeoffs:** Drizzle requires you to understand SQL (it will not hide joins or schema constraints behind magic relationships). For senior engineers, this is a feature, not a drawback.
- **Interview Question:** *"Why choose Drizzle ORM over Prisma in a multi-tenant platform?"*  
  *Answer:* Prisma's engine adds latency and lacks native support for composite foreign keys that reference non-primary unique pairs across shared tables. Drizzle compiles directly to lean, single SQL queries without hidden overhead and allows precise definitions of composite engine-level foreign keys `(tenant_id, course_id)`.

---

### 2.4 Next.js 15 (`15.1.7`) & React 19 (`^19.0.0`)

- **What it is:** Next.js is a full-stack React framework providing App Router, Server Components, layout nesting, and optimized build pipelines.
- **Why it is used:** The App Router directory structure perfectly mirrors LearnSphere's tenant hierarchy:
  `apps/web/src/app/t/[tenantSlug]/courses/[courseId]/learn/page.tsx`
  Layouts (`layout.tsx`) wrap tenant pages so the header, sidebar, and tenant switcher stay mounted while the inner view updates smoothly.
- **Local Proxy Rewrites:** In [`apps/web/next.config.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/next.config.ts), Next.js automatically rewrites `/api/*` to `http://localhost:4000/api/*`. This allows the browser to communicate with Next.js on port 3000, while session cookies are seamlessly passed to Fastify on port 4000 without CORS errors or third-party cookie restrictions.
- **Alternatives:** Vite + React SPA, Remix/React Router 7, Nuxt.js.
- **Tradeoffs:** Next.js 15 has strict Server/Client Component boundaries; client hooks (`useState`, `useSession`, `useQuery`) must live in files marked with `'use client'`.

---

### 2.5 Better Auth (`^1.7.12`)

- **What it is:** A modern, TypeScript-first authentication framework designed for multi-organization and SaaS applications.
- **Why it is used:** Older auth libraries (NextAuth/Auth.js) are notoriously difficult to decouple from Next.js when using a separate Fastify backend. Better Auth runs seamlessly inside Fastify via its Drizzle adapter:
  [`apps/api/src/plugins/auth.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/plugins/auth.ts)
- **Cookie Security:** Better Auth creates cryptographically signed session tokens and transmits them in `HttpOnly`, `SameSite=Lax`, `Path=/` cookies. JavaScript running in the browser cannot read or steal the session token, eliminating XSS session hijacking.
- **Alternatives:** Auth0, Clerk, Supabase Auth, NextAuth, Lucia (deprecated).
- **Tradeoffs:** Better Auth is newer than Auth0, but self-hosted with zero per-user SaaS subscription costs.

---

### 2.6 Zod (`^3.24.2`) & Shared Contracts

- **What it is:** A TypeScript-first schema declaration and runtime validation library.
- **Why it is used:** TypeScript types vanish when compiled to JavaScript. At runtime, an attacker can send `{ title: 12345, passingScore: "hacked" }`. Zod checks the incoming JSON payload at runtime, throws clean 400 Bad Request validation errors if invalid, and guarantees that only sanitized data enters our services.
- **Single Source of Truth:** We define schemas in [`packages/shared/src/`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/shared/src/). Both the Fastify backend and the Next.js frontend import the exact same Zod schemas!
  - Frontend: Validates forms using `react-hook-form` + `@hookform/resolvers/zod`.
  - Backend: Validates routes using `fastify-type-provider-zod`.
  - OpenAPI: Generates interactive Swagger documentation automatically from the same schema.

---

### 2.7 TanStack Query 5 (`^5.66.0`)

- **What it is:** An asynchronous state management and server-state caching library for React.
- **Why it is used:** Prevents duplicate network requests, manages background fetching, handles loading and error states, and caches API responses.
- **Tenant Isolation Critical Feature:** When a user switches organizations in the UI header dropdown, [`apps/web/src/components/navigation/tenant-switcher.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/components/navigation/tenant-switcher.tsx) immediately executes:
  ```typescript
  queryClient.clear();
  ```
  This immediately purges in-memory cached courses, grades, quizzes, and rosters from the old organization, preventing visual data bleed.

---

### 2.8 Tailwind CSS (`^3.4.17`) & shadcn/ui

- **What it is:** Tailwind CSS is a utility-first CSS framework. `shadcn/ui` is a collection of accessible, copy-paste React components built on top of Radix UI primitives.
- **Why it is used:** Unlike component libraries like Material UI or Ant Design which bundle heavy stylesheets and rigid design rules, `shadcn/ui` lives directly in your project (`apps/web/src/components/ui/`). You own 100% of the code, have complete control over styling, and avoid bloated runtime CSS-in-JS libraries.

---

### 2.9 Turborepo (`^2.4.4`) & pnpm (`12.6.0`)

- **What it is:** `pnpm` is an efficient, content-addressable package manager. Turborepo is a high-speed build system for JavaScript/TypeScript monorepos.
- **Why it is used:**
  - `pnpm`: Uses hard links and symlinks to prevent duplicate node_modules across workspaces, saving gigabytes of disk space and preventing phantom dependencies.
  - `turbo`: Orchestrates tasks (`build`, `test`, `lint`, `typecheck`). If source code hasn't changed, Turborepo replays cached outputs in **0.1 seconds**.

---

### 2.10 Vitest (`^3.0.5`)

- **What it is:** A blazing-fast, Vite-native unit and integration test runner.
- **Why it is used:** Traditional Jest requires complex Babel transforms to understand modern TypeScript and ESM packages. Vitest executes TypeScript natively with instant startup times.
- **Where we use it:** Runs our entire **135-test suite** across the monorepo via `pnpm test`. Fastify's `app.inject()` allows integration tests to execute against the real Fastify server and real PostgreSQL database in milliseconds without binding to a physical network port.

---

## 3. Technology Selection Matrix & Comparison

| Technology Chosen | Evaluated Alternative | Key Decision Factor |
| :--- | :--- | :--- |
| **Fastify 5** | Express.js | 4x higher request throughput, native schema compilation, built-in async error handling |
| **Drizzle ORM** | Prisma | Zero runtime overhead, clean SQL output, native composite foreign keys |
| **Next.js 15 App Router**| Vite SPA | Server-side rendering, nested layout preservation, built-in development API proxy |
| **Better Auth** | NextAuth / Auth.js | Decoupled backend architecture; Better Auth lives naturally inside Fastify |
| **TanStack Query** | Redux Toolkit | Zero boilerplate; specialized for server-state caching, loading states, and deduplication |
| **shadcn/ui + Tailwind** | Material UI (MUI) | Unstyled accessible Radix primitives; full code ownership; zero CSS-in-JS runtime tax |
| **Vitest** | Jest | Instant ESM & TypeScript compilation; native integration with monorepo tooling |

---

## 4. Summary & Next Step

Every single dependency in LearnSphere was deliberately chosen to serve a specific architectural purpose: type safety, multi-tenant isolation, lightning speed, and radical simplicity.

Ready to explore where every file and folder lives in the repository? Proceed to [`03-repository-structure.md`](./03-repository-structure.md)!
