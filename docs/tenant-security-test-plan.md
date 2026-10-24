# LearnSphere LMS — Multi-Tenant Security & Isolation Test Plan

> **Role:** Application Security Engineer & QA Lead  
> **Mandate:** Zero cross-tenant data leakage. Every tenant-scoped feature must pass this security test suite.  
> **Status Code Invariant:** Cross-tenant resource lookups MUST return `404 Not Found` (never `403` or `200`).

---

## 1. Test Environment Setup & Fictional Seed Matrix

All security tests operate against two completely isolated test organizations:

| Context | Tenant 1: Northstar Academy | Tenant 2: Horizon Corp |
| :--- | :--- | :--- |
| **Tenant Slug** | `northstar` | `horizon` |
| **Tenant ID** | `11111111-1111-1111-1111-111111111111` | `22222222-2222-2222-2222-222222222222` |
| **Org Owner** | `owner@northstar.edu` | `owner@horizon.com` |
| **Admin** | `admin@northstar.edu` | `admin@horizon.com` |
| **Instructor** | `prof@northstar.edu` | `trainer@horizon.com` |
| **Learner** | `alice@northstar.edu` | `bob@horizon.com` |
| **Cross-Org User** | `charlie@shared.com` (`INSTRUCTOR` in Northstar, `STUDENT` in Horizon) | |
| **Sample Resource**| Course A1 (`UUID: a1a1a1a1-...`) | Course B1 (`UUID: b1b1b1b1-...`) |

---

## 2. Security Attack Scenarios & Test Matrix

| Test ID | Threat Scenario | Attack Vector | Expected HTTP Status | Expected Failure Code |
| :--- | :--- | :--- | :--- | :--- |
| **SEC-01** | **Direct IDOR Read** | Alice (Northstar) requests Course B1 (Horizon) via Northstar slug | `404 Not Found` | `NOT_FOUND` |
| **SEC-02** | **Direct IDOR Mutation** | Alice (Northstar) attempts to update Course B1 (Horizon) | `404 Not Found` | `NOT_FOUND` |
| **SEC-03** | **Header Tampering** | User supplies `X-Tenant-ID: horizon` in request to `northstar` slug | `Ignored` (Resolves Northstar) | Scoped to Northstar |
| **SEC-04** | **Foreign Slug Access** | Alice (Northstar) requests `/api/v1/tenants/horizon/courses` | `404 Not Found` | `ORGANIZATION_NOT_FOUND` |
| **SEC-05** | **Nested Object Hijack** | Northstar Instructor creates module with `course_id` of Horizon | `404 Not Found` / DB FK Violation | `NOT_FOUND` / DB Abort |
| **SEC-06** | **Cross-Tenant Enrollment**| Northstar Admin attempts to enroll Bob (Horizon member) into Northstar course | `400 Bad Request` | `INVALID_MEMBERSHIP` |
| **SEC-07** | **Suspended Org Access** | Member makes API request to a `SUSPENDED` tenant | `404 Not Found` | `ORGANIZATION_UNAVAILABLE` |
| **SEC-08** | **Answer Key Sniffing** | Student requests quiz start payload; checks for `is_correct` field | `200 OK` | Answer keys scrubbed |
| **SEC-09** | **Privilege Escalation**| Student sends `PATCH /members/me` with `{"role": "ADMIN"}` | `403 Forbidden` / `400 Bad Request` | `FORBIDDEN` |
| **SEC-10** | **Invitation Intercept** | Bob attempts to claim invitation sent to `dave@horizon.com` | `403 Forbidden` | `INVITATION_EMAIL_MISMATCH` |

---

## 3. Automated Vitest Security Test Suite Blueprint

