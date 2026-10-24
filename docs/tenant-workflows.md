# LearnSphere LMS — Tenant Operational Workflows

> **Status:** Ratified Operational Specification  
> **Target Audience:** Backend Engineers, Frontend Engineers, Security Reviewers  
> **Scope:** End-to-end lifecycle workflows for organizations, memberships, invitations, and state transitions.

---

## 1. Workflow Index

1. **Workflow 1: Tenant Onboarding & Initialization**
2. **Workflow 2: Member Invitation & Onboarding Lifecycle**
3. **Workflow 3: Seamless Tenant Switching**
4. **Workflow 4: Tenant Suspension & Reactivation**
5. **Workflow 5: Membership Deactivation & Role Transition**

---

## 2. Workflow 1: Tenant Onboarding & Initialization

Organizations are created by Platform Super Admins. Upon creation, an initial Organization Owner membership is provisioned.

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Platform Super Admin
    participant Web as Next.js Web App
    participant API as Fastify API (/api/v1/platform)
    participant DB as PostgreSQL
    participant Audit as Audit Logger

    Admin->>Web: Submits "Create Organization" Form
    Web->>API: POST /api/v1/platform/tenants<br/>Payload: { name, slug, ownerEmail, ownerName }
    API->>API: Verify Platform Admin Role
    API->>DB: Check if slug exists in tenants
    alt Slug already exists
        API-->>Web: 409 Conflict ({ code: "SLUG_TAKEN" })
    else Slug Available
        API->>DB: BEGIN Transaction
        API->>DB: INSERT INTO tenants (name, slug, status='ACTIVE')
        API->>DB: Check if User exists by ownerEmail
        alt User does not exist
            API->>DB: INSERT INTO users (email, display_name, status='ACTIVE')
        end
        API->>DB: INSERT INTO tenant_memberships (tenant_id, user_id, role='OWNER', status='ACTIVE')
        API->>Audit: INSERT INTO audit_events (action='TENANT_CREATED')
        API->>DB: COMMIT Transaction
        API-->>Web: 201 Created ({ tenant, owner })
        Web-->>Admin: Show Success Modal with Tenant Admin Link
    end
```

### Example API Request: Tenant Creation
```http
POST /api/v1/platform/tenants HTTP/1.1
Host: localhost:3000
Content-Type: application/json
Cookie: better-auth.session_token=platform_admin_session_jwt

{
  "name": "Northstar Academy of Science",
  "slug": "northstar",
  "ownerEmail": "dean@northstar.edu",
  "ownerName": "Dr. Sarah Chen"
}
```

### Example Response:
```json
{
  "tenant": {
    "id": "7f8b3c2a-9e12-4c56-8d34-1a2b3c4d5e6f",
    "name": "Northstar Academy of Science",
    "slug": "northstar",
    "status": "ACTIVE",
    "createdAt": "2026-10-23T22:30:00.000Z"
  },
  "ownerMembership": {
    "id": "1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d",
    "userId": "9b8a7c6d-5e4f-3a2b-1c0d-9e8f7a6b5c4d",
    "role": "OWNER",
    "status": "ACTIVE"
  }
}
```

---

## 3. Workflow 2: Member Invitation & Onboarding Lifecycle

Organization Admins invite Instructors and Students. Invitations use high-entropy, cryptographically secure tokens with deterministic expiration.

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Tenant Admin
    actor Invitee as Invited User
    participant Web as Next.js Web App
    participant API as Fastify API
    participant DB as PostgreSQL

    Admin->>Web: Enters email and selects role (e.g. INSTRUCTOR)
    Web->>API: POST /api/v1/tenants/northstar/invitations
    API->>API: Verify Admin/Owner Membership in northstar
    API->>DB: Check existing active membership
    API->>DB: INSERT INTO tenant_invitations (tenant_id, email, role, token_hash, expires_at)
    API-->>Web: 201 Created ({ invitationUrl, expiresAt })

    Note over Invitee,Web: Invitee receives invitation link
    Invitee->>Web: Opens /t/northstar/invite?token=sec_token_xyz
    Web->>API: GET /api/v1/tenants/northstar/invitations/validate?token=sec_token_xyz
    API->>DB: Query invitation by token_hash WHERE expires_at > NOW() AND status = 'PENDING'
    API-->>Web: 200 OK ({ valid: true, email: "inst@edu.com", role: "INSTRUCTOR" })

    Invitee->>Web: Completes Sign-up / Login
    Web->>API: POST /api/v1/tenants/northstar/invitations/accept { token: "sec_token_xyz" }
    API->>DB: BEGIN Transaction
    API->>DB: Update invitation status = 'ACCEPTED'
    API->>DB: INSERT INTO tenant_memberships (tenant_id, user_id, role, status='ACTIVE')
    API->>DB: COMMIT Transaction
    API-->>Web: 200 OK ({ membershipId, tenantSlug: "northstar" })
    Web-->>Invitee: Redirect to /t/northstar/dashboard
```

