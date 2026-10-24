# LearnSphere LMS — Architectural & Product Blueprint Review

> **Document:** Comprehensive Technical & Architectural Blueprint Review  
> **Status:** Completed & Pending Architectural Sign-off  
> **Author:** Senior Software Architect, Product Architect & Tech Lead  
> **Target Document:** `LMS_AGENT_MASTER_BLUEPRINT.md` (v2.0)  
> **Date:** October 2026  

---

## 1. Executive Summary

This document presents a rigorous architectural, product, and technical review of the **LearnSphere Multi-Tenant Learning Management System (LMS) Master Blueprint**. 

LearnSphere is designed as a multi-tenant platform capable of serving independent educational institutions, academies, and enterprise organizations from a single application codebase and shared infrastructure. The blueprint establishes a strong foundation with an emphasis on local development, rapid feedback cycles, and multi-tenancy as a Day-1 invariant.

### Primary Verdict
The blueprint is exceptionally well-targeted in its discipline—explicitly deferring premature cloud infrastructure, Kubernetes, microservices, and live payment processing. However, before proceeding with implementation (Milestones M0 and M1), several **critical architectural ambiguities, entity-model disconnects, and tenancy isolation risks** must be resolved. 

This review provides:
1. An architectural assessment of the proposed stack and patterns.
2. An exhaustive gap analysis covering missing requirements, inconsistencies, and isolation hazards.
3. A prioritized feature roadmap categorized into **BUILD NOW**, **BUILD NEXT**, **LATER**, and **FUTURE**.
4. Formal recommendations and sensible defaults for all open architectural decisions.

---

## 2. Blueprint Synthesis: Goals, Stack, & Core Architecture

### 2.1 Core Product Vision
LearnSphere provides multi-tenant learning operations across three operational tiers:
- **Platform Tier:** Global tenant lifecycle management (provisioning, status suspension, platform health metadata).
- **Tenant Administration Tier:** Tenant-level governance (member invitations, role assignments, branding, catalog governance).
- **Learning & Content Tier:** Hierarchical course authoring (courses, modules, lessons), assessment delivery (MCQ quizzes), enrollment lifecycle, and deterministic progress tracking.

### 2.2 Technology Stack Evaluation

| Technology Layer | Blueprint Choice | Technical Assessment & Lead Verdict |
| :--- | :--- | :--- |
| **Language** | TypeScript (Strict) | **Approved.** Shared types between backend contracts and frontend UI eliminate serialization drift. |
| **Frontend Framework** | Next.js (App Router, React 19/18) | **Approved.** Clean routing hierarchy matching `/t/[tenantSlug]/...` path patterns. |
| **Backend Framework** | Fastify | **Approved.** High performance, plugin architecture, lifecycle hooks (`onRequest`, `preHandler`) ideal for tenant context injection. |
| **Database** | PostgreSQL | **Approved.** Essential for relational constraints, transactional scoring, and future RLS support. |
| **Data Access** | Drizzle ORM + drizzle-kit | **Approved.** SQL-like transparency, explicit schema, avoids Prisma query-engine overhead and connection pool exhaustion. |
| **Authentication** | Better Auth + Organization Plugin | **Conditional Approval.** Strong library, but canonical mapping between Better Auth's `organization` and the domain `tenants` model requires strict alignment (see Section 3.1). |
| **API Contract & Validation**| REST + OpenAPI + Zod | **Approved.** Shared Zod schemas in a contracts package provide compile-time and runtime safety across both boundaries. |
| **UI System** | Tailwind CSS + shadcn/ui + Radix | **Approved.** Zero-runtime overhead, accessible primitives, easily themeable per tenant in Phase NEXT. |
| **Client State / Fetching** | TanStack Query | **Approved.** Robust cache invalidation when switching tenant contexts. |
| **Testing** | Vitest + Integration Tests | **Approved.** Fast execution for automated multi-tenant isolation verification suites. |

---

## 3. Gap Analysis, Inconsistencies, & Architectural Risks

### 3.1 Inconsistencies and Schema Duplications

1. **Better Auth Organization vs. Domain `tenants` Entity:**
   - *Conflict:* The blueprint specifies Better Auth's organization plugin, which ships with built-in tables (`organization`, `member`, `invitation`), while Section 6 of the blueprint defines custom tables: `tenants`, `tenant_memberships`, and `users`.
   - *Architectural Risk:* Maintaining two parallel tables for organizations and memberships leads to synchronization lag, double writes, or conflicting sources of truth for user roles.
   - *Resolution:* Establish Better Auth's `organization` and `member` tables as the underlying physical identity schema, or configure Better Auth to map directly to `tenants` and `tenant_memberships`. A single canonical ID must be referenced by all child business entities (`courses`, `enrollments`, etc.).

