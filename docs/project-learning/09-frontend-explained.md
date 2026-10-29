# 09 — Frontend Architecture Masterclass: Next.js 15 & React 19

> **Audience:** Senior Frontend Engineers, UI Architects, and Full-Stack Developers  
> **Source of Truth:** Verified directly from `apps/web/src/app/`, `apps/web/src/components/`, and `apps/web/src/lib/`.

---

## 1. Next.js 15 App Router & Tenant Hierarchy

LearnSphere leverages Next.js 15 App Router to build a deeply nested, tenant-aware routing structure. The URL path itself defines the tenant context:

```
apps/web/src/app/
├── (auth)/
│   ├── login/page.tsx                     ──> /login
│   └── register/page.tsx                  ──> /register
├── invite/[token]/page.tsx                ──> /invite/:token
├── organizations/
│   ├── page.tsx                           ──> /organizations
│   └── new/page.tsx                       ──> /organizations/new
├── profile/page.tsx                       ──> /profile
└── t/[tenantSlug]/                        ──> /t/:tenantSlug/ (Tenant Space)
    ├── layout.tsx                         ──> Persistent App Shell (Header, Sidebar, Switcher)
    ├── not-found.tsx                      ──> Custom 404 handler for missing organizations
    ├── dashboard/page.tsx                 ──> /t/:tenantSlug/dashboard
    ├── courses/
    │   ├── page.tsx                       ──> /t/:tenantSlug/courses (Catalog)
    │   ├── new/page.tsx                   ──> /t/:tenantSlug/courses/new (Create Course)
    │   └── [courseId]/
    │       ├── page.tsx                   ──> /t/:tenantSlug/courses/:courseId (Details)
    │       ├── builder/page.tsx           ──> /t/:tenantSlug/courses/:courseId/builder (Curriculum)
    │       ├── edit/page.tsx              ──> /t/:tenantSlug/courses/:courseId/edit (Settings)
    │       ├── learn/page.tsx             ──> /t/:tenantSlug/courses/:courseId/learn (Player)
    │       ├── roster/page.tsx            ──> /t/:tenantSlug/courses/:courseId/roster (Students)
    │       └── assignments/page.tsx       ──> /t/:tenantSlug/courses/:courseId/assignments
    ├── quizzes/
    │   ├── page.tsx                       ──> /t/:tenantSlug/quizzes (List)
    │   ├── new/page.tsx                   ──> /t/:tenantSlug/quizzes/new (Create Quiz)
    │   └── [quizId]/
    │       ├── page.tsx                   ──> /t/:tenantSlug/quizzes/:quizId (Overview)
    │       ├── edit/page.tsx              ──> /t/:tenantSlug/quizzes/:quizId/edit (Editor)
    │       ├── take/[attemptId]/page.tsx  ──> /t/:tenantSlug/quizzes/:quizId/take/:attemptId (Runner)
    │       └── attempts/[attemptId]/page.tsx ──> /t/:tenantSlug/quizzes/:quizId/attempts/:attemptId (Review)
    ├── members/page.tsx                   ──> /t/:tenantSlug/members (Directory & Invites)
    ├── my-learning/page.tsx               ──> /t/:tenantSlug/my-learning (Student Portal)
    └── settings/page.tsx                  ──> /t/:tenantSlug/settings (Tenant Settings)
```

---

## 2. Server vs. Client Components

Next.js 15 treats components as **Server Components by default**. Server Components render on the server, have direct access to server resources, and emit zero JavaScript to the browser client bundle.

When a component needs:
- Browser interactivity (`onClick`, `onChange`, `onSubmit`)
- React hooks (`useState`, `useEffect`, `useParams`, `useRouter`)
- TanStack Query hooks (`useQuery`, `useMutation`)
- Drag-and-drop mechanics (`dnd-kit`)

it must declare the `'use client'` directive at the top of the file.

