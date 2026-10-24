# LearnSphere LMS — UI Component & Layout Guidelines

> **Document Version:** 1.0  
> **Status:** Ratified UI Component Specification  
> **Target Audience:** Frontend Engineers, UI Developers  
> **Component Library:** shadcn/ui + Radix Primitives + React Hook Form + TanStack Table  

---

## 1. Application Shell & Layout Architecture

The application layout consists of a responsive, three-tier structural shell:

```mermaid
flowchart TD
    SHELL["App Shell (/t/[tenantSlug]/...)"] --> HEADER["1. Global Topbar Header\n(Tenant Switcher, Breadcrumbs, Theme Toggle, Profile Menu)"]
    SHELL --> BODY_WRAPPER["2. Main Viewport Wrapper"]
    BODY_WRAPPER --> SIDEBAR["Role-Aware Collapsible Sidebar\n(Dynamic items based on membership.role)"]
    BODY_WRAPPER --> MAIN["3. Primary Content Area\n(Page Header + Async Content Canvas)"]
```

### 1.1 Header Component (`AppHeader`)
- **Tenant Switcher:** Placed prominently on the top-left or top of sidebar. Shows current organization logo, name, and a dropdown trigger displaying other authorized tenant memberships.
- **Breadcrumbs:** Auto-generated from the URL segments (e.g. `Northstar Academy > Courses > Quantum Mechanics > Lessons`).
- **Theme Switcher:** Toggles between `light`, `dark`, and `system` preferences without page reload.
- **User Profile Menu:** Displays avatar, user display name, current active tenant role badge, "My Memberships" link, and a destructive "Sign out" action.

### 1.2 Role-Aware Collapsible Sidebar (`AppSidebar`)
The sidebar dynamically renders navigation links filtered by the authenticated user's active membership role:

| Navigation Item | Route Pattern | Platform Admin | Org Owner | Org Admin | Instructor | Student |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **Platform Tenants** | `/platform/tenants` | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Tenant Dashboard** | `/t/:slug/dashboard` | ❌ | ✅ | ✅ | ✅ | ✅ |
| **Course Catalog** | `/t/:slug/courses` | ❌ | ✅ | ✅ | ✅ (Own) | ✅ (Published) |
| **My Learning** | `/t/:slug/my-learning`| ❌ | ❌ | ❌ | ❌ | ✅ |
| **Members Roster** | `/t/:slug/members` | ❌ | ✅ | ✅ | ❌ | ❌ |
| **Quizzes & Grading** | `/t/:slug/quizzes` | ❌ | ✅ | ✅ | ✅ (Own) | ❌ |
| **Reports & Analytics**| `/t/:slug/reports` | ❌ | ✅ | ✅ | ❌ | ❌ |
| **Organization Settings**| `/t/:slug/settings` | ❌ | ✅ | ✅ | ❌ | ❌ |

---

## 2. Interactive Component Behaviors & Rules

### 2.1 Modal Dialogs (`Dialog`)
- **Trigger:** Explicit user action (e.g. "Create Course", "Invite Member").
- **Backdrop:** Translucent dark overlay with subtle blur (`bg-background/80 backdrop-blur-sm`).
- **Focus Management:** Traps focus inside the dialog while open. First focusable input receives focus automatically.
- **Dismissal:** Light dismiss (clicking outside the dialog or pressing `Escape`) closes the modal, returning focus to the trigger button.
- **Form Actions:** Sticky footer containing a neutral "Cancel" button and a primary action button (e.g. "Save Changes").

### 2.2 Slide-Over Sheets (`Sheet`)
- **Usage:** Secondary contextual flows that do not require full navigation, such as:
  - Mobile sidebar navigation.
  - Lesson outline drawer in reading mode.
  - Assignment rubric evaluation panel.
- **Positioning:** Slides in smoothly from the right (or left on mobile navigation).

### 2.3 Form Validation & Feedback (`Form`, `Input`, `Button`)
Forms use **React Hook Form** with **Zod resolvers**:

```tsx
// Standard Accessible Form Control Pattern
<FormField
  control={form.control}
  name="title"
  render={({ field }) => (
    <FormItem>
      <FormLabel>Course Title</FormLabel>
      <FormControl>
        <Input 
          placeholder="e.g. Advanced Astrophysics" 
          {...field} 
          aria-invalid={!!form.formState.errors.title}
        />
      </FormControl>
      <FormDescription>The primary title visible to students in the catalog.</FormDescription>
      <FormMessage /> {/* Renders accessible red text linked via aria-describedby */}
    </FormItem>
  )}
/>
```

