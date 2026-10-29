# 18 — Debugging Playbook & Performance Optimization

> **Audience:** Full-Stack Engineers, DevOps Engineers, and Quality Assurance Specialists  
> **Source of Truth:** Verified directly from monorepo configuration files, development scripts, and logging pipelines.

---

## 1. Starting the Development Environment

LearnSphere uses Turborepo to run the entire stack with a single command:

```bash
# Start both Next.js (port 3000) and Fastify (port 4000) concurrently
pnpm dev
```

Alternatively, you can run individual workspaces in dedicated terminal tabs:
```bash
# Terminal 1: Fastify Backend (Port 4000 with tsx hot-reload)
pnpm --filter @learnsphere/api dev

# Terminal 2: Next.js Frontend (Port 3000 with Turbopack)
pnpm --filter @learnsphere/web dev
```

### Checking System Health:
Open `http://localhost:4000/health` in your browser. Fastify executes `checkDatabaseConnection()` and returns:
```json
{
  "status": "ok",
  "timestamp": "2026-10-26T12:00:00.000Z",
  "uptime": 142,
  "environment": "development",
  "database": {
    "status": "connected",
    "latencyMs": 1.24
  },
  "version": "0.1.0"
}
```

---

## 2. Fastify Structured Logging & Diagnostics

In development, Fastify formats logs through `pino-pretty`:
```
[12:15:30.102] INFO: incoming request GET /api/v1/t/apex-academy/courses
[12:15:30.104] INFO: Session authenticated for user 'hemen@example.com' (id: usr_123)
[12:15:30.108] INFO: Tenant context verified: 'Apex Academy' (role: INSTRUCTOR)
[12:15:30.112] INFO: request completed in 10ms with status 200
```

### How to Diagnose Authentication Failures:
If an API call returns `401 Unauthorized`:
1. Check the **Chrome Network Tab** $\rightarrow$ Request Headers. Is `Cookie: better-auth.session_token=...` present?
2. If the cookie is missing, check if you called the API from an un-proxied origin. Remember: requests must go to `/api/...` (same-origin to `localhost:3000`), NOT directly to `http://localhost:4000`.
3. Check the `sessions` table in PostgreSQL:
   ```sql
   SELECT * FROM sessions WHERE expires_at > NOW();
   ```
   If no rows are returned, your session has expired. Re-authenticate via `/login`.

---

## 3. Diagnosing Tenant Isolation Problems (The "Why Did I Get 404?" Flowchart)

When an endpoint returns `404 Not Found`, use this diagnostic checklist:

```mermaid
flowchart TD
    Start["Received 404 Not Found"] --> Q1{"Does the organization exist in database?"}
    Q1 -- No --> Cause1["Typo in tenantSlug, or org not created.<br/>Fix: Check organizations table."]
    Q1 -- Yes --> Q2{"Is organization status 'ACTIVE'?"}
    Q2 -- No --> Cause2["Org is SUSPENDED or ARCHIVED.<br/>Fix: Update status to 'ACTIVE'."]
    Q2 -- Yes --> Q3{"Does the user belong to this org?"}
    Q3 -- No --> Cause3["User lacks membership in this tenant.<br/>IDOR defense working as designed!"]
    Q3 -- Yes --> Q4{"Is membership status 'ACTIVE'?"}
    Q4 -- No --> Cause4["Membership is SUSPENDED.<br/>Fix: Reactivate member."]
    Q4 -- Yes --> Q5{"Does the specific resource belong to this tenant?"}
    Q5 -- No --> Cause5["Resource exists, but belongs to another tenant.<br/>Composite FK / IDOR defense working!"]
    Q5 -- Yes --> Cause6["Resource truly does not exist (invalid ID)."]
```

---

## 4. PostgreSQL Query Inspection & Drizzle Studio

To visually browse database tables, composite foreign keys, and student grades:

```bash
# Launch Drizzle Studio graphical web viewer
pnpm --filter @learnsphere/db db:studio
```
Opens an interactive GUI at `https://local.drizzle.studio` connected to your local PostgreSQL database. You can inspect rows in `courses`, `lessons`, `quiz_attempts`, and `audit_events`.

### Direct SQL Inspection with `psql`:
```bash
# Connect to local database via terminal
psql -U postgres -d learnsphere
```
Useful diagnostic queries:
```sql
-- View all active tenant memberships for Hemen
SELECT o.name, o.slug, tm.role, tm.status
FROM tenant_memberships tm
INNER JOIN organizations o ON tm.organization_id = o.id
WHERE tm.user_id = 'your_user_id';

-- Inspect quiz grading for a student
SELECT qa.attempt_number, qa.score, qa.score_percentage, qa.passed, q.title
FROM quiz_attempts qa
INNER JOIN quizzes q ON qa.quiz_id = q.id
WHERE qa.learner_membership_id = 'your_membership_id';
```

---

## 5. API Testing with Bruno / cURL

You don't need a browser to test backend routes. You can use **cURL** or import our OpenAPI spec into **Bruno** / Postman:

### cURL Example: Creating a Course with Session Cookie
```bash
curl -X POST http://localhost:4000/api/v1/t/apex-academy/courses \
  -H "Content-Type: application/json" \
  -H "Cookie: better-auth.session_token=YOUR_SESSION_TOKEN" \
  -d '{
    "title": "Advanced PostgreSQL Indexing",
    "slug": "advanced-postgres-indexing",
    "category": "ENGINEERING",
    "capacity": 30,
    "status": "DRAFT"
  }'
```

---

## 6. Frontend Performance & TanStack Query DevTools

### Eliminating Unnecessary Re-Renders & Network Requests:
1. **Query Keys:** Always use structured query keys (e.g. `['courses', tenantSlug, 'list']`).
2. **`staleTime` Optimization:** By default, queries in TanStack Query consider data stale immediately. For course curriculum that changes infrequently, configuring a 30-second `staleTime` prevents re-fetching when switching tabs.
3. **Cache Flushing on Tenant Switch:** Always verify that `queryClient.clear()` runs when switching organizations to prevent stale data bleed.

---

## 7. Summary & Next Step

You now have a complete diagnostic toolkit:
- Fastify Pino logging and health checks.
- Step-by-step 404 isolation diagnosis.
- Drizzle Studio and direct SQL inspection.
- cURL / Bruno API testing.

Ready to test your knowledge against real interview questions? Proceed to [`19-interview-questions-and-answers.md`](./19-interview-questions-and-answers.md)!
