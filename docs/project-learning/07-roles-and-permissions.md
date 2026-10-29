# 07 — Roles, Permissions & Pure Domain Authorization Policies

> **Audience:** Senior Backend Engineers, Security Auditors, and System Architects  
> **Source of Truth:** Verified directly from policy files across `apps/api/src/modules/*/policies/*.ts`.

---

## 1. Dual-Tier Role Architecture

LearnSphere separates roles into two distinct architectural levels:

```
[ Platform Scope ]   ──> users.platformRole ('USER' | 'SUPER_ADMIN')
                                 │
                                 ▼
[ Tenant Scope ]     ──> tenant_memberships.role ('OWNER' | 'ADMIN' | 'INSTRUCTOR' | 'STUDENT')
```

1. **Platform Role (`platformRole`):** Defined on the global `users` table. For 99.9% of users, this is `USER`. A system administrator managing server operations or global tenant health holds `SUPER_ADMIN`.
2. **Tenant Membership Role (`role`):** Defined on the `tenant_memberships` table. This determines what an actor can do **exclusively within that specific organization**.

---

## 2. Tenant Role Hierarchy & Responsibilities

Within any tenant, permissions follow a strict hierarchical delegation model:

```mermaid
flowchart TD
    Owner["OWNER\n- Full organization control\n- Billing & tenant metadata\n- Delete organization & manage all members"]
    Admin["ADMIN\n- Invite members & assign roles\n- View & edit all courses in tenant\n- Organization analytics dashboard"]
    Instructor["INSTRUCTOR\n- Create & edit assigned courses\n- Build curriculum, lessons & media\n- Author quizzes & grade assignments\n- View course roster & student progress"]
    Student["STUDENT / LEARNER\n- Browse course catalog\n- Self-enroll in published courses\n- View lessons in Learning Player\n- Take quizzes & submit assignments"]

    Owner --> Admin
    Admin --> Instructor
    Instructor --> Student
```

---

## 3. Comprehensive Permissions Matrix

| Domain Capability | OWNER | ADMIN | Assigned INSTRUCTOR | Unassigned INSTRUCTOR | STUDENT |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Manage Organization Settings (`/settings`)** | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Invite New Members (`/members/invite`)** | ✅ | ✅ | ❌ | ❌ | ❌ |
| **Remove Tenant Members** | ✅ (All) | ✅ (Instr/Student) | ❌ | ❌ | ❌ |
| **Access Organization Dashboard (`/analytics`)** | ✅ | ✅ | ❌ | ❌ | ❌ |
| **Access Instructor Dashboard (`/instructor`)** | ✅ | ✅ | ✅ | ✅ | ❌ |
| **Create New Course (`POST /courses`)** | ✅ | ✅ | ✅ | ✅ | ❌ |
| **Edit / Publish Course Details** | ✅ | ✅ | ✅ | ❌ (403) | ❌ (403) |
| **Manage Curriculum & Lessons** | ✅ | ✅ | ✅ | ❌ (403) | ❌ (403) |
| **Upload Lesson Media Attachments** | ✅ | ✅ | ✅ | ❌ (403) | ❌ (403) |
| **View Course Roster & Grades** | ✅ | ✅ | ✅ | ❌ (403) | ❌ (403) |
| **Author & Publish Quizzes** | ✅ | ✅ | ✅ | ❌ (403) | ❌ (403) |
| **Grade Assignments & Rubrics** | ✅ | ✅ | ✅ | ❌ (403) | ❌ (403) |
| **Browse Published Courses** | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Self-Enroll in Course** | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Access Learning Player (`/learn`)** | ✅ (Inspect) | ✅ (Inspect) | ✅ (Inspect) | ❌ (Enroll required) | ✅ (If enrolled) |
| **Take Quiz & Submit Attempt** | ✅ | ✅ | ✅ | ❌ | ✅ (If enrolled) |

---

## 4. Pure Domain Policies: The Zero-Dependency Pattern

In poorly designed backend systems, permission checks are frequently mixed with database queries, HTTP headers, or Fastify request objects. This makes them difficult to read and impossible to unit test without spinning up mock databases and HTTP servers.

In LearnSphere, **every authorization rule is written as a pure TypeScript function**:
- **Inputs:** Plain domain entities (`membership`, `course`, `enrollment`, `attempt`).
- **Output:** A deterministic boolean (`true` / `false`) or structured validation result (`{ allowed: boolean, reason?: string }`).
- **Dependencies:** **Zero.** No database imports, no network calls, no HTTP dependencies.

