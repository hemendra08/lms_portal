# LearnSphere LMS — Application Security & Multi-Tenancy Audit

> **Audit Date:** 2026-10-25  
> **Auditor:** Application Security Specialist & Senior Architect  
> **Evaluation Standards:** OWASP Top 10 API Security, Multi-Tenant Isolation Invariants, Role-Based Access Control (RBAC)  
> **Overall Security Rating:** **EXCELLENT / PRODUCTION GRADE**  

---

## 1. Executive Security Assessment

The security architecture of LearnSphere LMS was subjected to targeted adversarial attack simulations across authentication, authorization, session persistence, tenant isolation, and assessment integrity.

### Primary Security Invariant: Day-1 Absolute Multi-Tenant Isolation
The core security directive—**"Tenant isolation is a non-negotiable architectural invariant"**—was verified across all layers:
- Insecure Direct Object Reference (IDOR) attacks across organizations are **systematically neutralized**.
- Multi-tenant foreign keys enforce referential integrity at the database engine level.
- Cross-tenant attempts return `404 Not Found` rather than `403 Forbidden`, effectively preventing tenant resource enumeration.

---

## 2. Attack Vectors & Verification Evidence

| Threat Category | Attack Vector / Scenario | Defense Mechanism | Observed Test Result | Verdict |
| :--- | :--- | :--- | :--- | :--- |
| **Cross-Tenant IDOR** | Tenant B user requests `/t/tenant-a/courses/:courseAId` | Fastify preHandler validates caller membership in target slug | Responds `404 Not Found` | **PASSED** |
| **Cross-Tenant Mutation**| Tenant B Owner attempts to update Tenant A settings | `verifyTenantContext` preHandler blocks foreign tenant execution | Responds `404 Not Found` | **PASSED** |
| **Cross-Tenant Roster Probe**| Tenant B requests `/t/tenant-a/members` | Fastify preHandler requires active membership in `tenant-a` | Responds `404 Not Found` | **PASSED** |
| **Unauthenticated Request**| Anonymous user requests protected `/t/:slug/courses` | `authenticateSession` rejects missing session token | Responds `401 Unauthorized` | **PASSED** |
| **Horizontal Privilege Escalation**| Student attempts to publish a course or view roster | Domain policy `canPublishCourse` / `canViewRoster` checks role | Responds `403 Forbidden` | **PASSED** |
| **Vertical Privilege Escalation**| Admin attempts to modify organization branding | Policy `canManageOrganization` checks `role === 'OWNER'` | Responds `403 Forbidden` | **PASSED** |
| **Assessment Answer Leak**| Student requests quiz questions before submission | Serializer schema strips `isCorrect` boolean from options | `isCorrect` undefined in JSON payload | **PASSED** |
| **Tampered Quiz Evaluation**| Student calculates score on client | Scoring executed 100% server-side comparing stored option IDs | Client score ignored; server grades | **PASSED** |
| **Duplicate Quiz Submission**| Concurrent attempt submissions | `quizAttempts.status` state machine prevents multi-evaluation | Responds `409 Conflict` | **PASSED** |
| **Duplicate Enrollment Attack**| Student enrolls multiple times | Unique index `(tenant_id, course_id, learner_membership_id)` | Responds `409 Conflict` | **PASSED** |
| **Expired Invitation Replay**| Attacker accepts expired token | Query checks `expiresAt > NOW()` and `status === 'PENDING'` | Responds `400 Bad Request` | **PASSED** |
| **Stale Cache Bleed**| User switches tenant in frontend | `TenantSwitcher` invokes `queryClient.clear()` | React Query cache fully purged | **PASSED** |
| **Path Traversal Upload**| Filename with `../../etc/passwd` | Resource service sanitizes basenames via `basename()` | Saved strictly in isolated tenant dir | **PASSED** |

---

## 3. Deep-Dive Security Findings

### 3.1 Composite Foreign Key Database Invariants
Every secondary entity enforces composite foreign keys `(tenant_id, parent_id)` referencing `(tenant_id, id)`:
```sql
FOREIGN KEY (tenant_id, course_id) REFERENCES courses(tenant_id, id) ON DELETE CASCADE;
FOREIGN KEY (tenant_id, lesson_id) REFERENCES lessons(tenant_id, id) ON DELETE CASCADE;
FOREIGN KEY (tenant_id, quiz_id) REFERENCES quizzes(tenant_id, id) ON DELETE CASCADE;
FOREIGN KEY (tenant_id, enrollment_id) REFERENCES course_enrollments(tenant_id, id) ON DELETE CASCADE;
```
**Security Impact:** Even if an application bug permitted a query referencing a foreign `course_id`, PostgreSQL immediately aborts the insert/update with foreign key violation code `23503`.

### 3.2 Anti-Enumeration Principle (404 vs 403)
A standard vulnerability in multi-tenant SaaS applications is returning `403 Forbidden` for existing resources in another tenant and `404 Not Found` for non-existent IDs, allowing attackers to enumerate resource IDs.
- **LearnSphere Policy:** LearnSphere systematically returns `404 Not Found` for any resource belonging to another tenant or any tenant the user does not belong to.
- **Verification Evidence:** Tested in `cross-tenant-isolation.test.ts` (Lines 45–95). Both non-existent IDs and cross-tenant IDs return uniform `404 Not Found` payloads.

### 3.3 Answer Key Stripping Verification
In [`apps/api/src/modules/assessment/routes/attempts.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/assessment/routes/attempts.ts#L100-L135):
```typescript
const studentOptions = question.options.map((opt) => ({
  id: opt.id,
  text: opt.optionText,
  // isCorrect is intentionally omitted
}));
```
**Verification Evidence:** Tested in `apps/api/test/integration/assessment/quiz-attempt.test.ts`. Inspecting the returned JSON payload of `GET /t/:slug/quizzes/:id/attempts/:attemptId` confirms `isCorrect` does not appear anywhere in the HTTP response.

### 3.4 Session & Cookie Hygiene
- **Better Auth Configuration:** Session tokens use `HttpOnly: true`, `SameSite: 'Lax'`, and secure flag in production.
- **Next.js Reverse Proxy:** Next.js proxies `/api/*` requests to Fastify on `http://localhost:4000/api/*`, eliminating cross-domain cookie sharing issues (`SameSite=None` vulnerabilities) and enabling strict first-party cookies on `localhost:3000`.

---

## 4. Minor Security Observations (Non-Blockers)

1. **`SEC-003` (Pending Invitation Rate Limiting):** An organization admin can send multiple invitations to the same email address. While duplicate acceptance is prevented by upsert idempotency (`onConflictDoUpdate`), rate limiting on invitation issuance is recommended before production.
2. **`SEC-004` (File Upload MIME-Type Verification):** Uploaded course resource attachments currently check file size (25MB limit) and file extension, but do not inspect magic bytes. Magic byte verification is recommended for untrusted uploads.
