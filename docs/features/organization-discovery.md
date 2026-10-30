# Feature Specification: FEAT-ORG-02 Organization Discovery & Public Directory

> **Feature ID:** `FEAT-ORG-02`  
> **Related Blueprint IDs:** `T07` (Public Directory & Discoverability)  
> **Module:** `tenancy`  
> **Priority:** `BUILD NEXT (Priority 1 / Milestone M14)`  
> **Status:** `IMPLEMENTED`  

---

## 1. Feature Name & Purpose
- **Feature Name:** Organization Discovery & Public Directory
- **Purpose:** Enable authenticated global users to discover, search, and inspect publicly listed organizations without needing pre-existing tenant memberships or direct invitation tokens. Provide organization owners/admins granular control over discoverability policies (`is_discoverable`) and joining policies (`INVITE_ONLY`, `REQUEST_APPROVAL`, `OPEN_JOIN`) while enforcing strict perimeter isolation against unapproved internal data leakage.

---

## 2. Priority & Phase
- **Priority:** `BUILD NEXT (Priority 1)`
- **Target Milestone:** `M14: Organization Configuration & Management`
- **Implementation Status:** `IMPLEMENTED` (Verified with integration tests)

---

## 3. Actors & Required Permissions
- **Global Authenticated User (`platformRole: USER`):**
  - Can browse discoverable organizations in the platform directory.
  - Can search organizations by name (case-insensitive substring query).
  - Can view permitted public organization profiles (name, slug, logo, description, joining policy, verified badge).
  - Cannot view private, archived, or suspended organizations.
  - Cannot access private organization routes (`/t/:tenantSlug/*`) or internal courses/memberships prior to authorized membership approval.
- **Organization Owner (`role: OWNER`):**
  - Can toggle discoverability (`is_discoverable = true | false`).
  - Can configure joining policy (`INVITE_ONLY`, `REQUEST_APPROVAL`, `OPEN_JOIN`).
  - Can update public description and public profile information.
- **Tenant Admin (`role: ADMIN`):**
  - Can view discoverability configuration.
- **Unauthenticated Visitor (Public / Anonymous):**
  - Redirected to `/login` or restricted from performing directory operations (platform requirement: authenticated onboarding experience).

---

## 4. Functional Requirements
1. **FR-DISC-01.1 (Directory Query & Type Filtering):** The system must provide a paginated list of active, discoverable organizations (`status = 'ACTIVE' AND is_discoverable = true AND visibility = 'PUBLIC'`), with optional filtering by `type` (e.g. `SCHOOL`, `COLLEGE`, `UNIVERSITY`, `COACHING_INSTITUTE`, `CORPORATE`, `ONLINE_ACADEMY`, `TRAINING_INSTITUTE`, `OTHER`).
2. **FR-DISC-01.2 (Search by Name):** The directory endpoint must support searching organizations by name using case-insensitive pattern matching (`ILIKE '%query%'`) with input sanitization and limit clamping.
3. **FR-DISC-01.3 (Public Profile Projection):** Discovery endpoints must return **only** non-sensitive public metadata: `id`, `name`, `slug`, `logo`, `description`, `organizationType`, `membershipPolicy`, `primaryColor`, and `createdAt`. Internal details such as student rosters, course contents, revenue, analytics, and member emails must be strictly excluded.
4. **FR-DISC-01.4 (Relationship Context):** When an authenticated user queries the directory, each organization card should annotate the user's relationship with that organization:
   - `ACTIVE_MEMBER`: User is already an active member (with their role).
   - `REQUEST_PENDING`: User has an outstanding membership request awaiting review.
   - `CAN_REQUEST`: User can submit a request (`REQUEST_APPROVAL`).
   - `CAN_JOIN`: User can join immediately (`OPEN_JOIN`).
   - `INVITE_ONLY`: Organization does not accept public self-service requests.
5. **FR-DISC-01.5 (Visibility Invariants):**
   - `PUBLIC`: Included in directory search results and public profile lookup.
   - `UNLISTED`: Excluded from directory search queries, but directly accessible via slug at `/organizations/discover/:slug` and `/organizations/[slug]`.
   - `PRIVATE`: Excluded from directory search and returns `404 Not Found` on public profile lookup.
6. **FR-DISC-01.6 (Perimeter IDOR Defense):** Directly querying a non-discoverable or private organization slug via public discovery endpoints must return `404 Not Found` (never `403 Forbidden`).

---

