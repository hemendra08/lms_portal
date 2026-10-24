# LearnSphere LMS — Agent Master Blueprint & Engineering Playbook

> **Status:** Planning + incremental local development  
> **Document version:** 2.0 | **Updated:** 2026-10-23  
> **Audience:** AI coding agents, developers, reviewers, and future maintainers  
> **Priority:** Multi-tenancy is a **Day-1 architectural invariant**, not a future add-on.  
> **Current constraint:** Build a coherent, demonstrable **local prototype**, not a live commercial system. **Do not deploy, performance/load test, or set up production infrastructure now.** Document those subjects for later.

---

## 0. How the AI agent must use this document

This document is the **project source of truth** for scope, vocabulary, architecture, boundaries, roles, tenant isolation, and phased delivery. Read it at the start of any new task.

### Instruction precedence
1. Current explicit instructions from the project owner.
2. This blueprint and the approved implementation plan.
3. Actual repository code, tests, and documented decisions.
4. Reasonable engineering conventions.

If these conflict, **report the conflict and ask before making a consequential architecture change**. Never silently replace the multi-tenant design with a single-tenant implementation.

### Mandatory agent behavior
- Before coding: inspect the repo; summarize relevant modules, dependencies, and conventions; identify the feature's phase and acceptance criteria.
- Prefer **small vertical slices** (entity + authorization + API + validation + test + minimal UI) over large generated scaffolds.
- Implement **tenant-aware authorization from the start**, even in prototype/demo routes.
- Never trust `tenantId`, `role`, `userId`, payment status, grades, or certificate eligibility from the client without server-side verification.
- Use clear names and keep domain logic outside Fastify handlers and React components.
- Do not create unnecessary microservices, Docker/Kubernetes clusters, gateways, CI/CD, cloud accounts, observability stacks, or synthetic load benchmarks in the current phase.
- Before adding a new dependency, explain why the current stack cannot cover the need.
- Keep migrations, sample data, documentation, and automated tests in sync with the implementation.
- Never claim a planned feature is implemented. Mark it as `DONE`, `IN PROGRESS`, `PLANNED`, or `LATER` in the feature matrix.
- For every completed feature, report: implemented files, APIs, DB changes, how to test locally, tenant-isolation checks, and known limitations.
- Do not invent customer requirements; record assumptions in `docs/decisions/` when material.

### Scope markers
- **NOW / P0** — required for the first coherent local multi-tenant LMS prototype.
- **NEXT / P1** — subsequent increments; design extensibility now but avoid premature coding.
- **LATER / P2** — roadmap; do not implement without an explicit request.
- **FUTURE / P3** — optional enhancements or production/scale work; document only.

---

## 1. Product definition

**Working name:** LearnSphere (renameable).  
**Product:** Multi-tenant learning-management platform serving multiple colleges, academies, and companies from one application, with isolated users, content, enrollments, assessments, and reports per tenant.

### Primary business goals
1. A platform administrator can create and manage independent organizations (tenants).
2. Each tenant admin can manage its organization, its instructors/students, and its courses without seeing other organizations' information.
3. Instructors can author and publish structured learning content, quizzes, and assignments.
4. Learners can enroll, study, complete assessments, and follow progress.
5. Managers/admins can view only authorized tenant-level learning insights.
6. Features can be expanded later to commerce, certificate verification, advanced integrations, SaaS billing, and AI assistance.

### Non-goals for the current build
- Hosting, production deployment, domain/DNS, TLS provisioning, cloud infrastructure, CI/CD automation.
- High availability, horizontal scaling, distributed microservices, Kubernetes, production observability.
- Load/stress/soak testing, benchmarking for thousands of users.
- Real-money billing, live external video streaming, SMS/email delivery, third-party LMS integrations.
- Production-grade compliance certification or security claims.
- Full enterprise feature completeness in one iteration.

**Important:** Non-goals do not justify unsafe demo shortcuts that undermine tenant isolation or data integrity. Reasonable validation, least-privilege authorization, local tests, and secure defaults are still required.

---

## 2. Scope and delivery roadmap

| ID | Area | Specific capabilities | Priority | Implementation status |
|---|---|---|---|---|
| T01 | Tenant lifecycle | Platform admin creates/lists/updates/archives tenants | NOW / P0 | PLANNED |
| T02 | Tenant isolation | Server-resolved tenant context; tenant-scoped data access; cross-tenant denial | NOW / P0 | PLANNED |
| T03 | Tenant identity | Tenant slug, name, status, branding defaults | NOW / P0 | PLANNED |
| T04 | Membership | Users may belong to multiple tenants with independent roles | NOW / P0 | PLANNED |
| I01 | Authentication | Local login, secure password hashing, logout/session handling | NOW / P0 | PLANNED |
| I02 | Authorization | Platform vs tenant roles, membership checks, course ownership checks | NOW / P0 | PLANNED |
| I03 | Invites | Tenant admin adds/invites instructors and students (local flow) | NOW / P0 | PLANNED |
| C01 | Course catalog | Create/edit/archive/publish courses with tenant ownership | NOW / P0 | PLANNED |
| C02 | Course structure | Course → modules → lessons; ordered learning content | NOW / P0 | PLANNED |
| C03 | Lesson content | Text/markdown content, link references, optional local file metadata | NOW / P0 | PLANNED |
| E01 | Enrollment | Tenant learner enrolls, instructor/admin assigns learner | NOW / P0 | PLANNED |
| E02 | Learning progress | Per-learner lesson completion, course completion calculation | NOW / P0 | PLANNED |
| Q01 | Quizzes | MCQ quiz, options, server-side evaluation, attempt history | NOW / P0 | PLANNED |
| D01 | Dashboards | Platform overview, tenant admin, instructor, learner | NOW / P0 | PLANNED |
| U01 | UX | Responsive navigation, role-aware menus, states/errors/toasts | NOW / P0 | PLANNED |
| A01 | Audit events | Record sensitive admin/content mutations with actor and tenant | NOW / P0 | PLANNED |
| X01 | Tests | Domain tests and key cross-tenant integration tests | NOW / P0 | PLANNED |
| T05 | Branding | Tenant-specific logo, colors, preferences | NEXT / P1 | PLANNED |
| C04 | Content authoring | Draft reviews, scheduled release, prerequisite chains | NEXT / P1 | PLANNED |
| Q02 | Advanced quizzes | Question bank, randomized questions, deadlines, attempt rules | NEXT / P1 | PLANNED |
| Q03 | Assignments | Student submissions, manual review, rubric grading | NEXT / P1 | PLANNED |
| R01 | Reports | Completion by course/learner, assessment analytics, CSV export | NEXT / P1 | PLANNED |
| N01 | Notifications | In-app notices, local background jobs, deadline alerts | NEXT / P1 | PLANNED |
| B01 | Certificates | Generate downloadable proof and tenant-scoped verification IDs | NEXT / P1 | PLANNED |
| F01 | Forums | Course discussions, announcements, moderation | NEXT / P1 | PLANNED |
| M01 | Mentor/manager | Team assignment and scoped learning reports | NEXT / P1 | PLANNED |
| T06 | Enterprise tenancy | Tenant custom domains, dedicated DB option, tenant migrations | LATER / P2 | LATER |
| I04 | Enterprise identity | OIDC/SSO, MFA, SCIM/provisioning | LATER / P2 | LATER |
| V01 | Media | Object storage, video transcoding, CDN, signed media URLs | LATER / P2 | LATER |
| P01 | Commerce | Paid courses, coupons, subscriptions, invoices, refunds, webhooks | LATER / P2 | LATER |
| L01 | Live classrooms | Video meeting integration, calendar sessions, attendance sync | LATER / P2 | LATER |
| S01 | Standards | SCORM/xAPI/LTI as driven by actual integration needs | LATER / P2 | LATER |
| G01 | Gamification | Badges, achievements, leaderboards | LATER / P2 | LATER |
| A02 | AI assistant | Grounded tutor, quiz draft generator, reviewable feedback | FUTURE / P3 | LATER |
| O01 | Operations | Deployments, backups/restore drills, monitoring, alerts, runbooks | FUTURE / P3 | LATER |
| O02 | Scalability | Load/stress tests, caching strategy, performance SLOs, queues | FUTURE / P3 | LATER |
| O03 | Governance | Compliance reviews, retention policy tooling, export/deletion workflows | FUTURE / P3 | LATER |

