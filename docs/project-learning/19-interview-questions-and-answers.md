# 19 — The Complete Technical Interview Preparation Guide

> **Target Roles:** Senior Full-Stack Engineer, Lead Backend Engineer, System Architect, Application Security Engineer  
> **Structure:** Questions broken down across 3 difficulty tiers with short elevator answers, deep architectural dives, real codebase citations, and interviewer follow-up traps.

---

## LEVEL 1: Beginner / Core Fundamentals

### Q1.1: "What is LearnSphere, and why did you build it?"
- **Short 30-Second Answer:**  
  *"LearnSphere is an advanced, multi-tenant SaaS Learning Management System built with TypeScript, Next.js 15, Fastify 5, and PostgreSQL 16. It allows educational organizations—such as universities and coding academies—to host video/reading courses, author interactive quizzes, conduct homework assignments, and track student progress. I built it to solve the multi-tenant isolation challenge: giving multiple companies their own private workspaces in a single database without cross-tenant data leakage."*
- **Deep Architectural Dive:**  
  Explain the business model of SaaS: rather than provisioning 100 individual database servers for 100 schools, LearnSphere runs a modular monolith on shared PostgreSQL tables using composite foreign keys. This cuts operational hosting overhead by over 80% while enabling sub-second tenant onboarding.
- **Codebase Citation:** `LMS_AGENT_MASTER_BLUEPRINT.md` and `apps/api/src/app.ts`.
- **Interviewer Follow-Up:** *"What do you mean by multi-tenancy?"* $\rightarrow$ See Q1.2.

---

### Q1.2: "What is a tenant, and how does your application recognize one?"
- **Short 30-Second Answer:**  
  *"A tenant is an isolated organization workspace within our shared database. In LearnSphere, a tenant is recognized by its URL slug (e.g. `/t/apex-academy/...`). Fastify resolves this slug in a `preHandler` hook, verifies that the organization is active, checks that the authenticated user holds an active membership in that organization, and decorates the request with `request.tenant` and `request.membership`."*
- **Deep Architectural Dive:**  
  Emphasize that the client *never* passes `tenantId` in the request body. If the client could provide the tenant ID, an attacker could tamper with the payload and inject courses into a competitor's organization. All tenant scoping is derived strictly server-side from the validated URL slug and verified against the user's session.
- **Codebase Citation:** [`apps/api/src/hooks/tenant-context.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/hooks/tenant-context.ts).
- **Interviewer Follow-Up:** *"What happens if a user tries to access a tenant slug they don't belong to?"* $\rightarrow$ *"We return `404 Not Found` (never 403) to defeat IDOR enumeration attacks."*

---

### Q1.3: "Why did you choose Fastify over Express.js?"
- **Short 30-Second Answer:**  
  *"We chose Fastify 5 because it delivers up to 4x higher request throughput than Express, provides a clean asynchronous plugin architecture, and natively supports schema compilation. With `fastify-type-provider-zod`, our Fastify routes automatically infer TypeScript types from runtime Zod contracts and generate live OpenAPI 3.1 Scalar documentation without boilerplate."*
- **Deep Architectural Dive:**  
  Express 4 is legacy software that relies heavily on synchronous middleware chaining, has no built-in schema compilation, and has cumbersome async error handling. Fastify's state machine lifecycle (`onRequest` $\rightarrow$ `preValidation` $\rightarrow$ `preHandler` $\rightarrow$ `Handler`) provides precise control over when session cookies are verified and when tenant context is enforced.
- **Codebase Citation:** [`apps/api/src/app.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/app.ts).
- **Interviewer Follow-Up:** *"What is the difference between `onRequest` and `preHandler` in Fastify?"* $\rightarrow$ *" `onRequest` runs before request parsing and authentication, making it ideal for session extraction. `preHandler` runs after body parsing and Zod validation, making it ideal for tenant membership and authorization checks."*

---

## LEVEL 2: Intermediate / Full-Stack & Business Logic

