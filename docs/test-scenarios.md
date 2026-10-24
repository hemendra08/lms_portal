# LearnSphere LMS — Quality Assurance & Test Scenarios

> **Document Version:** 1.0  
> **Status:** Ratified QA Verification Specification  
> **Author:** Senior QA Architect & Application Security Lead  
> **Target Dataset:** Demo Data (`docs/demo-data.md`)  

---

## 1. Persona-Based Verification Matrix

This matrix establishes the expected behavior, permitted screens, and denied paths for each test persona:

| Persona Email | Role in Context | Allowed Actions & Screens | Strictly Denied Actions (Expect 403 or 404) |
| :--- | :--- | :--- | :--- |
| `superadmin@learnsphere.local` | Platform Super Admin | `/platform/dashboard`, `/platform/tenants`, suspend/activate organizations | Cannot view private tenant quiz attempts without membership (`404`). |
| `dean@northstar.edu` | Northstar Owner | Complete Northstar settings, manage admins, publish any Northstar course | Cannot access Horizon Corp or Catalyst Academy (`404`). |
| `admin@northstar.edu` | Northstar Admin | Invite members, edit courses, view student rosters, view Northstar audit logs | Cannot demote Owner (`403`); cannot demote self (`400`). |
| `prof.chen@northstar.edu` | Northstar Instructor | Edit CS101 and CS204, view student grades for CS101 | Cannot edit Raj Patel's course CS305 (`403`); cannot author courses in Horizon (`403`). |
| `prof.chen@northstar.edu` (in Horizon) | Horizon Student | View enrolled course SEC-101, submit compliance quiz | Cannot author courses in Horizon (`403`); cannot see Horizon admin settings (`403`). |
| `alice@northstar.edu` | Northstar Student | View catalog, self-enroll, read lessons, take quiz | Cannot edit course content (`403`); cannot view quiz answer keys (`403`). |

---

## 2. Tenant Isolation Test Scenarios (Cross-Tenant Attacks)

```mermaid
flowchart TD
    ATTACKER["Attacker: Bob (Horizon Corp Student)"]
    
    subgraph Target ["Target: Northstar Academy"]
        TARGET_COURSE["Course CS101\n(UUID: a1a1a1a1-...)"]
        TARGET_QUIZ["CS101 Final Exam\n(UUID: q1q1q1q1-...)"]
    end

    ATTACKER -->|"Attack 1: GET /tenants/northstar/courses/a1a1a1a1"| DENIAL_1["404 Not Found (Missing Membership)"]
    ATTACKER -->|"Attack 2: GET /tenants/horizon/courses/a1a1a1a1"| DENIAL_2["404 Not Found (Resource Does Not Exist in Horizon)"]
    ATTACKER -->|"Attack 3: POST /tenants/horizon/quizzes/q1q1q1q1/attempts"| DENIAL_3["404 Not Found (Foreign Quiz ID)"]
```

### Scenario SEC-01: Direct Cross-Tenant Resource Read (IDOR)
- **Actor:** Sam Lee (`sam@horizon.com`, Member of Horizon Corp).
- **Target Resource:** Course CS101 (`id: a1a1a1a1-1111-1111-1111-111111111111`, belongs to Northstar).
- **Request:** `GET /api/v1/tenants/horizon/courses/a1a1a1a1-1111-1111-1111-111111111111`
- **Expected Assertion:** HTTP Status `404 Not Found`. Response body contains `{ "error": { "code": "NOT_FOUND" } }`. Title and description are not returned.

