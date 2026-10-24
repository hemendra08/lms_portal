---
name: browser-ui-verification
description: Verifies interactive frontend behaviors, role-based screen rendering, 5 mandatory UI states, responsiveness, accessibility, and tenant switching in the browser or headless test environment.
---

# Browser UI Verification Skill

## 1. When to Use
Use this skill when:
- Verifying interactive Next.js App Router views, components, or user journeys.
- Validating the **5 mandatory UI states** (Initial/Idle, Loading/Skeleton, Empty State, Error State, Success/Data Populated).
- Checking client-side tenant switching, URL slug synchronization (`/t/[tenantSlug]/...`), and cookie persistence.
- Conducting accessibility checks (focus traps, keyboard navigation, color contrast, ARIA labels).
- Testing responsive layouts across mobile (375px), tablet (768px), desktop (1280px), and wide (1536px) viewports.

Do **NOT** use for raw API integration testing (use `testing-verification`) or schema migration verification (use `db-migration-review`).

---

## 2. Required Inputs & Documentation
Agents executing this skill must inspect:
- [Screen Inventory](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/screen-inventory.md)
- [User Journeys](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/user-journeys.md)
- [Design System](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/design-system.md)
- [UI Component Guidelines](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/ui-component-guidelines.md)
- [Responsive Design Guide](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/responsive-design.md)
- Target feature spec under `docs/features/`

---

## 3. Step-by-Step Workflow

### Step 1: Environment & Session Setup
1. Ensure the local dev server is running (`apps/web` on `http://localhost:3000`).
2. Verify test accounts are seeded using `docs/demo-data.md` credentials (e.g. `apex-admin`, `apex-instructor`, `apex-student`, `multi-user`).

### Step 2: Validate the 5 Mandatory UI States
For every screen or widget:
1. **Loading State:** Check skeleton loaders match the final layout structure; verify no jarring layout shift (CLS).
2. **Empty State:** Inspect the view when the data array is empty (`courses = []`). Verify contextual icon, descriptive explanation, and primary CTA (e.g., "Create First Course" for Instructor; empty state message for Learner).
3. **Error State:** Simulate API network failure (500 or offline). Verify user-friendly error card with "Retry" action; ensure stack traces or raw errors are never displayed to users.
4. **Populated State:** Verify real data loads, table columns align, badges render proper semantic variants, and pagination works.
5. **Interactive State:** Verify active buttons show spinners/disabled states during submission to prevent double clicks.

### Step 3: Tenant Isolation & Slug Synchronization
1. Navigate between tenants (e.g., `/t/apex-institute/courses` to `/t/nexus-corp/courses`).
2. Verify the tenant switcher dropdown updates the session cookie and navigates cleanly without full page reloads or broken state.
3. Attempt manually typing a cross-tenant resource URL (e.g., Nexus student accessing `/t/apex-institute/courses/crs_apex_101`).
4. Verify the UI renders a crisp `404 Not Found` page (never a 403 or raw unhandled crash).

### Step 4: Role-Based UI Element Rendering
1. Log in as **Learner**: Ensure course editing buttons, deletion triggers, and admin navigation links are strictly absent from the DOM (not merely hidden with `display: none`).
2. Log in as **Instructor**: Verify course creation CTA is present, but organization billing and platform settings links are absent.
3. Log in as **Tenant Admin**: Verify member invitation dialog and tenant settings are accessible.

### Step 5: Responsive Layout Inspection
Inspect at standardized breakpoints:
- **Mobile (375px - 640px):** Sidebar collapses into sliding sheet/drawer; tables switch to responsive cards; touch targets $\ge 44 \times 44$ px.
- **Tablet (768px - 1024px):** Compact sidebar icon-rail; multi-column forms collapse to single column where necessary.
- **Desktop (1280px+):** Expanded sidebar; full data tables with sticky headers.

### Step 6: Accessibility (a11y) & Focus Audit
1. Tab navigation: Ensure logical tab sequence from top to bottom.
2. Modals/Dialogs: Verify focus is trapped inside dialogs; pressing `Escape` dismisses the modal and restores focus to the trigger.
3. Form validation: Check that `aria-invalid="true"` and `aria-describedby` link error messages to invalid inputs.
4. Color contrast: Verify text meets WCAG AA 4.5:1 ratio against background tokens.

---

## 4. Quality & Security Checkpoints
- [ ] **No Client-Side Authorization Solely:** Verify backend still rejects actions if unauthorized UI elements were theoretically injected.
- [ ] **No Cross-Tenant DOM Bleed:** Switching tenants clears stale React Query cache immediately (`queryClient.clear()` on tenant switch).
- [ ] **Cookie Security:** Cookies verified as `HttpOnly`, `SameSite=Lax`, `Path=/`.
- [ ] **Zero Unhandled Console Errors:** Browser console must be free of React hydration mismatches, missing key warnings, and uncaught exceptions.

---

## 5. Expected Outputs
A structured verification checklist or report:
```markdown
### Browser UI Verification Report: <Screen/Feature Name>
- **URL Path:** `/t/[tenantSlug]/...`
- **Viewports Tested:** 375px (Mobile), 768px (Tablet), 1280px (Desktop)
- **5 States Verified:**
  - Loading / Skeleton: [Pass / Fail]
  - Empty State: [Pass / Fail]
  - Error State: [Pass / Fail]
  - Populated State: [Pass / Fail]
  - Form Submission State: [Pass / Fail]
- **Role Scenarios:**
  - Learner: [Pass] (Course edit buttons omitted)
  - Instructor: [Pass] (Assigned courses editable)
  - Tenant Admin: [Pass] (Member actions enabled)
- **Tenant Switching:** [Pass] (Cache flushed, slug synced)
- **Accessibility:** [Pass] (Keyboard navigable, focus trap functional)
```

---

## 6. Completion Criteria
- All 5 UI states render gracefully without layout shifts.
- Cross-tenant URLs produce a 404 screen.
- Role-based visibility is validated in the DOM across Learner, Instructor, and Admin roles.
- No React hydration warnings or unhandled exceptions in the console.

---

## 7. Actions the Agent Must Avoid
- ❌ Do NOT test only the happy "populated" state while ignoring empty, loading, or network error states.
- ❌ Do NOT rely on CSS `display: none` or `visibility: hidden` to restrict sensitive role-based controls.
- ❌ Do NOT leave React Query caches populated across tenant switches.
- ❌ Do NOT mock backend responses directly inside production UI code.