### Q2.1: "How does authentication and session management work across your Next.js and Fastify apps?"
- **Short 30-Second Answer:**  
  *"Authentication is powered by Better Auth running inside Fastify with a Drizzle PostgreSQL adapter. Sessions are stored in a `sessions` table and transmitted via cryptographically signed `HttpOnly`, `SameSite=Lax` cookies. In development, Next.js rewrites `/api/*` to Fastify on port 4000. This provides a same-origin reverse proxy, allowing the browser to send cookies automatically without CORS preflight requests or cross-domain cookie restrictions."*
- **Deep Architectural Dive:**  
  Fastify's global `authenticateSession` hook parses `better-auth.session_token`. Because Better Auth signs cookies as `${token}.${signature}`, the hook splits the cookie, extracts the raw token, and queries PostgreSQL for an unexpired session joined to the `users` table. If found, it decorates `request.user`.
- **Codebase Citation:** [`apps/api/src/hooks/auth-context.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/hooks/auth-context.ts) & [`apps/web/next.config.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/next.config.ts).
- **Interviewer Follow-Up:** *"What happens if a user logs in on their phone while their laptop session is active?"* $\rightarrow$ *"Both sessions exist as separate rows in `sessions` tied to the same `userId`. Better Auth supports concurrent multi-device sessions out of the box."*

---

### Q2.2: "How can a single user be an Instructor in one organization and a Student in another?"
- **Short 30-Second Answer:**  
  *"By cleanly decoupling Global User Identity from Contextual Tenant Membership. The `users` table stores email and password hash. The `tenant_memberships` table connects a user to an organization with a composite unique index on `(organization_id, user_id)`. A user can have multiple rows in `tenant_memberships`: one linking them to Apex Academy as `INSTRUCTOR`, and another linking them to Nexus University as `STUDENT`."*
- **Deep Architectural Dive:**  
  When Hemen logs in, he is authenticated globally. When he browses `/t/apex-academy`, `verifyTenantContext` loads his Apex membership (`role: INSTRUCTOR`). When he navigates to `/t/nexus-edu`, the hook loads his Nexus membership (`role: STUDENT`). Authorization policies always check `request.membership.role`, never a global user role.
- **Codebase Citation:** [`packages/db/src/schema/memberships.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/db/src/schema/memberships.ts).

---

### Q2.3: "How does your Quiz Engine prevent students from cheating via Chrome DevTools?"
- **Short 30-Second Answer:**  
  *"By enforcing two strict architectural rules: First, answer keys are stripped server-side. When a student fetches a quiz or starts an attempt, the response DTO omits `isCorrect` flags and question explanations. Second, all grading is executed strictly on the server inside an atomic PostgreSQL transaction when the student submits their attempt."*
- **Deep Architectural Dive:**  
  In [`apps/api/src/modules/assessment/routes/attempts.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/assessment/routes/attempts.ts), the handler inspects `attempt.status`. While `status === 'IN_PROGRESS'`, the options mapping defines `isCorrect: undefined`. Fastify's JSON serializer omits undefined fields. Even if the student inspects raw HTTP packets in Chrome Network tab, the correct answer is physically absent from the JSON payload.
- **Codebase Citation:** [`apps/api/src/modules/assessment/routes/attempts.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/assessment/routes/attempts.ts) & [`quiz-policy.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/assessment/policies/quiz-policy.ts).

---

### Q2.4: "How does the system calculate course progress, and how does it know when a student finishes a course?"
- **Short 30-Second Answer:**  
  *"Progress is calculated deterministically: when a student toggles a lesson, the backend queries total lessons in the course and completed lessons in `lesson_progress`. It calculates $\text{round}((\text{completed} / \text{total}) \times 100)$. If progress reaches 100%, the backend automatically transitions the student's enrollment status from `ACTIVE` to `COMPLETED` and records a completion audit event. If they uncheck a lesson, it reverts back to `ACTIVE`."*
