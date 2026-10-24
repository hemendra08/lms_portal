# Feature Specification: FEAT-MEM-01 Organization Membership & Multi-Tenancy Roles

> **Feature ID:** `FEAT-MEM-01`  
> **Related Blueprint IDs:** `T04`, `I02`  
> **Module:** `memberships`  
> **Priority:** `BUILD NOW`  

---

## 1. Feature Name & Purpose
- **Feature Name:** Multi-Tenant Membership Lifecycle & Role Scoping
- **Purpose:** Connect global user identities to specific organizations, enforce independent roles per organization, and govern member status.

---

## 2. Priority & Phase
- **Priority:** `BUILD NOW (Priority 0 / Milestone M1)`
- **Implementation Status:** `PLANNED`

---

## 3. Actors & Required Permissions
- **Organization Owner / Admin:** View, promote, demote, and suspend members (`members:list`, `members:update_role`, `members:deactivate`).
- **Member:** View own membership details.

---

## 4. Functional Requirements
1. **FR-MEM-01.1:** A single user can have memberships in multiple organizations simultaneously.
2. **FR-MEM-01.2:** A user's role is scoped strictly to each membership (e.g. Instructor in Org A, Student in Org B).
3. **FR-MEM-01.3:** Supported tenant roles: `OWNER`, `ADMIN`, `INSTRUCTOR`, `STUDENT`, `MENTOR_MANAGER`.
4. **FR-MEM-01.4:** Deactivating or suspending a membership in Org A does not affect the user's active status in Org B.
5. **FR-MEM-01.5:** Exactly one active `OWNER` exists per organization at all times.

---

## 5. Detailed User Workflow
1. Admin opens `/t/northstar/members`.
2. Locates member "John Doe" (Current Role: `STUDENT`).
3. Clicks "Edit Role" and selects `INSTRUCTOR`.
4. Submits form; Fastify backend verifies that initiator is Admin/Owner.
5. System updates `member.role = 'INSTRUCTOR'` and writes audit event.
6. John Doe's permissions in Northstar update immediately; his permissions in other organizations remain unchanged.

---

## 6. UI Interactions & Component Behavior
- **Screen:** `SCR-ORG-02` (Members Roster), `SCR-ORG-03` (Role Editor Modal).
- **Role Badge:** Color-coded badges: `OWNER` (Purple), `ADMIN` (Blue), `INSTRUCTOR` (Emerald), `STUDENT` (Slate).
- **Protection:** "Demote" button is disabled for the Organization Owner row.

---

## 7. Backend Business Rules
1. Self-demotion is strictly prohibited (an Admin cannot demote themselves to prevent accidental lockout).
2. Non-Owners cannot demote or remove the Owner.
3. Composite unique constraint `(organization_id, user_id)` guarantees a user cannot have duplicate memberships in the same organization.

---

## 8. Database Relationships
- Table: `member` (`id`, `organization_id`, `user_id`, `role`, `status`, `created_at`, `updated_at`).
- Composite Primary Key: `(organization_id, id)`.
- Unique Key: `(organization_id, user_id)`.

---

## 9. Proposed APIs
- `GET /api/v1/tenants/:slug/members` — List members (searchable, filterable by role).
- `GET /api/v1/tenants/:slug/members/:id` — Get member details.
- `PATCH /api/v1/tenants/:slug/members/:id` — Update role or status (`ACTIVE`, `SUSPENDED`).
- `DELETE /api/v1/tenants/:slug/members/:id` — Soft-delete / revoke membership.

---

## 10. Input Validation (Zod)
```typescript
export const UpdateMemberRoleSchema = z.object({
  role: z.enum(["ADMIN", "INSTRUCTOR", "STUDENT", "MENTOR_MANAGER"]),
  status: z.enum(["ACTIVE", "SUSPENDED"]).optional(),
});
```

---

## 11. Loading, Empty, Error, & Success States
- **Loading:** Table row skeletons.
- **Error:** 403 Forbidden alert if an Admin attempts to modify the Owner.
- **Success:** Table updates instantly with success toast.

---

## 12. Edge Cases
- **Last Admin Demotion:** System prevents demoting an Admin if they are the only remaining administrator in the organization.
- **Deactivated Member Access:** If a member's status is set to `SUSPENDED`, their next API request to that tenant immediately returns `404 Not Found`.

---

## 13. Tenant Isolation Requirements
- A membership ID belonging to Organization A cannot be queried or updated through Organization B's API routes (`404 Not Found`).

---

## 14. Test Scenarios
1. User with Instructor role in Org A has only Student permissions in Org B.
2. Admin successfully changes Student to Instructor.
3. Admin attempts to demote Owner → returns 403 Forbidden.
4. Admin attempts to demote themselves → returns 400 Bad Request.

---

## 15. Acceptance Criteria
- [ ] Multi-organization memberships supported without data leakage.
- [ ] Role changes take effect immediately on next request.
- [ ] Anti-lockout safeguards prevent self-demotion.
- [ ] Database composite constraints prevent duplicate memberships.

---

## 16. Dependencies
- Prerequisites: `FEAT-ORG-01` (Organization Management), `FEAT-ID-01` (Authentication).

---

## 17. Deferred Enhancements
- Fine-grained custom permission builder — Phase `LATER (P2)`.