### 4.1 Tenancy Policy ([`apps/api/src/modules/tenancy/policies/tenancy.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/tenancy/policies/tenancy.ts))
```typescript
export function canManageOrganization(membership: TenantMembership): boolean {
  return membership.status === 'ACTIVE' && membership.role === 'OWNER';
}

export function canInviteMembers(membership: TenantMembership): boolean {
  return (
    membership.status === 'ACTIVE' && 
    (membership.role === 'OWNER' || membership.role === 'ADMIN')
  );
}

export function canRemoveMember(
  actorMembership: TenantMembership,
  targetMembership: TenantMembership,
): boolean {
  if (actorMembership.status !== 'ACTIVE') return false;
  if (actorMembership.id === targetMembership.id) return false; // Cannot remove self

  if (actorMembership.role === 'OWNER') return true;
  if (actorMembership.role === 'ADMIN') {
    // Admins cannot remove Owners or other Admins
    return ['INSTRUCTOR', 'STUDENT'].includes(targetMembership.role);
  }

  return false;
}
```

### 4.2 Course Catalog Policy ([`apps/api/src/modules/catalog/policies/course-policy.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/catalog/policies/course-policy.ts))
```typescript
export function canCreateCourse(membership: TenantMembership): boolean {
  return (
    membership.status === 'ACTIVE' && 
    ['OWNER', 'ADMIN', 'INSTRUCTOR'].includes(membership.role)
  );
}

export function canEditCourse(membership: TenantMembership, course: Course): boolean {
  if (membership.status !== 'ACTIVE') return false;

  // Tenant Owners and Admins can edit any course in the organization
  if (['OWNER', 'ADMIN'].includes(membership.role)) {
    return true;
  }

  // Instructors can ONLY edit courses they are explicitly assigned to teach
  return membership.role === 'INSTRUCTOR' && course.instructorMembershipId === membership.id;
}
```

### 4.3 Course Enrollment Policy ([`apps/api/src/modules/enrollment/policies/enrollment-policy.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/enrollment/policies/enrollment-policy.ts))
```typescript
export function canSelfEnroll(
  membership: TenantMembership,
  course: Course,
  activeCount: number,
  hasCompletedPrerequisite = true,
): { allowed: boolean; reason?: string } {
  if (membership.status !== 'ACTIVE') {
    return { allowed: false, reason: 'Active organization membership required.' };
  }

  if (course.status !== 'PUBLISHED') {
    return { allowed: false, reason: 'Only published courses accept student enrollment.' };
  }

  // Capacity check
  if (course.capacity !== null && course.capacity !== undefined && activeCount >= course.capacity) {
    return { allowed: false, reason: 'Course has reached maximum student capacity.' };
  }

  // Prerequisite check
  if (course.prerequisiteCourseId && !hasCompletedPrerequisite) {
    return {
      allowed: false,
      reason: 'You must complete the prerequisite course before enrolling in this course.',
    };
  }

  return { allowed: true };
}
```

---

## 5. Dynamic Ownership Checks: Assigned vs. Unassigned Instructors

A common security vulnerability in education software is **Horizontal Privilege Escalation between Instructors**:
- Professor Alice teaches "Computer Science 101".
- Professor Bob teaches "English Literature 201".
- Both Alice and Bob hold the role of `INSTRUCTOR` inside the same organization.

### The Attack:
Bob modifies an HTTP request to edit Alice's course: `PUT /t/apex/courses/cs-101`.

### The LearnSphere Defense:
Fastify does not check only `membership.role === 'INSTRUCTOR'`. It evaluates the pure domain policy:
```typescript
course.instructorMembershipId === membership.id
```
Because Alice's course has `instructorMembershipId = 'membership_alice'`, Bob's request receives an immediate `403 Forbidden`!
Bob cannot modify Alice's lessons, cannot alter her quizzes, and cannot view her student roster.

---

## 6. Suspended Membership Enforcement

What happens when an employee or student is suspended?
In `tenant_memberships`, the status can be updated from `ACTIVE` to `SUSPENDED`.

Every single domain policy begins with:
```typescript
if (membership.status !== 'ACTIVE') return false;
```
Furthermore, in [`apps/api/src/hooks/tenant-context.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/hooks/tenant-context.ts), the query resolving active membership specifically requires:
```typescript
and(
  eq(tenantMemberships.organizationId, org.id),
  eq(tenantMemberships.userId, user.id),
  eq(tenantMemberships.status, 'ACTIVE'),
)
```
If a user is `SUSPENDED`, `verifyTenantContext` finds no active membership and returns **`404 Not Found`**. The suspended user is completely locked out of the organization immediately.

---

## 7. Summary & Next Step

You now understand:
- The distinction between global platform roles and contextual tenant roles.
- The 4-role hierarchy (`OWNER`, `ADMIN`, `INSTRUCTOR`, `STUDENT`).
- How pure domain policies decouple business rules from HTTP frameworks.
- How dynamic ownership checks prevent instructor-to-instructor privilege escalation.

To see how all these entities are mapped and persisted in PostgreSQL, proceed to [`08-database-explained.md`](./08-database-explained.md)!
