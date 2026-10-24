# Feature Specification: FEAT-TEN-01 Seamless Tenant Switching

> **Feature ID:** `FEAT-TEN-01`  
> **Related Blueprint IDs:** `T02`, `U01`  
> **Module:** `tenancy`  
> **Priority:** `BUILD NOW`  

---

## 1. Feature Name & Purpose
- **Feature Name:** Organization Context Switching & Client Cache Purging
- **Purpose:** Allow users belonging to multiple organizations to switch their active organization context instantly, while completely purging client query caches to prevent cross-tenant visual data bleeding.

---

## 2. Priority & Phase
- **Priority:** `BUILD NOW (Priority 0 / Milestone M1)`
- **Implementation Status:** `PLANNED`

---

## 3. Actors & Required Permissions
- **Authenticated Multi-Tenant User:** Any user holding active memberships in more than one organization.

---

## 4. Functional Requirements
1. **FR-TEN-01.1:** Navigation header displays current active organization name and logo.
2. **FR-TEN-01.2:** Dropdown switcher lists all organizations where user has an `ACTIVE` membership.
3. **FR-TEN-01.3:** Selecting an organization updates the URL route to `/t/:newSlug/...`.
4. **FR-TEN-01.4:** Switching organizations immediately purges all tenant-scoped query caches in TanStack Query (`queryClient.removeQueries({ queryKey: ['tenant'] })`).
5. **FR-TEN-01.5:** Server independently verifies that the user holds an active membership in the target organization before serving private data.

---

## 5. Detailed User Workflow
1. User (Charlie) is working in Northstar Academy (`/t/northstar/courses`).
2. Charlie clicks the tenant switcher in the top navigation bar.
3. Dropdown shows "Northstar Academy (Instructor)" and "Horizon Corp (Student)".
4. Charlie selects "Horizon Corp".
5. Next.js triggers client navigation to `/t/horizon/dashboard`.
6. TanStack Query cache is purged for all previous `northstar` keys.
7. Fastify backend receives request for `/api/v1/tenants/horizon/dashboard`, resolves `horizon`, and verifies Charlie's student membership.
8. Horizon student dashboard renders. No data from Northstar persists on screen.

---

## 6. UI Interactions & Component Behavior
- **Screen:** `SCR-COM-02` (Organization Switcher Dropdown).
- **Active Indicator:** Green dot / checkmark next to currently active organization.
- **Search:** Instant filter input within dropdown if user belongs to > 5 organizations.

---

## 7. Backend Business Rules
1. Client cannot spoof active tenant context via request headers or cookies. The URL slug `:tenantSlug` is authoritative and cross-referenced with the session's active memberships.
2. If the user navigates directly to a tenant where they lack membership, the server returns `404 Not Found`.

---

## 8. Database Relationships
- Table: `member` joined with `organization` where `user_id = req.user.id` and both `member.status = 'ACTIVE'` and `organization.status = 'ACTIVE'`.

---

## 9. Proposed APIs
- `GET /api/v1/me/memberships` — Retrieve list of organizations where the user has active membership.
- `POST /api/v1/me/active-organization` — Update user's last active organization preference.

---

## 10. Input Validation (Zod)
```typescript
export const SwitchTenantSchema = z.object({
  organizationId: z.string().uuid(),
});
```

---

## 11. Loading, Empty, Error, & Success States
- **Loading:** Subtle loading bar across top of screen during route segment transition.
- **Error:** Redirect to `/select-organization` if target tenant is suspended.
- **Success:** Instant switch with appropriate role navigation loaded.

---

## 12. Edge Cases
- **User removed from tenant in background:** If Charlie is deactivated in Northstar while browsing Horizon, returning to Northstar immediately yields a `404 Not Found`.
- **Stale Browser Tabs:** If User switches organization in Tab 1, background requests in Tab 2 continue to be scoped strictly to the URL slug present in Tab 2's address bar.

---

## 13. Tenant Isolation Requirements
- **Client Cache Isolation:** TanStack Query cache keys **must** include the tenant slug: `['tenant', tenantSlug, 'courses']`. Switching tenants purges these keys to guarantee zero residual data leakage.

---

## 14. Test Scenarios
1. User switches from Org A to Org B; verify query cache for Org A is purged.
2. Direct URL manipulation to Org C (where user is not a member) returns 404 Not Found.
3. User with suspended membership in Org A is excluded from switching dropdown for Org A.

---

## 15. Acceptance Criteria
- [ ] Tenant switcher displays all authorized organizations.
- [ ] Switching transitions URL to `/t/:slug/dashboard`.
- [ ] Query cache is cleanly invalidated.
- [ ] Cross-tenant data does not persist in UI state.

---

## 16. Dependencies
- Prerequisites: `FEAT-ORG-01` (Organization Management), `FEAT-MEM-01` (Memberships).

---

## 17. Deferred Enhancements
- Default organization bookmarking per device — Phase `BUILD NEXT (P1)`.