### Invitation Security Invariants:
1. **Raw Tokens Never Stored:** Tokens are hashed with SHA-256 before database insertion (`token_hash`).
2. **7-Day Sliding Window:** Invitations expire automatically after 7 calendar days.
3. **Idempotent Claiming:** Once accepted, invitations cannot be reused (`status = 'ACCEPTED'`).
4. **Email Binding:** If the user creates an account with a different email than the invitation target, acceptance is rejected.

---

## 4. Workflow 3: Seamless Tenant Switching

A single authenticated user can switch between authorized organizations with zero client-side state pollution.

```mermaid
sequenceDiagram
    autonumber
    actor User as Authenticated User
    participant Web as Next.js Web App
    participant Query as TanStack Query Cache
    participant API as Fastify API
    participant DB as PostgreSQL

    User->>Web: Clicks "Switch Organization" in Navigation Shell
    Web->>API: GET /api/v1/me/memberships
    API->>DB: SELECT * FROM tenant_memberships JOIN tenants WHERE user_id = req.user.id AND status = 'ACTIVE'
    DB-->>API: Return [ { tenant: "northstar", role: "INSTRUCTOR" }, { tenant: "horizon", role: "STUDENT" } ]
    API-->>Web: 200 OK (Memberships List)
    Web-->>User: Displays Dropdown List of Authorized Tenants

    User->>Web: Selects "Horizon Corp"
    Note over Web,Query: Cache Invalidation Phase
    Web->>Query: queryClient.removeQueries({ queryKey: ['tenant'] })
    Web->>Web: Route transition to /t/horizon/dashboard
    Web->>API: GET /api/v1/tenants/horizon/dashboard
    API->>API: PreHandler verifies User has ACTIVE membership in Horizon
    API->>DB: Fetch Horizon-specific metrics
    API-->>Web: 200 OK (Horizon Data Only)
    Web-->>User: Renders Horizon Dashboard with "STUDENT" view
```

---

## 5. Workflow 4: Tenant Suspension & Reactivation

Platform Super Admins can suspend organizations due to billing disputes, compliance audits, or administrative holds.

```mermaid
sequenceDiagram
    autonumber
    actor SuperAdmin as Platform Super Admin
    actor OrgUser as Tenant Member
    participant API as Fastify API
    participant DB as PostgreSQL

    SuperAdmin->>API: PATCH /api/v1/platform/tenants/northstar/status { status: "SUSPENDED" }
    API->>DB: UPDATE tenants SET status = 'SUSPENDED' WHERE slug = 'northstar'
    API->>DB: INSERT INTO audit_events (action = 'TENANT_SUSPENDED')
    API-->>SuperAdmin: 200 OK ({ status: "SUSPENDED" })

    Note over OrgUser,API: Subsequent Request from Existing User
    OrgUser->>API: GET /api/v1/tenants/northstar/courses
    API->>API: preHandler resolves 'northstar'
    API->>DB: Query tenant status
    DB-->>API: status == 'SUSPENDED'
    API-->>OrgUser: 404 Not Found ({ code: "ORGANIZATION_UNAVAILABLE" })
```

**Key Isolation Principle:** Suspended tenants fail closed immediately. To external observers or unauthorized users, the response is `404 Not Found` to prevent revealing organizational administrative states.

---

## 6. Workflow 5: Membership Deactivation & Role Transition

Organization Admins can promote/demote members or immediately revoke access.

### Role Transition Rules:
- An Organization Owner cannot be demoted without transferring ownership first.
- Tenant Admins cannot demote or remove themselves.
- Demoting an `INSTRUCTOR` to `STUDENT` preserves their historical course authoring records but immediately revokes edit permissions on those courses.

### Example API Request: Member Role Modification
```http
PATCH /api/v1/tenants/northstar/members/1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d HTTP/1.1
Host: localhost:3000
Content-Type: application/json

{
  "role": "INSTRUCTOR",
  "status": "ACTIVE"
}
```

### Response:
```json
{
  "member": {
    "id": "1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d",
    "userId": "9b8a7c6d-5e4f-3a2b-1c0d-9e8f7a6b5c4d",
    "role": "INSTRUCTOR",
    "status": "ACTIVE",
    "updatedAt": "2026-10-23T22:35:00.000Z"
  }
}
```
