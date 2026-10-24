# LearnSphere LMS — Design System & Visual Specification

> **Document Version:** 1.0  
> **Status:** Ratified Design System Specification  
> **Target Audience:** Frontend Engineers, UI/UX Designers, Product Architects  
> **Frameworks:** Next.js 15, Tailwind CSS 3.4, shadcn/ui, Radix Primitives, Lucide Icons  

---

## 1. Visual Direction Proposal: "Modern Slate & Editorial Indigo"

LearnSphere's visual language is tailored for high-focus educational operations. It balances the precision of an enterprise SaaS tool with the clarity and comfort of a modern editorial reading experience.

### Visual Pillars:
1. **Calm & High Contrast:** Deep slate neutrals eliminate eye strain during multi-hour study and course-authoring sessions.
2. **Accessible by Default:** All text-to-background combinations meet or exceed **WCAG 2.1 AA** (minimum 4.5:1 for normal text, 3:1 for large text and interactive component boundaries).
3. **Restrained Elevation:** Minimalist border-driven structure rather than heavy drop shadows.
4. **Tenant-Branded Flexibility:** Strict isolation between universal system layout rules and dynamic, tenant-injected brand accents.

---

## 2. Color System & Theme Tokens

The design system implements a dynamic token system powered by CSS custom properties and Tailwind CSS. It supports seamless **Light** and **Dark** modes and incorporates native `color-scheme: light dark` on `:root` to ensure system scrollbars and canvas rendering align with user preferences.

### 2.1 Semantic Token Palette

```css
@layer base {
  :root {
    /* Base Viewport & Surface */
    --background: 210 40% 98%;          /* Slate 50 / Crisp canvas */
    --foreground: 222 47% 11%;          /* Slate 900 / High-contrast primary text */
    
    /* Card & Popover Containers */
    --card: 0 0% 100%;                  /* Pure White */
    --card-foreground: 222 47% 11%;
    --popover: 0 0% 100%;
    --popover-foreground: 222 47% 11%;
    
    /* Primary Action & Brand */
    --primary: 221 83% 53%;             /* Modern Indigo / Blue 600 */
    --primary-foreground: 210 40% 98%;  /* Crisp White */
    
    /* Secondary & Muted Elements */
    --secondary: 210 40% 96%;           /* Slate 100 */
    --secondary-foreground: 222 47% 11%;
    --muted: 210 40% 96%;
    --muted-foreground: 215 16% 47%;    /* Slate 500 / Secondary text (4.6:1 contrast) */
    
    /* Accents & Hover States */
    --accent: 210 40% 92%;              /* Slate 200 */
    --accent-foreground: 222 47% 11%;
    
    /* Semantic Feedback States */
    --destructive: 0 84% 60%;           /* Crimson Red 500 */
    --destructive-foreground: 210 40% 98%;
    --success: 142 71% 45%;             /* Emerald Green 600 */
    --success-foreground: 210 40% 98%;
    --warning: 38 92% 50%;              /* Amber 500 */
    --warning-foreground: 222 47% 11%;
    
    /* Borders, Dividers & Focus Rings */
    --border: 214 32% 91%;              /* Slate 200 (Clean hairline dividers) */
    --input: 214 32% 91%;
    --ring: 221 83% 53%;                /* Accessible 2px focus ring */
    
    /* Base Border Radius */
    --radius: 0.5rem;                   /* 8px standard corner smoothing */
    
    /* Native Color Scheme Support */
    color-scheme: light dark;
  }

  .dark {
    /* Dark Surface & Canvas */
    --background: 224 71% 4%;           /* Slate 950 / Deep midnight surface */
    --foreground: 213 31% 91%;          /* Slate 100 */
    
    /* Card & Popover Containers */
    --card: 222 47% 8%;                 /* Slate 900 */
    --card-foreground: 213 31% 91%;
    --popover: 222 47% 8%;
    --popover-foreground: 213 31% 91%;
    
    /* Primary Action & Brand */
    --primary: 217 91% 60%;             /* Bright Indigo / High dark contrast */
    --primary-foreground: 222 47% 11%;
    
    /* Secondary & Muted Elements */
    --secondary: 217 33% 14%;           /* Slate 800 */
    --secondary-foreground: 210 40% 98%;
    --muted: 217 33% 14%;
    --muted-foreground: 215 20% 65%;    /* Slate 400 */
    
    /* Accents & Hover States */
    --accent: 217 33% 18%;
    --accent-foreground: 210 40% 98%;
    
    /* Semantic Feedback States */
    --destructive: 0 72% 51%;
    --destructive-foreground: 210 40% 98%;
    --success: 142 69% 58%;
    --success-foreground: 224 71% 4%;
    --warning: 45 93% 47%;
    --warning-foreground: 224 71% 4%;
    
    /* Borders, Dividers & Focus Rings */
    --border: 217 33% 17%;              /* Slate 800 */
    --input: 217 33% 17%;
    --ring: 217 91% 60%;
  }
}
```

---

## 3. Dynamic Tenant-Branding Engine

LearnSphere enables individual organizations (tenants) to brand their learning portal without breaking platform design cohesion, accessibility, or layout grids.

```mermaid
flowchart LR
    TENANT_CFG["Tenant Settings Table\n(primaryColor, accentColor, logoUrl)"] --> INJECT["Next.js Root Tenant Layout\n(/t/[tenantSlug]/layout.tsx)"]
    INJECT --> CSS_VARS["Scoped CSS Variable Override\nstyle='--primary: ...; --ring: ...'"]
    CSS_VARS --> UI_COMPONENTS["Standard shadcn/ui Components\n(Buttons, Badges, Tabs, Focus Rings)"]
```

