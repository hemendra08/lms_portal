# Announcements System (`SCR-ANNC-01`)

> **Domain Module:** Notifications & Announcements  
> **Status:** Production-Ready (Milestone M17 / N01)  
> **Source Files:**
> - Contracts: [`packages/shared/src/notifications.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/shared/src/notifications.ts)
> - Database Schema: [`packages/db/src/schema/announcements.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/db/src/schema/announcements.ts)
> - Domain Policies: [`apps/api/src/modules/notifications/policies/notifications.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/notifications/policies/notifications.ts)
> - Routes: [`apps/api/src/modules/notifications/routes/announcements.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/notifications/routes/announcements.ts)
> - UI Pages:
>   - Announcements Board: [`apps/web/src/app/t/[tenantSlug]/announcements/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/announcements/page.tsx)
>   - Announcement Details: [`apps/web/src/app/t/[tenantSlug]/announcements/[announcementId]/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/announcements/[announcementId]/page.tsx)

---

## 1. Overview & Capabilities

The Announcements System allows organization leadership (Owners, Admins) and course instructors to publish broadcast messages with targeted audience visibility and automated notification generation.

Key Capabilities:
1. **Target Audiences:**
   - `ALL_MEMBERS`: Entire organization membership.
   - `STUDENTS_ONLY`: Only users with active `STUDENT` role in the organization.
   - `INSTRUCTORS_ONLY`: Only faculty members.
   - `ENROLLED_STUDENTS`: Course-specific cohorts (students actively enrolled in the specified course).
2. **Publishing Lifecycle:**
   - `DRAFT`: Visible only to author and admins.
   - `PUBLISHED`: Visible to target audience immediately. Automatically dispatches in-app notifications to eligible members.
   - `SCHEDULED`: Scheduled for a future timestamp (`scheduled_for`). Transitioned just-in-time when queried.
   - `ARCHIVED`: Historical record hidden from general feeds.
3. **Course Scoping & Multi-Tenancy:**
   - Organization-wide announcements have `course_id: null`.
   - Course-specific announcements enforce composite foreign keys `FOREIGN KEY (tenant_id, course_id) REFERENCES courses(tenant_id, id) ON DELETE CASCADE`.
   - Cross-tenant lookups strictly return `404 Not Found`.

---

## 2. Authorization Rules

| Action | Owner / Admin | Course Instructor | Enrolled Student | Non-Enrolled Member |
| :--- | :--- | :--- | :--- | :--- |
| **Create Org Announcement** | Allowed | Denied (`403`) | Denied (`403`) | Denied (`403`) |
| **Create Course Announcement** | Allowed | Allowed (if assigned) | Denied (`403`) | Denied (`403`) |
| **View Published Org Post** | Allowed | Allowed | Allowed | Allowed |
| **View Course Post (`ENROLLED_STUDENTS`)**| Allowed | Allowed | Allowed | Denied (Filtered out) |
| **Edit / Delete Post** | Allowed | Allowed (if author) | Denied (`403`) | Denied (`403`) |

---

## 3. Database Schema

```sql
CREATE TABLE announcements (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  course_id TEXT,
  author_membership_id TEXT NOT NULL REFERENCES tenant_memberships(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  target_audience TEXT NOT NULL DEFAULT 'ALL_MEMBERS',
  status TEXT NOT NULL DEFAULT 'PUBLISHED',
  published_at TIMESTAMP WITH TIME ZONE,
  scheduled_for TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  FOREIGN KEY (tenant_id, course_id) REFERENCES courses(tenant_id, id) ON DELETE CASCADE
);

CREATE INDEX idx_announcements_tenant_status 
  ON announcements(tenant_id, status);

CREATE INDEX idx_announcements_course_status 
  ON announcements(tenant_id, course_id, status);
```

---

## 4. API Endpoints

- `GET /api/v1/t/:tenantSlug/announcements`: List accessible announcements with search, status, and course filters.
- `POST /api/v1/t/:tenantSlug/announcements`: Create and publish or schedule an announcement.
- `GET /api/v1/t/:tenantSlug/announcements/:announcementId`: View announcement details with audience check.
- `PATCH /api/v1/t/:tenantSlug/announcements/:announcementId`: Update announcement (author or admin only).
- `DELETE /api/v1/t/:tenantSlug/announcements/:announcementId`: Permanently delete announcement.
