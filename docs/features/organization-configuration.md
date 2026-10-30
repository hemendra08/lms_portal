# Feature Specification: FEAT-ORG-03 Organization Configuration & Management

> **Feature ID:** `FEAT-ORG-03`  
> **Related Blueprint IDs:** `T01`, `T03`, `T05`  
> **Module:** `tenancy`  
> **Priority:** `BUILD NEXT (Priority 1 / Milestone M14)`  
> **Status:** `IMPLEMENTED`  

---

## 1. Feature Name & Purpose
- **Feature Name:** Organization Configuration & Feature Management
- **Purpose:** Extend LearnSphere's multi-tenant architecture to support diverse educational organization types (schools, colleges, universities, coaching institutes, corporate academies, and online learning providers). Enable tenant owners to configure institutional branding, localization preferences (language, timezone, date format), access visibility (`PUBLIC`, `UNLISTED`, `PRIVATE`), and toggle optional domain modules (`quizzes`, `assignments`, `resources`, `selfEnrollment`, `progressTracking`) via pure backend policies while maintaining strict multi-tenant isolation invariants.

---

## 2. Priority & Phase
- **Priority:** `BUILD NEXT (Priority 1)`
- **Milestone:** `M14: Organization Configuration & Management`
- **Implementation Status:** `IMPLEMENTED` (Verified with 150 API tests & 11 Web tests)

---

## 3. Supported Organization Types & Terminology Customization

LearnSphere supports 8 distinct organization types that influence default feature configurations and terminology labels across the UI without altering core multi-tenancy invariants:

| Organization Type | Code Identifier | Student Label | Instructor Label | Course Label | Default Features |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **School** | `SCHOOL` | Student | Teacher | Class | `quizzes: true, assignments: true, resources: true, selfEnrollment: false, progressTracking: true` |
| **College** | `COLLEGE` | Student | Professor | Course | `quizzes: true, assignments: true, resources: true, selfEnrollment: true, progressTracking: true` |
| **University** | `UNIVERSITY` | Student | Faculty | Course | `quizzes: true, assignments: true, resources: true, selfEnrollment: true, progressTracking: true` |
| **Coaching Institute**| `COACHING_INSTITUTE`| Student | Faculty | Batch | `quizzes: true, assignments: true, resources: true, selfEnrollment: false, progressTracking: true` |
| **Corporate Training**| `CORPORATE` | Employee | Trainer | Program | `quizzes: true, assignments: false, resources: true, selfEnrollment: false, progressTracking: true` |
| **Online Academy** | `ONLINE_ACADEMY`| Learner | Instructor | Course | `quizzes: true, assignments: true, resources: true, selfEnrollment: true, progressTracking: true` |
| **Training Institute**| `TRAINING_INSTITUTE`| Trainee | Instructor | Workshop | `quizzes: true, assignments: true, resources: true, selfEnrollment: true, progressTracking: true` |
| **Other** | `OTHER` | Member | Instructor | Course | `quizzes: true, assignments: true, resources: true, selfEnrollment: true, progressTracking: true` |

---

## 4. Actors & Required Permissions

- **Organization Owner (`role: OWNER`):**
  - Full authority to update organization profile, branding, type, localization, and visibility.
  - Exclusive authority to toggle optional organization features (`quizzes`, `assignments`, etc.).
- **Organization Admin (`role: ADMIN`):**
  - Read-only access to organization configuration; forbidden from mutating tenant-level features or core policies (`403 Forbidden`).
- **Instructor / Student / Member (`role: INSTRUCTOR | STUDENT`):**
  - No access to organization settings screens or administrative mutation endpoints (`403 Forbidden`).
- **Unauthenticated / Cross-Tenant User:**
  - Cannot read non-public organization configurations; cross-tenant access returns `404 Not Found` (IDOR defense).

---

## 5. Functional Requirements

1. **FR-CFG-01.1 (Organization Type Initialization):**
   - When creating an organization via `POST /api/v1/organizations`, the creator can specify `organizationType`.
   - If omitted, default is `ONLINE_ACADEMY`.
   - Default feature flags and terminology are initialized automatically based on the selected type.

