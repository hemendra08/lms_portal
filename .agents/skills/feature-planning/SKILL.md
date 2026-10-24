---
name: feature-planning
description: >-
  Use this skill when preparing to implement any new feature, proposing non-trivial
  architecture or schema changes, or breaking down a roadmap milestone before writing code.
---

# Feature Planning Skill

## 1. When to Use
Activate this skill at the beginning of any non-trivial coding task (involving more than one file, schema mutations, or new API routes). Never begin writing code until feature planning is complete.

## 2. Required Inputs & Documentation
Before planning, review the project source of truth:
- [`docs/feature-roadmap.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/feature-roadmap.md) — Identify feature ID and priority tier (`BUILD NOW`, `BUILD NEXT`, `LATER`).
- Relevant specification in [`docs/features/`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/features/).
- [`docs/architecture.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/architecture.md) & [`docs/multi-tenancy.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/multi-tenancy.md).

## 3. Step-by-Step Planning Workflow
1. **Scope Verification:** Confirm feature is in `BUILD NOW (P0)` or approved for current milestone.
2. **Actor & Role Mapping:** Identify permitted roles (`PLATFORM_SUPER_ADMIN`, `OWNER`, `ADMIN`, `INSTRUCTOR`, `STUDENT`).
3. **Tenant Boundary Analysis:** Determine how tenant context is resolved (`/api/v1/tenants/:tenantSlug`).
4. **Data Contract Definition:** Draft input parameters, request body Zod schemas, and sanitized response DTOs.
5. **Database Impact Assessment:** Identify affected tables, non-nullable `tenant_id` requirements, and composite foreign keys.
6. **Authorization Invariants:** Specify Tier 1 route guards and Tier 2 pure domain policies (`canMutateResource`).
7. **Cross-Tenant Test Scenario:** Formulate an explicit attack scenario (Tenant B requesting Tenant A resource).

## 4. Quality & Security Checkpoints
- [ ] Tenant context is derived strictly server-side from session and URL slug.
- [ ] No client-supplied `tenantId` in request bodies or query params is trusted.
- [ ] Cross-tenant access denials return `404 Not Found` (never `403 Forbidden`).
- [ ] Answer keys or internal secrets are stripped from response DTOs.

## 5. Expected Outputs
A concise Markdown plan matching Section 2.1 of `AGENTS.md`:
```markdown
### Task: <Feature Name> (<Feature ID>)
- Scope: BUILD NOW | BUILD NEXT
- Target Roles: ...
- Tenant Context: Route slug resolution via preHandler
- Database Schema: Modified tables with composite keys
- API Contracts: Route, method, input/output schemas
- Authorization Invariant: Domain policy checks
- Cross-Tenant Test Plan: Attack vector & expected 404 response
```

## 6. Completion Criteria
- Feature plan is shared with the user/lead for review and confirmation before proceeding to code.

## 7. Actions the Agent Must Avoid
- ❌ Do NOT jump directly into coding or creating files before presenting the plan.
- ❌ Do NOT propose features from `LATER` or `FUTURE` tiers.
- ❌ Do NOT bypass multi-tenancy rules or composite key specifications.
