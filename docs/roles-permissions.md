# LearnSphere LMS — Roles & Permissions Specification

> **Status:** Ratified RBAC Architecture Specification  
> **Author:** RBAC & Authorization Architect  
> **Core Principle:** Strict separation of platform vs. tenant scopes. Authority is evaluated per active tenant membership.

---

## 1. Separation of Platform and Organization Tiers

To prevent catastrophic security failures (such as a tenant administrator accidentally acquiring global platform privileges), LearnSphere establishes two completely disconnected authorization domains:

```mermaid
flowchart TD
    subgraph PlatformScope ["1. Platform Authorization Scope"]
        PSA["Platform Super Admin\n(Stored on users.platform_role)"]
        PSUP["Platform Support / Auditor\n(Stored on users.platform_role)"]
    end

    subgraph TenantScope ["2. Organization / Tenant Authorization Scope"]
        direction TB
        OWNER["Organization Owner\n(tenant_memberships.role = 'OWNER')"]
        ADMIN["Organization Admin\n(tenant_memberships.role = 'ADMIN')"]
        INST["Instructor\n(tenant_memberships.role = 'INSTRUCTOR')"]
        MENTOR["Mentor / Manager\n(tenant_memberships.role = 'MENTOR_MANAGER')"]
        STUDENT["Student / Learner\n(tenant_memberships.role = 'STUDENT')"]
        FIN["Tenant Finance\n(tenant_memberships.role = 'SUPPORT_FINANCE')"]
    end

    PSA -.->|"Governs Organization Lifecycle"| TenantScope
    PSUP -.->|"Read-Only Platform Health"| TenantScope
```

### Invariants:
1. **No Shared Enum:** Platform roles (`PLATFORM_SUPER_ADMIN`) cannot be stored in `tenant_memberships.role`.
2. **Context Independence:** A Platform Super Admin has zero default privileges to read private student submissions or grade quizzes inside a tenant unless explicitly invited as an authorized tenant member.

---

## 2. Organization Roles Hierarchy & Definitions

| Role | Operational Scope | Responsibility |
| :--- | :--- | :--- |
| **Organization Owner** (`OWNER`) | Single Organization | Total administrative control over the organization. Can transfer ownership, delete organization, configure billing, and manage admins. Exactly one active owner per tenant. |
| **Organization Admin** (`ADMIN`) | Single Organization | Manages tenant settings, invites instructors/students, manages all courses, and views all reports. Cannot delete organization or remove the Owner. |
| **Instructor** (`INSTRUCTOR`) | Assigned Courses | Authors courses, modules, lessons, and quizzes. Can edit and view grades **only for courses they own or are explicitly assigned to**. |
| **Mentor / Manager** (`MENTOR_MANAGER`) | Assigned Cohorts | Monitors progress and assessment outcomes for learners assigned to their specific corporate team or cohort. |
| **Student** (`STUDENT`) | Enrolled Courses | Browses published catalog, self-enrolls, views course lessons, attempts quizzes, and tracks personal progress. |
| **Support / Finance** (`SUPPORT_FINANCE` - LATER)| Tenant Operations | Views invoice history, audit logs, and enrollment statuses without course authoring or grading privileges. |

---

## 3. Granular Permission Taxonomy

Permissions follow the standard domain format: `<module>:<resource>:<action>`

### 3.1 Platform Domain (`platform:*`)
- `platform:tenants:create` — Provision new organizations
- `platform:tenants:list` — List global tenants and metadata
- `platform:tenants:update_status` — Suspend or archive organizations
- `platform:metrics:view` — View global aggregate platform statistics

### 3.2 Tenancy & Settings Domain (`tenant:*`)
- `tenant:settings:read` — View organization profile, slug, and details
- `tenant:settings:update` — Modify organization name, logo, and preferences
- `tenant:audit:read` — View tenant security audit log entries
- `tenant:delete` — Soft-archive the organization (Owner only)

### 3.3 Membership Domain (`members:*`)
- `members:invite` — Generate invitations for instructors, students, or admins
- `members:list` — View member roster and roles
- `members:update_role` — Promote or demote member roles
- `members:deactivate` — Suspend or revoke active membership

### 3.4 Catalog & Course Authoring Domain (`courses:*`)
- `courses:create` — Create draft course
- `courses:read_published` — View published courses in catalog
- `courses:read_all` — View drafts and unpublished courses
- `courses:edit_owned` — Modify courses authored by or assigned to self
- `courses:edit_all` — Modify any course in the organization
- `courses:publish` — Transition course from DRAFT to PUBLISHED
- `courses:archive` — Archive course

