# User Notification Preferences (`SCR-PREF-01`)

> **Domain Module:** User Account & Notification Preferences  
> **Status:** Production-Ready (Milestone M17 / N01)  
> **Source Files:**
> - Contracts: [`packages/shared/src/notifications.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/shared/src/notifications.ts)
> - Database Schema: [`packages/db/src/schema/notification-preferences.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/packages/db/src/schema/notification-preferences.ts)
> - Service Layer: [`apps/api/src/modules/notifications/services/notification-service.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/notifications/services/notification-service.ts)
> - Routes: [`apps/api/src/modules/notifications/routes/preferences.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/notifications/routes/preferences.ts)
> - UI Component: [`apps/web/src/components/notifications/notification-preferences-dialog.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/components/notifications/notification-preferences-dialog.tsx)

---

## 1. Overview & Core Invariants

User Notification Preferences give users granular control over their in-app alerts and transactional email communications while strictly preserving critical account security and membership invariants.

Key Controls:
- **Email Alerts (`emailAlerts`):** Global toggle for external email previews and digests.
- **Announcements (`announcements`):** Opt-in/out for broadcast notices.
- **Assignment Updates (`assignmentUpdates`):** Alerts when assignments are graded or require resubmission.
- **Quiz Results (`quizResults`):** Automated notices when quiz attempts are evaluated.
- **Course Enrollments (`courseEnrollments`):** Confirmations when enrolled or assigned to a course cohort.

> [!IMPORTANT]
> **Mandatory Security Invariant:**
> Category preferences apply exclusively to optional educational events (`ACADEMIC`, `ANNOUNCEMENT`).
> Security alerts, organization membership decisions (`MEMBERSHIP`), and invitation statuses **can never be suppressed**. They are always recorded in-app and delivered.

---

## 2. Database Schema

```sql
CREATE TABLE user_notification_preferences (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email_alerts BOOLEAN NOT NULL DEFAULT TRUE,
  announcements BOOLEAN NOT NULL DEFAULT TRUE,
  assignment_updates BOOLEAN NOT NULL DEFAULT TRUE,
  quiz_results BOOLEAN NOT NULL DEFAULT TRUE,
  course_enrollments BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX idx_user_notification_pref ON user_notification_preferences(user_id);
```

---

## 3. API Endpoints

- `GET /api/v1/users/me/notification-preferences`: Get preferences for authenticated user (defaults to all `true` if not yet persisted).
- `PATCH /api/v1/users/me/notification-preferences`: Upsert user preferences with partial updates.
