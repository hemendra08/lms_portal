# LearnSphere LMS — Authorization Rules & Enforcement Logic

> **Document Version:** 1.0  
> **Status:** Ratified Authorization Specification  
> **Author:** Application Security & Authorization Architect  
> **Core Principle:** Role checks at the route perimeter; Resource ownership checks at the domain service layer.

---

## 1. Two-Tiered Authorization Model

Authorization in LearnSphere operates in two distinct evaluation phases:

```mermaid
flowchart TD
    REQ["Incoming HTTP Request\n/api/v1/tenants/:slug/courses/:courseId"] --> TIER1["Tier 1: Perimeter Route Guard\n(Check minimum tenant role)"]
    TIER1 -->|"Passes (e.g. INSTRUCTOR)"| FETCH["Fetch Domain Entity from DB\n(Scoped by tenant_id)"]
    TIER1 -->|"Fails (e.g. STUDENT)"| FORBID["403 Forbidden"]
    FETCH -->|"Resource Not Found"| NOTFOUND["404 Not Found"]
    FETCH -->|"Resource Found"| TIER2["Tier 2: Domain Policy Function\n(canEditCourse(membership, course))"]
    TIER2 -->|"Is Owner or Admin"| EXEC["Execute Service Controller"]
    TIER2 -->|"Not Owner"| FORBID
```

---

## 2. Resource Ownership & Contextual Policy Rules

### 2.1 Rule 1: Instructor Access to Assigned Courses Only
An instructor may only mutate courses, modules, lessons, and quizzes for which they are the designated instructor:

```typescript
// apps/api/src/modules/catalog/policies/course-policy.ts
import type { TenantMembership, Course } from "@learnsphere/contracts";

export function canEditCourse(membership: TenantMembership, course: Course): boolean {
  // Tenant Owner and Admins have global edit privileges within their organization
  if (membership.role === "OWNER" || membership.role === "ADMIN") {
    return true;
  }

  // Instructors can only edit courses where their membership is assigned
  if (membership.role === "INSTRUCTOR" && course.instructorMembershipId === membership.id) {
    return true;
  }

  return false;
}
```

#### Denied Access Case:
- **Scenario:** Instructor A and Instructor B are colleagues in Northstar Academy.
- **Action:** Instructor A dispatches `PATCH /api/v1/tenants/northstar/courses/{instructor-B-course-id}`.
- **Enforcement:** Perimeter check passes (role is `INSTRUCTOR`). Database retrieves course (tenant matches). Domain policy `canEditCourse` evaluates to `false`.
- **Outcome:** **`403 Forbidden`** with error code `COURSE_NOT_OWNED`.

---

### 2.2 Rule 2: Student Access to Enrolled Courses Only
Students can only access course lessons and take quizzes if they hold an active enrollment in that course:

```typescript
// apps/api/src/modules/enrollment/policies/enrollment-policy.ts
export function canAccessLesson(
  membership: TenantMembership,
  course: Course,
  enrollment: Enrollment | null
): boolean {
  // Admins and course instructors have direct preview access
  if (membership.role === "OWNER" || membership.role === "ADMIN") return true;
  if (membership.role === "INSTRUCTOR" && course.instructorMembershipId === membership.id) return true;

  // Students require course to be PUBLISHED and have an ACTIVE enrollment
  if (membership.role === "STUDENT") {
    if (course.status !== "PUBLISHED") return false;
    return enrollment !== null && enrollment.status === "ACTIVE";
  }

  return false;
}
```

#### Denied Access Case:
- **Scenario:** Alice (Student in Northstar) discovers the UUID of a private or un-enrolled course.
- **Action:** Alice requests `GET /api/v1/tenants/northstar/courses/{private-course-id}/lessons/{lesson-id}`.
- **Outcome:** If course is unpublished, returns **`404 Not Found`**. If published but not enrolled, returns **`403 Forbidden`** (`ENROLLMENT_REQUIRED`).

---

## 3. Secure Role Assignment, Removal, & Ownership Transfer

To prevent administrative hijacking and privilege escalation, role modification follows strict boundary rules:

### 3.1 Role Modification Matrix
Who can modify whose role?

| Initiator Role | Target Role to Assign | Conditions / Constraints |
| :--- | :--- | :--- |
| **Platform Super Admin** | Any Platform Role | Governed via platform routes only. |
| **Organization Owner** | `ADMIN`, `INSTRUCTOR`, `STUDENT`, `MENTOR` | Full discretion within own tenant. |
| **Organization Admin** | `INSTRUCTOR`, `STUDENT`, `MENTOR` | **Cannot** promote self or others to `OWNER` or `ADMIN`. |
| **Instructor / Student** | None | Denied all membership mutation routes (`403`). |

### 3.2 Anti-Lockout Invariants:
1. **No Self-Demotion:** An Admin or Owner cannot demote or deactivate their own membership.
2. **Single Owner Rule:** Every organization has exactly one `OWNER`. Transferring ownership requires explicit acceptance by the target user or confirmation by the Platform Super Admin.

---

## 4. Privilege Escalation Prevention Architecture

### Attack Vector 1: Payload Tampering (Mass Assignment)
- **Attack:** A student submits a signup or profile update payload containing `"role": "ADMIN"`.
- **Defense:** Fastify route Zod schemas strictly whitelist acceptable fields. Body payloads for profile updates omit `role` entirely. Membership role mutations are isolated to a dedicated endpoint:  
  `PATCH /api/v1/tenants/:slug/members/:memberId/role`

### Attack Vector 2: Cross-Tenant Role Replay
- **Attack:** Charlie is an `ADMIN` in Horizon Corp. When making a request to Northstar Academy, he attaches his Horizon membership token.
- **Defense:** The Fastify `preHandler` extracts the tenant slug, resolves the internal `tenant_id`, and queries `tenant_memberships` using `WHERE tenant_id = req.tenant.id AND user_id = req.user.id`. Charlie's role in Horizon is completely ignored.

---

## 5. Authorization Testing Matrix

| Test ID | Test Description | Actor | Target Resource | Expected Result |
| :--- | :--- | :--- | :--- | :--- |
| **AUTH-01** | Owner publishes any course in tenant | Org Owner | Course in Tenant | `200 OK` |
| **AUTH-02** | Instructor edits their own course | Assigned Instructor | Own Course | `200 OK` |
| **AUTH-03** | Instructor attempts to edit colleague's course | Colleague Instructor | Another's Course | `403 Forbidden` (`COURSE_NOT_OWNED`) |
| **AUTH-04** | Student attempts to edit a course | Student | Any Course | `403 Forbidden` (`INSUFFICIENT_ROLE`) |
| **AUTH-05** | Student accesses enrolled lesson | Enrolled Student | Enrolled Lesson | `200 OK` |
| **AUTH-06** | Student accesses non-enrolled lesson | Unenrolled Student | Published Lesson | `403 Forbidden` (`ENROLLMENT_REQUIRED`) |
| **AUTH-07** | Admin demotes Owner | Org Admin | Org Owner | `403 Forbidden` (`CANNOT_DEMOTE_OWNER`) |
| **AUTH-08** | Admin demotes self | Org Admin | Self | `400 Bad Request` (`CANNOT_DEMOTE_SELF`) |
| **AUTH-09** | Student attempts to invite an Instructor | Student | Invitation API | `403 Forbidden` (`INSUFFICIENT_ROLE`) |
| **AUTH-10** | Tenant Admin attempts to create new Tenant | Org Admin | Platform API | `403 Forbidden` (`PLATFORM_ADMIN_REQUIRED`) |