2. **FR-CFG-01.2 (Institutional Settings Management):**
   - Tenant Owners can update settings via `PATCH /api/v1/t/:tenantSlug`:
     - **Profile:** `name`, `description`, `organizationType`.
     - **Branding:** `logo`, `primaryColor` (hex code validation `#RRGGBB`).
     - **Localization:** `defaultLanguage` (ISO 639-1, e.g. `en`, `es`, `fr`, `hi`), `timezone` (IANA, e.g. `UTC`, `America/New_York`, `Asia/Kolkata`), `dateFormat` (`YYYY-MM-DD`, `DD/MM/YYYY`, `MM/DD/YYYY`).
     - **Visibility:** `PUBLIC`, `UNLISTED`, `PRIVATE`.
     - **Membership Policy:** `INVITE_ONLY`, `REQUEST_APPROVAL`, `OPEN_JOIN`.

3. **FR-CFG-01.3 (Visibility Synchronization & Invariants):**
   - `PUBLIC`: Organization is discoverable in public directories (`isDiscoverable = true`).
   - `UNLISTED`: Organization is excluded from public search queries (`isDiscoverable = false`), but direct public profile `/organizations/:slug` remains accessible.
   - `PRIVATE`: Organization is excluded from search queries AND public profile lookups return `404 Not Found` (IDOR defense).

4. **FR-CFG-01.4 (Configurable Feature System):**
   - Supported feature flags:
     - `quizzes`: Quiz authoring, questions editor, and learner quiz attempts.
     - `assignments`: Assignment submission and instructor grading queue.
     - `resources`: File uploads, external links, and download streaming.
     - `selfEnrollment`: Student self-service enrollment into published courses.
     - `progressTracking`: Student completion percentage and lesson progress tracking.
   - Core invariants (authentication, multi-tenancy, RBAC, courses catalog, membership rosters) are **mandatory and non-disableable**.

5. **FR-CFG-01.5 (Backend Policy Enforcement):**
   - Feature flags are not merely UI toggles; they are strictly enforced at the Fastify API perimeter using `requireTenantFeature(featureKey)`.
   - When a disabled feature endpoint is accessed, the server immediately returns `403 Forbidden` with error code `FEATURE_DISABLED`.

---

## 6. Database Schema Impact (`packages/db`)

Columns added to `organizations` table in migration `0012_calm_sumo.sql`:

```typescript
// packages/db/src/schema/organizations.ts
export const organizations = pgTable('organizations', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  logo: text('logo'),
  primaryColor: text('primary_color'),
  description: text('description'),
  organizationType: text('organization_type').notNull().default('ONLINE_ACADEMY'),
  visibility: text('visibility').notNull().default('PUBLIC'),
  defaultLanguage: text('default_language').notNull().default('en'),
  timezone: text('timezone').notNull().default('UTC'),
  dateFormat: text('date_format').notNull().default('YYYY-MM-DD'),
  membershipPolicy: text('membership_policy').notNull().default('REQUEST_APPROVAL'),
  isDiscoverable: boolean('is_discoverable').notNull().default(true),
  features: jsonb('features').notNull().default({
    quizzes: true,
    assignments: true,
    resources: true,
    selfEnrollment: true,
    progressTracking: true,
  }),
  metadata: jsonb('metadata'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
}, (table) => [
  index('idx_organizations_visibility').on(table.visibility),
  index('idx_organizations_type').on(table.organizationType),
]);
```

---

## 7. API Contracts (`packages/shared`)

### 7.1 Input Schemas

```typescript
// packages/shared/src/tenancy.ts
export const ORGANIZATION_TYPES = [
  'SCHOOL',
  'COLLEGE',
  'UNIVERSITY',
  'COACHING_INSTITUTE',
  'CORPORATE',
  'ONLINE_ACADEMY',
  'TRAINING_INSTITUTE',
  'OTHER',
] as const;

export const ORGANIZATION_VISIBILITIES = ['PUBLIC', 'UNLISTED', 'PRIVATE'] as const;

export const OrganizationFeaturesSchema = z.object({
  quizzes: z.boolean().default(true),
  assignments: z.boolean().default(true),
  resources: z.boolean().default(true),
  selfEnrollment: z.boolean().default(true),
  progressTracking: z.boolean().default(true),
});

export const UpdateOrganizationSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  slug: z.string().min(2).max(50).regex(/^[a-z0-9-]+$/).optional(),
  logo: z.string().url().nullable().optional(),
  primaryColor: z.string().regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/).nullable().optional(),
  description: z.string().max(1000).nullable().optional(),
  organizationType: z.enum(ORGANIZATION_TYPES).optional(),
  visibility: z.enum(ORGANIZATION_VISIBILITIES).optional(),
  defaultLanguage: z.string().min(2).max(10).optional(),
  timezone: z.string().min(1).max(50).optional(),
  dateFormat: z.string().min(1).max(20).optional(),
  membershipPolicy: z.enum(MEMBERSHIP_POLICIES).optional(),
  isDiscoverable: z.boolean().optional(),
  features: OrganizationFeaturesSchema.partial().optional(),
});
```

