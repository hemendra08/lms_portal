# Feature Specification: FEAT-NOT-01 In-App Notifications Feed

> **Feature ID:** `FEAT-NOT-01`  
> **Related Blueprint IDs:** `N01`  
> **Module:** `notifications`  
> **Priority:** `BUILD NEXT`  

---

## 1. Feature Name & Purpose
- **Feature Name:** In-App Notification Center
- **Purpose:** Inform students and instructors of key learning events—such as new course assignments, quiz results, announcement posts, and deadline reminders—via an interactive topbar notification feed.

---

## 2. Priority & Phase
- **Priority:** `BUILD NEXT (Priority 1 / Milestone M5)`
- **Implementation Status:** `PLANNED`

---

## 3. Actors & Required Permissions
- **All Tenant Members:** View and manage personal notifications within active tenant.

---

## 4. Functional Requirements
1. **FR-NOT-01.1:** System dispatches in-app notification records triggered by domain events (e.g. `quiz:graded`, `course:published`).
2. **FR-NOT-01.2:** Topbar header displays bell icon with unread badge counter.
3. **FR-NOT-01.3:** Clicking bell opens slide-over drawer or popover listing recent notifications.
4. **FR-NOT-01.4:** User can mark individual notifications or all notifications as read.
5. **FR-NOT-01.5:** Notifications are strictly scoped to the active organization.

---

## 5. Detailed User Workflow
1. Instructor grades student Alice's assignment.
2. System inserts notification row for Alice (`title: "Assignment Graded"`).
3. Alice sees unread badge count "1" on topbar bell.
4. Alice clicks bell; drawer opens displaying notification with link to grade review.
5. Alice clicks item; notification marks as read and navigates to the result view.

---

## 6. UI Interactions & Component Behavior
- **Screen:** `SCR-COM-05` (In-App Notifications Drawer).
- **Badge:** Small red indicator dot with unread number (`<Badge variant="destructive" />`).
- **Drawer:** Slide-over sheet from right showing chronological list of notifications.

---

## 7. Backend Business Rules
1. Notifications cannot be read by any user other than the intended `recipient_membership_id`.
2. Notification retention defaults to 30 days.

---

## 8. Database Relationships
- Table: `notifications` (`tenant_id`, `recipient_membership_id`, `title`, `message`, `link_url`, `is_read`, `created_at`).

---

## 9. Proposed APIs
- `GET /api/v1/tenants/:slug/me/notifications` — List notifications.
- `PATCH /api/v1/tenants/:slug/notifications/:id/read` — Mark single notification read.
- `POST /api/v1/tenants/:slug/notifications/mark-all-read` — Mark all read.

---

## 10. Input Validation (Zod)
- Empty body; notification ID in path.

---

## 11. Loading, Empty, Error, & Success States
- Standard 5 states. Empty state: "You have no unread notifications."

---

## 12. Edge Cases
- **Tenant Context Isolation:** A notification from Northstar Academy does not appear in Alice's notification drawer while she is logged into Horizon Corp.

---

## 13. Tenant Isolation Requirements
- Notifications enforce `tenant_id` and `recipient_membership_id`.

---

## 14. Test Scenarios
1. System generates notification; appears in recipient's feed.
2. Marking as read updates `is_read = true` and decrements badge count.
3. Cross-tenant notification access returns 404 Not Found.

---

## 15. Acceptance Criteria
- [ ] In-app notification feed functional.
- [ ] Unread counter decrements on read.
- [ ] Cross-tenant notification leakage prevented.

---

## 16. Dependencies
- Prerequisites: `FEAT-MEM-01` (Memberships).

---

## 17. Deferred Enhancements
- Real-time WebSockets / Server-Sent Events (SSE) — Phase `LATER (P2)`.
- Push notifications / Email delivery adapters — Phase `LATER (P2)`.
