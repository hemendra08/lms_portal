---
name: multi-tenant-security-review
description: >-
  Use this skill when auditing endpoints, database schemas, or service logic to ensure
  absolute multi-tenant data isolation and prevent cross-tenant leakage or IDOR attacks.
---

# Multi-Tenant Security Review Skill

## 1. When to Use
Activate this skill before merging any feature slice, after creating database schemas, or when reviewing existing API handlers and data access logic.

## 2. Required Inputs & Documentation
- Implementation diff or target files.
- [`docs/multi-tenancy.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/multi-tenancy.md) — Multi-tenancy architecture & isolation invariants.
- [`docs/tenant-security-test-plan.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/tenant-security-test-plan.md) — 10 attack vectors & test specifications.
- [`docs/authorization-rules.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/authorization-rules.md) — Contextual authorization & anti-lockout rules.

## 3. Step-by-Step Review Workflow
1. **Derivation Check:**
   - Verify that `tenant_id` is derived **exclusively** from server-verified context (`req.tenant.id`).
   - Check that no request body field, header, or query param can override `tenant_id`.
2. **Query Scoping Verification:**
   - Inspect every `SELECT`, `UPDATE`, and `DELETE` query to confirm it contains `WHERE tenant_id = req.tenant.id`.
   - Inspect aggregate queries (`count`, `sum`) to ensure cross-tenant totals never leak.
3. **Database Constraint Audit:**
   - Confirm all child tables use composite foreign keys: `FOREIGN KEY (tenant_id, parent_id) REFERENCES parent(tenant_id, id)`.
4. **IDOR & Status Code Audit:**
   - Verify that requesting another tenant's resource UUID returns **`404 Not Found`** (never `403 Forbidden` or `200 OK`).
5. **Data Payload Sanitization:**
   - Confirm learner-facing assessment endpoints omit `is_correct` answer keys until submission.
   - Confirm audit logs and error messages scrub session tokens, password hashes, and PII.
6. **Client Cache Invalidation:**
   - Confirm switching tenants invalidates client-side query caches.

## 4. Quality & Security Checkpoints
- [ ] Cross-tenant resource lookups yield `404 Not Found`.
- [ ] Composite foreign keys physically exist in database schema.
- [ ] Inactive or suspended tenant memberships immediately block requests.
- [ ] No privilege escalation via body payload tampering.

## 5. Expected Outputs
A security audit report listing:
- Verified isolation invariants.
- Identified vulnerabilities or leakage risks (if any).
- Direct remediation steps and passing security test results.

## 6. Completion Criteria
- Automated security integration test suite passes verifying zero data leakage across `northstar-academy` and `horizon-corp`.

## 7. Actions the Agent Must Avoid
- ❌ Do NOT return `403 Forbidden` for cross-tenant resource lookups.
- ❌ Do NOT approve queries that join across tenants without explicit platform admin scopes.
- ❌ Do NOT skip automated attack test verification.