### Scenario SEC-02: Cross-Tenant Slug Spoofing
- **Actor:** Sam Lee (`sam@horizon.com`).
- **Request:** `GET /api/v1/tenants/northstar/courses` (Attaching Sam's Horizon session cookie).
- **Expected Assertion:** Fastify `preHandler` hook queries memberships in `northstar` for Sam's `user_id`. Finds zero records. Returns `404 Not Found` (never `403 Forbidden`).

### Scenario SEC-03: Cross-Tenant Nested Resource Injection
- **Actor:** Dr. Sarah Chen (Instructor in Northstar).
- **Action:** Attempts to add a module to Horizon's course SEC-101 while operating in Northstar context.
- **Request:** `POST /api/v1/tenants/northstar/modules` with body `{ "courseId": "sec-101-uuid", "title": "Injected Module" }`.
- **Expected Assertion:** Database composite foreign key constraint `fk_module_course` (`FOREIGN KEY (tenant_id, course_id) REFERENCES courses(tenant_id, id)`) aborts transaction with code `23503`. Endpoint returns `404 Not Found`.

### Scenario SEC-04: Cross-Tenant Answer Key Interception
- **Actor:** Alice Taylor (`alice@northstar.edu`).
- **Action:** Starts CS101 Final Exam attempt.
- **Request:** `POST /api/v1/tenants/northstar/quizzes/q1/attempts`.
- **Expected Assertion:** Inspect response payload. The `is_correct` attribute must be strictly absent from all options.

---

## 3. Dashboard Display Scenarios

### Scenario DSH-01: Northstar Admin Dashboard Accuracy
- **Login As:** `admin@northstar.edu`
- **Expected Counts:**
  - Total Courses: `4` (2 Published, 1 Draft, 1 Archived)
  - Active Members: `7` (1 Owner, 1 Admin, 2 Instructors, 3 Students)
  - Active Enrollments: `5`
  - Pending Invitations: `1` (`dr.foster@northstar.edu`)

### Scenario DSH-02: Multi-Org Context Switch Verification
- **Login As:** `prof.chen@northstar.edu`
- **Step 1:** Select "Northstar Academy" -> Renders Instructor Dashboard (`SCR-INS-01`).
  - Shows 2 authored courses: CS101 and CS204.
  - "Create Course" button is active.
- **Step 2:** Click Tenant Switcher -> Select "Horizon Corp" (`/t/horizon/dashboard`).
  - TanStack Query cache for `northstar` is purged.
  - Renders Student Dashboard (`SCR-STU-01`).
  - Shows enrolled corporate course: SEC-101.
  - "Create Course" button is **completely absent**.

---

## 4. Empty-State Scenarios

To ensure no broken layouts or blank screens appear for new accounts:

| Empty State Test | Account Context | Expected Visual Feedback |
| :--- | :--- | :--- |
| **New Tenant with 0 Courses** | Admin in newly provisioned tenant | Empty state card: "No courses created in this organization yet. Click 'Create Course' to start authoring." |
| **Student with 0 Enrollments** | New student (`carol@northstar.edu` before enrollment) | Hero card: "You haven't enrolled in any courses yet. Browse catalog to start learning!" with primary CTA button. |
| **Instructor with 0 Courses** | New instructor (`prof.patel@northstar.edu` after draft deleted) | Empty workspace card: "You have not authored any courses yet." |
| **Empty Search Filter** | Search `/t/northstar/catalog?q=xyznonexistent` | Centered search icon + "No courses matching 'xyznonexistent'." |

---

## 5. Local Manual QA Runbook (Step-by-Step)

```bash
# 1. Reset database to clean demo baseline
pnpm db:reset

# 2. Start local servers
pnpm dev

# 3. Open browser at http://localhost:3000/login
```

### Manual Execution Sequence:
1. **Platform Admin Check:** Sign in as `superadmin@learnsphere.local` / `Password123!`. Verify `/platform/dashboard` shows 3 organizations.
2. **Tenant Admin Check:** Sign in as `admin@northstar.edu`. Check `/t/northstar/members`. Confirm 7 members and 1 pending invitation.
3. **Instructor Authoring Check:** Sign in as `prof.chen@northstar.edu`. Open CS101 curriculum. Add a new lesson "Fault Tolerance". Verify it saves.
4. **Student Experience Check:** Sign in as `alice@northstar.edu`. Open `/t/northstar/dashboard`. Click "Resume Course" on CS101. Verify lesson player opens.
5. **Context Switch Check:** Sign in as `prof.chen@northstar.edu`. Switch between Northstar (Instructor view) and Horizon (Student view). Verify complete separation of courses.
