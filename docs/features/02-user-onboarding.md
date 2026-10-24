# Feature Specification: FEAT-ID-02 User Onboarding & Invitations

> **Feature ID:** `FEAT-ID-02`  
> **Related Blueprint IDs:** `I03`, `T04`  
> **Module:** `memberships`  
> **Priority:** `BUILD NOW`  

---

## 1. Feature Name & Purpose
- **Feature Name:** Tenant Member Invitations & Onboarding Flow
- **Purpose:** Allow Organization Admins to invite instructors, students, and mentors into their organization using cryptographically secure, time-bound invitation tokens.

---

## 2. Priority & Phase
- **Priority:** `BUILD NOW (Priority 0 / Milestone M1)`
- **Implementation Status:** `PLANNED`

---

## 3. Actors & Required Permissions
- **Organization Owner / Admin:** Can issue and revoke invitations (`members:invite`, `members:deactivate`).
- **Invited User:** Can claim invitation token via email link.

---

## 4. Functional Requirements
1. **FR-ID-02.1:** Org Admin can invite a user by specifying email and role (`INSTRUCTOR`, `STUDENT`, `ADMIN`, `MENTOR_MANAGER`).
2. **FR-ID-02.2:** System generates a high-entropy, cryptographically secure 256-bit token; only the SHA-256 hash is stored in the database.
3. **FR-ID-02.3:** Invitations expire after 7 calendar days.
4. **FR-ID-02.4:** Accepting an invitation creates an active `member` record binding the user to the organization.
5. **FR-ID-02.5:** Invitations cannot be claimed multiple times (`status = 'ACCEPTED'`).

---

## 5. Detailed User Workflow
1. Tenant Admin visits `/t/northstar/members` and clicks "Invite Member".
2. Admin enters email (`alice@northstar.edu`) and selects role `STUDENT`.
3. System inserts record into `invitation` with `status = 'PENDING'` and `expires_at = NOW() + 7 days`.
4. Admin copies generated link or system dispatches invite notification.
5. Alice opens link `/t/northstar/invite?token=sec_abc123`.
6. System verifies token validity, expiration, and status.
7. Alice registers or signs in; clicks "Accept Invitation".
8. System transitions invitation to `ACCEPTED` and inserts `member` row (`role = 'STUDENT'`).
9. Alice is redirected to `/t/northstar/dashboard`.

---

## 6. UI Interactions & Component Behavior
- **Screen:** `SCR-ORG-02` (Members Roster), `SCR-COM-03` (Invitation Acceptance).
- **Copy Link:** Toast notification with "Invitation link copied to clipboard".
- **Expiration Badge:** "Expires in 6 days" badge in pending invitations tab.
- **Revoke Button:** Destructive button with confirmation alert.

---

## 7. Backend Business Rules
1. Non-Owners cannot issue `OWNER` invitations.
2. If an active membership already exists for that email in that tenant, the request is rejected with `409 Conflict`.
3. If an existing `PENDING` invitation exists for the email, sending another invalidates or refreshes the existing token.

---

## 8. Database Relationships
- Table: `invitation` (`tenant_id`, `email`, `role`, `token_hash`, `expires_at`, `status`).
- Foreign key: `tenant_id` references `organization(id)` ON DELETE CASCADE.

---

## 9. Proposed APIs
- `GET /api/v1/tenants/:slug/invitations` — List pending invitations.
- `POST /api/v1/tenants/:slug/invitations` — Issue new invitation.
- `DELETE /api/v1/tenants/:slug/invitations/:id` — Revoke invitation.
- `GET /api/v1/tenants/:slug/invitations/validate?token=...` — Validate token.
- `POST /api/v1/tenants/:slug/invitations/accept` — Accept invitation.

---

## 10. Input Validation (Zod)
```typescript
export const CreateInvitationSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  role: z.enum(["ADMIN", "INSTRUCTOR", "STUDENT", "MENTOR_MANAGER"]),
});

export const AcceptInvitationSchema = z.object({
  token: z.string().trim().min(32).max(128),
});
```

---

## 11. Loading, Empty, Error, & Success States
- **Loading:** Table skeleton on invitations tab.
- **Empty:** "No pending invitations".
- **Error:** Expired/Invalid token screen ("This invitation has expired or has already been used.").
- **Success:** Immediate redirect to tenant dashboard.

---

## 12. Edge Cases
- **User claims invite with different email:** System requires the logged-in email to match the invitation email to prevent token interception.
- **Token expired:** System returns `400 Bad Request` with code `INVITATION_EXPIRED`.

---

## 13. Tenant Isolation Requirements
- Invitations are strictly scoped to `tenant_id`. An invitation issued by Northstar Academy cannot be accepted to gain membership in Horizon Corp.

---

## 14. Test Scenarios
1. Admin issues invitation; verify SHA-256 token hashing in database.
2. User accepts valid invitation; membership created with specified role.
3. User attempts to claim expired invitation (mock time > 7 days) → rejected.
4. User attempts to claim already accepted invitation → rejected.

---

## 15. Acceptance Criteria
- [ ] Invitation tokens are securely hashed.
- [ ] 7-day expiration window enforced.
- [ ] Accepting invite immediately grants tenant membership.
- [ ] Email mismatch is blocked.
- [ ] Automated tests pass.

---

## 16. Dependencies
- Prerequisites: `FEAT-ORG-01` (Organization Management), `FEAT-ID-03` (Authentication).

---

## 17. Deferred Enhancements
- Bulk CSV member upload — Phase `BUILD NEXT (P1)`.
- SCIM auto-provisioning — Phase `LATER (P2)`.
