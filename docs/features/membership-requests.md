# Feature Specification: FEAT-MEM-02 Membership Requests & Admin Approval Queue

> **Feature ID:** `FEAT-MEM-02`  
> **Related Blueprint IDs:** `T08` (Self-Service Membership Requests & Admin Review)  
> **Module:** `memberships`  
> **Priority:** `BUILD NEXT (Priority 1 / Milestone M14 & M21)`  
> **Status:** `IMPLEMENTED`  

---

## 1. Feature Name & Purpose
- **Feature Name:** Membership Request Lifecycle & Admin Approval Queue
- **Purpose:** Provide an asynchronous, self-service request and review pipeline allowing authenticated global users to request access to join discoverable organizations, track submission status, receive admin feedback, and cancel pending requests. Provide tenant Owners and Admins an authoritative review queue to inspect applicant identities and messages, assign allowed organization roles (`STUDENT`, `INSTRUCTOR`, `ADMIN`), and approve or reject applications safely with concurrency locks and audit trails.

---

## 2. Priority & Phase
- **Priority:** `BUILD NEXT (Priority 1)`
- **Target Milestone:** `M14: Organization Configuration & Management`
- **Implementation Status:** `IMPLEMENTED` (Verified with 16 integration tests)

---

## 3. Actors & Required Permissions
- **Global Authenticated User (`platformRole: USER`):**
  - Can submit a membership request to organizations where `membership_policy = 'REQUEST_APPROVAL'` or `'OPEN_JOIN'`.
  - Can list their own submitted requests across all organizations (`GET /api/v1/users/me/membership-requests`).
  - Can cancel their own `PENDING` request (`DELETE /api/v1/users/me/membership-requests/:requestId`).
  - Can view approval or rejection decision and reviewer feedback note.
  - Cannot submit a request to an organization with `membership_policy = 'INVITE_ONLY'`.
  - Cannot submit a duplicate request if one is already `PENDING` or if they already hold an `ACTIVE` membership.
  - Cannot approve or reject requests.
- **Organization Owner (`role: OWNER`):**
  - Can view all membership requests (pending, approved, rejected, cancelled).
  - Can approve pending requests and assign role (`STUDENT`, `INSTRUCTOR`, `ADMIN`).
  - Can reject pending requests with optional feedback note.
  - Can view request history and decision audit logs.
- **Tenant Admin (`role: ADMIN`):**
  - Can view all membership requests in their tenant.
  - Can approve pending requests and assign role (`STUDENT`, `INSTRUCTOR`).
  - Can reject pending requests with optional feedback note.
  - Cannot promote applicants to `OWNER` or `ADMIN` without explicit Owner authority (Admin cannot assign `ADMIN` role to prevent privilege escalation).
- **Tenant Learner / Instructor (`role: STUDENT | INSTRUCTOR`):**
  - Cannot access the admin request queue or perform review operations (`403 Forbidden`).
- **External Tenant User (Actor from Tenant B):**
  - Attempting to inspect or review Tenant A requests receives `404 Not Found` (IDOR defense).

---

## 4. Functional Requirements
1. **FR-REQ-01.1 (Submission):** An authenticated user can submit a membership request to an organization, optionally providing an applicant message/reason (max 500 chars).
2. **FR-REQ-01.2 (Policy Enforcement):**
   - If `membership_policy == 'INVITE_ONLY'`, submission is rejected with `403 Forbidden` (`ORGANIZATION_INVITE_ONLY`).
   - If `membership_policy == 'REQUEST_APPROVAL'`, a new record is created in `tenant_membership_requests` with `status = 'PENDING'`.
   - If `membership_policy == 'OPEN_JOIN'`, the system creates an active `tenant_memberships` record (`role = 'STUDENT'`) and automatically completes the request as `APPROVED`.
3. **FR-REQ-01.3 (Deduplication Invariant):**
   - If the user already has an `ACTIVE` membership in the organization, request submission returns `409 Conflict` (`ALREADY_MEMBER`).
   - If the user already has a `PENDING` request in the organization, request submission returns `409 Conflict` (`REQUEST_ALREADY_PENDING`).
