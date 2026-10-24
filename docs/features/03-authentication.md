# Feature Specification: FEAT-ID-01 Authentication & Session Lifecycle

> **Feature ID:** `FEAT-ID-01`  
> **Related Blueprint IDs:** `I01`  
> **Module:** `identity`  
> **Priority:** `BUILD NOW`  

---

## 1. Feature Name & Purpose
- **Feature Name:** Global User Authentication & Session Management
- **Purpose:** Provide secure user identity verification, password hashing, session issuance, and session revocation using Better Auth with PostgreSQL Drizzle storage.

---

## 2. Priority & Phase
- **Priority:** `BUILD NOW (Priority 0 / Milestone M1)`
- **Implementation Status:** `PLANNED`

---

## 3. Actors & Required Permissions
- **Unauthenticated Visitor:** Can access login and registration.
- **Authenticated User:** Can access profile and session termination (`logout`).

---

## 4. Functional Requirements
1. **FR-ID-01.1:** Users can sign in using email and password.
2. **FR-ID-01.2:** Passwords hashed using industry-standard algorithms (Argon2 / bcrypt) with salt.
3. **FR-ID-01.3:** Successful login issues an `HttpOnly; SameSite=Lax; Path=/` session cookie.
4. **FR-ID-01.4:** Fastify `onRequest` hook validates session token on protected routes.
5. **FR-ID-01.5:** Logout invalidates the session token in the database and clears the browser cookie.

---

## 5. Detailed User Workflow
1. User visits `/login`.
2. Enters email and password.
3. Frontend dispatches `POST /api/auth/sign-in/email`.
4. Better Auth validates credentials against `user` and `account` tables.
5. System creates row in `session` table and returns session cookie.
6. User is redirected to `/select-organization` or their default organization dashboard.

---

## 6. UI Interactions & Component Behavior
- **Screen:** `SCR-COM-01` (Login).
- **Form:** Email and password fields with "Show/Hide Password" toggle.
- **Button State:** "Signing in..." with spinner while request is in flight.
- **Error Display:** Alert banner ("Invalid email or password. Please try again.").

---

## 7. Backend Business Rules
1. Passwords must be at least 8 characters long.
2. Session tokens expire after 7 days of inactivity (sliding window).
3. Session cookies are protected against client-side JavaScript access (`HttpOnly`).

---

## 8. Database Relationships
- Table: `user` (Global account identity).
- Table: `session` (Active session tokens, `user_id`, `active_organization_id`).
- Table: `account` (Hashed password credentials).

---

## 9. Proposed APIs
- `POST /api/auth/sign-in/email` — Email & password authentication.
- `POST /api/auth/sign-out` — Session termination.
- `GET /api/auth/get-session` — Session status verification.
- `GET /api/v1/me` — Current authenticated user profile.

---

## 10. Input Validation (Zod)
```typescript
export const SignInSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(8).max(128),
});
```

---

## 11. Loading, Empty, Error, & Success States
- **Loading:** Submit button disabled with spinner.
- **Error:** Clean error alert banner; inputs flagged with `aria-invalid`.
- **Success:** Seamless redirect without layout shifts.

---

## 12. Edge Cases
- **Inactive / Suspended User Account:** If `user.status === 'SUSPENDED'`, login succeeds but all protected API routes fail with `401 Unauthorized` (`ACCOUNT_SUSPENDED`).
- **Concurrent Logins:** User can hold active sessions on desktop and mobile simultaneously.

---

## 13. Tenant Isolation Requirements
- Authentication is **Global**. Users log into their account once, and subsequently access organizations where they hold valid active memberships.

---

## 14. Test Scenarios
1. Valid credentials produce 200 OK and `Set-Cookie` header.
2. Invalid password returns 401 Unauthorized with generic message.
3. Protected route without cookie returns 401.
4. Logging out revokes session; subsequent requests fail with 401.

---

## 15. Acceptance Criteria
- [ ] Better Auth handles email/password authentication.
- [ ] Session cookie uses `HttpOnly` and `SameSite=Lax`.
- [ ] Password hashes never logged or returned in DTOs.
- [ ] Session termination successfully purges session row.

---

## 16. Dependencies
- Prerequisites: Milestone M0 Database setup and Fastify plugin registration.

---

## 17. Deferred Enhancements
- Two-Factor Authentication (MFA / TOTP) — Phase `LATER (P2)`.
- Enterprise SSO (SAML 2.0 / OIDC) — Phase `LATER (P2)`.
