---
name: testing-verification
description: >-
  Use this skill when authoring, executing, or debugging automated Vitest unit and
  integration test suites, with a focus on cross-tenant isolation and security attacks.
---

# Testing & Verification Skill

## 1. When to Use
Activate this skill whenever completing a vertical slice, writing new domain policies, creating endpoints, or validating security regression suites in `apps/api/test/`.

## 2. Required Inputs & Documentation
- Implementation code under test.
- [`docs/tenant-security-test-plan.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/tenant-security-test-plan.md) — 10 canonical security attack scenarios.
- [`docs/test-scenarios.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/test-scenarios.md) — Persona-based verification matrix.
- [`docs/definition-of-done.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/definition-of-done.md) — Testing criteria.

## 3. Step-by-Step Testing Workflow
1. **Test Harness Initialization:**
   - Use in-memory Fastify test instance via `buildTestApp()`.
   - Dispatch requests using `app.inject({ method, url, headers, payload })`.
2. **The 4-Part Mandatory Test Matrix:**
   - **Test 1 (Authorized Success):** Valid actor in Tenant A performs action on Tenant A resource → assert `200/201`.
   - **Test 2 (Validation Rejection):** Malformed payload or missing required fields → assert `400 Bad Request`.
   - **Test 3 (Role Denied):** Student attempts privileged action (e.g. course publish) → assert `403 Forbidden`.
   - **Test 4 (Cross-Tenant Attack / IDOR):** Valid actor in Tenant B requests Tenant A's resource UUID → assert **`404 Not Found`** (never `200` or `403`).
3. **Domain Policy Unit Tests:**
   - Write pure unit tests for policy functions (`canEditCourse`, `canAccessLesson`) covering 100% of branch conditions.
4. **Execution & Log Verification:**
   - Execute the test suite using `pnpm test` (or `pnpm test <filename>`).
   - Inspect the terminal output and assert that all test cases pass cleanly without unhandled rejections.

## 4. Quality & Security Checkpoints (Rule 16)
- [ ] **Fact-Based Quality:** The test was physically executed and terminal output was inspected.
- [ ] Cross-tenant attack test asserts `404 Not Found` and confirms no entity data is returned.
- [ ] Assessment start tests verify `is_correct` answer keys are stripped from learner payloads.
- [ ] Database test state is cleanly isolated and reset between test runs.

## 5. Expected Outputs
- Passing Vitest test files in `apps/api/test/`.
- Verifiable test run logs showing passed assertions.

## 6. Completion Criteria
- All tests in the test suite pass cleanly (`0 failures`).
- Test output confirms both positive actions and cross-tenant security denials.

## 7. Actions the Agent Must Avoid
- ❌ **NEVER claim a test passed without actually running it and inspecting the output.**
- ❌ Do NOT omit the cross-tenant isolation test case from any tenant-scoped feature.
- ❌ Do NOT mock the entire database layer for integration tests; verify real queries and composite foreign key constraints.