2. **Quiz Hierarchy: Course-Level vs. Module-Level:**
   - *Conflict:* Section 2 specifies "Course → modules → lessons", and Section 6 defines `quizzes` referencing `course_id` directly (`quizzes.course_id`). However, Section 10 describes the UI workflow as "module/lesson builder; quiz editor", and modern LMS pedagogy places quizzes inside specific learning modules.
   - *Resolution:* For P0, link `quizzes` to `courses` directly with an optional `module_id` foreign key. This supports both end-of-course exams and module-specific milestone checks.

3. **Progress Tracking Incompleteness:**
   - *Conflict:* Section 6 provides `lesson_progress` but omits `quiz_progress` or quiz completion status from the course completion calculation.
   - *Resolution:* A unified `learning_progress` abstraction or an explicit `quiz_attempts.result = 'PASSED'` check must be integrated into the course progress computation engine.

4. **File Naming & Workspace Cleanliness:**
   - *Conflict:* The repository currently contains `LMS_AGENT_MASTER_BLUEPRINT (1).md` instead of the canonical `LMS_AGENT_MASTER_BLUEPRINT.md`.
   - *Resolution:* Rename or normalize to `LMS_AGENT_MASTER_BLUEPRINT.md` and initialize the standard directory structure.

---

### 3.2 Missing Technical & Functional Requirements

1. **Data Leakage via HTTP 403 vs. 404:**
   - *Vulnerability:* If User A (Tenant A) requests `/tenants/tenant-a/courses/{tenant-b-course-id}` and the server returns `403 Forbidden`, the system confirms that `tenant-b-course-id` exists in another tenant.
   - *Mitigation:* The API must return `404 Not Found` for any resource not found within the resolved tenant context, completely preventing tenant enumeration and cross-tenant identifier probing.

2. **Database Engine Isolation Invariants (Composite Foreign Keys):**
   - *Vulnerability:* Relying solely on `WHERE tenant_id = ?` in application queries leaves the database vulnerable to developer error (e.g., creating a lesson under Tenant A that points to a module belonging to Tenant B).
   - *Mitigation:* Enforce composite unique constraints and composite foreign keys in PostgreSQL:
     ```sql
     -- Example: Course Module must match Course's tenant
     FOREIGN KEY (tenant_id, course_id) REFERENCES courses(tenant_id, id) ON DELETE CASCADE
     -- Example: Lesson must match Module's tenant
     FOREIGN KEY (tenant_id, module_id) REFERENCES course_modules(tenant_id, id) ON DELETE CASCADE
     ```
     This enforces tenant isolation at the database storage engine layer regardless of application bugs.

3. **Local Development BFF / Cookie & CORS Architecture:**
   - *Vulnerability:* The Next.js frontend (e.g., `localhost:3000`) and Fastify backend (e.g., `localhost:4000`) operate as distinct origins in the browser. Using cross-origin cookies with `SameSite=None` locally is fragile and deviates from production setups.
   - *Mitigation:* Configure Next.js rewrites in `apps/web/next.config.ts`:
     ```ts
     async rewrites() {
       return [{ source: '/api/:path*', destination: 'http://localhost:4000/api/:path*' }];
     }
     ```
     This makes all API calls same-origin (`/api/...`), allows standard `HttpOnly; SameSite=Lax` session cookies, eliminates CORS complexity, and mirrors production reverse-proxy routing.

4. **Fastify Request Lifecycle & Tenant Context Injection:**
   - *Requirement:* Fastify requires a typed request context hook. We must establish an explicit middleware sequence:
     1. `onRequest`: Authenticate session token / cookie; attach `req.user`.
     2. `preHandler`: Resolve `:tenantSlug` from route params; verify active tenant and active user membership; attach `req.tenant` and `req.membership`.
     3. If `:tenantSlug` is invalid or membership is inactive/missing, fail immediately with `404` or `401`.

5. **Soft Deletes vs. Hard Deletes Policy:**
   - *Requirement:* Hard-deleting courses, modules, or users cascades into historical enrollments, quiz attempts, and audit logs. A standard `deleted_at` (soft delete) or explicit `status = 'ARCHIVED'` pattern must be enforced across all tenant entities.

---

### 3.3 Unnecessary Complexity & YAGNI Pruning