**Rule:** P0 is a prototype scope, not a statement that the feature is production-hardened. Do not build every P0 feature simultaneously. Use milestones below.

---

## 3. Actors, permissions, and organizational hierarchy

### Actors
- **Platform Super Admin:** creates tenants, manages tenant lifecycle; can view platform-level aggregate metadata. **Not automatically entitled to read private learner materials/content without an explicit support-access mechanism**.
- **Tenant Admin:** manages members, instructors, tenant settings, tenant course availability, and authorized reports.
- **Instructor:** manages assigned/owned courses, lessons, quizzes, grading responsibilities, and course learner progress.
- **Learner:** views permitted catalog, own enrollments, own lessons, own scores, and own progress.
- **Manager/Mentor (NEXT):** sees learning status of explicitly assigned team/cohort members.
- **Support/Finance (LATER):** narrowly scoped operational capabilities; never unrestricted global learner data.

### Simplified RBAC matrix

| Action | Platform Admin | Tenant Admin | Instructor | Learner |
|---|---|---|---|---|
| Create/disable tenant | Yes | No | No | No |
| Change own tenant settings | No by default | Yes | No | No |
| Add/manage tenant members | No by default | Yes | No | No |
| Create course in tenant | No by default | Yes | Yes (policy-based) | No |
| Edit course | No by default | Yes | Only owned/assigned | No |
| Publish course | No by default | Yes | If granted | No |
| Assign/enroll tenant learner | No by default | Yes | If granted | Self if allowed |
| View course learner progress | No by default | Yes | Only own/assigned courses | Own only |
| Submit quiz | No | No | No | If enrolled and eligible |
| View quiz answer key | No by default | Authorized | Authorized | Only if review policy permits |
| View platform tenant metadata | Yes | No | No | No |

**Effective access = authenticated user + valid active tenant membership + role/permissions + resource ownership + business state.** A React-hidden button is never an authorization rule.

### Multiple memberships
A user can be an instructor in `academy-alpha` and a learner in `company-beta`. Their role and access are scoped to the **currently selected tenant membership**, not globally assigned to the account.

---

## 4. Multi-tenancy — design now, build first

### Current tenancy model
Use **one PostgreSQL database with shared tables** and a mandatory `tenant_id` on every tenant-owned record. Keep platform-wide records separately scoped. This is a pragmatic prototype model that can evolve later.

**Tenant URL strategy (local):** route prefix `/t/:tenantSlug/...` with a tenant switcher for multi-organization users. The slug selects a candidate tenant; the backend independently resolves it and checks membership. Do not treat the URL as permission.

### Required invariants
1. Every tenant-owned entity carries an immutable tenant identity (except explicitly governed migrations/transfers).
2. Every tenant-specific query filters to authorized tenant context, or uses an equivalent enforced isolation strategy.
3. Parent-child relationships are **tenant-consistent**: a course cannot point to another tenant's instructor or a lesson to another tenant's course.
4. A user can exist globally; membership and role are tenant-specific.
5. Unauthenticated or unauthorized tenant lookups fail without revealing protected data.
6. All create, update, delete, enroll, grade, export, and background operations re-check tenant ownership **server-side**.
7. Cross-tenant identifiers (even valid UUIDs) cannot be used to read or mutate another organization's records.
8. Uniqueness keys include `tenant_id` where needed (`(tenant_id, slug)`, `(tenant_id, course_id, learner_id)`).
9. Do not allow unchecked client-side `tenant_id` changes on existing records.
10. Logs and audit trails include tenant context, but never secrets, passwords, or raw sensitive tokens.

### Optional second line of defense
Consider PostgreSQL **Row Level Security (RLS)** after the initial repository is stable. If using RLS, explicitly test session context handling with connection pooling, background jobs, and administrative maintenance. RLS is defense-in-depth, not a replacement for application authorization.

### Tenant lifecycle states
`DRAFT` → `ACTIVE` → `SUSPENDED` → `ARCHIVED` (restore flows defined deliberately). Only active tenant memberships can perform normal actions. Suspending a tenant must revoke normal activity via server checks without deleting records.

### Platform admin safety
Platform operations should be separate endpoints/routes from tenant-scoped operations. Avoid a silent 'superuser bypass' throughout service/repository code. For future support impersonation, require explicit authorization, time-limited scopes, and immutable audit events.