## 5. Detailed User Workflow
1. User logs in to LearnSphere and lands on the Personal Dashboard / Workspaces Hub (`/organizations`).
2. The user sees their current organizations (if any) and a dedicated tab: **"Discover Organizations"** (`/organizations/discover` or subview).
3. The user browses the directory or types "Academy of Robotics" into the search bar.
4. The system issues a debounced query to `GET /api/v1/organizations/discover?q=Robotics`.
5. The UI displays organization cards matching the query with:
   - Organization name, logo avatar, and slug.
   - Short description / summary.
   - Policy badge: `Request Approval` (Blue) or `Open Join` (Green) or `Invite Only` (Gray).
   - Current status badge: `Member (STUDENT)` or `Request Pending` or CTA button `Request to Join`.
6. Clicking "Request to Join" opens a lightweight join request dialog (see `docs/features/membership-requests.md`).

---

## 6. UI Interactions & Component Behavior
- **Screens:** `SCR-ORG-01` (Workspaces Hub), `SCR-DISC-01` (Discover Directory).
- **Search Input:** Debounced text field with instant visual spinner and clear button (`ESC` or clear icon).
- **Tabbed Layout on `/organizations`:**
  - Tab 1: **"My Workspaces"** (cards of user's active organizations with "Enter Workspace" CTA).
  - Tab 2: **"Discover"** (searchable public directory with "Request to Join" / "Join" / "Pending" status).
  - Tab 3: **"My Requests"** (status tracker for submitted membership requests).
- **Organization Card Badges:**
  - `Member`: Displays current role badge (e.g. `INSTRUCTOR`, `STUDENT`) with direct link into workspace.
  - `Pending Approval`: Amber badge with tooltip "Your request was submitted and is under review".
  - `Invite Only`: Neutral badge with tooltip "This organization does not accept public membership requests".

---

## 7. Backend Business Rules
1. **Query Filter Hardening:** Discovery queries must enforce:
   ```sql
   WHERE organizations.status = 'ACTIVE' AND organizations.is_discoverable = TRUE
   ```
2. **Search Term Sanitization:** User query string `q` is trimmed, clamped to a maximum of 100 characters, and escaped for SQL wildcard characters (`%` and `_`) to prevent wildcard denial-of-service or unexpected full-table matching.
3. **Pagination Boundaries:** Default `limit = 20`, maximum `limit = 50`.
4. **Tenant Isolation Invariant:** Discovery endpoints do NOT use `verifyTenantContext` because the caller is an authenticated user exploring available tenants, not operating inside a specific tenant boundary. However, internal tenant-scoped routes (`/api/v1/t/:tenantSlug/*`) remain strictly guarded by `verifyTenantContext` (returning `404` for non-members).

---

## 8. Database Schema Impact (`packages/db`)
Add discoverability and policy columns to `organizations` table:
```typescript
// packages/db/src/schema/organizations.ts
export const organizations = pgTable('organizations', {
  id: text('id').primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  slug: varchar('slug', { length: 64 }).notNull().unique(),
  logo: text('logo'),
  description: text('description'),
  status: varchar('status', { length: 32 }).default('ACTIVE').notNull(),
  isDiscoverable: boolean('is_discoverable').default(true).notNull(),
  membershipPolicy: varchar('membership_policy', { length: 32 })
    .default('REQUEST_APPROVAL')
    .notNull(), // 'INVITE_ONLY', 'REQUEST_APPROVAL', 'OPEN_JOIN'
  metadata: jsonb('metadata').default({}).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  discoverableIdx: index('idx_organizations_discoverable').on(table.isDiscoverable, table.status),
  nameSearchIdx: index('idx_organizations_name').on(table.name),
}));
```

---

## 9. Implemented APIs
### 9.1 `GET /api/v1/organizations/discover`
- **Auth:** Required (`requireAuth`).
- **Query Parameters:**
  - `q` (string, optional): Search keyword.
  - `type` (string, optional): Organization type filter (`SCHOOL`, `COLLEGE`, etc.).
  - `page` (number, optional, default: 1).
  - `limit` (number, optional, default: 20, max: 50).
- **Response (200 OK):**
  ```json
  {
    "items": [
      {
        "id": "org_uuid_1",
        "name": "Apex Engineering Academy",
        "slug": "apex-academy",
        "logo": "https://example.com/logo.png",
        "description": "Leading multi-tenant software engineering bootcamp.",
        "organizationType": "ONLINE_ACADEMY",
        "membershipPolicy": "REQUEST_APPROVAL",
        "createdAt": "2026-10-24T10:00:00.000Z",
        "membershipStatus": "NONE",
        "memberRole": null
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 1
    }
  }
  ```

### 9.2 `GET /api/v1/organizations/discover/:slug`
- **Auth:** Required (`requireAuth`).
- **Response (200 OK):** Public organization profile (accessible for `PUBLIC` and `UNLISTED` organizations).
- **Response (404 Not Found):** If organization does not exist, is suspended, or is set to `PRIVATE`.

---

## 10. Input Validation (Zod Contracts in `@learnsphere/shared`)
```typescript
export const DiscoverOrganizationsQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  type: z.enum(ORGANIZATION_TYPES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const DiscoverableOrgItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  logo: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  organizationType: z.enum(ORGANIZATION_TYPES).default('ONLINE_ACADEMY'),
  membershipPolicy: z.enum(MEMBERSHIP_POLICIES),
  createdAt: z.string().or(z.date()),
  membershipStatus: z.enum(['ACTIVE_MEMBER', 'REQUEST_PENDING', 'NONE']),
  memberRole: z.enum(ORGANIZATION_ROLES).nullable().optional(),
});
```

---

## 11. Loading, Empty, Error, & Success States
- **Loading State:** Card skeletons rendered in a 3-column responsive grid with pulsing avatar and text placeholders.
- **Empty State:**
  - When no organizations match search: "No organizations found matching '<query>'. Try adjusting your search term."
  - When directory has 0 discoverable organizations: "No public organizations available at this time. You can create your own organization."
- **Error State:** Alert card with error details and "Try Again" refetch button.
- **Success State:** Grid of discoverable cards with badges and action buttons.

---

## 12. Edge Cases
1. **Private Org Direct Slug Guessing:** If a user attempts to fetch public details of a private tenant (`is_discoverable = false`), return `404 Not Found` (never reveal whether the tenant exists).
2. **Organization Suspended:** A suspended organization must immediately vanish from discovery results.
3. **Name with Special Characters:** Searching for `%` or `_` or emojis must not trigger SQL syntax exceptions or unindexed scans.

---

## 13. Tenant Isolation Requirements
- The discovery endpoint executes cross-tenant queries **only** over public catalog metadata explicitly designated as `is_discoverable = true`.
- Zero internal tenant rows (courses, lessons, enrollments, quizzes, internal audit events, member emails) are exposed.
- All internal tenant operational routes (`/t/:tenantSlug/...`) maintain the non-negotiable invariant: non-members receive `404 Not Found`.

---

## 14. Test Scenarios
1. **Public Discovery Success:** Authenticated user queries `/api/v1/organizations/discover` and receives active, discoverable organizations.
2. **Search Filter Accuracy:** Query `?q=Apex` returns "Apex Academy" but excludes "Nexus Institute".
3. **Private Organization Concealment:** Organization with `is_discoverable = false` does NOT appear in search results.
4. **Suspended Organization Concealment:** Organization with `status = 'SUSPENDED'` does NOT appear in discovery, even if `is_discoverable = true`.
5. **Membership Status Annotation:** User who is already a member of Tenant A receives `membershipStatus: 'ACTIVE_MEMBER'` in the response payload.
6. **Pending Request Annotation:** User who submitted a request receives `membershipStatus: 'REQUEST_PENDING'`.

---

## 15. Acceptance Criteria
- [x] Schema migration adds `is_discoverable`, `membership_policy`, `description`, `organization_type`, and `visibility` to `organizations`.
- [x] `GET /api/v1/organizations/discover` returns sanitized public metadata with relationship annotations and type filter.
- [x] Search by name works accurately with debouncing on frontend.
- [x] Non-discoverable/private organizations return 404 on direct lookup and are omitted from listings.
- [x] Public organization profile page `/organizations/[slug]` allows viewing public details and submitting join requests.
- [x] No private member, course, or secret data is returned.
- [x] All automated tests pass with 100% verification.

---

## 16. Dependencies
- `@learnsphere/db`: Drizzle schema update for `organizations`.
- `@learnsphere/shared`: Zod query and response contracts.
- `apps/api`: Fastify tenancy discovery route handler.
- `apps/web`: Next.js directory UI components and TanStack Query hooks.

---

## 17. Security Mitigations
- SQL injection / wildcard dos protection: Escaped parameters and Drizzle parameterized queries.
- Enumeration resistance: Private or suspended tenants return 404 indistinguishable from nonexistent slugs.
- Rate limiting: Protected by Fastify rate limiter to prevent automated directory scraping.

---

## 18. Deferred Enhancements
- Category tags and sector filtering (e.g. Higher Ed, Corporate Training, Tech Bootcamps).
- Geolocation and language filtering.
- Public custom landing pages with custom domain routing (`T06` in `LATER`).