1. **Premature PostgreSQL Row Level Security (RLS):**
   - *Assessment:* The blueprint mentions RLS as an optional line of defense.
   - *Recommendation:* **Defer RLS in Phase NOW.** In Node.js connection pooling, RLS requires setting and resetting session variables (`SET LOCAL app.current_tenant_id`) on every pooled connection checkout. Misconfigurations frequently result in connection pool state leaks. Enforce strict repository-level tenant scoping and composite foreign keys first.
2. **Complex External RBAC Engines:**
   - *Assessment:* Avoid Casbin, Cerbos, or external policy engines.
   - *Recommendation:* Implement lightweight, deterministic TypeScript domain policies (`canEditCourse(membership, course)`).
3. **Overcomplicated Monorepo Tooling:**
   - *Assessment:* Complex monorepo managers (Nx, Turborepo pipeline orchestration) add configuration bloat for local prototyping.
   - *Recommendation:* Use native `pnpm workspaces` with three simple workspaces (`apps/web`, `apps/api`, `packages/contracts`).

---

## 4. Feature Prioritization Matrix

Features are strictly categorized according to the project's local prototype objectives and production boundaries:

```mermaid
flowchart LR
    NOW["BUILD NOW (P0)\nCore Multi-Tenant Engine\nLocal Interactive LMS"]
    NEXT["BUILD NEXT (P1)\nPedagogy & Operations\nGrading, Reports, Certs"]
    LATER["LATER (P2)\nCommercial & Integrations\nSSO, Payments, Media CDN"]
    FUTURE["FUTURE (P3)\nInfrastructure & AI\nScale, CI/CD, Agentic AI"]

    NOW --> NEXT --> LATER --> FUTURE
```

### 4.1 BUILD NOW (Priority 0 — Core Prototype MVP)
*Goal: A demonstrable, locally runnable multi-tenant LMS with verified data isolation, real database persistence, and end-to-end interactive UI.*

| Feature ID | Module | Capability Description | Technical Invariant |
| :--- | :--- | :--- | :--- |
| **T01** | Tenancy | Platform Admin Tenant CRUD (Create, List, Suspend, Archive) | Isolated platform routes; status changes take effect immediately |
| **T02** | Tenancy | Server-side Tenant Context Resolution (`/t/:tenantSlug`) | 100% server-enforced; denies cross-tenant access with 404 |
| **T03** | Tenancy | Tenant Identity & Metadata (Name, slug, active status) | Unique slug constraint; immutable tenant ID |
| **T04** | Identity | Multi-Tenant Membership (One user, independent roles across tenants) | `(tenant_id, user_id)` unique composite key |
| **I01** | Identity | Local Authentication (Sign-up, sign-in, secure password hashing, session lifecycle) | HttpOnly secure session cookies via Better Auth |
| **I02** | Identity | Tenant-Scoped RBAC (Platform Admin, Tenant Admin, Instructor, Learner) | Role verified against active membership on each request |
| **I03** | Identity | Tenant Member Management (Tenant admin adds/invites members locally) | Membership creation scoped strictly to current tenant |
| **C01** | Catalog | Course Management (Create, edit, draft/publish lifecycle, archive) | Courses carry immutable `tenant_id` and instructor membership ID |
| **C02** | Catalog | Course Hierarchy (Courses → Modules → Lessons) | Composite foreign keys enforce cross-module tenant integrity |
| **C03** | Catalog | Lesson Content (Structured text/markdown, external resource links) | Safe markdown rendering; sanitized client display |
| **E01** | Enrollment | Course Enrollment (Self-enrollment on published courses, admin assignment) | Unique composite `(tenant_id, course_id, learner_id)` |
| **E02** | Enrollment | Progress Tracking (Lesson completion tracking, course progress % calculation) | Server-computed idempotent progress calculations |
| **Q01** | Assessment | MCQ Quiz Engine (Author questions/options, learner attempt, server-side grading) | Answer keys scrubbed from learner APIs until submission |
| **D01** | UX/Dashboard| Role-Specific Dashboards (Platform, Tenant Admin, Instructor, Learner) | Real-time counts filtered strictly by active tenant |
| **U01** | UX/Shell | Interactive App Shell (Tenant switcher, role-based navigation, empty/loading/error states) | Cache invalidation on tenant switch via TanStack Query |
| **A01** | Audit | Baseline Audit Logging (Capture sensitive mutations with actor & tenant) | Append-only audit events table |
| **X01** | Quality | Multi-Tenant Security & Isolation Integration Tests | Automated test suite verifying zero cross-tenant leakage |

