# 17 — Security Architecture & Threat Model

> **Audience:** Application Security Specialists, Lead Architects, and Security Auditors  
> **Core Mandate:** Zero Trust, Defense-in-Depth, and Strict Multi-Tenant Data Isolation.

---

## 1. Threat Modeling Overview

LearnSphere is designed under the **Zero Trust Principle**: the server never assumes a request is legitimate simply because it originates from an authenticated session. Every single request must explicitly prove identity, active organization membership, and resource authorization.

```mermaid
flowchart TD
    Attacker["Malicious Actor / Malicious Tenant Member"]
    
    subgraph Defenses ["LearnSphere Multi-Layered Defense Grid"]
        L1["Layer 1: Perimeter Zod Validation\n(Type checking, length constraints, sanitization)"]
        L2["Layer 2: HttpOnly SameSite=Lax Session Tokens\n(XSS & CSRF mitigation)"]
        L3["Layer 3: Tenant Context Hook (verifyTenantContext)\n(Active membership check, 404 IDOR defense)"]
        L4["Layer 4: Pure Domain Policies\n(canEditCourse, canGradeSubmission, role ACLs)"]
        L5["Layer 5: Server-Side Sanitization\n(Stripping answer keys from student payloads)"]
        L6["Layer 6: Composite Engine Foreign Keys\n(PostgreSQL engine-level relational boundary)"]
        L7["Layer 7: Immutable Audit Logging\n(audit_events table for compliance & forensics)"]
    end

    Attacker --> L1
    L1 --> L2
    L2 --> L3
    L3 --> L4
    L4 --> L5
    L5 --> L6
    L6 --> L7
```

---

## 2. In-Depth Threat Matrix & Defenses

| Threat & Attack Vector | Severity | Attack Scenario | LearnSphere Defense Strategy |
| :--- | :---: | :--- | :--- |
| **Cross-Tenant IDOR (Insecure Direct Object Reference)** | **CRITICAL** | User in Tenant A submits `GET /t/tenant-b/courses` or guesses an ID in Tenant B | `verifyTenantContext` preHandler resolves `:tenantSlug`. If caller lacks an active membership in Tenant B, Fastify returns **`404 Not Found`** immediately. |
| **Resource Enumeration Attack** | **HIGH** | Attacker probes URLs to see which companies exist on the platform | System returns **`404 Not Found`** (never `403 Forbidden`). Non-existent tenants and unauthorized tenants are completely indistinguishable. |
| **XSS Session Hijacking** | **HIGH** | Attacker injects JavaScript into course descriptions to steal session cookies | Better Auth session cookies are marked **`HttpOnly: true`**. JavaScript executing in the browser DOM cannot access `document.cookie`. |
| **Cross-Site Request Forgery (CSRF)** | **HIGH** | Malicious site tricks victim into submitting an un-enrolled course drop | Cookies are configured with **`SameSite: Lax`**. The browser refuses to attach session cookies to cross-origin POST requests. |
| **Answer Key Leaking (Exam Cheating)** | **HIGH** | Student inspects Chrome DevTools Network response to find correct quiz answers | Fastify route handler strips `isCorrect` and explanations from the JSON payload for student roles. Answers only exist on the server. |
| **Path Traversal File Disclosure** | **HIGH** | Attacker uploads `../../etc/passwd` to read server files | In `resources.ts`, file names are sanitized using `path.basename()`, and the resolved path is checked to ensure it stays within `uploads/resources/`. |
| **SQL Injection** | **CRITICAL** | Attacker injects `' OR 1=1 --` into course search queries | All database access uses **Drizzle ORM and `postgres.js`**, which strictly execute parameterized queries (`$1, $2`). Raw user input is never concatenated into SQL strings. |
| **Invitation Token Forgery** | **MEDIUM** | Attacker accesses database dump to read pending invitation tokens | The database stores only **SHA-256 hashes** (`tokenHash`). Raw tokens are never stored on disk. |
| **Invitation Email Impersonation** | **MEDIUM** | Alice forwards her invitation link to Eve, who tries to join with her own account | `/invitations/accept` verifies that `invitation.email.toLowerCase() === user.email.toLowerCase()`. If they mismatch, Fastify rejects with `403 Forbidden`. |
| **Horizontal Privilege Escalation (Instructor to Instructor)** | **HIGH** | Instructor Bob tries to edit Professor Alice's course | `canEditCourse` verifies `course.instructorMembershipId === membership.id`. Non-assigned instructors receive `403 Forbidden`. |
| **Suspended Member Access** | **HIGH** | Fired employee attempts to use their active browser session | `verifyTenantContext` requires `membership.status === 'ACTIVE'`. If `SUSPENDED`, access is terminated instantly with `404 Not Found`. |

---

## 3. The 4-Point Isolation Matrix (Automated Verification)

Every tenant-sensitive feature in LearnSphere must satisfy the **Mandatory 4-Point Isolation Matrix**:

```mermaid
flowchart TD
    subgraph Matrix ["The 4-Point Security Verification Matrix"]
        T1["Point 1: Authorized Success\nValid actor in Tenant A accesses Tenant A resource\nExpected: 200 OK / 201 Created"]
        T2["Point 2: Role Denied\nInvalid role (e.g. Student trying to publish course)\nExpected: 403 Forbidden"]
        T3["Point 3: Cross-Tenant Isolation (IDOR Attack)\nValid actor in Tenant B requesting Tenant A resource\nExpected: 404 Not Found (NEVER 200, NEVER 403)"]
        T4["Point 4: Stale / Suspended Membership\nSuspended member attempting access\nExpected: 404 Not Found"]
    end
```

### Verified Test Evidence:
In [`apps/api/test/integration/tenancy/cross-tenant-isolation.test.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/test/integration/tenancy/cross-tenant-isolation.test.ts), all 4 points are tested and pass against live PostgreSQL:
- Test 1: Apex Owner reading Apex courses $\rightarrow$ `200 OK`
- Test 2: Apex Student trying to create course $\rightarrow$ `403 Forbidden`
- Test 3: Nexus Admin trying to read Apex course ID $\rightarrow$ `404 Not Found`
- Test 4: Suspended Apex member accessing Apex dashboard $\rightarrow$ `404 Not Found`

---

## 4. Path Traversal Defense Implementation

In [`apps/api/src/modules/catalog/routes/resources.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/catalog/routes/resources.ts):
```typescript
// Sanitize file path
const safeFilename = path.basename(resource.storageKey);
const uploadDir = path.resolve(process.cwd(), 'uploads/resources');
const resolvedPath = path.resolve(uploadDir, safeFilename);

// Verify path containment
if (!resolvedPath.startsWith(uploadDir)) {
  return reply.status(403).send({
    code: 'ACCESS_DENIED',
    message: 'Invalid file path request.',
  });
}
```
Even if a compromised database row contains `storageKey = '../../../../etc/shadow'`, `path.basename()` extracts only `shadow`, and the containment check guarantees that execution cannot escape `uploads/resources/`.

---

## 5. Summary & Next Step

LearnSphere's security architecture delivers true enterprise-grade defense-in-depth:
- Zero trust perimeter validation via Zod.
- Standardized `404 Not Found` IDOR defense.
- Cryptographic SHA-256 token hashing.
- Tamper-proof server-side answer key stripping.
- Database engine composite foreign keys.

To learn how to inspect, debug, and monitor this system during development, proceed to [`18-debugging-and-performance.md`](./18-debugging-and-performance.md)!