4. **FR-REQ-01.4 (User Cancellation):** The applicant can cancel their pending request at any time prior to review. Status transitions from `PENDING` $\rightarrow$ `CANCELLED`.
5. **FR-REQ-01.5 (Admin Review Queue):** Authorized Tenant Admins and Owners can list requests for their tenant with status filters (`PENDING`, `APPROVED`, `REJECTED`, `ALL`).
6. **FR-REQ-01.6 (Atomic Approval):**
   - Approver selects role to grant (`STUDENT`, `INSTRUCTOR`, or `ADMIN` if Owner).
   - In a single atomic database transaction:
     1. Verify the request is currently `PENDING` with concurrency lock (`FOR UPDATE` / conditional update).
     2. Transition request `status` to `APPROVED`, setting `reviewed_by_user_id = req.user.id`, `reviewed_at = NOW()`, and `review_notes`.
     3. Insert or reactivate record in `tenant_memberships` with `role = assignedRole` and `status = 'ACTIVE'`.
     4. Write immutable audit log `MEMBERSHIP_REQUEST_APPROVED`.
7. **FR-REQ-01.7 (Course Enrollment Boundary Invariant):** Approving a membership request **MUST NEVER** automatically enroll the applicant into any courses. Course enrollments remain strictly governed by the Course Enrollment domain (`M10-ENROLLMENT-ACCESS`).
8. **FR-REQ-01.8 (Atomic Rejection):**
   - Approver submits rejection with optional feedback note (`review_notes`).
   - In an atomic transaction:
     1. Transition request `status` to `REJECTED`, setting `reviewed_by_user_id = req.user.id`, `reviewed_at = NOW()`, `review_notes`.
     2. Write immutable audit log `MEMBERSHIP_REQUEST_REJECTED`.
9. **FR-REQ-01.9 (Concurrency Safety):** If two admins review the same request concurrently, or if an admin approves while the applicant cancels, exactly one operation succeeds; the second receives `409 Conflict` (`REQUEST_ALREADY_PROCESSED`).

---

## 5. Detailed User Workflow
### Workflow A: Learner Requests to Join Organization
1. Learner visits `/organizations` and navigates to the **"Discover"** tab.
2. Finds "Apex Academy" and clicks **"Request to Join"**.
3. A modal opens displaying:
   - Organization name and policy.
   - Optional message textarea: *"I am an engineering student interested in taking distributed systems courses."*
4. Learner clicks **"Submit Request"**.
5. System validates policy and absence of duplicate requests, creates `tenant_membership_requests` record with `status = 'PENDING'`.
6. UI shows success toast and updates the card button to a badge: **"Pending Review"**.
7. Learner can track the request in the **"My Requests"** tab with status badge and option to **"Cancel Request"**.

### Workflow B: Tenant Admin Reviews & Approves Request
1. Tenant Admin visits `/t/apex-academy/members` and selects the **"Requests"** tab (with badge indicator showing pending count, e.g. `Requests (2)`).
2. Admin reviews the applicant card:
   - Applicant Name: *Hemanth Kumar*
   - Email: *hemanth@example.com*
   - Submission Date: *2 hours ago*
   - Message: *"I am an engineering student..."*
3. Admin selects assigned role: **`STUDENT`** (default).
4. Admin clicks **"Approve"**.
5. Fastify backend runs atomic transaction: creates `tenant_memberships` row (`status = 'ACTIVE'`, `role = 'STUDENT'`), marks request `APPROVED`, writes audit log.
6. The request moves to the "Resolved" section; applicant is now visible in the active **Members Roster**.
7. When Hemanth next visits `/organizations`, "Apex Academy" appears in **"My Workspaces"** with an **"Enter Workspace"** button.

### Workflow C: Tenant Admin Rejects Request
1. Admin clicks **"Reject"** on an applicant card.
2. A confirmation dialog asks for an optional reason/feedback note: *"Cohort is currently restricted to pre-registered enrolled students."*
3. Admin clicks **"Confirm Rejection"**.
4. Request transitions to `REJECTED` with timestamp and feedback note.
5. In applicant's **"My Requests"** screen, the request status displays `Rejected` with the reviewer's feedback note.

---

## 6. UI Interactions & Component Behavior
- **Screens:**
  - `SCR-DISC-02`: Join Request Modal (applicant message input, policy explanation).
  - `SCR-REQ-01`: "My Requests" Dashboard Tab (personal request history tracker).
  - `SCR-REQ-02`: Admin Membership Requests Queue (`/t/[tenantSlug]/members` -> Requests Tab).
