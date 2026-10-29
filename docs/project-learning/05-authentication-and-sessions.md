# 05 — Authentication, Sessions & Identity Management

> **Audience:** Full-Stack Engineers, Security Specialists, and Technical Interviewees  
> **Source of Truth:** Verified from [`apps/api/src/plugins/auth.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/plugins/auth.ts), [`apps/api/src/hooks/auth-context.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/hooks/auth-context.ts), and [`packages/db/src/schema/auth.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/db/src/schema/auth.ts).

---

## 1. Authentication Philosophy: Identity vs. Membership

A critical architectural distinction in LearnSphere is the separation of **Global Identity** from **Tenant Membership**:

```mermaid
flowchart TD
    User["Global User Identity\n(users table: id, email, name, passwordHash)"]
    Session["Session Token\n(sessions table: userId, token, expiresAt)"]
    User --> Session

    subgraph OrgMemberships ["Contextual Tenant Memberships"]
        MemA["Tenant Membership A\nOrg: Apex Academy\nRole: INSTRUCTOR"]
        MemB["Tenant Membership B\nOrg: Nexus University\nRole: STUDENT"]
        MemC["Tenant Membership C\nOrg: CyberSec Institute\nRole: OWNER"]
    end

    User --> MemA
    User --> MemB
    User --> MemC
```

- **Authentication answers:** *"Who are you?"* (e.g. `alex@example.com`). This is globally scoped. A user signs up once and logs into the platform with one set of credentials.
- **Authorization answers:** *"What are you allowed to do inside Organization X?"* (e.g. Can Alex edit the "Python 101" course inside `apex-academy`?). This is evaluated separately per organization via `tenant_memberships`.

---

## 2. Better Auth Integration & Database Schema

LearnSphere integrates **Better Auth** using its native Drizzle ORM PostgreSQL adapter.

### Database Tables ([`packages/db/src/schema/auth.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/db/src/schema/auth.ts)):
1. **`users`:** Holds user profile and credentials (`id`, `name`, `email`, `emailVerified`, `image`, `platformRole`, `createdAt`, `updatedAt`).
2. **`sessions`:** Tracks active logged-in sessions (`id`, `userId`, `token`, `expiresAt`, `ipAddress`, `userAgent`).
3. **`accounts`:** Stores credential providers (e.g. `password` provider storing hashed passwords, or OAuth providers in future tiers).
4. **`verifications`:** Temporary tokens for email verification or password reset flows.

### Fastify Route Mounting ([`apps/api/src/app.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/app.ts)):
Better Auth routes are mounted directly onto Fastify at `/api/auth/*`:
```typescript
app.route({
  method: ['GET', 'POST'],
  url: '/api/auth/*',
  async handler(request, reply) {
    const url = new URL(request.url, `http://${request.headers.host || 'localhost:4000'}`);
    const headers = fromNodeHeaders(request.headers);
    const req = new Request(url.toString(), {
      method: request.method,
      headers,
      ...(request.body && ['POST', 'PUT', 'PATCH'].includes(request.method)
        ? { body: JSON.stringify(request.body) }
        : {}),
    });

    const response = await auth.handler(req);
    // Forward status, cookies, and headers back to client
    ...
  }
});
```

---

## 3. Session Authentication Lifecycle & The Fastify Hook

Every request entering Fastify passes through the global `authenticateSession` hook registered on `onRequest` in [`apps/api/src/hooks/auth-context.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/hooks/auth-context.ts):

```mermaid
sequenceDiagram
    autonumber
    actor Client as Browser Client
    participant Hook as Fastify onRequest (authenticateSession)
    participant DB as PostgreSQL (sessions & users)
    participant Handler as Route Handler

    Client->>Hook: Request with cookie: better-auth.session_token
    Note over Hook: 1. Check Bearer Authorization header<br/>2. Fallback to session cookie
    Note over Hook: Split signed cookie: token.signature -> extract raw token
    Hook->>DB: SELECT session, user FROM sessions INNER JOIN users WHERE token = ? AND expiresAt > NOW()
    alt Session Valid & Active
        DB-->>Hook: User record (id, email, name, platformRole)
        Hook->>Hook: Decorate request.user = { id, email, name, platformRole }
    else Session Expired or Missing
        Hook->>Hook: Leave request.user undefined (Public route)
    end
    Hook->>Handler: Proceed to preHandler & route logic
```