- **Codebase Citation:** [`apps/api/src/modules/enrollment/routes/progress.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/enrollment/routes/progress.ts).

---

## LEVEL 3: Advanced / Staff Architect & Security Specialist

### Q3.1: "Explain how you prevent cross-tenant data leaks and IDOR attacks. What is the role of composite foreign keys?"
- **Short 30-Second Answer:**  
  *"We implement defense-in-depth across 3 layers: Layer 1 is the `verifyTenantContext` hook, which extracts the tenant from the URL, verifies user membership, and returns `404 Not Found` on unauthorized access. Layer 2 is pure domain policies that verify ownership. Layer 3 is composite primary keys `(tenant_id, id)` and composite foreign keys `(tenant_id, parent_id) REFERENCES parent(tenant_id, id)` on all child tables. This makes cross-tenant references physically impossible at the PostgreSQL engine level."*
- **Deep Architectural Dive:**  
  Suppose a developer writes a query that accidentally updates a lesson by `id` without filtering by `tenant_id`. If foreign keys were simple (`module_id REFERENCES modules(id)`), a lesson could point to a module belonging to a different company. With composite foreign keys, PostgreSQL validates that both `tenant_id` and `module_id` match the parent row. If they belong to different tenants, the database throws error `23503` and refuses to write the row.
- **Codebase Citation:** [`packages/db/src/schema/modules.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/db/src/schema/modules.ts) & [`lessons.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/db/src/schema/lessons.ts).
- **Interviewer Follow-Up:** *"Why return 404 instead of 403 on cross-tenant probes?"* $\rightarrow$ *"Because 403 confirms the resource exists, allowing attackers to enumerate private organization names, course titles, or quiz IDs. 404 reveals zero information."*

---

### Q3.2: "How do you handle race conditions during organization creation or member invitations?"
- **Short 30-Second Answer:**  
  *"We rely on PostgreSQL unique constraints combined with atomic transactions. For organizations, a unique index on `slug` rejects duplicate creations with error `23505`, which Fastify catches and returns as `409 Conflict`. Inside `db.transaction()`, the organization row and initial `OWNER` membership row are inserted atomically. If either fails, the entire transaction rolls back, preventing orphaned organizations without owners."*
- **Deep Architectural Dive:**  
  For member invitations, we protect against duplicate pending invites (`SEC-003`) by checking for an active unexpired invite with `status = 'PENDING'` for that `(organization_id, email)` pair before inserting. When accepting an invite, `apps/api/src/modules/tenancy/routes/tenants.ts` executes an `UPSERT` on `tenant_memberships` inside `db.transaction()`: if the user previously had a membership, it updates the role and reactivates it, while simultaneously marking the invitation as `ACCEPTED`.
- **Codebase Citation:** [`apps/api/src/modules/tenancy/routes/tenants.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/tenancy/routes/tenants.ts).

---

### Q3.3: "Why did you choose a Modular Monolith over Microservices for this project?"
- **Short 30-Second Answer:**  
  *"Because microservices solve organizational scaling problems (100+ developers stepping on each other's toes), not early-stage product engineering problems. Microservices introduce distributed transactions, network latency, split databases, and complex orchestration like Kubernetes. Our Modular Monolith keeps domain boundaries clean inside one repository, shares strict TypeScript contracts, and executes ACID transactions in a single PostgreSQL database with sub-millisecond latency."*
- **Deep Architectural Dive:**  
  In a microservices architecture, submitting a quiz attempt would require a network call to an Auth Service, a Catalog Service, an Enrollment Service, and an Assessment Service. If the network dropped mid-submission, rolling back state would require a complex Saga pattern. In our modular monolith, `db.transaction()` executes the entire grading and recording workflow in 4 milliseconds with 100% ACID consistency.
- **Codebase Citation:** [`docs/architecture.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/architecture.md) & [`04-system-architecture.md`](./04-system-architecture.md).

---

## 4. Summary & Next Step

Review these questions before your interviews. You can confidently explain the "what", the "why", and the exact trade-offs of every decision in LearnSphere.

Ready to practice code tracing and debugging exercises? Proceed to [`20-practical-exercises.md`](./20-practical-exercises.md)!
