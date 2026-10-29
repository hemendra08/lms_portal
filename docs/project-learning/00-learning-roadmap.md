# 00 — Active Learning Roadmap & Study Plan

> **Goal:** Transform you from an AI-assisted user into an authoritative Senior Full-Stack Engineer and System Architect who can independently debug, explain, modify, and defend LearnSphere.

---

## 1. Learning Philosophy: Active Engineering vs. Passive Reading

Software architecture cannot be mastered by simply reading code or memorizing interview answers. True architectural mastery comes from **mental execution** (tracing code line-by-line without running it), **deliberate sabotage** (breaking invariants to see what fails), and **architectural defense** (explaining *why* an alternative was rejected).

This curriculum is structured across **4 progressive phases**:
1. **Week 1: Core Foundation & Mental Models** (Tenancy, Database Schemas, Session Auth)
2. **Week 2: Backend Deep Dive** (Fastify Lifecycle, Domain Policies, Composite Keys, Security)
3. **Week 3: Frontend Architecture & Real-Time Sync** (Next.js 15 App Router, TanStack Query, 5 UI States)
4. **Week 4: Advanced Systems, Algorithms & Interview Defense** (Calculations, Concurrency, IDOR Defenses)

---

## 2. Phase-by-Phase Learning Schedule

```mermaid
flowchart TD
    P1["Phase 1: Foundation & Tenancy\n- Global Users vs Tenants\n- Composite Keys\n- Sessions"] --> P2["Phase 2: Backend & Policies\n- Fastify Hooks\n- Domain Authorization\n- Transaction Boundaries"]
    P2 --> P3["Phase 3: Frontend App Shell\n- Next.js 15 App Router\n- TanStack Query Cache\n- 5 UI States"]
    P3 --> P4["Phase 4: Domain Engines & Interview Prep\n- Quiz Engine & Grading\n- Progress Tracking Math\n- Staff Interview Defense"]
```

---

### Phase 1: Foundation & Multi-Tenancy (Days 1–7)

#### Objective
Understand how a single user exists globally in the system, but acquires distinct roles (`OWNER`, `ADMIN`, `INSTRUCTOR`, `STUDENT`) across multiple independent organizations.

#### Required Reading & File Inspection:
- [ ] [`01-project-overview.md`](./01-project-overview.md)
- [ ] [`06-multi-tenancy-deep-dive.md`](./06-multi-tenancy-deep-dive.md)
- [ ] [`08-database-explained.md`](./08-database-explained.md)
- [ ] Source files to inspect:
  - [`packages/db/src/schema/auth.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/db/src/schema/auth.ts)
  - [`packages/db/src/schema/organizations.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/db/src/schema/organizations.ts)
  - [`packages/db/src/schema/memberships.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/db/src/schema/memberships.ts)
  - [`apps/api/src/hooks/tenant-context.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/hooks/tenant-context.ts)

#### Concepts to Master:
- The difference between `users` (global identity) and `tenant_memberships` (contextual role).
- Composite unique index `idx_memberships_org_user` on `(organization_id, user_id)`.
- Why an unauthenticated or cross-tenant request returns `404 Not Found` instead of `403 Forbidden`.

#### Practical Exercise 1.1: Code Tracing
Open `apps/api/src/hooks/tenant-context.ts`. Trace what happens when a user who belongs to `org-a` tries to make a request to `/api/v1/t/org-b/courses`:
1. What query executes first?
2. What happens if `org-b` exists, but the user is not in `tenant_memberships` for `org-b`?
3. Which HTTP status code is emitted? Why is it NOT 403?

#### Practical Exercise 1.2: Safe Modification Drill (Branch: `test/drill-tenancy`)
1. Create a git branch: `git checkout -b drill-tenancy`.
2. In `apps/api/src/hooks/tenant-context.ts`, temporarily change line 86 from `404` to `403`.
3. Run the test suite: `pnpm test`.
4. Observe which integration tests fail (`test/integration/tenancy/cross-tenant-isolation.test.ts`).
5. Revert the change and restore passing tests.

---

### Phase 2: Backend Architecture & Domain Policies (Days 8–14)

#### Objective
Understand how Fastify processes HTTP requests, how Zod validates inputs at the perimeter, how pure domain policies isolate business rules, and how database transactions guarantee atomicity.

#### Required Reading & File Inspection:
- [ ] [`04-system-architecture.md`](./04-system-architecture.md)
- [ ] [`05-authentication-and-sessions.md`](./05-authentication-and-sessions.md)
- [ ] [`07-roles-and-permissions.md`](./07-roles-and-permissions.md)
- [ ] [`10-backend-explained.md`](./10-backend-explained.md)
- [ ] Source files to inspect:
  - [`apps/api/src/app.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/app.ts)
  - [`apps/api/src/modules/catalog/policies/course-policy.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/catalog/policies/course-policy.ts)
  - [`apps/api/src/modules/catalog/routes/courses.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/catalog/routes/courses.ts)
  - [`apps/api/src/modules/tenancy/routes/tenants.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/tenancy/routes/tenants.ts)

#### Concepts to Master:
- Fastify lifecycle order: `onRequest` (auth session) $\rightarrow$ `preHandler` (tenant context) $\rightarrow$ Zod route validation $\rightarrow$ Handler.
- Why authorization checks are pure functions (`canEditCourse(membership, course)`) that take plain objects and return booleans.
- How `db.transaction()` prevents partial records when creating an organization and its initial `OWNER` membership.