---

### 4.2 BUILD NEXT (Priority 1 — Post-MVP Enhancements)
*Goal: Expand educational workflows and administrative depth without altering the core architecture.*

| Feature ID | Module | Capability Description |
| :--- | :--- | :--- |
| **T05** | Tenancy | Tenant Custom Branding (Per-tenant logos, theme colors, portal styling) |
| **C04** | Catalog | Advanced Authoring (Rich text with Tiptap, drag-and-drop reordering with dnd-kit, prerequisites) |
| **Q02** | Assessment | Advanced Quizzes (Question banks, question randomization, timed attempts) |
| **Q03** | Assessment | Assignments & Manual Grading (File submissions, instructor rubrics, grading workflows) |
| **R01** | Reporting | Tenant Analytics & CSV Export (Course completion rates, quiz score distributions) |
| **B01** | Credentials | Digital Certificates (Deterministic PDF generation, unique public verification codes) |
| **N01** | Comms | In-App Notifications (Enrollment notices, quiz results, announcement feeds) |
| **F01** | Community | Course Discussion Forums (Threaded discussions, instructor pinned posts, moderation) |
| **M01** | Governance | Team/Cohort Manager Role (Scoped reporting for enterprise team leads) |
| **V02** | Media | Local Filesystem Upload Adapter (Local disk storage for course assets and assignments) |

---

### 4.3 LATER (Priority 2 — Enterprise & Commercial Readiness)
*Goal: Production SaaS features, enterprise integrations, and monetization.*

| Feature ID | Module | Capability Description |
| :--- | :--- | :--- |
| **T06** | Tenancy | Custom Domains (e.g., `learn.clientcompany.com`) and Dedicated Database routing |
| **I04** | Identity | Enterprise SSO (SAML 2.0 / OIDC, Google/Microsoft Workspace, SCIM provisioning, MFA) |
| **P01** | Commerce | Monetization (Stripe integration, course purchases, subscriptions, invoices, coupons) |
| **V01** | Media | Cloud Object Storage & Streaming (S3/R2 presigned URLs, HLS video transcoding, CDN) |
| **L01** | Virtual Classroom | Live Video Sessions (Zoom / LiveKit integration, attendance tracking) |
| **S01** | Interoperability | Educational Standards (SCORM 1.2/2004, LTI 1.3 Advantage, xAPI/cmi5) |
| **G01** | Engagement | Gamification Engine (XP, badges, streaks, tenant-scoped leaderboards) |
| **J01** | Background Jobs| Redis + BullMQ (Offloaded asynchronous jobs, scheduled reminder emails) |

---

### 4.4 FUTURE (Priority 3 — Cloud Infrastructure, High Scale, & AI)
*Goal: Production operations, enterprise governance, and generative AI agents.*

| Feature ID | Module | Capability Description |
| :--- | :--- | :--- |
| **O01** | Operations | Cloud Deployment (Docker, Kubernetes/ECS, IaC, CI/CD pipelines, secret management) |
| **O02** | Scalability | Distributed Caching, Read Replicas, Global Connection Pooling, High-load SLOs |
| **O03** | Compliance | Enterprise Compliance (SOC2 / GDPR data residency, tenant data export/erasure tooling) |
| **A02** | AI Intelligence | Grounded AI Tutor (RAG over authorized course lessons), Automated Quiz Generation |

---

## 5. Architectural Decisions Requiring Finalization

To ensure uninterrupted implementation in Milestones M0 and M1, the following six Architectural Decision Records (ADRs) are drafted with recommended defaults:

### ADR-001: Multi-Tenant Data Isolation Strategy
- **Context:** We need complete data isolation across tenants using a single PostgreSQL database for local development.
- **Decision:** Use **Shared Database with Discriminator Column (`tenant_id`)** combined with **Engine-Level Composite Foreign Keys**.
- **Alternatives Considered:**
  1. *Schema-per-tenant:* Difficult to manage migrations locally across dynamic tenants; heavy connection overhead.
  2. *Database-per-tenant:* Unmanageable for local prototyping.
  3. *Application-only filtering (Simple `tenant_id` where-clause):* High risk of cross-tenant leakage due to human query omissions.
- **Consequence:** All child tables enforce `FOREIGN KEY (tenant_id, parent_id) REFERENCES parent(tenant_id, id)`. PostgreSQL RLS is deferred to Phase LATER.