#### Form Rules:
1. **Validation Timing:** Validate on blur or submit; avoid disruptive error messages while the user is typing the first character.
2. **Accessible Association:** Input fields must link to error messages and descriptions via `aria-describedby`.
3. **Pending Button State:** During form submission, the submit button must be disabled and display a localized spinner (`<Loader2 className="mr-2 h-4 w-4 animate-spin" /> Submitting...`). Duplicate clicks must be prevented.

### 2.4 Data Tables (`DataTable`)
Powered by `@tanstack/react-table` with shadcn table styling:
- **Header:** Sticky column headers with ascending/descending sort indicators on clickable columns.
- **Row Hover:** Subtle background hover highlight (`hover:bg-muted/50`).
- **Row Actions:** Right-aligned `...` dropdown menu for item actions (Edit, Publish, Archive, Delete).
- **Pagination Footer:** Displays item range ("Showing 1 to 20 of 45 results"), previous/next pagination buttons, and page size selector.

### 2.5 Toast Notifications (`Sonner`)
- **Position:** Bottom-right corner (`position="bottom-right"`).
- **Timing:** 4000ms auto-dismiss for standard notices; persistent for errors until dismissed.
- **Semantic Differentiation:**
  - ✅ **Success:** Green icon + concise confirmation ("Course published successfully").
  - ❌ **Error:** Red alert icon + clear resolution advice ("Failed to save quiz. Please verify question points.").
  - ℹ️ **Info:** Blue info icon for background progress notices.

---

## 3. The 5 Mandatory Component States

Every async screen, widget, and data-driven component **must** explicitly implement all five states. Blank white screens or unhandled states are strictly forbidden:

```mermaid
stateDiagram-v2
    [*] --> Loading
    Loading --> Empty: Query returns []
    Loading --> Error: Query fails (500/Network)
    Loading --> Forbidden: Access denied (403/404)
    Loading --> Success: Query returns [items]
    Success --> Empty: All items deleted
    Error --> Loading: User clicks "Retry"
```

### State Specifications:
1. 🔄 **Loading State (Skeletons):** Use animated skeleton pulses (`<Skeleton className="h-24 w-full rounded-lg" />`) that mirror the exact physical geometry of the target content. Avoid giant centered spinners that cause layout shifts upon content render.
2. 📭 **Empty State:** When a collection has zero items (e.g. no courses authored yet):
   - Centered container with a soft icon (`h-12 w-12 text-muted-foreground`).
   - Clear title ("No courses created yet").
   - Actionable description ("Get started by drafting your first curriculum module.").
   - Primary call-to-action button ("Create Course").
3. ❌ **Error State:**
   - Red/amber alert container with friendly explanation ("Unable to load course catalog.").
   - Displays correlation ID for support debugging.
   - Primary "Try Again" button that triggers query refetching.
4. 🚫 **Forbidden / Not Found State:**
   - Displayed when an entity does not exist or belongs to another tenant.
   - Clean, neutral message ("The requested resource was not found or is no longer available.").
   - "Return to Dashboard" action button.
5. ✅ **Success / Ready State:** Complete, interactive UI with accessible controls and data visualization.

---

## 4. Keyboard Navigation & Accessibility Standards

LearnSphere complies strictly with **WCAG 2.1 AA** standards:

| Key Command | Context | Expected Interactive Behavior |
| :--- | :--- | :--- |
| **`Tab` / `Shift + Tab`** | Universal | Moves sequential focus forward/backward through all interactive elements. |
| **`Enter` / `Space`** | Buttons, Checkboxes, Dialogs | Activates the focused button, toggles checkbox, or opens selected link. |
| **`Escape`** | Modals, Sheets, Menus, Popovers | Closes the open overlay and returns focus to the initiating trigger. |
| **`Up` / `Down` Arrow** | Dropdown Menus, Select Options | Moves highlight between menu options; wraps around cleanly. |

### Focus Ring Invariant:
Never remove outline styling without providing a compliant alternative:
`focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2`
Focus rings must have a minimum **3:1 contrast ratio** against adjacent surfaces.