- **Applicant Personal Tracker (`SCR-REQ-01`):**
  - Table / Card list of requests: Org Name, Submitted Date, Status (`Pending`, `Approved`, `Rejected`, `Cancelled`), Reviewer Feedback, and Action (`Cancel Request` for pending).
- **Admin Review Queue (`SCR-REQ-02`):**
  - Counter badge on "Requests" tab.
  - Pending cards with applicant avatar, name, email, time ago, message quote.
  - Role dropdown selector (`STUDENT`, `INSTRUCTOR`, `ADMIN` [Owner only]).
  - Primary button: "Approve" (Emerald), Destructive outline button: "Reject" (Rose).
  - Submitting state with inline spinner (`Loader2`).

---

## 7. Backend Business Rules & Concurrency Control
1. **Concurrency Lock:** When approving or rejecting, Fastify executes:
   ```sql
   UPDATE tenant_membership_requests
   SET status = 'APPROVED',
       applied_role = $1,
       reviewed_by_user_id = $2,
       reviewed_at = NOW(),
       review_notes = $3,
       updated_at = NOW()
   WHERE id = $4 AND organization_id = $5 AND status = 'PENDING'
   RETURNING *;
   ```
   If the returned row count is 0, the request was either cancelled by the user or already reviewed by another administrator. In that event, rollback transaction and return `409 Conflict` with code `REQUEST_ALREADY_PROCESSED`.
2. **Atomic Membership Insert:** Within the same transaction, insert into `tenant_memberships`:
   ```sql
   INSERT INTO tenant_memberships (id, organization_id, user_id, role, status)
   VALUES ($1, $2, $3, $4, 'ACTIVE')
   ON CONFLICT (organization_id, user_id)
   DO UPDATE SET role = EXCLUDED.role, status = 'ACTIVE', updated_at = NOW();
   ```
3. **Privilege Escalation Prevention:**
   - Only `OWNER` can approve an applicant with role `ADMIN`.
   - `ADMIN` can only approve applicants with role `STUDENT` or `INSTRUCTOR`.
   - Neither can assign role `OWNER` via request approval.

---

## 8. Database Schema Impact (`packages/db`)
Create table `tenant_membership_requests`:
```typescript
// packages/db/src/schema/membership-requests.ts
import { index, pgTable, text, timestamp, uniqueIndex, varchar } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { organizations } from './organizations';
import { users } from './auth';

export const tenantMembershipRequests = pgTable(
  'tenant_membership_requests',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: varchar('status', { length: 32 }).default('PENDING').notNull(), // 'PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'
    message: text('message'),
    appliedRole: varchar('applied_role', { length: 32 }).default('STUDENT').notNull(),
    reviewedByUserId: text('reviewed_by_user_id').references(() => users.id),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    reviewNotes: text('review_notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    // Partial unique index preventing duplicate pending requests from same user to same org
    orgUserPendingUnique: uniqueIndex('idx_pending_requests_org_user')
      .on(table.organizationId, table.userId)
      .where(sql`status = 'PENDING'`),
    orgStatusIdx: index('idx_membership_requests_org_status').on(table.organizationId, table.status),
    userStatusIdx: index('idx_membership_requests_user_status').on(table.userId, table.status),
  })
);

export type TenantMembershipRequest = typeof tenantMembershipRequests.$inferSelect;
export type NewTenantMembershipRequest = typeof tenantMembershipRequests.$inferInsert;
```

---

## 9. Proposed APIs

### User Endpoints (Authenticated)
1. **`POST /api/v1/organizations/:organizationId/requests`**
   - **PreHandler:** `[requireAuth]`
   - **Body:** `{ message?: string }`
   - **Response (201 Created):** Created request DTO.
   - **Response (400 Bad Request):** If organization does not allow requests (`INVITE_ONLY`).
   - **Response (404 Not Found):** If organization does not exist or is suspended.
   - **Response (409 Conflict):** User is already an active member or has an existing pending request.

2. **`GET /api/v1/users/me/membership-requests`**
   - **PreHandler:** `[requireAuth]`
   - **Response (200 OK):** Array of user's submitted requests across all organizations with organization name, slug, status, review feedback.

3. **`POST /api/v1/users/me/membership-requests/:requestId/cancel`**
   - **PreHandler:** `[requireAuth]`
   - **Response (200 OK):** Cancelled request DTO.
   - **Response (404 Not Found):** Request not found or belongs to another user.
   - **Response (409 Conflict):** Request is no longer in `PENDING` status.