### Tenant isolation test cases (must pass)
- User A from tenant A cannot fetch tenant B's course by UUID.
- User A cannot update, archive, or publish tenant B's course.
- User A cannot enroll tenant B learner in tenant A course (or vice versa).
- User A cannot fetch tenant B quizzes, answers, attempts, scores, or reports.
- Same global user with A and B memberships sees only the actively selected tenant dataset.
- Tenant-supplied foreign IDs in nested payloads are checked before saving.
- Disabled membership or suspended tenant immediately blocks relevant access.
- Pagination, search, aggregates, and CSV exports apply the same tenant constraint.
- New entity creation derives tenant identity from server-verified context, not arbitrary request fields.

---

## 5. Recommended architecture and stack

### Architecture decision
**Modular monolith first**: one backend process with well-defined business modules, one database, and a separate frontend. Keep internal module APIs clean so splitting services later is possible but **not required**.

### Approved default stack (TypeScript-first; change only through an ADR)

| Layer | Selected tool | Rationale | Scope |
|---|---|---|---|
| Language | TypeScript (strict mode) | Shared typing, strong tooling | NOW |
| Frontend | Next.js App Router + React | Mature ecosystem, interactive SaaS screens | NOW |
| UI system | Tailwind CSS + shadcn/ui + Radix primitives | Customizable accessible components | NOW |
| Backend | Fastify + TypeScript | Lean, extensible HTTP API | NOW |
| Database | PostgreSQL | Strong transactional data model and constraints | NOW |
| ORM/migrations | Drizzle ORM + drizzle-kit | Typed schema and migrations with SQL visibility | NOW |
| Authentication | Better Auth, with organization plugin evaluated/used for membership lifecycle | Reuse established auth/session patterns | NOW |
| API style | REST + OpenAPI | Explicit and inspectable contracts | NOW |
| Validation | Zod and Fastify schema/serializer integration as appropriate | Reject bad input at boundaries | NOW |
| Forms | React Hook Form + Zod | Interactive validated forms | NOW |
| Client data | TanStack Query | Cache, mutation, invalidation, loading states | NOW |
| Tables | TanStack Table | Filtering/sorting/pagination | NOW |
| Local state | React state first; Zustand if shared state justifies it | Avoid global-state sprawl | AS NEEDED |
| Rich text | Tiptap | Lesson authoring | NEXT |
| Drag-and-drop | dnd-kit | Reorder courses/modules/lessons | NEXT |
| Analytics charts | Recharts | Admin reporting UI | NEXT |
| Test | Vitest + API integration tests + Playwright smoke flows | Functional correctness and isolation | NOW/NEXT |
| API development | Bruno + Scalar OpenAPI viewer | Local API exploration/docs | NOW |
| Logging | Pino (Fastify integration) | Structured local diagnostic logs | NOW |
| Formatting/linting | Biome + TypeScript compiler | Fast, consistent quality gates | NOW |
| Workspace | pnpm workspaces; Turborepo only when useful | Shared types/packages with little overhead | NOW/OPTIONAL |
| Local uploads | Local filesystem adapter for development-only artifacts | Postpone cloud integration | NEXT |
| Cache/jobs | Redis + BullMQ | Only when real async/cache use cases arise | LATER |
| Live/video | LiveKit, Video.js/Plyr, object storage/CDN | Requires dedicated features | LATER |
| Deployment | Containers, hosting, CI/CD, Kubernetes only if justified | Explicitly out of scope | FUTURE |

**Selection principles:** latest *stable and compatible* major versions at implementation time, never automatically newest prerelease; pin versions and verify official docs before code changes. Lightweight is not the same as zero dependencies. Keep browser/server dependencies separate. Do not introduce GraphQL, Kafka, multiple backends or microservices by default.

**Integration caution — Better Auth:** Integrate supported Fastify/Next.js handlers according to the installed version's official documentation. Its organization plugin can support organizations, invites and membership patterns, but does **not** automatically secure LMS data. Decide whether organization records are the canonical `tenants` or mapped 1:1 to them; never create two competing authorities. Backend tenant isolation always remains our responsibility.

### Logical diagram

```mermaid
flowchart TD
  U[Browser: Next.js/React] --> WEB[UI and query layer]
  WEB --> API[Fastify REST API + OpenAPI]
  API --> AUTH[Better Auth session + tenant resolution + authorization]
  AUTH --> MOD[Modular domain services]
  MOD --> TEN[Platform + Tenancy + Membership]
  MOD --> CRS[Courses + Lessons]
  MOD --> ENR[Enrollment + Progress]
  MOD --> ASM[Assessments + Attempts]
  MOD --> AUD[Audit + Dashboard]
  TEN --> ORM[Drizzle query layer]
  CRS --> ORM
  ENR --> ORM
  ASM --> ORM
  AUD --> ORM
  ORM --> DB[(PostgreSQL)]
```

**BFF/proxy decision:** During local development, document cookie origin, CORS and CSRF design explicitly. Either use a carefully configured same-origin proxy or safe cross-origin session setup. Never store session secrets in browser-accessible JS. Don't rely on an HTTP header containing an untrusted tenant ID as proof of access.

### Module boundaries
- `Platform`: tenant lifecycle and platform-only operations.
- `Identity`: accounts, login/session management, memberships, roles.
- `Tenancy`: tenant resolution, membership enforcement, tenant settings.
- `Catalog`: courses, modules, lessons, publishing state.
- `Enrollment`: enrollment, eligibility, progress computation.
- `Assessment`: quizzes, questions, options, attempts, server-side grading.
- `Reporting`: tenant-safe aggregated read models (minimal P0).
- `Audit`: meaningful action events and actor tracing.
- Later: `Notifications`, `Certificates`, `Payments`, `LiveClasses`, `Integrations`, `AI`.

### Internal layering
**Fastify routes → input schemas/auth hooks → application use cases → domain rules → Drizzle query/data access → PostgreSQL.** Route handlers should remain thin; apply object-level authorization and tenant filtering in use cases/data access. SQL transactions cover multi-write invariants.

---

## 6. Database blueprint

### Core entities and important attributes

