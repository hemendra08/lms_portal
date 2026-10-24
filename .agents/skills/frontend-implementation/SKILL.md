---
name: frontend-implementation
description: >-
  Use this skill when developing Next.js 15 App Router pages, shadcn/ui components,
  React Hook Form validations, or TanStack Query client logic in apps/web.
---

# Frontend Implementation Skill

## 1. When to Use
Activate this skill when building or modifying user interface pages, components, client queries, or interactive forms in `apps/web/`.

## 2. Required Inputs & Documentation
- Approved feature specification from [`docs/features/`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/features/).
- [`docs/design-system.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/design-system.md) — Color tokens, typography, radii, elevation.
- [`docs/ui-component-guidelines.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/ui-component-guidelines.md) — App shell, role-aware sidebar, 5 mandatory states.
- [`docs/responsive-design.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/responsive-design.md) — Mobile-first layout & touch target standards.

## 3. Step-by-Step Implementation Workflow
1. **Route Segment Creation (`apps/web/app/`):**
   - Place tenant-scoped pages under `apps/web/app/t/[tenantSlug]/...`.
   - Ensure layout inherits tenant context and dynamic CSS variable theming.
2. **Data Fetching via TanStack Query:**
   - Define query hooks calling same-origin `/api/v1/...` (proxied by Next.js rewrites).
   - Prefix all query keys with `['tenant', tenantSlug, ...]`.
3. **The 5 Mandatory States:**
   - **Loading:** Display `<Skeleton>` placeholders matching component geometry.
   - **Empty:** Render clean icon, informative title, and primary CTA.
   - **Error:** Render error banner with retry button.
   - **Forbidden / 404:** Render neutral resource not found container.
   - **Success:** Render interactive, populated UI.
4. **Form Integration (`react-hook-form` + `zod`):**
   - Use shared Zod schemas from `@learnsphere/contracts`.
   - Display inline field error messages linked with `aria-describedby`.
   - Show loading spinner and disable submit button during mutations.
5. **Responsive & Mobile Adaptations:**
   - Enforce minimum `44 × 44px` touch targets on mobile interactive elements.
   - Transform wide tables to stacked cards on viewports `< 768px`.
6. **Tenant Switcher Invalidation:**
   - When switching organizations, trigger `queryClient.removeQueries({ queryKey: ['tenant'] })`.

## 4. Quality & Security Checkpoints
- [ ] No hardcoded backend URLs (calls use relative `/api/...`).
- [ ] Focus rings adhere to `focus-visible:ring-2 focus-visible:ring-ring`.
- [ ] Color contrast meets WCAG 2.1 AA (minimum 4.5:1).
- [ ] `color-scheme: light dark` preserved on root.
- [ ] Interactive elements have accessible labels (`aria-label` or `sr-only`).

## 5. Expected Outputs
- Next.js page segments in `apps/web/app/`.
- Reusable UI components in `apps/web/components/`.
- Responsive, tested interactive flows with all 5 states implemented.

## 6. Completion Criteria
- Code passes lint and type checks (`pnpm lint`).
- Page renders without React hydration warnings or layout shifts.

## 7. Actions the Agent Must Avoid
- ❌ Do NOT build fake mock buttons that pretend to mutate data without calling the API.
- ❌ Do NOT store session tokens or passwords in `localStorage`.
- ❌ Do NOT skip empty or error states.
- ❌ Do NOT use excessive animations or unapproved UI libraries.