### 3.5 Course Content Domain (`content:*`)
- `content:manage_owned` — Add, update, reorder modules/lessons in owned courses
- `content:manage_all` — Add, update, reorder modules/lessons across all courses

### 3.6 Enrollment & Learning Domain (`enrollment:*`)
- `enrollment:self_enroll` — Register self into an open published course
- `enrollment:assign` — Directly enroll a student into a course
- `enrollment:view_own` — View personal course enrollments
- `enrollment:view_all` — View all enrollment rosters in the tenant

### 3.7 Assessment Domain (`assessments:*`)
- `assessments:author` — Create/edit quizzes, questions, and options
- `assessments:view_answer_key` — View correct answer flags (`is_correct`)
- `assessments:attempt` — Start and submit quiz attempts
- `assessments:grade` — Review student attempts and award points
- `assessments:view_own_results` — View personal attempt history and scores

### 3.8 Reporting Domain (`reports:*`)
- `reports:view_tenant` — View aggregated organization learning metrics
- `reports:view_cohort` — View metrics for assigned cohorts/mentees
- `reports:export_csv` — Download student completion and score reports

---

## 4. Comprehensive Role-Permission Matrix

| Permission | Platform Admin | Org Owner | Org Admin | Instructor | Mentor | Student |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `platform:tenants:*` | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| `tenant:settings:read` | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `tenant:settings:update` | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ |
| `tenant:delete` | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ |
| `tenant:audit:read` | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ |
| `members:invite` | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ |
| `members:list` | ❌ | ✅ | ✅ | ✅ (Names) | ✅ (Cohort) | ❌ |
| `members:update_role` | ❌ | ✅ | ✅ (Non-Owner)| ❌ | ❌ | ❌ |
| `members:deactivate` | ❌ | ✅ | ✅ (Non-Owner)| ❌ | ❌ | ❌ |
| `courses:create` | ❌ | ✅ | ✅ | ✅ | ❌ | ❌ |
| `courses:read_published`| ❌ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `courses:read_all` | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ |
| `courses:edit_owned` | ❌ | ✅ | ✅ | ✅ | ❌ | ❌ |
| `courses:edit_all` | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ |
| `courses:publish` | ❌ | ✅ | ✅ | Policy-based | ❌ | ❌ |
| `content:manage_owned` | ❌ | ✅ | ✅ | ✅ | ❌ | ❌ |
| `enrollment:self_enroll`| ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| `enrollment:assign` | ❌ | ✅ | ✅ | ✅ (Own course)| ❌ | ❌ |
| `enrollment:view_own` | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `enrollment:view_all` | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ |
| `assessments:author` | ❌ | ✅ | ✅ | ✅ (Own course)| ❌ | ❌ |
| `assessments:view_answer_key`| ❌ | ✅ | ✅ | ✅ (Own course)| ❌ | ❌ (Pre-submit) |
| `assessments:attempt` | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| `assessments:grade` | ❌ | ✅ | ✅ | ✅ (Own course)| ❌ | ❌ |
| `reports:view_tenant` | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ |
| `reports:view_cohort` | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ |
| `reports:export_csv` | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ |

---

## 5. One User, Multiple Roles Across Organizations

A central architectural requirement is that a user account carries **contextual roles**.

### Structural Schema Mapping:
```text
User: "charlie@university.edu" (UUID: u-777)
 ├── Membership 1: Northstar Academy (tenant_id: t-northstar)
 │    └── role: "INSTRUCTOR"
 │    └── permissions: [courses:create, courses:edit_owned, assessments:author]
 └── Membership 2: Horizon Corp (tenant_id: t-horizon)
      └── role: "STUDENT"
      └── permissions: [courses:read_published, enrollment:self_enroll, assessments:attempt]
```

When Charlie accesses `/api/v1/tenants/northstar/...`, the server resolves Membership 1; Charlie is permitted to author courses.  
When Charlie accesses `/api/v1/tenants/horizon/...`, the server resolves Membership 2; Charlie is strictly a learner and cannot create courses.

---

## 6. Frontend Navigation vs. Authoritative Backend Enforcement

1. **Frontend Role Capability Hook:**
   The client uses a capability helper to conditionally render navigation links, buttons, and action bars:
   ```typescript
   const { can } = useTenantPermissions();
   if (can('courses:create')) {
     return <Button onClick={openCreateModal}>New Course</Button>;
   }
   ```
2. **Authoritative Backend Guard:**
   A hidden UI button is **never an authorization control**. Even if an attacker manually dispatches `POST /api/v1/tenants/horizon/courses`, the Fastify route hook re-evaluates `req.membership.role` and returns `403 Forbidden`.