| Entity | Ownership | Important fields / relations |
|---|---|---|
| `users` | Platform/global | id, email (unique normalized), password_hash, display_name, status, created_at |
| `tenants` | Platform/global | id, slug (unique), name, status, created_at, updated_at |
| `tenant_memberships` | Tenant-scoped | id, tenant_id, user_id, role, status, joined_at; unique (tenant_id,user_id) |
| `courses` | Tenant-scoped | id, tenant_id, title, slug, description, status, instructor_membership_id, timestamps |
| `course_modules` | Tenant-scoped | id, tenant_id, course_id, title, sort_order |
| `lessons` | Tenant-scoped | id, tenant_id, module_id, title, type, body, sort_order, status |
| `enrollments` | Tenant-scoped | id, tenant_id, course_id, learner_membership_id, status, enrolled_at; unique tenant/course/learner |
| `lesson_progress` | Tenant-scoped | id, tenant_id, lesson_id, enrollment_id, completed_at; unique (tenant_id, lesson_id, enrollment_id) |
| `quizzes` | Tenant-scoped | id, tenant_id, course_id, title, status, passing_score, attempts_allowed |
| `quiz_questions` | Tenant-scoped | id, tenant_id, quiz_id, prompt, type, points, sort_order |
| `question_options` | Tenant-scoped | id, tenant_id, question_id, text, is_correct, sort_order; answer keys never exposed in learner start API |
| `quiz_attempts` | Tenant-scoped | id, tenant_id, quiz_id, enrollment_id, state, started_at, submitted_at, score, result |
| `attempt_answers` | Tenant-scoped | id, tenant_id, attempt_id, question_id, selected_option_id, awarded_points |
| `audit_events` | Tenant or platform | id, tenant_id nullable only for platform events, actor_user_id, action, entity_type, entity_id, metadata, created_at |

**Model decisions:** IDs may be UUIDs; use UTC timestamps consistently. Establish FK constraints, delete/archival behavior, tenant-composite safeguards where practical, indexes on tenant filters, and migrations. Avoid physical deletes of records with attempt/evaluation history without a defined policy.

### Entity relationship sketch

```mermaid
erDiagram
  USERS ||--o{ TENANT_MEMBERSHIPS : belongs_to
  TENANTS ||--o{ TENANT_MEMBERSHIPS : has
  TENANTS ||--o{ COURSES : owns
  COURSES ||--o{ COURSE_MODULES : contains
  COURSE_MODULES ||--o{ LESSONS : contains
  COURSES ||--o{ ENROLLMENTS : has
  TENANT_MEMBERSHIPS ||--o{ ENROLLMENTS : registers
  ENROLLMENTS ||--o{ LESSON_PROGRESS : tracks
  LESSONS ||--o{ LESSON_PROGRESS : has
  COURSES ||--o{ QUIZZES : has
  QUIZZES ||--o{ QUIZ_QUESTIONS : contains
  QUIZ_QUESTIONS ||--o{ QUESTION_OPTIONS : has
  QUIZZES ||--o{ QUIZ_ATTEMPTS : receives
  ENROLLMENTS ||--o{ QUIZ_ATTEMPTS : submits
  QUIZ_ATTEMPTS ||--o{ ATTEMPT_ANSWERS : records
```

### Data and API rules
- Treat title, slug, state, dates, sort order, answer options, and list bounds as validated inputs.
- Enrollment status and completion criteria are computed/transitioned on the server.
- Question answer keys must be excluded from learner-visible DTOs before submission.
- Protect multi-step updates (e.g., submit attempt and score it) with transactions and idempotent state transitions.
- Use cursor or offset pagination consistently for list routes; always scope filters to tenant first.
- Index `(tenant_id, ...)` based on actual access patterns rather than prematurely indexing every field.
- Use optimistic concurrency/version columns where simultaneous edits could overwrite content.

---

## 7. Functional requirements and acceptance criteria

### FR-01 Platform tenant administration [NOW]
**Actions:** create tenant, set status, list metadata, search tenants; seed a demo platform admin.

**Acceptance:** creating tenant A does not give A access to B; platform admin can view safe tenant metadata; archived/suspended tenants cannot use normal learning routes.

### FR-02 Tenant membership and role lifecycle [NOW]
**Actions:** add existing/new user to tenant; assign role; deactivate membership; switch tenant context.

**Acceptance:** roles differ by membership; deactivating A membership doesn't remove B membership; changes take effect server-side.

### FR-03 Course management [NOW]
**Actions:** create draft; edit title/description; add/reorder modules and lessons; publish; archive.

**Acceptance:** only authorized admins/instructors edit; learners view only published accessible content; every nested resource has the correct tenant and owner.

### FR-04 Enrollment [NOW]
**Actions:** allow self-enrollment only where configured; admin assignment; list own courses; prevent duplicates.

**Acceptance:** course and learner belong to same tenant; no duplicate active enrollment; learner cannot view paid/private/unpublished course by guessing URL.

### FR-05 Lesson progress [NOW]
**Actions:** open lesson; mark lesson complete; calculate course completion percentage.

**Acceptance:** the server checks active enrollment and lesson membership; duplicate completion is idempotent; completion percentage uses documented eligibility rules.

### FR-06 Basic quiz engine [NOW]
**Actions:** instructor authors MCQ questions; learner begins an eligible attempt; answers questions; submits; receives computed score; sees own history.

**Acceptance:** server validates option-question relation, attempt ownership, limits, and immutable submitted state; answer keys are hidden before allowed review.

### FR-07 Dashboards [NOW]
**Actions:** learner: courses/progress; instructor: own course stats; tenant admin: tenant users/courses/enrollments; platform admin: tenant counts/status.

**Acceptance:** every counter/query is scoped appropriately and matches known sample data.

### FR-08 Interactive UX [NOW]
**Actions:** tenant switcher, course creation wizard, module reordering, lesson completion indicators, quiz-taking experience, contextual feedback, loading/empty/error states, search and filters.

**Acceptance:** responsive and keyboard-accessible primary workflows; active tenant clearly visible; unauthorized actions aren't offered and backend still protects them.

### FR-09 Assignments and grading [NEXT]
**Actions:** add assignment; deadlines; submission; instructor rubric and feedback; revision flow.

**Acceptance:** only enrolled learners submit; only assigned graders evaluate; no other tenant's files are accessible.

### FR-10 Certificates [NEXT]
**Actions:** eligibility calculation; issue unique ID; local downloadable certificate; issuer/admin views.

**Acceptance:** certificate requires successful completion and verification endpoint reveals only approved fields.

### FR-11 Reports [NEXT]
**Actions:** tenant reports by course, cohort, student; CSV export with authorization.