### Cookie Signature Extraction:
Better Auth signs session cookies in the format:
$$\text{Cookie Value} = \text{raw\_token} \mathbin{.} \text{signature}$$
In [`auth-context.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/hooks/auth-context.ts), the hook handles this cleanly:
```typescript
if (!token && request.cookies) {
  const rawToken =
    request.cookies['better-auth.session_token'] ||
    request.cookies.session_token ||
    request.cookies.session;

  if (rawToken) {
    // Better Auth signs session cookies as `${token}.${signature}`
    token = rawToken.includes('.') ? rawToken.split('.')[0] : rawToken;
  }
}
```

### Dual-Mode Authentication (Cookies & Bearer Tokens):
To support both **browser navigation** (cookies) and **automated integration tests or API clients** (Bearer tokens), the hook supports both:
1. First, it inspects `request.headers.authorization` for `Bearer <token>`.
2. If absent, it inspects `request.cookies['better-auth.session_token']`.

---

## 4. Frontend Authentication Integration (`apps/web`)

In [`apps/web/src/lib/auth-client.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/lib/auth-client.ts), we initialize the Better Auth React client:
```typescript
import { createAuthClient } from 'better-auth/react';

export const authClient = createAuthClient({
  baseURL:
    typeof window !== 'undefined'
      ? window.location.origin
      : process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
});

export const { signIn, signUp, signOut, useSession } = authClient;
```

### Sign-Up Workflow:
1. User enters name, email, and password on `/register`.
2. `signUp.email({ email, password, name })` posts to `/api/auth/sign-up/email`.
3. Better Auth hashes the password using modern cryptographic hashing (Scrypt / Argon2id).
4. A session token is created, saved in `sessions`, and sent back in an `HttpOnly` cookie.
5. The user is redirected to `/organizations` to create or join an organization.

### Sign-In Workflow:
1. User enters email and password on `/login`.
2. `signIn.email({ email, password })` posts to `/api/auth/sign-in/email`.
3. If valid, the session cookie is refreshed and stored.
4. User is redirected to their default dashboard or organization view.

### Sign-Out Workflow:
1. User clicks "Sign Out" in the user dropdown.
2. `signOut()` posts to `/api/auth/sign-out`.
3. Fastify deletes the session row from `sessions` and expires the cookie.
4. `queryClient.clear()` flushes all cached data in the browser, and the user is redirected to `/login`.

---

## 5. Security Invariants & Attack Defenses

| Threat Vector | Defense Mechanism in LearnSphere |
| :--- | :--- |
| **XSS (Cross-Site Scripting) Session Theft** | Session cookies are configured with `HttpOnly: true`. Malicious JavaScript injected via an XSS payload cannot access `document.cookie` to steal session tokens. |
| **CSRF (Cross-Site Request Forgery)** | Cookies are configured with `SameSite: Lax`. The browser will not send session cookies on cross-origin POST or state-changing requests triggered by third-party sites. |
| **Stale / Revoked Sessions** | On every request, `authenticateSession` queries PostgreSQL for `gt(sessions.expiresAt, new Date())`. If a user logs out or an admin deletes a session, access is revoked immediately across all tabs. |
| **Session Fixation** | Better Auth generates a new, cryptographically random 32-byte session token upon every successful login, invalidating any pre-authentication tokens. |

---

## 6. Summary & Next Step

Now that user identity and sessions are authenticated, how does the system isolate data between organizations?

Proceed to the most critical document in this repository: [`06-multi-tenancy-deep-dive.md`](./06-multi-tenancy-deep-dive.md)!