---

## 8. Backend Domain Policies & Hooks

### Policy: `apps/api/src/modules/tenancy/policies/features.ts`
- `isFeatureEnabled(tenant, featureKey)`: Evaluates whether an optional module is active for the resolved tenant.
- `canManageFeatures(membership)`: Pure role check ensuring only `role === 'OWNER'` can modify feature toggles.
- `requireTenantFeature(featureKey)`: Fastify `preHandler` hook enforcing feature activation before route execution:
  ```typescript
  export function requireTenantFeature(feature: OrganizationFeatureKey) {
    return async function featureGuard(request: FastifyRequest<{ Params: { tenantSlug?: string } }>, reply: FastifyReply) {
      const tenant = request.tenant;
      if (!tenant) return;
      if (!isFeatureEnabled(tenant, feature)) {
        return reply.status(403).send({
          statusCode: 403,
          code: 'FEATURE_DISABLED',
          error: 'Forbidden',
          message: `The '${feature}' feature is disabled for this organization.`,
        });
      }
    };
  }
  ```

### Protected Endpoints
- `quizzes`: `POST /t/:tenantSlug/courses/:courseId/quizzes`, `POST /t/:tenantSlug/quizzes/:quizId/start`
- `assignments`: `POST /t/:tenantSlug/courses/:courseId/assignments`, submissions, grading
- `resources`: `POST /t/:tenantSlug/courses/:courseId/resources/link`, upload files
- `selfEnrollment`: `POST /t/:tenantSlug/courses/:courseId/enroll` (student self-enrollment)

---

## 9. Frontend Experience (`apps/web`)

### Structured Settings Page (`/t/[tenantSlug]/settings`)
The settings interface is organized into 4 distinct, cohesive panels:
1. **General Profile & Institutional Type:** Organization name, slug, bio/description, and institutional type selector with real-time domain terminology explanation.
2. **Branding & Localization:** Custom brand color picker, logo URL, default language, timezone, and date display format.
3. **Visibility & Joining Policies:** Radio group for `PUBLIC`, `UNLISTED`, and `PRIVATE` visibility modes with detailed explanations, plus membership access policy (`INVITE_ONLY`, `REQUEST_APPROVAL`, `OPEN_JOIN`).
4. **Configurable Feature Modules:** Owner-gated toggle switches for optional modules (`quizzes`, `assignments`, `resources`, `selfEnrollment`, `progressTracking`) with clear indicators that core security, RBAC, and course rosters cannot be disabled.

### Navigation Adaptations
- Navigation links (e.g. Quizzes in `sidebar.tsx` and `mobile-nav.tsx`) are automatically hidden if the tenant has disabled that feature.

---

## 10. Test Verification Evidence

Automated integration test suite: `apps/api/test/integration/tenancy/organization-configuration.test.ts` (11 tests):
- [x] Initializes with specified organization type and default features
- [x] Allows organization owner to update profile, branding, and localization
- [x] Allows organization owner to toggle features (disable quizzes)
- [x] Rejects quiz operations with 403 FEATURE_DISABLED when quizzes feature is disabled
- [x] Rejects student self-enrollment with 403 FEATURE_DISABLED when selfEnrollment is disabled
- [x] Forbids tenant admin from updating organization settings (403 Forbidden)
- [x] Forbids student from updating organization settings (403 Forbidden)
- [x] Cross-tenant settings update returns 404 Not Found (IDOR defense)
- [x] Discoverable query returns PUBLIC organizations and excludes UNLISTED / PRIVATE
- [x] Public profile lookup succeeds for UNLISTED organization with direct slug
- [x] Public profile lookup returns 404 Not Found for PRIVATE organization

**Full Monorepo Verification:**
- 17 API test suites passing (150 tests)
- 1 Web test suite passing (11 tests)
- 1 Shared test suite passing (4 tests)
- Total: 165 automated tests passing with 0 failures

---

## 11. Known Limitations & Deferred Capabilities
- Custom CSS / arbitrary theming is deferred to **M20 (Tenant Custom Branding)**.
- Custom domain routing (`learn.school.edu`) is deferred to **P2 (Tier 3 Commercial SaaS)**.
- Enterprise SSO / SAML integration is deferred to **P2 (Enterprise Integration)**.
