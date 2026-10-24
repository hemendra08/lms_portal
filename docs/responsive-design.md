# LearnSphere LMS — Responsive Design & Mobile Adaptability

> **Document Version:** 1.0  
> **Status:** Ratified Responsive Architecture Specification  
> **Target Audience:** Frontend Engineers, UI/UX Designers  
> **Standard:** Mobile-First Responsive Design (Tailwind CSS 3.4)  

---

## 1. Breakpoint Grid & Architecture

LearnSphere adopts a **Mobile-First** responsive architecture using standardized Tailwind CSS breakpoints:

| Breakpoint | Minimum Width | Target Device Class | Primary Layout Strategy |
| :--- | :--- | :--- | :--- |
| **`default` (Mobile)**| `< 640px` | Smart Phones (iOS / Android) | Single column, off-canvas sheet navigation, stacked card lists. |
| **`sm` (Phablet)** | `640px` | Large Phones, Small Foldables | Single to 2-column grid, compact form spacing. |
| **`md` (Tablet)** | `768px` | iPads, Tablets, Surface devices | 2-column dashboard, collapsible icon-only sidebar or sheet. |
| **`lg` (Laptop)** | `1024px` | Laptops, Small Desktops | Permanent sidebar (260px), 3-column dashboard, full data tables. |
| **`xl` (Desktop)** | `1280px` | Large Displays, Pro Monitors | Max-width content container (`max-w-7xl mx-auto`), 4-column cards. |

---

## 2. Adaptive Viewport Layout Strategies

```mermaid
flowchart TD
    subgraph DesktopLayout ["Desktop View (>= 1024px)"]
        D_SIDE["Permanent Sidebar (260px)"] --- D_HEADER["Topbar with Breadcrumbs & Switcher"]
        D_HEADER --- D_GRID["3 or 4 Column Metric Cards & Data Tables"]
    end

    subgraph MobileLayout ["Mobile View (< 768px)"]
        M_TOP["Sticky Header with Hamburger Icon & Tenant Logo"]
        M_DRAWER["Slide-in Sheet Drawer (Full Navigation)"]
        M_STACK["Single Column Stacked Cards & Sticky Bottom Bar"]
        M_TOP -.->|"Tap Menu"| M_DRAWER
        M_TOP --- M_STACK
    end
```

### 2.1 Desktop Layout (`>= 1024px`)
- **Navigation:** Persistent left-hand sidebar (width: `16rem` / 256px) displaying organizational hierarchy, tenant switcher, and role-specific navigation links.
- **Top Header:** Displays full breadcrumb trails, universal search command bar (`Cmd + K`), theme toggle, and expanded profile menu.
- **Data Display:** Wide tabular views with full metadata columns (Created Date, Status Badge, Instructor Name, Student Count, Actions).

### 2.2 Tablet Layout (`768px` – `1023px`)
- **Navigation:** Sidebar collapses into compact icon-only mode (width: `4.5rem` / 72px) with floating tooltips, or toggles via a sheet.
- **Dashboard Grid:** Dashboard metric cards transition smoothly from 4 columns to a balanced 2x2 grid (`grid-cols-2`).
- **Data Tables:** Tables prioritize critical columns (Title, Status, Actions) and hide secondary metadata (`hidden md:table-cell`).

### 2.3 Mobile Layout (`< 768px`)
- **Navigation:** Off-canvas slide-out sheet drawer triggered by a top-left hamburger button (`<Sheet>`).
- **Header:** Simplified top bar showing only the tenant logo and user avatar.
- **Card-List Transformation:** Wide data tables are transformed into stacked touch-friendly cards on mobile devices, avoiding awkward horizontal scrolling:
  ```tsx
  {/* Responsive Table-to-Card Pattern */}
  <div className="block md:hidden space-y-3">
    {courses.map(course => (
      <div key={course.id} className="p-4 rounded-lg border border-border bg-card">
        <div className="flex justify-between items-start">
          <h4 className="font-semibold">{course.title}</h4>
          <Badge variant={course.status}>{course.status}</Badge>
        </div>
        <div className="mt-3 flex justify-between items-center text-xs text-muted-foreground">
          <span>{course.studentCount} Students</span>
          <Button size="sm" variant="outline">Manage</Button>
        </div>
      </div>
    ))}
  </div>
  <table className="hidden md:table w-full">...</table>
  ```

---

## 3. Touch Targets & Ergonomic Standards

Mobile and tablet interactions must meet strict ergonomic criteria:
1. **Minimum Touch Size:** All clickable elements (buttons, navigation links, checkboxes, radio tiles) must have a minimum physical touch target of **44 × 44 pixels** (WCAG 2.5.5 / 2.5.8 Target Size).
2. **Tap Spacing:** Maintain a minimum of `8px` spacing between adjacent interactive elements to eliminate accidental tap misfires.
3. **Safe Area Insets:** Fixed headers and bottom bars must respect mobile device notches and gesture home bars:
   `padding-bottom: env(safe-area-inset-bottom);`
   `padding-top: env(safe-area-inset-top);`

---

## 4. Dedicated Responsive Learning Experiences

### 4.1 Lesson Player & Reader Mode
On desktop, the lesson player displays a split view: curriculum table of contents on the left (30%) and lesson reading pane on the right (70%).

On mobile devices:
- The curriculum table of contents moves inside a collapsible bottom sheet or header drawer.
- The reading canvas consumes 100% of the screen width for maximum focus.
- A **Sticky Bottom Navigation Bar** anchors to the bottom of the viewport with large touch buttons:  
  `[ Previous Lesson ]` and `[ Mark as Complete & Next ]`.

### 4.2 Quiz Taking on Mobile Devices
- **Single-Question Focus:** Instead of displaying a dense 20-question page, mobile quiz attempts display one question at a time with a swipeable or button-driven progression.
- **Card-Style Radio Options:** Radio options are rendered as full-width interactive cards rather than tiny circles. Tapping anywhere on the option card selects the answer:
  ```tsx
  <label className="flex items-center p-4 rounded-lg border border-border hover:bg-muted/50 cursor-pointer min-h-[52px]">
    <RadioGroupItem value={option.id} className="h-5 w-5" />
    <span className="ml-3 text-sm font-medium">{option.text}</span>
  </label>
  ```
- **Sticky Submit Bar:** The attempt countdown timer (if applicable) and "Submit Quiz" action stay pinned in view without occluding question content.

---

## 5. Responsive Form Validation Behaviors

1. **Column Collapsing:** Forms structured as two-column grids on desktop (`grid-cols-2 gap-4`) collapse to a single clean column on mobile devices (`grid-cols-1`).
2. **Virtual Keyboard Optimization:**
   - Email fields use `type="email" autoComplete="email"`.
   - Numeric score and order inputs use `inputMode="numeric" pattern="[0-9]*"`.
3. **Viewport Scroll Protection:** When inline form validation fails on mobile, the browser smoothly scrolls the viewport to the first invalid field, ensuring error messages are immediately visible without user hunting.
