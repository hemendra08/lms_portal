# LearnSphere LMS — Code Organization & Development Guidelines

> **Document Status:** Ratified Architecture Standard  
> **Audience:** Senior Software Engineers, Product Architects, Code Quality Reviewers, and AI Agents  
> **Core Mandate:** Keep LearnSphere clean, simple, organized, professional, and strictly tenant-isolated. Zero premature bloat.

---

## Table of Contents

1. [Architectural Overview & Monorepo Topology](#1-architectural-overview--monorepo-topology)
2. [Domain Module Separation & Responsibilities](#2-domain-module-separation--responsibilities)
3. [Simple & Predictable Naming Standards](#3-simple--predictable-naming-standards)
4. [Layered Architecture & Vertical Slice Workflow](#4-layered-architecture--vertical-slice-workflow)
5. [Clean Code & Anti-Overengineering Invariants](#5-clean-code--anti-overengineering-invariants)
6. [Frontend Architecture & The 5 Mandatory UI States](#6-frontend-architecture--the-5-mandatory-ui-states)
7. [Safe Feature Integration & Multi-Tenant Security](#7-safe-feature-integration--multi-tenant-security)
8. [Git Branch Strategy & Demo Feature Quarantine](#8-git-branch-strategy--demo-feature-quarantine)
9. [Feature Documentation Protocol](#9-feature-documentation-protocol)
10. [Post-Task Change Explanation Protocol](#10-post-task-change-explanation-protocol)

---

## 1. Architectural Overview & Monorepo Topology

LearnSphere is implemented as a **TypeScript Decoupled Modular Monolith** managed with Turborepo and `pnpm` workspaces:

```text
learnsphere/
├── apps/
│   ├── api/                    # Fastify 5 REST API (Port 4000)
│   │   ├── src/
│   │   │   ├── hooks/          # Fastify hooks (tenant-context, auth-session)
│   │   │   ├── modules/        # Domain modules (tenancy, catalog, enrollment, assessment, instructor)
│   │   │   ├── plugins/        # Fastify plugins (auth, cors, helmet, swagger/scalar)
│   │   │   └── app.ts          # Fastify application builder
│   │   └── test/               # Integration test suites & helpers
│   └── web/                    # Next.js 15 App Router (Port 3000)
│       └── src/
│           ├── app/            # App Router routes (/organizations, /t/[tenantSlug]/...)
│           ├── components/     # UI components (ui/, dashboard/, members/, organizations/)
│           └── lib/            # Client libraries (api-client, query hooks, utils)
├── packages/
│   ├── db/                     # Drizzle ORM schemas, PostgreSQL client, migrations
│   │   ├── drizzle/            # SQL migration files
│   │   └── src/
│   │       ├── schema/         # Modular database table schemas
│   │       └── index.ts        # Database connection & exports
│   └── shared/                 # Pure TypeScript Zod contracts, DTOs, enums, route params
│       └── src/                # Modular contract files (tenancy, catalog, enrollments, quizzes...)
├── docs/                       # Architecture specifications, feature specs, ADRs, roadmaps
└── .agents/                    # Agent guidelines and specialized project skills
```

### Strict Monorepo Dependency Invariants:
1. **`packages/shared`** is the lowest-level dependency. It **MUST NOT** import from any other workspace package or database library. It is 100% pure TypeScript and Zod.
2. **`packages/db`** depends only on `@learnsphere/shared`, `drizzle-orm`, and `postgres`.
3. **`apps/api`** may import `@learnsphere/shared` and `@learnsphere/db`.
4. **`apps/web`** may import `@learnsphere/shared`.
5. **`apps/web` MUST NEVER import `@learnsphere/db` or backend modules directly.** All data access from the browser occurs via HTTP calls to Fastify endpoints (proxied locally through Next.js rewrites).

---

## 2. Domain Module Separation & Responsibilities

The system is partitioned into cohesive domain modules. Each module owns its business logic, policies, and Fastify routes.

| Domain Module | Primary Responsibilities | Owned Database Schemas | API Route Prefix |
| :--- | :--- | :--- | :--- |
| **`identity`** (Core) | User accounts, credentials, sessions, password hashing via Better Auth | `users`, `sessions`, `accounts`, `verifications` | `/api/auth/*` |
| **`tenancy`** | Organization lifecycle, discovery, membership requests, settings, invitations | `organizations`, `tenant_memberships`, `tenant_invitations`, `tenant_membership_requests`, `audit_events` | `/api/v1/organizations/*`, `/api/v1/t/:tenantSlug/*` |
| **`catalog`** | Courses, syllabus hierarchy (modules, lessons), learning resources | `courses`, `modules`, `lessons`, `course_resources` | `/api/v1/t/:tenantSlug/courses/*` |
| **`enrollment`** | Student course registrations, roster status, lesson completion progress | `course_enrollments`, `lesson_progress` | `/api/v1/t/:tenantSlug/enrollments/*`, `/api/v1/t/:tenantSlug/progress/*` |
| **`assessment`** | Quizzes, questions, attempts, assignments, submissions, grading | `quizzes`, `quiz_questions`, `quiz_attempts`, `quiz_attempt_answers`, `assignments`, `assignment_submissions` | `/api/v1/t/:tenantSlug/quizzes/*`, `/api/v1/t/:tenantSlug/assignments/*` |
| **`instructor`** | Instructor grading workflows, aggregated cohort analytics | Reads across catalog, enrollment, and assessment within tenant | `/api/v1/t/:tenantSlug/instructor/*` |

### Module Boundary Rules:
- **No Cross-Module Database Mutations:** A route in `catalog` must never directly mutate `course_enrollments` (owned by `enrollment`) or `quizzes` (owned by `assessment`).
- **Communication via Public Interfaces:** When `assessment` needs to check whether a student is enrolled, it calls a domain policy or service in `enrollment`, or relies on verified foreign keys.
- **Tenant Scope Separation:**
  - **Global User Scope (`/api/v1/users/me/*`, `/organizations`):** Actions performed by an authenticated user before or outside of an organization context (browsing public workspaces, submitting join requests, viewing personal dashboard).
  - **Tenant Workspace Scope (`/api/v1/t/:tenantSlug/*`, `/t/[tenantSlug]/...`):** Actions performed strictly within the boundary of an organization. Protected by the `tenant-context.ts` Fastify hook.

---

## 3. Simple & Predictable Naming Standards

Clean code begins with predictable names that any engineer can understand instantly.

### 3.1 Naming Reference Matrix

| Artifact | Convention | Examples | Anti-Patterns to Avoid |
| :--- | :--- | :--- | :--- |
| **Files & Folders** | `kebab-case` | `membership-requests.ts`, `tenant-context.ts`, `course-policy.ts` | `MembershipRequests.ts`, `tenant_context.ts`, `helpers.ts` |
| **TypeScript Identifiers** | `camelCase` | `canReviewMembershipRequests`, `createTestUser`, `tenantSlug` | `Can_Review_Requests`, `usr_id`, `doIt()` |
| **Types & Interfaces** | `PascalCase` | `TenantMembershipRequest`, `CreateCourseInput`, `UserSession` | `ITenantMembershipRequest`, `t_request_data` |
| **React Components** | `PascalCase` | `JoinRequestModal`, `MembershipRequestsTab`, `CourseCard` | `joinRequestModal.tsx`, `requests_tab.tsx` |
| **Database Tables** | `snake_case` (plural) | `tenant_membership_requests`, `courses`, `users` | `TenantMembershipRequests`, `tbl_course` |
| **Database Columns** | `snake_case` | `tenant_id`, `created_at`, `is_discoverable` | `tenantId`, `createdAt`, `is_disc` |
| **TanStack Query Keys** | Hierarchical Array | `['tenant', slug, 'requests']`, `['courses', slug]` | `['tenant-courses-' + slug]` |
| **API Endpoints** | RESTful `kebab-case` | `GET /api/v1/t/:tenantSlug/requests`, `POST /api/v1/organizations` | `/api/v1/getRequestsByTenant`, `/api/v1/do_enroll` |

### 3.2 Domain Terminology Rules:
- **"Organization" / "Workspace":** Use for all user-facing UI labels, product concepts, and business entities (e.g., "Join Organization", "Create Workspace").
- **"Tenant" (`tenantId`, `tenantSlug`):** Use for architectural, multi-tenant isolation, database foreign keys, and routing internals.

---

## 4. Layered Architecture & Vertical Slice Workflow

Every feature must be implemented in a complete, thin vertical slice. Never build a backend endpoint without contracts, tests, or UI integration.

### Vertical Slice Sequence:

```mermaid
flowchart TD
    Step1["Step 1: Contracts Definition\npackages/shared/src/<domain>.ts\nDefine Zod input/output schemas & DTO types"]
    Step2["Step 2: Database Schema & Migration\npackages/db/src/schema/<domain>.ts\nDefine Drizzle tables with composite foreign keys"]
    Step3["Step 3: Domain Authorization Policy\napps/api/src/modules/<domain>/policies/\nPure TypeScript rule functions (canEditCourse, canReview)"]
    Step4["Step 4: Fastify Route Handler\napps/api/src/modules/<domain>/routes/\nRegister endpoint with Zod type provider & tenant hook"]
    Step5["Step 5: Automated Integration Tests\napps/api/test/integration/<domain>/\nExecute 4-point isolation matrix with teardown"]
    Step6["Step 6: Frontend Next.js View\napps/web/src/app/... & components/\nTanStack Query hooks, React Hook Form, 5 UI states"]

    Step1 --> Step2 --> Step3 --> Step4 --> Step5 --> Step6
```

---

## 5. Clean Code & Anti-Overengineering Invariants

LearnSphere enforces radical simplicity. Premature abstractions harm maintainability more than duplication.

### The Anti-Bloat Rules:
1. **Zero Generic Repositories:** Do NOT create `BaseRepository<T>`, `GenericService<T>`, or complex database abstraction wrappers. Drizzle ORM already provides type-safe, chainable query methods. Write clear queries directly in domain services or route handlers.
2. **Thin Route Handlers, Pure Policies:** Fastify route handlers handle HTTP concerns (request parsing, response formatting, status codes). Business rules and authorization logic must live in pure, exportable TypeScript functions under `policies/`.
3. **No Unnecessary Dependencies:** Never install a third-party npm package if standard Node.js or existing tools (`node:crypto`, Drizzle, Zod) already solve the problem cleanly. Check `docs/tech-stack.md` before installing any package.
4. **No Premature Microservices or Queues:** The entire system runs as a modular monolith in a single repository. Do NOT introduce Redis, Kafka, RabbitMQ, BullMQ, or Docker containers for background jobs until formal P2 requirements demand them.
5. **Radical Type Safety:**
   - Compile with `strict: true` and zero compiler warnings.
   - Never use `any`.
   - Never use unvalidated type assertions (`as unknown as T`) to silence the compiler.
   - Use `z.infer<typeof schema>` or `z.input<typeof schema>` to maintain 100% sync between runtime validation and compile-time types.

---

## 6. Frontend Architecture & The 5 Mandatory UI States

Frontend code in `apps/web` must be predictable, accessible, responsive, and provide clear user feedback.

### 6.1 Component Hierarchy:
- **Primitives (`apps/web/src/components/ui/`):** Pure design-system components from shadcn/ui (`button.tsx`, `dialog.tsx`, `card.tsx`, `badge.tsx`, `input.tsx`).
- **Domain Components (`apps/web/src/components/<domain>/`):** Reusable domain widgets (`components/members/membership-requests-tab.tsx`, `components/organizations/join-request-modal.tsx`).
- **App Router Pages (`apps/web/src/app/.../page.tsx`):** Route page shells responsible for route param extraction, title rendering, and mounting domain components.

### 6.2 The 5 Mandatory UI States
Every view or card that fetches or mutates data MUST explicitly handle five distinct states:

```tsx
// Example of canonical 5-state handling
export function CourseList({ tenantSlug }: { tenantSlug: string }) {
  const { data: courses, isLoading, isError, error, refetch } = useCourses(tenantSlug);

  // State 1: Loading
  if (isLoading) {
    return <CourseListSkeleton />;
  }

  // State 2: Error
  if (isError) {
    return (
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>Failed to load courses</AlertTitle>
        <AlertDescription>{error?.message || 'An unexpected error occurred.'}</AlertDescription>
        <Button onClick={() => refetch()} variant="outline" className="mt-2">Try Again</Button>
      </Alert>
    );
  }

  // State 3: Empty
  if (!courses || courses.length === 0) {
    return (
      <EmptyState
        icon={BookOpen}
        title="No courses created yet"
        description="Get started by creating your first course syllabus."
        action={<Button asChild><Link href={`/t/${tenantSlug}/courses/new`}>Create Course</Link></Button>}
      />
    );
  }

  // State 4: Success / Interactive
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
      {courses.map((course) => (
        <CourseCard key={course.id} course={course} />
      ))}
    </div>
  );
}

// State 5: Unauthorized (Handled at page layout / route boundary)
export function UnauthorizedView() {
  return (
    <div className="text-center py-12">
      <ShieldAlert className="h-12 w-12 text-destructive mx-auto" />
      <h2 className="text-xl font-bold mt-4">Access Denied</h2>
      <p className="text-muted-foreground mt-2">You do not have permission to view this section.</p>
      <Button asChild className="mt-4"><Link href="/organizations">Back to Workspaces</Link></Button>
    </div>
  );
}
```

---

## 7. Safe Feature Integration & Multi-Tenant Security

Multi-tenancy is LearnSphere's primary architectural invariant. Any leak between tenants is a catastrophic defect.

### Security Invariants:
1. **Server-Side Tenant Resolution:** Fastify `preHandler` (`apps/api/src/hooks/tenant-context.ts`) extracts `:tenantSlug` from the URL, queries the database to confirm the organization is `ACTIVE`, checks the user's active membership, and decorates `req.tenant` and `req.membership`.
2. **Never Trust Client Payloads:** Never read `tenantId` from request bodies, query parameters, or client headers. Always use `req.tenant.id`.
3. **The 404 IDOR Defense Rule:** If an authenticated user in Tenant A attempts to read or mutate a resource belonging to Tenant B (by guessing a UUID), the backend MUST return `404 Not Found`. Never return `403 Forbidden` (which confirms the resource exists) and never return `200 OK`.
4. **Relational Composite Foreign Keys:** Every child table references the parent table via composite `(tenant_id, parent_id)`:
   ```sql
   FOREIGN KEY (tenant_id, course_id) REFERENCES courses(tenant_id, id) ON DELETE CASCADE;
   ```
5. **Automated Test Teardown:** All test suites must hook into `apps/api/test/helpers/test-cleanup.ts` so that test users, sessions, and organizations are wiped at the end of each suite without touching manual user data (`@gmail.com`, `hemsa-classes`).

---

## 8. Git Branch Strategy & Demo Feature Quarantine

To keep production-ready code clean, safe, and deployable, Git branching follows a strict three-tier structure:

```mermaid
gitGraph
   commit id: "Initial stable LMS"
   branch dev
   checkout dev
   commit id: "feat(tenancy): add discovery contracts"
   branch feat/T07-org-discovery
   checkout feat/T07-org-discovery
   commit id: "feat(tenancy): add discovery endpoint"
   commit id: "test(tenancy): add isolation tests"
   checkout dev
   merge feat/T07-org-discovery id: "Merge PR into dev"
   checkout main
   merge dev id: "Release Milestone to main"
   branch demo
   checkout demo
   commit id: "demo: add mock seed script"
```

### Branch Responsibilities:
- **`main`:** Stable, production-ready, release-tagged LMS. Direct commits to `main` are strictly forbidden.
- **`dev`:** Active development integration branch. Feature branches branch from and merge into `dev`.
- **`feat/<id>-<description>` / `fix/<id>-<description>`:** Short-lived branches (maximum lifespan: 2 days).
- **`demo`:** Dedicated presentation branch for local mock demonstrations.

### The Strict Demo Quarantine Invariant:
- **Zero Demo Bypasses in `main` or `dev`:** Never commit demo-only shortcuts such as:
  - Returning OTP codes in API JSON response bodies.
  - Hardcoded authentication bypasses (e.g. `if (email === 'demo') bypassPassword()`).
  - Auto-logging into accounts without credentials.
  - Hardcoded test API tokens or fake mock responses.
- The real application must ALWAYS enforce authentic credentials, secure password hashing, and active session validation.
- **Never Commit Secrets:** `.env`, `.env.local`, and private credentials must remain in `.gitignore`.
- **Branch Protection:** Never switch, merge, rebase, push, or delete branches without explicit human approval.

---

## 9. Feature Documentation Protocol

For every non-trivial feature or vertical slice, document the implementation in `docs/features/<feature-name>.md` following this 7-point specification template:

```markdown
# Feature Specification: <Feature Name> (<Feature ID>)

## 1. What It Does
High-level summary of the user capability and workflows enabled.

## 2. Why It Exists
The architectural problem or business requirement addressed.

## 3. Where Code Lives
- Shared Contracts: `packages/shared/src/<domain>.ts`
- Database Schema: `packages/db/src/schema/<domain>.ts`
- Domain Policies: `apps/api/src/modules/<domain>/policies/<policy>.ts`
- API Routes: `apps/api/src/modules/<domain>/routes/<route>.ts`
- UI Views: `apps/web/src/app/...` and `apps/web/src/components/<domain>/`
- Tests: `apps/api/test/integration/<domain>/<feature>.test.ts`

## 4. Module Interactions & Dependencies
List of domains interacted with (e.g., Tenancy -> Memberships -> Catalog).

## 5. APIs & Database Schemas
- Endpoints: Route, HTTP method, request schema, response DTO.
- Tables: New columns, indexes, composite foreign keys.

## 6. Business & Security Rules
- Authorization invariants (which roles can perform which actions).
- Anti-spam, rate limiting, and IDOR protection rules.

## 7. Test Verification Evidence
- 4-point test matrix results.
- Actual execution command and terminal output.
```

---

## 10. Post-Task Change Explanation Protocol

After completing any development task, the author or agent MUST explain the work to the user using the following 6-point report:

1. **What was changed:** Clear, plain-language description of functionality added or modified.
2. **Why it was changed:** Business rationale, bug fix reason, or roadmap milestone goal.
3. **Which files were affected:** Clickable markdown file links with specific line ranges.
4. **Whether other modules were affected:** Impact analysis on consumers, shared contracts, or foreign domains.
5. **Test execution results:** Real terminal command output from `pnpm test` and `pnpm typecheck` (never claim tests pass without running them).
6. **Pending items or next steps:** Clear statement of what remains in progress or recommendations for the next vertical slice.
