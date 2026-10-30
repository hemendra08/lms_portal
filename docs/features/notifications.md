# Notifications System (`SCR-NOTIF-01`)

> **Domain Module:** Notifications & Communication  
> **Status:** Production-Ready (Milestone M17 / N01)  
> **Source Files:**
> - Contracts: [`packages/shared/src/notifications.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/shared/src/notifications.ts)
> - Database Schema: [`packages/db/src/schema/notifications.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/db/src/schema/notifications.ts)
> - Domain Policies: [`apps/api/src/modules/notifications/policies/notifications.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/notifications/policies/notifications.ts)
> - Service Layer: [`apps/api/src/modules/notifications/services/notification-service.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/notifications/services/notification-service.ts)
> - Routes: [`apps/api/src/modules/notifications/routes/notifications.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/notifications/routes/notifications.ts)
> - UI Component: [`apps/web/src/components/notifications/notification-bell.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/components/notifications/notification-bell.tsx)
> - UI Pages:
>   - Tenant Notification Center: [`apps/web/src/app/t/[tenantSlug]/notifications/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/notifications/page.tsx)
>   - Global Notification Feed: [`apps/web/src/app/notifications/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/notifications/page.tsx)

---

## 1. Overview & Business Value

The Notifications System provides real-time, event-driven in-app alerts and optional transactional email digests for students, instructors, and organization administrators.

Key Capabilities:
1. **Header Notification Bell:** Responsive popover mounted on all workspace and global headers showing unread badges, recent notices, and quick mark-read actions.
2. **Dedicated Notification Centers:**
   - Tenant-scoped notification center (`/t/:tenantSlug/notifications`)
   - Global activity feed across all workspaces (`/notifications`)
3. **Category Filtering:** Filter notifications by `ALL`, `ACADEMIC`, `ANNOUNCEMENT`, `MEMBERSHIP`, `SYSTEM`.
4. **Status Filtering & Read Tracking:** Toggle between `ALL`, `UNREAD`, and `READ` with atomic `mark-read` and `mark-all-read`.
5. **Non-Blocking Architecture:** Notification dispatching runs asynchronously and never aborts or rolls back primary business transactions.
6. **Multi-Tenancy & IDOR Defense:** Users can only view and mutate their own notifications. Cross-tenant or non-member attempts strictly return `404 Not Found`.

---

## 2. Notification Types & Event Triggers

| Category | Type | Trigger Action | Safe Navigation Target |
| :--- | :--- | :--- | :--- |
| **MEMBERSHIP** | `MEMBERSHIP` | User submits join request | `/t/:tenantSlug/members` |
| **MEMBERSHIP** | `MEMBERSHIP` | Admin approves/rejects request | `/t/:tenantSlug/dashboard` or `/organizations` |
| **ACADEMIC** | `ACADEMIC` | Student enrolls in course (self or assigned) | `/t/:tenantSlug/courses/:courseId/learn` |
| **ACADEMIC** | `ACADEMIC` | Instructor assigned to new enrollment | `/t/:tenantSlug/courses/:courseId/roster` |
| **ACADEMIC** | `ACADEMIC` | Quiz attempt scored / evaluated | `/t/:tenantSlug/quizzes/:quizId/attempts/:attemptId` |
| **ACADEMIC** | `ACADEMIC` | Assignment submission graded | `/t/:tenantSlug/courses/:courseId/assignments/:assignmentId` |
| **ANNOUNCEMENT** | `ANNOUNCEMENT` | Announcement published | `/t/:tenantSlug/announcements/:announcementId` |
| **SYSTEM** | `SYSTEM` | Security, account, or maintenance update | Safe platform link |

---

## 3. Database Schema

```sql
CREATE TABLE notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tenant_id TEXT REFERENCES organizations(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  link_url TEXT,
  resource_type TEXT,
  resource_id TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMP WITH TIME ZONE,
  email_sent BOOLEAN NOT NULL DEFAULT FALSE,
  email_sent_at TIMESTAMP WITH TIME ZONE,
  expires_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_notifications_user_tenant_unread 
  ON notifications(user_id, tenant_id, is_read);
```

---

## 4. API Endpoints

- `GET /api/v1/t/:tenantSlug/notifications`: List notifications for authenticated user in organization (supports `status`, `type`, `search`, pagination).
- `GET /api/v1/t/:tenantSlug/notifications/unread-count`: Quick count for header badge.
- `PATCH /api/v1/t/:tenantSlug/notifications/:notificationId/read`: Mark single notification as read.
- `POST /api/v1/t/:tenantSlug/notifications/mark-all-read`: Mark all notifications as read in organization.
- `GET /api/v1/notifications`: Global feed across all organizations.
- `GET /api/v1/notifications/unread-count`: Global unread count.
- `POST /api/v1/notifications/mark-all-read`: Global mark all read.
- `DELETE /api/v1/notifications/:notificationId`: Dismiss / delete notification.