### How LearnSphere Optimizes the Boundary:
- The root layout ([`apps/web/src/app/layout.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/layout.tsx)) is a Server Component, wrapping the app with `<Providers>` (TanStack Query Client Provider).
- Interactive dashboard views, forms, and editors are marked `'use client'` to deliver instant, fluid user interactions without page reloads.

---

## 3. The 5 Mandatory UI States Protocol

A core quality invariant across LearnSphere is that **no screen or component may leave the user in visual limbo**. Every data-driven component must explicitly implement **all 5 mandatory UI states**:

```mermaid
stateDiagram-v2
    [*] --> Loading: Query triggered
    Loading --> Empty: Data returned is []
    Loading --> Error: HTTP 4xx / 5xx error
    Loading --> Populated: Data returned has items
    Populated --> Submitting: User clicks Action / Submit
    Submitting --> Populated: Mutation succeeded
    Submitting --> Error: Mutation failed
```

Let's examine how [`apps/web/src/app/t/[tenantSlug]/dashboard/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/dashboard/page.tsx) implements this:

### 1. Loading State (Skeleton Screens):
Instead of an annoying full-page spinner that shifts layout, we display pulse skeletons matching the exact geometry of the cards:
```tsx
{isLoading && (
  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
    {[1, 2, 3].map((i) => (
      <Card key={i} className="border-border">
        <Skeleton className="h-28 w-full" />
        <CardHeader className="p-4 space-y-2">
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-4 w-full" />
        </CardHeader>
      </Card>
    ))}
  </div>
)}
```

### 2. Empty State (Call to Action):
When a student has not enrolled in any courses, we display a helpful dashed card with an icon and action button:
```tsx
{!isLoading && filteredEnrollments.length === 0 && (
  <Card className="border-dashed border-2 text-center py-12">
    <CardHeader>
      <GraduationCap className="h-12 w-12 text-primary mx-auto mb-2" />
      <CardTitle className="text-lg">No courses found</CardTitle>
      <CardDescription>
        You have not enrolled in any courses yet. Browse the catalog to start learning!
      </CardDescription>
    </CardHeader>
    <CardFooter className="justify-center">
      <Button asChild>
        <Link href={`/t/${tenantSlug}/courses`}>Explore Course Catalog</Link>
      </Button>
    </CardFooter>
  </Card>
)}
```

### 3. Error Banner:
If the API returns 500 or the network fails, we display a clear banner with the exact error message:
```tsx
{enrollmentsError && (
  <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-sm text-destructive flex items-center gap-3">
    <AlertCircle className="h-5 w-5 shrink-0" />
    <div>
      <p className="font-semibold">Unable to fetch enrolled courses</p>
      <p className="text-xs text-muted-foreground mt-0.5">
        {enrollmentsError instanceof Error ? enrollmentsError.message : 'An unexpected error occurred.'}
      </p>
    </div>
  </div>
)}
```

### 4. Populated State:
Displays interactive course cards, category badges, progress bars, and "Resume Learning" buttons.

### 5. Submitting Spinner / Disabled Action State:
When enrolling or submitting an attempt, the button disables and displays an animated spinner:
```tsx
<Button disabled={isSubmitting} type="submit">
  {isSubmitting ? (
    <>
      <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
      <span>Submitting...</span>
    </>
  ) : (
    <span>Submit Quiz</span>
  )}
</Button>
```

---

## 4. TanStack Query 5: Query Keys & Cache Management

In `apps/web/src/lib/`, we maintain modular query wrappers (`catalog-query.ts`, `enrollment-query.ts`, `progress-query.ts`, `quiz-query.ts`, `tenancy-query.ts`).

### Hierarchical Query Keys:
Every query key is scoped by tenant slug to prevent cross-tenant key collisions:
```typescript
// catalog-query.ts
export const catalogKeys = {
  all: ['courses'] as const,
  tenant: (tenantSlug: string) => [...catalogKeys.all, tenantSlug] as const,
  list: (tenantSlug: string, filters?: Record<string, unknown>) =>
    [...catalogKeys.tenant(tenantSlug), 'list', filters] as const,
  detail: (tenantSlug: string, courseId: string) =>
    [...catalogKeys.tenant(tenantSlug), 'detail', courseId] as const,
};
```

### Mutation & Selective Cache Invalidation:
When a user updates a course, we don't reload the page. TanStack Query invalidates the specific query key:
```typescript
export function useUpdateCourse(tenantSlug: string, courseId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: UpdateCourseInput) =>
      apiFetch(`/api/v1/t/${tenantSlug}/courses/${courseId}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      // Refresh course details and course list in background
      queryClient.invalidateQueries({ queryKey: catalogKeys.detail(tenantSlug, courseId) });
      queryClient.invalidateQueries({ queryKey: catalogKeys.list(tenantSlug) });
    },
  });
}
```

---

## 5. Form Validation: React Hook Form + Zod Resolvers

In forms like Course Creation ([`apps/web/src/app/t/[tenantSlug]/courses/new/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/courses/new/page.tsx)):
1. The component imports `CreateCourseSchema` directly from `@learnsphere/shared`.
2. `useForm` binds the schema via `zodResolver`:
   ```typescript
   const form = useForm<CreateCourseInput>({
     resolver: zodResolver(CreateCourseSchema),
     defaultValues: {
       title: '',
       slug: '',
       category: 'ENGINEERING',
       status: 'DRAFT',
     },
   });
   ```
3. Form fields validate instantly on keystroke/blur without sending unnecessary network requests.
4. When submitted, the exact same schema validates on Fastify at the backend perimeter!

---

## 6. Responsive Layout & Mobile Navigation Drawer

LearnSphere is designed for responsive viewports:
- **Desktop ($\ge 1024\text{px}$):** Persistent left sidebar ([`apps/web/src/components/navigation/sidebar.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/components/navigation/sidebar.tsx)) showing role-tailored links (Catalog, My Learning, Quizzes, Members, Settings).
- **Mobile ($< 768\text{px}$):** Sidebar is hidden. The header ([`apps/web/src/components/navigation/header.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/components/navigation/header.tsx)) displays a hamburger menu button that opens the **Mobile Navigation Sheet** ([`apps/web/src/components/navigation/mobile-nav.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/components/navigation/mobile-nav.tsx)) built on accessible Radix Dialog primitives.

---

## 7. Summary & Next Step

You now understand:
- How Next.js 15 App Router structures tenant views under `/t/[tenantSlug]`.
- The division between Server Components and `'use client'` interactive views.
- The 5 mandatory UI states (Loading, Empty, Error, Populated, Submitting).
- How TanStack Query manages asynchronous cache invalidation and tenant purging.

To see how Fastify receives and processes these requests on the backend, proceed to [`10-backend-explained.md`](./10-backend-explained.md)!
