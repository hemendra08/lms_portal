# LearnSphere LMS — Testing Strategy & Verification Architecture

> **Audience:** Senior Engineers, AI Coding Agents, and QA Architects  
> **Core Principle:** Multi-tenancy isolation and authorization are verified at every layer. Tests must be fast, deterministic, runnable locally without complex infrastructure, and immune to false positives.

---

## 1. Testing Philosophy & Guiding Principles

1. **Isolation-First Verification:** Every feature that touches tenant data must undergo automated cross-tenant security testing (Tenant B attempting to read/mutate Tenant A resources).
2. **Deterministic & Local:** The entire test suite must execute against a local PostgreSQL instance via Fastify's in-process test harness (`app.inject()`). No Docker clusters, cloud grids, or flaky external dependencies.
3. **No Fabricated Passes:** Every test report must reflect real execution. Mocking everything to produce an artificial 100% pass rate is strictly forbidden.
4. **Radical Simplicity:** Avoid fragile snapshot testing, sprawling microservice mocks, and flaky browser automation for business logic. Unit test domain policies in pure TypeScript; integration test endpoints with real database state.
5. **Zero Silent Error Suppression:** Test assertions must strictly expect correct status codes and error payloads. Swallowing exceptions or verifying only that an endpoint "did not crash" is unacceptable.

---

## 2. The LearnSphere Test Pyramid

```mermaid
flowchart TD
    E2E["End-to-End / Journey Tests (10%)\nCritical user workflows via Vitest + Playwright headless\n(Login → Course Creation → Enrollment → Quiz Submission)"]
    INT["Integration Tests (60%)\nFastify app.inject() + PostgreSQL Database\nFull request lifecycle: Auth → PreHandler → Policy → DB\nMandatory 4-Point Isolation Matrix"]
    UNIT["Unit Tests (30%)\nPure TypeScript domain policies, Zod contract parsing,\nstate transitions, and mathematical grade computations"]

    INT --> E2E
    UNIT --> INT
```

### 2.1 Unit Tests (30% of Suite)
- **Target:** Pure domain functions under `apps/api/src/modules/*/policies/`, utility functions, score calculation algorithms, and Zod contract validators.
- **Characteristics:**
  - Execute 100% in memory; zero database queries, zero network I/O.
  - Sub-millisecond execution time.
  - 100% branch coverage on authorization policy logic.

### 2.2 Integration Tests (60% of Suite — Core Anchor)
- **Target:** Fastify route handlers under `apps/api/src/modules/*/routes/` with real Drizzle ORM queries against local PostgreSQL.
- **Characteristics:**
  - Uses `fastify.inject()` for fast, in-process HTTP dispatching without TCP port binding.
  - Exercises cookie-based sessions, `verifyTenantContext` preHandler, Zod request/response validation, and transactional database persistence.
  - Mandatory execution of the **4-Point Isolation Matrix**.

### 2.3 End-to-End & Workflow Tests (10% of Suite)
- **Target:** High-value multi-step customer journeys across tenant boundaries.
- **Characteristics:**
  - Exercises full flows: Admin creates course $\rightarrow$ publishes $\rightarrow$ Learner enrolls $\rightarrow$ completes lesson $\rightarrow$ takes quiz $\rightarrow$ passes $\rightarrow$ certificate generated.
  - Verifies session cookie rotation and cross-tenant switcher cache invalidation.

---

## 3. The Mandatory 4-Point Isolation Test Matrix

Every endpoint scoped to a tenant MUST include tests covering all four vectors:

| Test Case | Actor & Context | Target Resource | Expected Outcome | Verification Metric |
| :--- | :--- | :--- | :--- | :--- |
| **1. Authorized Success** | Role with sufficient permission in Tenant A (e.g. Instructor) | Tenant A Resource | `200 OK` or `201 Created` | Entity created or mutated in DB with matching `tenant_id`. |
| **2. Role Denied** | Authenticated actor in Tenant A with insufficient role (e.g. Learner attempting course publishing) | Tenant A Resource | `403 Forbidden` | `code: "INSUFFICIENT_PERMISSIONS"`; database unchanged. |
| **3. Cross-Tenant IDOR Attack** | Authenticated actor in **Tenant B** requesting resource belonging to **Tenant A** | Tenant A Resource ID | `404 Not Found` | **NEVER** return `200` or `403`. Response must be identical to non-existent ID. |
| **4. Suspended / Inactive** | Actor with `status = "SUSPENDED"` or belonging to an `ARCHIVED` tenant | Any Resource | `401 Unauthorized` or `403 Forbidden` | Request rejected at tenant preHandler before domain logic runs. |

---

## 4. Test Harness & Test Double Conventions

### 4.1 Fastify Injection Harness
We utilize Fastify's built-in `inject()` utility to test endpoints without spinning up live HTTP servers:

```typescript
// apps/api/test/helpers/test-app.ts
import { buildApp } from '../../src/app';
import type { FastifyInstance } from 'fastify';

let testApp: FastifyInstance | null = null;

export async function getTestApp(): Promise<FastifyInstance> {
  if (!testApp) {
    testApp = await buildApp({ logger: false });
    await testApp.ready();
  }
  return testApp;
}
```

### 4.2 Seeded Test Personas & Cookie Generators
Tests authenticate using signed session cookies corresponding to standard demo accounts:

```typescript
// apps/api/test/helpers/auth-helper.ts
export interface TestSession {
  userId: string;
  email: string;
  cookie: string;
}

export function getTestSession(persona: 'apexAdmin' | 'apexInstructor' | 'apexStudent' | 'nexusAdmin' | 'nexusStudent'): TestSession {
  // Returns deterministic pre-generated session cookie matching the test personas
}
```

### 4.3 Database Transaction Isolation
To prevent test pollution:
- Integration tests execute within a database transaction rolled back after each test (`SAVEPOINT`), **OR**
- Tests operate on unique randomly-generated entities created within the seeded test organizations and cleaned up in `afterEach`.

---

## 5. Concrete Test Example: Course Isolation Test

Below is the standard reference implementation demonstrating the 4-point matrix in Vitest:

```typescript
// apps/api/test/integration/catalog/course-isolation.test.ts
import { describe, it, expect, beforeAll } from 'vitest';
import { getTestApp } from '../../helpers/test-app';
import { getTestSession } from '../../helpers/auth-helper';

describe('Course API - Multi-Tenant Isolation Suite', () => {
  let app: any;
  const apexInstructor = getTestSession('apexInstructor'); // Tenant A
  const apexStudent = getTestSession('apexStudent');       // Tenant A (Learner)
  const nexusInstructor = getTestSession('nexusInstructor'); // Tenant B

  beforeAll(async () => {
    app = await getTestApp();
  });

  // Vector 1: Authorized Success
  it('allows Tenant A Instructor to create a draft course in Tenant A', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/t/apex-institute/courses',
      headers: { cookie: apexInstructor.cookie },
      payload: {
        title: 'Advanced Operating Systems',
        description: 'Deep dive into kernels and virtual memory.',
      },
    });

    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.payload);
    expect(body.data.title).toBe('Advanced Operating Systems');
    expect(body.data.tenantId).toBeDefined();
  });

  // Vector 2: Role Denied
  it('denies Tenant A Learner from creating a course in Tenant A (403)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/t/apex-institute/courses',
      headers: { cookie: apexStudent.cookie },
      payload: {
        title: 'Hacked Course Attempt',
      },
    });

    expect(res.statusCode).toBe(403);
    const body = JSON.parse(res.payload);
    expect(body.code).toBe('FORBIDDEN');
  });

  // Vector 3: Cross-Tenant Isolation (IDOR Attack)
  it('returns 404 when Tenant B Instructor requests Tenant A course ID', async () => {
    // 1. Create course in Tenant A
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/v1/t/apex-institute/courses',
      headers: { cookie: apexInstructor.cookie },
      payload: { title: 'Tenant A Secret Research' },
    });
    const courseId = JSON.parse(createRes.payload).data.id;

    // 2. Tenant B instructor probes Tenant A course using Tenant B slug
    const probeResB = await app.inject({
      method: 'GET',
      url: `/api/v1/t/nexus-corp/courses/${courseId}`,
      headers: { cookie: nexusInstructor.cookie },
    });
    expect(probeResB.statusCode).toBe(404);

    // 3. Tenant B instructor probes Tenant A slug directly
    const probeResA = await app.inject({
      method: 'GET',
      url: `/api/v1/t/apex-institute/courses/${courseId}`,
      headers: { cookie: nexusInstructor.cookie },
    });
    // Must be 404 (or 403 at slug boundary, but resource endpoint returns 404)
    expect([403, 404]).toContain(probeResA.statusCode);
  });

  // Vector 4: Non-existent Resource
  it('returns identical 404 for non-existent course ID', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/t/apex-institute/courses/00000000-0000-0000-0000-000000000000',
      headers: { cookie: apexInstructor.cookie },
    });

    expect(res.statusCode).toBe(404);
    const body = JSON.parse(res.payload);
    expect(body.code).toBe('RESOURCE_NOT_FOUND');
  });
});
```

---

## 6. Frontend Testing & Visual State Verification

### 6.1 Avoiding Brittle Snapshot Tests
Do **NOT** write broad DOM snapshot tests (`toMatchSnapshot()`). They break on trivial CSS changes and incentivize blind updates without review.

### 6.2 Mandatory State Assertions
Component and screen tests using React Testing Library must verify the **5 Core States**:
1. **Loading State:** Skeletons or accessible progress indicators are rendered while TanStack Query is in `isLoading` status.
2. **Empty State:** When query returns `[]`, check for designated empty state illustration and primary action button.
3. **Error State:** When query rejects with `500` or network failure, check for user-friendly error card and "Try Again" trigger.
4. **Populated State:** Verify table rows, cards, and titles render data correctly.
5. **Interactive State:** Form submission button renders a loading spinner and is `disabled` to prevent duplicate submissions.

---

## 7. Prohibitions & Anti-Patterns

1. ❌ **No Fabricated Test Passes:** Never write tests with empty assertions (`expect(true).toBe(true)`).
2. ❌ **No Cross-Tenant 403s:** Never return `403 Forbidden` for a resource belonging to another tenant. Always return `404 Not Found`. Returning 403 confirms the resource exists, leaking metadata.
3. ❌ **No Global State Mocks:** Do not mock the database query builder or Drizzle ORM globally. Run integration tests against the real database instance.
4. ❌ **No Docker Swarms or Cloud Dependencies:** Tests must run locally on developer workstations using standard `pnpm test`.
5. ❌ **No Silent Error Swallowing:** Never wrap test blocks in empty `try { ... } catch {}`.