**Acceptance:** no cross-tenant data leakage, including from counts and exported files.

### FR-12 Notifications [NEXT]
**Actions:** in-app reminders for enrollment, announcement, deadlines and completion; mark read/unread.

**Acceptance:** only target tenant/member receives notices; duplicate events are handled deliberately.

### FR-13 Commerce [LATER]
**Actions:** course pricing, purchase and entitlement, payment/refund tracking, verified webhooks, reconciliation.

**Acceptance (future):** never grant access based solely on client callback; webhook handling idempotent; tenant ownership enforced.

### FR-14 Live classes and integrations [LATER]
**Actions:** sessions, calendars, meeting links, attendance, exports and connectors.

**Acceptance (future):** least-privilege integration scopes, callback security, tenant-aware credential storage.

### FR-15 AI assistance [FUTURE]
**Actions:** instructor-reviewed draft quizzes, retrieval-grounded tutor, explanations, suggested learning paths.

**Acceptance (future):** tenant content isolation; human approval for consequential grades; no invented citations or unapproved cross-tenant training data.

---

## 8. Primary workflows and state transitions

### Workflow A — Tenant setup
`Platform admin creates tenant → tenant gets ACTIVE status → admin membership created → admin signs in → selects tenant → manages members and catalog.`

### Workflow B — Course publish
`Instructor creates DRAFT course → adds modules/lessons → validates required content → authorized role publishes → permitted learners can see it.`

### Workflow C — Student journey
`Learner joins tenant → opens catalog → enrolls → studies lessons → marks lessons complete → attempts quiz → receives score → dashboard updates.`

### Workflow D — Tenant switch
`User selects tenant B → server verifies active B membership → all resource queries use B context → B dashboard loads; previously shown A private content must not persist in application state.`

### State diagrams

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> Published: valid + authorized
  Published --> Archived: authorized
  Archived --> Draft: restore for editing (policy)
```

```mermaid
stateDiagram-v2
  [*] --> Enrolled
  Enrolled --> InProgress: learner starts
  InProgress --> Completed: completion rules met
  Enrolled --> Withdrawn: allowed policy
  InProgress --> Withdrawn: allowed policy
```

```mermaid
stateDiagram-v2
  [*] --> Started
  Started --> Submitted: one valid submission
  Submitted --> Graded: score calculated
  Started --> Abandoned: policy / expiry