### Theming Principles:
1. **Variable-Only Injection:** Custom branding is applied by overriding specific CSS variables (`--primary`, `--primary-foreground`, `--accent`) on the tenant layout wrapper:
   ```tsx
   // apps/web/app/t/[tenantSlug]/layout.tsx
   export default async function TenantLayout({ children, params }) {
     const tenant = await getTenant(params.tenantSlug);
     return (
       <div 
         className="min-h-screen bg-background text-foreground"
         style={{
           '--primary': tenant.settings.primaryColorHsl,
           '--primary-foreground': tenant.settings.primaryForegroundHsl,
         } as React.CSSProperties}
       >
         {children}
       </div>
     );
   }
   ```
2. **Contrast Enforcement:** The platform validates tenant-submitted hex colors during admin settings updates, calculating relative luminance to ensure a minimum **4.5:1 contrast ratio** against `--primary-foreground`.
3. **Protected Layout Grid:** Tenants **cannot** modify font sizing, layout spacing, border radii scales, or core navigation positions, preserving universal usability.

---

## 4. Typography Scale & Hierarchy

The typography system relies on clean, modern neo-grotesque sans-serif typography (`Inter` or `Geist Sans`), optimized for high legibility across code snippets, mathematical notation, and dense instructional text:

| Token / Class | Size | Line Height | Tracking | Weight | Recommended Usage |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `text-xs` | 12px (0.75rem) | 16px (1.0rem) | `+0.01em` | Regular (400) / Medium (500) | Metadata, badges, timestamps, helper text |
| `text-sm` | 14px (0.875rem)| 20px (1.25rem)| `normal` | Regular (400) / Medium (500) | Body copy, table cells, form labels, inputs |
| `text-base` | 16px (1.0rem) | 24px (1.5rem) | `normal` | Regular (400) / SemiBold (600) | Primary lesson prose, button labels |
| `text-lg` | 18px (1.125rem)| 28px (1.75rem)| `-0.01em` | SemiBold (600) | Card headers, module titles, dialog titles |
| `text-xl` | 20px (1.25rem) | 28px (1.75rem)| `-0.015em`| SemiBold (600) | Section headers, quiz question prompts |
| `text-2xl` | 24px (1.5rem) | 32px (2.0rem) | `-0.02em` | Bold (700) | Course overview titles, modal headings |
| `text-3xl` | 30px (1.875rem)| 36px (2.25rem)| `-0.025em`| Bold (700) | Dashboard primary headlines |
| `text-4xl` | 36px (2.25rem) | 40px (2.5rem) | `-0.03em` | ExtraBold (800) | Landing headers, auth hero titles |

---

## 5. Spacing, Elevation, & Radii Scale

### 5.1 Spacing Grid
The design system operates on an absolute **4px / 8px baseline grid**:
- `p-1` (4px), `p-2` (8px), `p-3` (12px), `p-4` (16px), `p-6` (24px), `p-8` (32px), `p-12` (48px).
- Component inner padding: `px-4 py-2` (Buttons), `p-6` (Card bodies), `p-4` (Table cells).

### 5.2 Border Radii Scale
- `rounded-sm`: 4px — Badges, small tags, tooltips.
- `rounded-md`: 6px — Form inputs, select dropdowns, buttons.
- `rounded-lg`: 8px (Default `var(--radius)`) — Cards, table containers, popovers.
- `rounded-xl`: 12px — Modal dialogs, slide-over panels, course hero banners.
- `rounded-full`: 9999px — User avatars, status indicator dots, pill pills.

### 5.3 Elevation & Shadows (Subtle & Diffused)
Heavy dropshadows are prohibited in favor of crisp 1px borders and soft ambient diffusion:
- **Default Card:** `border border-border shadow-sm`
- **Dropdown / Popover:** `border border-border shadow-md`
- **Modal Dialog:** `border border-border shadow-xl backdrop-blur-sm`

---

## 6. Iconography Conventions

- **Icon Family:** `lucide-react` (clean, geometric line icons).
- **Stroke Width:** Standardized to `1.75px` across all sizes for visual uniformity.
- **Size Scale:**
  - `h-3.5 w-3.5` (14px): Inline badges, status chips.
  - `h-4 w-4` (16px): Buttons, table actions, navigation icons.
  - `h-5 w-5` (20px): Section headers, card leading icons.
  - `h-8 w-8` (32px): Empty state indicators, feature spotlights.
- **Accessibility Invariant:** Purely decorative icons must include `aria-hidden="true"`. Actionable icons (e.g., icon-only buttons) must include an accessible `aria-label` or `sr-only` text wrapper.

---

## 7. Motion & Animation Standards

1. **Restraint Over Spectacle:** Excessive bouncing, spinning, and 3D effects are banned. Animation exists strictly to provide spatial awareness and functional feedback.
2. **Standard Durations:**
   - Micro-interactions (hover, focus ring, button press): `100ms - 150ms ease-out`.
   - Structural transitions (accordion expand, drawer open, modal fade): `200ms - 250ms cubic-bezier(0.16, 1, 0.3, 1)`.
3. **Accessibility Invariant (`prefers-reduced-motion`):**
   ```css
   @media (prefers-reduced-motion: reduce) {
     *, ::before, ::after {
       animation-duration: 0.01ms !important;
       animation-iteration-count: 1 !important;
       transition-duration: 0.01ms !important;
       scroll-behavior: auto !important;
     }
   }
   ```