### ADR-002: Authentication & Multi-Organization Schema Alignment
- **Context:** Better Auth provides organization capabilities, but we require a domain-specific model for tenants, memberships, and roles.
- **Decision:** **Adopt Better Auth's core authentication (`user`, `session`, `account`) while unifying the tenant model directly with Better Auth's `organization` and `member` tables**. 
- **Mapping:**
  - `tenants` table aliased or mapped 1:1 to Better Auth's `organization`.
  - `tenant_memberships` table mapped 1:1 to Better Auth's `member`, with custom fields for tenant LMS roles (`PLATFORM_ADMIN`, `TENANT_ADMIN`, `INSTRUCTOR`, `LEARNER`).
- **Consequence:** Eliminates sync overhead. The user's active organization ID in the session becomes the authoritative `tenant_id`.

### ADR-003: Client-Backend Communication & Cookie/Proxy Strategy
- **Context:** The Next.js frontend runs on `localhost:3000` and the Fastify backend on `localhost:4000`. Browsers enforce strict cross-origin cookie restrictions.
- **Decision:** **Next.js API Rewrites (Same-Origin Reverse Proxy for Local Development)**.
- **Implementation:** `next.config.ts` rewrites `/api/*` to `http://localhost:4000/api/*`.
- **Consequence:** The frontend talks to `/api/...` as same-origin. Cookies use `SameSite=Lax`, `HttpOnly=true`, and no complex cross-origin CORS configuration is needed.

### ADR-004: Tenant Resolution & Fastify Request Context
- **Context:** Requests must reliably bind to a verified tenant context without relying on insecure client headers.
- **Decision:** **Path-Based Slug Resolution (`/api/v1/tenants/:tenantSlug/...`) with Fastify Lifecycle Decoration**.
- **Flow:**
  1. Fastify `preHandler` hook extracts `:tenantSlug`.
  2. Resolves slug against DB cache.
  3. Verifies that the authenticated `req.user.id` has an `ACTIVE` membership in that tenant.
  4. Decorates `req.tenant` (`id`, `slug`, `status`) and `req.membership` (`role`, `status`).
  5. Any attempt to access another tenant's resource yields `404 Not Found`.

### ADR-005: Authorization Engine (Role Checks vs. Resource Policies)
- **Context:** Role-based checks (`isInstructor`) are insufficient for resource ownership (e.g., an instructor must only edit their *own* courses).
- **Decision:** **Two-Tiered Authorization (RBAC Guard + Domain Resource Policy)**.
- **Implementation:**
  - *Tier 1 (Route Level):* Role check middleware ensures minimum role (e.g., `requireRole(['TENANT_ADMIN', 'INSTRUCTOR'])`).
  - *Tier 2 (Service Level):* Pure policy functions evaluate ownership and state:
    ```ts
    export function canMutateCourse(membership: TenantMembership, course: Course): boolean {
      if (membership.role === 'TENANT_ADMIN') return true;
      if (membership.role === 'INSTRUCTOR' && course.instructorMembershipId === membership.id) return true;
      return false;
    }
    ```

### ADR-006: Learning Progress & Quiz Evaluation Invariants
- **Context:** Progress tracking and quiz grading must be tamper-proof and idempotent.
- **Decision:** **Server-Side Deterministic Grading & Transactional State Progression**.
- **Rules:**
  - Quiz answer keys (`is_correct`) are strictly omitted from client payloads during active attempts.
  - Submitting an attempt computes the score inside a single PostgreSQL transaction, transitioning state `STARTED` → `SUBMITTED` → `GRADED`.
  - Course progress percentage is calculated on-demand or updated via idempotent transactions:
    $$\text{Progress \%} = \left(\frac{\text{Completed Lessons} + \text{Passed Quizzes}}{\text{Total Required Items}}\right) \times 100$$

---

## 6. Open Decisions & Recommended Defaults