#### Practical Exercise 2.1: Verification Drill
Run Vitest on a single backend module to inspect execution:
```bash
pnpm --filter @learnsphere/api test test/integration/catalog/course-lifecycle.test.ts
```
Read the test file and identify the 4 test cases that verify:
1. Instructor creating a course (201 Created)
2. Student attempting to create a course (403 Forbidden)
3. Cross-tenant user requesting course details (404 Not Found)
4. Unauthenticated user request (401 Unauthorized)

---

### Phase 3: Frontend Architecture & Cache Invalidation (Days 15–21)

#### Objective
Understand how Next.js 15 App Router structures tenant views under `/t/[tenantSlug]/...`, how the proxy rewrite transparently handles cookies, and how TanStack Query prevents data leakage between organizations.

#### Required Reading & File Inspection:
- [ ] [`09-frontend-explained.md`](./09-frontend-explained.md)
- [ ] [`15-complete-api-flow-traces.md`](./15-complete-api-flow-traces.md)
- [ ] Source files to inspect:
  - [`apps/web/next.config.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/next.config.ts)
  - [`apps/web/src/app/t/[tenantSlug]/layout.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/layout.tsx)
  - [`apps/web/src/components/navigation/tenant-switcher.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/components/navigation/tenant-switcher.tsx)
  - [`apps/web/src/lib/api-client.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/lib/api-client.ts)

#### Concepts to Master:
- Next.js rewrite proxy: `/api/:path*` $\rightarrow$ `http://localhost:4000/api/:path*` which maintains same-origin cookie context (`localhost:3000`).
- The 5 mandatory UI states: Loading Skeleton, Empty State, Error Banner, Populated Grid/List, Submitting Spinner.
- Why switching organizations MUST call `queryClient.clear()` to purge in-memory TanStack Query cache.

#### Practical Exercise 3.1: Frontend Sabotage Drill
Open `apps/web/src/components/navigation/tenant-switcher.tsx`. Look at `handleSwitch`:
```typescript
const handleSwitch = (newSlug: string) => {
  if (newSlug === currentTenantSlug) return;
  queryClient.clear(); // <-- What happens if you comment this out?
  router.push(`/t/${newSlug}/dashboard`);
};
```
If `queryClient.clear()` is omitted, what visual glitch would a user see when switching from Organization A (where they have 10 courses) to Organization B (where they have 0 courses)? Explain why TanStack Query cache keys would retain stale data if they do not include tenant slug or if un-invalidated.

---

### Phase 4: Domain Engines, Algorithms & Interview Prep (Days 22–30)

#### Objective
Master the high-value business modules: Quiz Engine, Server-Side Grading, Course Progress Calculation, and Assignment Workflows. Confidently answer all interview questions.

#### Required Reading & File Inspection:
- [ ] [`11-course-and-content-flows.md`](./11-course-and-content-flows.md)
- [ ] [`12-enrollment-and-progress.md`](./12-enrollment-and-progress.md)
- [ ] [`13-quizzes-and-grading.md`](./13-quizzes-and-grading.md)
- [ ] [`14-assignments-and-dashboards.md`](./14-assignments-and-dashboards.md)
- [ ] [`16-business-rules-and-algorithms.md`](./16-business-rules-and-algorithms.md)
- [ ] [`17-security-explained.md`](./17-security-explained.md)
- [ ] [`18-debugging-and-performance.md`](./18-debugging-and-performance.md)
- [ ] [`19-interview-questions-and-answers.md`](./19-interview-questions-and-answers.md)

#### Concepts to Master:
- Tamper-proof answer key stripping: `isCorrect` omitted for student payloads until submission review.
- Deterministic progress math: `Math.round((completedLessons / totalLessons) * 100)` and automatic enrollment status transition to `COMPLETED`.
- Idempotent quiz attempt submission: returning existing graded summary if `status === 'SUBMITTED'`.
- PostgreSQL conditional aggregations (`count(case when role = 'STUDENT' then 1 end)`).

---

## 3. Self-Assessment Checkpoints

Before stepping into an interview or making non-trivial changes, ensure you can answer every checkpoint question without looking at notes:

### Checkpoint 1: Multi-Tenancy & Security
- [ ] Why did we choose a Shared Database with Tenant Column + Composite Foreign Keys instead of Schema-per-tenant or Database-per-tenant?
- [ ] What is an IDOR attack? How does returning `404 Not Found` prevent attackers from guessing whether an organization ID or course ID exists?
- [ ] Why is `tenantId` NEVER accepted from a client HTTP request body? Where does the backend get it from?

### Checkpoint 2: Authentication & Sessions
- [ ] How does Better Auth store user credentials? What hashing algorithm is used?
- [ ] How does Fastify authenticate incoming requests? Where are session tokens passed (cookies vs headers)?
- [ ] How does invitation acceptance verify that the person accepting the invite is the intended recipient?

### Checkpoint 3: Database & ORM
- [ ] What is a composite foreign key? Give an example from `packages/db/src/schema/modules.ts`.
- [ ] What does `ON DELETE CASCADE` do on child tables when an organization or course is deleted?
- [ ] Why do we use `postgres` (postgres.js) with Drizzle instead of Prisma?

### Checkpoint 4: Learning Engine & Business Logic
- [ ] Explain what happens when a student checks off the final lesson in a course. How does the database record this, and how does the enrollment status change?
- [ ] How does the Quiz Runner prevent students from inspecting the browser DevTools Network tab to find the correct answer before submitting?
- [ ] How does our system prevent a student from taking a quiz more times than `maxAttempts`?

---

## 4. Next Step

Begin your journey with [`01-project-overview.md`](./01-project-overview.md) for a beginner-to-intermediate walkthrough of what LearnSphere does, who uses it, and how all the moving parts work together.