```

---

## 9. API design reference (illustrative, not implemented)

Root: `/api/v1`

### Platform-only
- `POST /platform/tenants`
- `GET /platform/tenants`
- `PATCH /platform/tenants/{tenantId}`

### Identity / tenant context
- `POST /auth/login`
- `POST /auth/logout`
- `GET /me`
- `GET /me/memberships`
- `GET /tenants/{tenantSlug}/me`

### Tenant-scoped
- `GET /tenants/{tenantSlug}/members`
- `POST /tenants/{tenantSlug}/members`
- `GET /tenants/{tenantSlug}/courses`
- `POST /tenants/{tenantSlug}/courses`
- `GET /tenants/{tenantSlug}/courses/{courseId}`
- `PATCH /tenants/{tenantSlug}/courses/{courseId}`
- `POST /tenants/{tenantSlug}/courses/{courseId}/publish`
- `POST /tenants/{tenantSlug}/courses/{courseId}/modules`
- `POST /tenants/{tenantSlug}/modules/{moduleId}/lessons`
- `POST /tenants/{tenantSlug}/courses/{courseId}/enrollments`
- `GET /tenants/{tenantSlug}/me/enrollments`
- `PUT /tenants/{tenantSlug}/lessons/{lessonId}/complete`
- `POST /tenants/{tenantSlug}/quizzes/{quizId}/attempts`
- `PUT /tenants/{tenantSlug}/attempts/{attemptId}/answers/{questionId}`
- `POST /tenants/{tenantSlug}/attempts/{attemptId}/submit`
- `GET /tenants/{tenantSlug}/dashboard`

**Response guidelines:** typed DTOs; stable error envelopes (`code`, `message`, optional field errors, correlation ID); pagination for collections; status codes matched to errors; don't leak resource existence unnecessarily across tenants. `tenantSlug` is resolved and authorized server-side.

### Example safe request flow
1. Authenticate user session/token.
2. Resolve requested tenant slug to internal tenant record.
3. Verify active tenant and active membership.
4. Check role and resource-specific policy.
5. Call application service with **validated tenant context**.
6. Query `WHERE tenant_id = @TenantId AND id = @ResourceId` (or equivalent).
7. Return explicit DTO, not raw ORM entity.
8. Audit mutations as appropriate.

---

## 10. Screens, UX, and interactions

### Platform admin
- Tenant directory; create tenant modal/wizard; tenant status; overview counts.

### Tenant admin
- Tenant home; manage members and roles; course listing; enrollment assignments; reports; settings (basic NOW, branding NEXT).

### Instructor
- My courses; course editor; module/lesson builder; quiz editor with answer settings; learner outcomes.

### Learner
- My learning; catalog; course detail; lesson player/reader; progress timeline; quiz attempt flow; scores/history.

### Shared patterns
- Tenant switcher; role badge only when useful; search/filter/sort; confirmation for destructive actions; accessible form errors; save indicators; empty states; breadcrumbs; clear navigation.
- Keep unsaved draft indicators and graceful failure recovery in authoring forms.
- Show last active tenant only after server re-verification; prevent stale tenant-cached content on switching.

### UI page map

```text
/login
/platform/tenants
/t/:tenantSlug/dashboard
/t/:tenantSlug/members
/t/:tenantSlug/courses
/t/:tenantSlug/courses/new
/t/:tenantSlug/courses/:courseId/edit
/t/:tenantSlug/courses/:courseId/learn
/t/:tenantSlug/quizzes/:quizId/attempt
/t/:tenantSlug/my-learning
/t/:tenantSlug/reports         [NEXT]
/t/:tenantSlug/settings        [basic NOW, extended NEXT]
```

**Interactive means** functional flows, real state changes, feedback and navigation—not just animated static mockups. For P0, pages should use the local backend. For future screens, use explicitly labeled roadmap/mock views rather than fake working buttons.

---

## 11. Nonfunctional requirements: now vs later

| Concern | NOW: local prototype | LATER: production implementation |
|---|---|---|
| Tenant isolation | Enforce and integration-test | Defense in depth, continuous policy audits, possible RLS |
| Password protection | Vetted hashing and secure config | MFA/SSO, key management, formal review |
| Authorization | Full server-side checks for P0 features | Fine-grained permissions and policy governance |
| Input validation | Required for every route | Abuse testing and advanced sanitization as relevant |
| Error handling | Deterministic errors; no secrets in responses | Centralized alerting and incident handling |
| Database | Local PostgreSQL, migrations, constraints | Managed DB, HA, backups, restore drills |
| Logging | Structured development logs + audit records | Central aggregation, retention, alerting |
| Tests | Unit + core integration/cross-tenant tests | Broader E2E, security tests and contract tests |
| Deployment | **Explicitly excluded** | CI/CD, environments, secrets management, rollback |
| Load/scalability | **Explicitly excluded** | Profiling, capacity planning, cache/queue strategies |
| Media | Text and development file references | CDN, transcoding, signed delivery |
| Recovery | Local seed/reset docs | Disaster recovery and business continuity |

---

## 12. Project structure (suggested)

```text
learnsphere/
├─ README.md
├─ LMS_AGENT_MASTER_BLUEPRINT.md
├─ package.json                    # pnpm workspace scripts
├─ pnpm-workspace.yaml
├─ .env.example                    # placeholders only; never real secrets
├─ docs/
│  ├─ decisions/                   # ADRs and trade-offs
│  ├─ features/                    # Feature specs, states, acceptance tests
│  ├─ api/                         # OpenAPI and examples
│  ├─ data-model/                  # ERDs, isolation rules, migration notes
│  ├─ testing/                     # Test matrix and isolation scenarios
│  ├─ roadmap.md                   # Status per feature, not aspirations
│  └─ future/                      # Deployment, load, scale, AI, integrations
├─ apps/
│  ├─ web/                         # Next.js App Router frontend
│  │  ├─ app/                      # Layouts, route segments and pages
│  │  ├─ components/               # Design-system components
│  │  ├─ features/                 # Tenant, catalog, assessments, etc.
│  │  └─ lib/                      # API client, query setup, helpers
│  └─ api/                         # Fastify modular monolith
│     ├─ src/
│     │  ├─ app.ts                 # App assembly + plugin registration
│     │  ├─ plugins/               # Auth, OpenAPI, error handling
│     │  ├─ modules/               # tenancy, identity, course, etc.
│     │  └─ db/                    # Drizzle schema, migrations, transactions
│     └─ test/                     # API and tenant-isolation tests
├─ packages/
│  ├─ contracts/                   # Shared Zod/API types (no DB secrets)
│  └─ config/                      # Shared TS/Biome configs if useful
└─ scripts/                         # Seed, migrate, reset (local only)
```

**Structure rule:** Prefer feature-oriented grouping inside `modules`. Do not force generic repository interfaces, a second API gateway, or a large monorepo orchestration system. Maintain boundaries without ceremony.

---

## 13. Agent skills / competencies required

This section describes **capabilities an AI coding agent should apply**, not dependencies to install blindly.

| Skill | Expected agent output |
|---|---|
| Product analysis | Convert vague requests into user stories, scoped flows, and acceptance criteria |
| Domain modeling | Define entities, state machines, invariants, lifecycle ownership |
| Multi-tenant architecture | Enforce membership checks and tenant-scoped queries everywhere |
| Fastify / TypeScript | Implement thin, schema-validated endpoints and focused domain services |
| Drizzle / PostgreSQL | Design typed schema, constraints, indexes, migrations, transactions |
| Authentication / authorization | Secure identities, sessions/tokens, roles and object-level checks |
| Next.js / React / TypeScript | Build accessible interactive tenant-aware UI with loading/error/empty states |
| REST / OpenAPI | Explicit request/response DTOs and clear API contracts |
| Testing | Unit, integration and cross-tenant security regression tests |
| Code review/refactoring | Keep changes focused, avoid tight coupling and feature overbuilding |
| Documentation | Keep ADRs, endpoint docs, migrations, feature tracker up to date |
| Future readiness | Identify extension points without prematurely implementing infrastructure |

### Optional split into specialist agent roles
- **Product/Planner Agent:** writes feature spec and acceptance criteria before work.
- **Architecture Agent:** protects module boundaries and tenant isolation.
- **Backend Agent:** services, migrations, endpoints, unit/integration tests.
- **Frontend Agent:** Next.js pages, TanStack Query, forms and accessibility.
- **QA/Security Agent:** tenant A/B attack scenarios, authorization and regression testing.
- **Docs Agent:** aligns specs, endpoints, decisions and roadmap with actual code.

These are roles or review hats; they do **not** need separate installed agents.

---

## 14. Development milestones — build in this order

### M0 — Foundation and architecture agreement
- [ ] Inspect existing repository or create minimal project skeleton.
- [ ] Document architecture decision: modular monolith, chosen auth model, tenant resolution strategy.
- [ ] Set up local DB connection, migration mechanism, and seed scripts.
- [ ] Define stable result/error DTO conventions.
- [ ] Create example users and 2–3 tenants with overlapping membership.

**Exit:** local API and DB run; schema and seed are reproducible.

### M1 — Tenant + identity vertical slice (highest priority)
- [ ] Implement global user, tenant, membership and role models.
- [ ] Implement login and secure session lifecycle.
- [ ] Implement platform tenant creation and basic tenant listing.
- [ ] Implement active-tenant resolution and membership enforcement.
- [ ] Implement tenant switcher and visible active organization.
- [ ] Test valid/invalid memberships, disabled memberships and suspended tenants.

**Exit:** two tenants safely share one application; no accidental cross-tenant access.

### M2 — Course authoring
- [ ] Create course/module/lesson models and migrations.
- [ ] Implement instructor/tenant-admin permissions.
- [ ] Create draft/edit/publish workflows.
- [ ] Build basic course listing and editor UI.
- [ ] Test cross-tenant nested IDs and course ownership.

**Exit:** tenant A can build a published course without exposing it to tenant B.

### M3 — Enrollment and learning
- [ ] Enrollment APIs and eligibility checks.
- [ ] Student catalog / my-learning views.
- [ ] Lesson reader and mark-complete controls.
- [ ] Course completion rules and progress dashboard.
- [ ] Retry/idempotency and duplicate-enrollment tests.

**Exit:** learner can enroll, study, and see correct progress.

### M4 — Quizzes and first end-to-end demo
- [ ] Quiz authoring, options, and grading rules.
- [ ] Attempt start/save/submit state transitions.
- [ ] Score and completion integration.
- [ ] Demo flow across platform admin, tenant admin, instructor and learner.
- [ ] Audit baseline and regression suite.

**Exit:** demonstrable multi-tenant LMS prototype with authenticated learning and evaluation.

### M5+ — Roadmap slices only when requested
Assignments → reports → certificates → notifications → forums → branding → enterprise identity → payments → media → integrations → AI → production infrastructure.

---

## 15. Suggested local demo / seed scenario

Use fictional data only.

- `northstar-academy` — tenant admin, 2 instructors, 5 learners, 2 published courses.
- `horizon-corp` — different tenant admin, 1 instructor, 4 employees, 1 published training course.
- A test user has `INSTRUCTOR` membership in Northstar and `LEARNER` membership in Horizon.
- Create one `DRAFT` course, one `PUBLISHED` course, a completed enrollment and a failed quiz attempt.

### Minimum demo storyline
1. Platform admin creates Northstar and Horizon.
2. Northstar admin invites learner and instructor.
3. Northstar instructor publishes a course with two lessons and one quiz.
4. Learner enrolls, completes lessons, submits quiz, sees score and progress.
5. User switches to Horizon; Northstar's data disappears from client view.
6. Directly calling Northstar's API with Horizon-only membership returns a denial/not-found response, with no data leak.
7. Northstar admin sees its tenant-specific course counts, not Horizon's counts.

---

## 16. Testing checklist / definition of done

A feature is **DONE** only when:
- [ ] Behavior is in an approved scope tier (or approval is recorded).
- [ ] Data ownership and tenant boundaries are described.
- [ ] Appropriate server authorization exists.
- [ ] Input validation and useful errors exist.
- [ ] Persistence schema and migration are included if needed.
- [ ] Success, failure, unauthorized, and **cross-tenant** tests pass.
- [ ] Client has real interactions and proper loading/empty/error states if UI is in scope.
- [ ] Relevant docs, API contracts, and roadmap rows are updated.
- [ ] Local manual demonstration steps are written.
- [ ] Known limitations are recorded without claiming production readiness.

**High-priority test matrix:** actor × tenant × resource ownership × resource state × operation. Test at least allowed and denied combinations for each privileged operation.

---

## 17. Future backlog — deliberately NOT for now

### Production/deployment [FUTURE]
- Cloud hosting architecture; environment separation (dev/staging/prod).
- Secure external secrets/config management; domain/TLS/reverse proxy.
- CI/CD with tests, migration strategy, rollback, containerization where useful.
- Backups, point-in-time restore, disaster recovery exercises, support runbooks.
- Monitoring, structured log aggregation, trace propagation and alert thresholds.

### Load/performance/scalability [FUTURE]
- Define measurable SLOs and realistic workloads first.
- Benchmark courses, enrollment, quizzes, dashboard aggregation with tenant-aware test data.
- Diagnose bottlenecks before adding caching, async queues, read models, partitioning, replicas, or distributed services.
- Plan concurrency behavior at test submission spikes and scheduled assignment deadlines.

### Enterprise / SaaS enhancements [LATER]
- Tenant custom domains and theme branding.
- Tenant billing plans and entitlements; payment reconciliation.
- SSO/OIDC, MFA, provisioning, advanced support access.
- Object storage, secured media delivery, live meeting integrations.
- SCORM/xAPI/LTI or import/export according to actual partner needs.
- Data lifecycle controls, legal retention, customer export/deletion tooling.

### AI enhancements [FUTURE]
- Context-grounded tutor scoped to learner's authorized tenant/course materials.
- Instructor-reviewed AI quiz generation and rubric recommendations.
- Learning recommendations, knowledge-gap insights, transparent human override.
- Usage controls, privacy safeguards and evaluation before broad availability.

---

## 18. Architecture decision record (ADR) template

Create `docs/decisions/ADR-XXXX-short-title.md` for important choices:

```markdown
# ADR-XXXX — Decision title
Status: Proposed | Accepted | Superseded
Date: YYYY-MM-DD