| # | Topic | Dilemma | Recommended Sensible Default |
| :- | :--- | :--- | :--- |
| **1** | **User Registration Scope** | Open self-registration vs. Tenant-admin invitation only? | **Default:** Platform Admin & Tenant Admin invite/seed users for P0. No public self-registration without a tenant invite. |
| **2** | **Tenant Provisioning** | Self-serve tenant creation vs. Platform Admin exclusive? | **Default:** Platform Admin exclusive for P0 (`POST /api/v1/platform/tenants`). |
| **3** | **Course Publishing Rights** | Can instructors publish freely, or require admin approval? | **Default:** Tenant Admin can publish directly; Instructors can publish their own assigned courses by default in P0 (configurable per tenant later). |
| **4** | **Enrollment Model** | Open self-enrollment vs. Mandatory admin assignment? | **Default:** Hybrid. Published courses allow learner self-enrollment; Tenant Admins/Instructors can also directly assign learners. |
| **5** | **Quiz Review Policy** | When can learners see correct answers? | **Default:** Only after the attempt is submitted, and only if the quiz has `showFeedbackAfterSubmission = true`. |
| **6** | **Cross-Tenant Visibility** | Can courses be shared across organizations? | **Default:** Absolute Zero. No shared courses, no shared catalogs, no public cross-tenant directory. |
| **7** | **Media Assets (P0)** | Uploaded files vs. Text/URL embeds? | **Default:** Markdown text + external URL embeds (YouTube/Vimeo links) for P0. Avoid binary file uploads until Phase NEXT. |
| **8** | **Session Lifetime** | Token expiry & refresh rotation vs. Session cookies? | **Default:** Better Auth server-managed session cookies with a 7-day rolling sliding window. |
| **9** | **Primary Key Format** | UUIDv7 vs. UUIDv4 vs. CUID2? | **Default:** `UUIDv7` (or standard `gen_random_uuid()` / `cuid2`). UUIDv7 is strongly recommended for ordered database index locality. |
| **10**| **Audit Event Retention** | Sync write vs. Async logging? | **Default:** Synchronous transactional insert for high-impact mutations (tenant creation, membership changes, course publishing, grading). |

---

## 7. Recommended Roadmap for Milestones M0 & M1

With the blueprint review complete, the immediate next steps should focus strictly on the foundational infrastructure:

```mermaid
sequenceDiagram
    autonumber
    participant Dev as Engineering Agent
    participant Skel as Monorepo Skeleton
    participant DB as PostgreSQL + Drizzle
    participant Auth as Better Auth + Fastify
    participant Web as Next.js App Shell

    Note over Dev,Web: Milestone M0: Foundations & Data Plumbing
    Dev->>Skel: Initialize pnpm workspace (apps/web, apps/api, packages/contracts)
    Dev->>DB: Define Drizzle schema with composite tenant keys & seed scripts
    Dev->>Auth: Configure Fastify + Better Auth + Next.js Proxy Rewrites

    Note over Dev,Web: Milestone M1: Tenancy & Identity Vertical Slice
    Dev->>Auth: Implement Tenant resolution preHandler hook & login
    Dev->>Web: Build Tenant Switcher, Platform Admin view, & Tenant Dashboard
    Dev->>DB: Run automated cross-tenant isolation test suite
```

### Milestone M0 Checklist (Foundations & Architecture Setup)
1. Initialize pnpm workspace structure:
   - `apps/web` (Next.js 15 App Router, Tailwind CSS, shadcn/ui)
   - `apps/api` (Fastify, Drizzle ORM, Better Auth)
   - `packages/contracts` (Shared Zod schemas, TypeScript types, DTO contracts)
2. Configure local PostgreSQL connection, Drizzle schema, and migration scripts.
3. Establish Next.js reverse proxy rewrites for same-origin local development.
4. Create reproducible seed script generating:
   - 1 Platform Admin
   - 2 Independent Tenants (`northstar-academy`, `horizon-corp`)
   - 3 Test Users with cross-tenant memberships (e.g., User 1 is Instructor in Tenant A and Learner in Tenant B).

### Milestone M1 Checklist (Tenant + Identity Vertical Slice)
1. Implement Better Auth login/session endpoints in Fastify.
2. Build Fastify `preHandler` tenant resolution hook with automatic tenant-scoping.
3. Build Platform Admin tenant management endpoints (`POST /platform/tenants`, `GET /platform/tenants`).
4. Build interactive Next.js app shell with dynamic tenant switcher.
5. Create automated security test suite verifying:
   - User from Tenant A cannot query Tenant B by UUID (`404 Not Found`).
   - Tenant switcher completely purges cached client state.
   - Deactivated memberships immediately reject subsequent API calls.

---

## 8. Conclusion & Sign-Off

The LearnSphere Master Blueprint provides a solid roadmap for an advanced multi-tenant LMS. By addressing the schema ambiguities, enforcing composite database constraints, adopting the local development proxy architecture, and strictly adhering to the **BUILD NOW** scope, the team is well-positioned to deliver a secure, robust, and demonstrable prototype.

**Status:** Awaiting lead/user review and architectural concurrence before initializing the repository workspace and Milestone M0.