### Tenant Admin Endpoints (Tenant-Scoped)
4. **`GET /api/v1/t/:tenantSlug/membership-requests`**
   - **PreHandler:** `[verifyTenantContext]`
   - **Query Params:** `status?: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'ALL'`
   - **Policy:** Caller must be `OWNER` or `ADMIN`.
   - **Response (200 OK):** Array of requests with applicant user info (name, email), message, requested date, status.
   - **Response (403 Forbidden):** Caller is `STUDENT` or `INSTRUCTOR`.
   - **Response (404 Not Found):** Tenant does not exist or caller is not a member (IDOR defense).

5. **`POST /api/v1/t/:tenantSlug/membership-requests/:requestId/approve`**
   - **PreHandler:** `[verifyTenantContext]`
   - **Policy:** Caller must be `OWNER` or `ADMIN`.
   - **Body:** `{ role: 'STUDENT' | 'INSTRUCTOR' | 'ADMIN', reviewNotes?: string }`
   - **Response (200 OK):** Approved request DTO + newly created membership info.
   - **Response (403 Forbidden):** Non-owner attempting to assign `ADMIN` role.
   - **Response (404 Not Found):** Request not found in this tenant.
   - **Response (409 Conflict):** Request is no longer `PENDING`.

6. **`POST /api/v1/t/:tenantSlug/membership-requests/:requestId/reject`**
   - **PreHandler:** `[verifyTenantContext]`
   - **Policy:** Caller must be `OWNER` or `ADMIN`.
   - **Body:** `{ reviewNotes?: string }`
   - **Response (200 OK):** Rejected request DTO.
   - **Response (404 Not Found):** Request not found in this tenant.
   - **Response (409 Conflict):** Request is no longer `PENDING`.

---

## 10. Input Validation (Zod Contracts in `@learnsphere/shared`)
```typescript
export const CreateMembershipRequestSchema = z.object({
  message: z.string().trim().max(500, 'Message cannot exceed 500 characters').optional(),
});

export const ApproveMembershipRequestSchema = z.object({
  role: z.enum(['STUDENT', 'INSTRUCTOR', 'ADMIN']).default('STUDENT'),
  reviewNotes: z.string().trim().max(500).optional(),
});

export const RejectMembershipRequestSchema = z.object({
  reviewNotes: z.string().trim().max(500).optional(),
});

export const UserMembershipRequestResponseSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  organizationName: z.string(),
  organizationSlug: z.string(),
  organizationLogo: z.string().nullable().optional(),
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED']),
  message: z.string().nullable().optional(),
  appliedRole: z.string(),
  reviewedAt: z.string().nullable().optional(),
  reviewNotes: z.string().nullable().optional(),
  createdAt: z.string().datetime(),
});

export const TenantMembershipRequestItemSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  userId: z.string(),
  userName: z.string(),
  userEmail: z.string().email(),
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED']),
  message: z.string().nullable().optional(),
  appliedRole: z.string(),
  reviewedByUserId: z.string().nullable().optional(),
  reviewedByName: z.string().nullable().optional(),
  reviewedAt: z.string().nullable().optional(),
  reviewNotes: z.string().nullable().optional(),
  createdAt: z.string().datetime(),
});
```

---

## 11. Loading, Empty, Error, & Success States
- **User "My Requests" View:**
  - *Loading:* Table row skeletons.
  - *Empty:* "You have not submitted any membership requests. Explore public organizations in the Discover tab."
  - *Error:* Error card with refetch button.
  - *Success:* Request status cards with color-coded status badges (`Pending` in Amber, `Approved` in Emerald, `Rejected` in Red, `Cancelled` in Slate).
- **Admin Review Queue:**
  - *Loading:* Skeleton applicant cards.
  - *Empty:* "No pending membership requests. All applications have been reviewed."
  - *Error:* Error banner with retry CTA.
  - *Success:* Applicant cards with Approve / Reject controls.

---