## Context
What problem are we solving?

## Decision
What are we choosing, and why?

## Alternatives considered
Option A, Option B, trade-offs.

## Consequences
Impacts, risks, migration cost, future reconsideration trigger.
```

Required early ADRs: `modular-monolith`, `shared-db-multi-tenancy`, `auth-session-strategy`, `tenant-url-resolution`, `course-completion-policy`.

---

## 19. Reusable agent task template

Copy and fill this for each implementation request:

```markdown
# Task: <feature name>
Scope: NOW / NEXT / LATER / FUTURE
Related blueprint IDs: <T01, C01, ...>

User story:
As a <role>, I want <capability>, so that <value>.

Boundaries:
- Allowed roles:
- Tenant context:
- Data entities:
- API changes:
- UI changes:
- Explicitly excluded:

Acceptance criteria:
1.
2.
3.

Negative/security cases:
- Cross-tenant request:
- Missing membership:
- Incorrect owner/state:

Agent delivery checklist:
- Inspect before changing
- Implement smallest vertical slice
- Add migration/seed if applicable
- Add successful and denied tests
- Update docs and status
- Report local run/test commands and limitations
```

### Ready-to-use prompt to give a coding agent

> Read `LMS_AGENT_MASTER_BLUEPRINT.md` fully. Do not start by implementing the entire LMS. First inspect the repository and propose **Milestone M0 then M1**, identifying missing prerequisites and exact entities, migrations, APIs, authorization policies, tests, and local UI screens. Treat multi-tenancy as mandatory. Use the TypeScript stack (Next.js + Fastify + PostgreSQL + Drizzle + Better Auth) and a modular monolith; do not add deployment, load testing, Kubernetes, payments, third-party integrations, or AI features. Distinguish proposed work from actual implementation. After a brief plan, implement only the next approved vertical slice and update documentation.

---

## 20. Open product decisions (capture before relevant implementation)

These are **not blockers** for writing the blueprint; the agent should propose a default and record the decision before that feature is built.

1. **Account scope:** Can users register freely, or only via tenant invitation? Suggested P0: seeded accounts + tenant-admin addition.
2. **Tenant onboarding:** Does platform admin always create tenants? Suggested P0: yes.
3. **Instructor autonomy:** May instructors publish directly? Suggested P0: tenant admins can; instructors require explicit permission.
4. **Enrollment model:** Open self-enrollment vs admin assignment? Suggested P0: published/open courses allow self-enrollment, with optional admin assignment.
5. **Completion:** Are all lessons mandatory and is quiz pass required? Suggested P0: course policy controls it; use a simple default and document it.
6. **Quiz review:** When may learners see correct answers? Suggested P0: only after attempt submission and only if the quiz policy allows.
7. **Tenant visibility:** Can a public course catalog exist? Suggested P0: no public cross-tenant discovery.
8. **Media:** Use embedded external links or store uploaded files locally? Suggested P0: structured text/links; uploads can wait.
9. **Auth:** Secure cookies vs token rotation? Decide once based on actual frontend/backend origins.
10. **Role model:** Fixed enums vs granular permissions? Suggested P0: fixed tenant roles plus explicit resource checks, with policy extension later.

---

## 21. UI interactivity and component contract

- Use a responsive app shell with organization switcher, role-aware sidebar, breadcrumbs, command/search affordance when useful, and persistent active tenant context.
- Every async page needs **loading, empty, error, success and forbidden states**; no fake success or placeholder buttons that pretend to mutate data.
- Admin tables need server-safe pagination/filtering and URL-persisted filters where useful. Restrict data server-side, not by hiding rows in React.
- Course authoring: draft/published badge, ordered modules/lessons, autosave only with defined conflict behavior, confirmation before destructive operations, preview before publish.
- Learner: accessible lesson navigation, progress indicators, quiz timer only if explicitly specified, clear submission confirmation and score visibility policies.
- Organization switch: clear/invalidate tenant-scoped client query caches, refresh permissions and navigation, reject stale requests, never accidentally show previous tenant content.
- Form state: use React Hook Form + Zod; show field errors and server errors distinctly; disable duplicate submissions and use server idempotency for sensitive actions where necessary.
- Accessibility: semantic elements, labels, keyboard navigation, focus control in dialogs, appropriate color contrast; animations never block a task.
- No production-scale video pipeline, real-time infrastructure or complex editor collaboration during P0.

## 22. Tenant data isolation implementation checklist

1. Write down whether Better Auth `organization` is the canonical tenant ID or is mapped 1:1 to a domain `tenants` table. Use one single canonical ID in tenant-owned business rows.
2. Identity is global (`users`); membership is contextual (`memberships`: `user_id`, `tenant_id`, `role`, `status`). One user may have different roles in two tenants.
3. Every tenant-owned aggregate stores a tenant key (or is strictly joined through an entity containing it), with meaningful composite unique constraints and indexes.
4. Requests resolve session -> active tenant -> active membership -> permission -> resource ownership and state; never accept role from a request body or trust a client-supplied tenant scope.
5. Membership role change, removal and tenant status changes must invalidate access on the next authorized request; don't rely only on stale client session claims.
6. Course enrollment, lessons, quizzes, attempts, certificates and reports **must use the same tenant boundary**. Server must validate IDs in relation to that boundary before updating.
7. All reads, mutation paths, exports, search results, counts, bulk APIs and audit views must prove tenant scoping, including indirect entity joins.
8. Add two-tenant tests for same user/different roles, invalid membership, guessed IDs, switching organization, stale tabs, nested object updates, bulk mutation, and deleted/suspended tenants.
9. PostgreSQL RLS is **optional defense-in-depth** for the prototype; if added, test setting/clearing tenant context on every pooled connection and fail closed. RLS never replaces application authorization.
10. Platform-wide admin paths live behind separate high-trust permission checks and must never be exposed by ordinary tenant admin roles.

## 23. Agent tool and skill usage policy

- **Current documentation:** consult framework/library official docs; Context7 MCP optional for compatible agent environments. Never assume an MCP exists without checking.
- **API work:** generate/read OpenAPI spec; test requests with Bruno or API tests; Scalar can display documented endpoints.
- **UI:** use Playwright browser tests; optional Playwright MCP for agent-driven inspection if available.
- **Database:** inspect with migrations and restricted development credentials; database MCP optional, never production credentials or unrestricted SQL exposed to an agent.
- **Decision records:** new dependency, auth integration strategy, schema change affecting tenant isolation, or major boundary change -> short ADR.
- **Per-task artifact:** feature spec with user stories, interactions, API, schema, permissions, states, tests and status changes.
- **Agent workflow:** inspect → identify scope → propose small slice → implement → run verification → update docs → report trade-offs. Do not claim unexecuted tests passed.

## 24. Feature specification template (copy per feature)

```markdown
# Feature: <name>
Status: PLANNED | IN_PROGRESS | DONE | LATER
Phase: NOW | NEXT | LATER | FUTURE
Owner roles: <roles>
Purpose: <problem solved>
User stories: <as a ... I want ... so ...>
UI/screens: <routes, components, interactive behavior, all states>
Data model: <entities, relationships, indexes and constraints>
API contract: <routes, request/response, errors>
Tenant boundary: <tenant resolution and access rules>
Business rules: <state transitions, invariants, validation>
Edge cases: <concurrency, duplicate actions, revoked access>
Acceptance criteria: <objective verifiable checklist>
Tests: <unit, integration, cross-tenant, optional E2E>
Dependencies: <required earlier slices>
Future extensions: <explicitly NOT implemented now>
Documentation change log: <links to migrations, ADRs, routes>
```

---

## 25. Final project rules (agent must not forget)

1. **Multi-tenancy first, everywhere.**
2. **Single locally runnable modular monolith first; distributed architecture later only if needed.**
3. **Current goal = interactive, meaningful prototype, not deployed production SaaS.**
4. **Deployment, high-scale load work, production ops, real payments, advanced media = documented roadmap only.**
5. **Authorization and tenant isolation are never 'later'.**
6. **Feature status is factual; planned features must remain labeled planned.**
7. **Small tested vertical slices beat giant scaffolds and fake UI.**
8. **Document functional behavior, entities, flows, APIs, assumptions, and limitations alongside code.**
9. **Prefer maintainable architecture to trend-driven complexity.**
10. **Whenever uncertain, surface the decision and propose a practical default rather than silently inventing requirements.**

**Next recommended action:** Implement **M0 and M1 only**, beginning with tenancy, membership, roles, and cross-tenant security tests.