```typescript
// apps/api/test/security/tenant-isolation.test.ts
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildTestApp } from "../helpers/test-app";
import { seedSecurityTestDatabase } from "../helpers/security-seed";

describe("Multi-Tenant Security & Isolation Matrix", () => {
  let app: any;
  let tokens: Record<string, string>;
  let fixtures: any;

  beforeAll(async () => {
    app = await buildTestApp();
    const seed = await seedSecurityTestDatabase();
    tokens = seed.tokens;
    fixtures = seed.fixtures;
  });

  afterAll(async () => {
    await app.close();
  });

  it("SEC-01: prevents IDOR read of cross-tenant resource (must return 404)", async () => {
    // Alice (Northstar) attempts to fetch Course B1 (Horizon)
    const response = await app.inject({
      method: "GET",
      url: `/api/v1/tenants/northstar/courses/${fixtures.horizonCourse.id}`,
      headers: {
        authorization: `Bearer ${tokens.aliceNorthstar}`,
      },
    });

    // 404 is required to prevent leaking resource existence
    expect(response.statusCode).toBe(404);
    expect(response.json().code).toBe("NOT_FOUND");
    expect(response.json()).not.toHaveProperty("title");
  });

  it("SEC-02: prevents cross-tenant resource update (must return 404)", async () => {
    const response = await app.inject({
      method: "PATCH",
      url: `/api/v1/tenants/northstar/courses/${fixtures.horizonCourse.id}`,
      headers: {
        authorization: `Bearer ${tokens.profNorthstar}`,
      },
      payload: {
        title: "Malicious Tampered Title",
      },
    });

    expect(response.statusCode).toBe(404);
  });

  it("SEC-04: rejects user accessing organization where they lack active membership", async () => {
    // Alice (Northstar only) attempts to access Horizon's course catalog
    const response = await app.inject({
      method: "GET",
      url: "/api/v1/tenants/horizon/courses",
      headers: {
        authorization: `Bearer ${tokens.aliceNorthstar}`,
      },
    });

    expect(response.statusCode).toBe(404);
    expect(response.json().code).toBe("NOT_FOUND");
  });

  it("SEC-05: database composite foreign key aborts nested cross-tenant injection", async () => {
    // Northstar instructor attempts to create a module pointing to Horizon Course ID
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/tenants/northstar/modules",
      headers: {
        authorization: `Bearer ${tokens.profNorthstar}`,
      },
      payload: {
        courseId: fixtures.horizonCourse.id, // Foreign course ID
        title: "Illegal Nested Module",
      },
    });

    // Route-level check or DB composite constraint fails
    expect([400, 404]).toContain(response.statusCode);
  });

  it("SEC-07: immediately blocks access to suspended organizations", async () => {
    // Platform admin suspends Horizon Corp
    await app.inject({
      method: "PATCH",
      url: "/api/v1/platform/tenants/horizon/status",
      headers: {
        authorization: `Bearer ${tokens.platformAdmin}`,
      },
      payload: { status: "SUSPENDED" },
    });

    // Bob (Horizon Student) attempts normal read
    const response = await app.inject({
      method: "GET",
      url: "/api/v1/tenants/horizon/courses",
      headers: {
        authorization: `Bearer ${tokens.bobHorizon}`,
      },
    });

    expect(response.statusCode).toBe(404);
  });

  it("SEC-08: quiz start API strictly omits correct answer keys from student payloads", async () => {
    const response = await app.inject({
      method: "POST",
      url: `/api/v1/tenants/northstar/quizzes/${fixtures.northstarQuiz.id}/attempts`,
      headers: {
        authorization: `Bearer ${tokens.aliceNorthstar}`,
      },
    });

    expect(response.statusCode).toBe(201);
    const body = response.json();
    
    // Check that isCorrect is completely absent from all questions and options
    body.attempt.questions.forEach((q: any) => {
      expect(q).not.toHaveProperty("correctOptionId");
      expect(q).not.toHaveProperty("answerKey");
      q.options.forEach((opt: any) => {
        expect(opt).not.toHaveProperty("isCorrect");
      });
    });
  });
});
```