## 12. Edge Cases & Concurrency Race Conditions
1. **Concurrent Approvals by Two Admins:** Both click "Approve" at the same instant. The conditional update matches only 1 row; the second receives `409 Conflict - REQUEST_ALREADY_PROCESSED` without double-mutating memberships or corrupting audit logs.
2. **User Cancels While Admin Approves:** If applicant clicks "Cancel" simultaneously with Admin clicking "Approve", the database transaction that acquires the lock first commits; the other receives 409 Conflict.
3. **User Invited While Request is Pending:** If an admin issues an invitation link and the user accepts it, their membership is activated. When the admin later reviews the pending request, the system detects active membership and smoothly transitions the request to `APPROVED` or handles cleanly.
4. **Suspended Organization:** If an organization is suspended, request submissions are rejected immediately (`404 Not Found`).

---

## 13. Tenant Isolation Requirements
- Fastify route guards: Admin endpoints use `verifyTenantContext`, which strictly guarantees:
  - Cross-tenant requests to `/api/v1/t/:tenantSlug/membership-requests` return `404 Not Found` for any actor who is not a member of `:tenantSlug`.
  - An Admin of Tenant A cannot view or approve requests submitted to Tenant B.
  - Route handlers always query with `WHERE organization_id = req.tenant.id`.
- User endpoints (`/api/v1/users/me/membership-requests`):
  - Strictly filter by `user_id = req.user.id`.

---

## 14. Test Scenarios (The Mandatory Verification Matrix)
1. **Authorized Request Submission:** Authenticated user submits request with message to discoverable org $\rightarrow$ `201 Created` with `status: PENDING`.
2. **Duplicate Request Rejection:** Submitting second request while one is pending $\rightarrow$ `409 Conflict`.
3. **Active Member Request Rejection:** Existing active member submitting request $\rightarrow$ `409 Conflict`.
4. **Invite-Only Policy Rejection:** Submitting request to `INVITE_ONLY` organization $\rightarrow$ `403 Forbidden`.
5. **Applicant Self-Cancellation:** Applicant cancels pending request $\rightarrow$ `200 OK`, status transitions to `CANCELLED`.
6. **Admin Approval Success:** Tenant Owner approves pending request with role `INSTRUCTOR` $\rightarrow$ `200 OK`, active `tenant_memberships` row created, status `APPROVED`.
7. **Role Escalation Prevention:** Tenant Admin attempting to approve applicant as `ADMIN` $\rightarrow$ `403 Forbidden`.
8. **Student Access Denial:** Student role attempting to access admin queue $\rightarrow$ `403 Forbidden`.
9. **Cross-Tenant IDOR Denial:** Owner of Tenant B attempting to access or approve Tenant A's request ID $\rightarrow$ `404 Not Found`.
10. **Concurrency Safety Test:** Simulating two concurrent approvals on the same request $\rightarrow$ exactly one succeeds with 200, the other fails with 409.
11. **Zero Course Enrollment Invariant:** Approving request creates organization membership but creates ZERO rows in `course_enrollments`.

---

## 15. Acceptance Criteria
- [x] Schema `tenant_membership_requests` created with partial unique index on `(organization_id, user_id) WHERE status = 'PENDING'`.
- [x] Zod contracts and types added to `@learnsphere/shared`.
- [x] Pure domain policies `canReviewMembershipRequests` and `canAssignRole` implemented in `apps/api`.
- [x] Fastify routes for submission, cancellation, admin listing, approval, and rejection implemented.
- [x] Admin approval atomically creates `tenant_memberships` record and records audit log.
- [x] User "My Requests" tab and Admin "Requests Queue" tab implemented with 5 UI states.
- [x] 100% test pass rate across positive, negative, cross-tenant isolation, and concurrency scenarios.

---

## 16. Dependencies
- `FEAT-ORG-01` (Organization Lifecycle)
- `FEAT-ORG-02` (Organization Discovery)
- `FEAT-MEM-01` (Organization Membership & Roles)
- `apps/api/src/services/audit.ts` (Immutable audit logging)

---

## 17. Security & Anti-Abuse Mitigations
- **Spam Throttling:** Rate-limiting request submissions to prevent bot spam across discoverable organizations.
- **Message Truncation:** User message strictly limited to 500 characters and sanitized against XSS when rendered in admin UI.
- **IDOR Elimination:** Cross-tenant lookups strictly return 404.

---

## 18. Deferred Enhancements
- Email / webhook notifications to tenant admins when new join requests arrive.
- Custom application questions / questionnaires defined per organization (e.g., student ID, department).
- Automatic domain-matching approval (e.g. `@stanford.edu` automatically approved).
