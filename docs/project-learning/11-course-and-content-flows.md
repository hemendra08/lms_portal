# 11 — Course Catalog, Curriculum Builder & Content Management

> **Audience:** Senior Full-Stack Engineers, Product Architects, and Code Reviewers  
> **Source of Truth:** Verified from `apps/api/src/modules/catalog/`, `apps/web/src/app/t/[tenantSlug]/courses/`, and `packages/db/src/schema/`.

---

## 1. Domain Overview & Entity Hierarchy

In LearnSphere, course curriculum is organized into a clean, 3-tier parent-child hierarchy:

```
[ Course ]  (e.g., "Full-Stack TypeScript Mastery")
   │
   ├── [ Module / Section 1 ]  (e.g., "Chapter 1: Fastify Foundations")
   │      ├── [ Lesson 1.1 ]   (Type: MARKDOWN — "Introduction to Fastify")
   │      ├── [ Lesson 1.2 ]   (Type: VIDEO_EMBED — "Building Plugins Walkthrough")
   │      └── [ Lesson 1.3 ]   (Type: PDF_DOCUMENT — "Architecture Reference Sheet")
   │
   └── [ Module / Section 2 ]  (e.g., "Chapter 2: PostgreSQL & Drizzle ORM")
          ├── [ Lesson 2.1 ]   (Type: MARKDOWN — "Composite Foreign Keys")
          └── [ Lesson 2.2 ]   (Type: VIDEO_EMBED — "Writing Migrations")
```

Every tier is locked to the tenant via composite primary keys and composite foreign keys:
$$\text{lessons}(tenant\_id, module\_id) \rightarrow \text{course\_modules}(tenant\_id, id)$$
$$\text{course\_modules}(tenant\_id, course\_id) \rightarrow \text{courses}(tenant\_id, id)$$

---

## 2. In-Depth Feature Breakdown (Framework A through P)

### A. What the Feature Does
Allows instructors and administrators to create new courses, organize sections/chapters, write Markdown lessons, embed YouTube/Vimeo/MP4 videos, attach downloadable PDF documents, manage local file storage, and publish courses through an automated **Publish Readiness Gate**.

### B. Why This Functionality is Needed
An LMS is useless without structured learning content. Instructors need an intuitive, distraction-free environment to structure material logically, while organizations need quality safeguards (Publish Readiness Gate) to prevent students from enrolling in half-finished, empty courses.

### C. Which Users Can Perform the Action
- **Create Courses:** `OWNER`, `ADMIN`, `INSTRUCTOR`.
- **Edit / Delete / Reorder Curriculum:** The `OWNER`, `ADMIN`, or the **explicitly assigned Instructor** (`instructorMembershipId === membership.id`). Unassigned instructors receive `403 Forbidden`.
- **Browse Published Courses:** Any active member (`STUDENT`, `INSTRUCTOR`, `ADMIN`, `OWNER`).

### D. Actual Frontend Files & Components
- [`apps/web/src/app/t/[tenantSlug]/courses/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/courses/page.tsx): Course catalog grid with search and category filters.
- [`apps/web/src/app/t/[tenantSlug]/courses/new/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/courses/new/page.tsx): Course creation form with category selectors and capacity limits.
- [`apps/web/src/app/t/[tenantSlug]/courses/[courseId]/builder/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/courses/[courseId]/builder/page.tsx): **Curriculum Builder** with `@dnd-kit` drag-and-drop section/lesson reordering.
- [`apps/web/src/app/t/[tenantSlug]/courses/[courseId]/edit/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/courses/[courseId]/edit/page.tsx): Course metadata and publishing toggle.
- [`apps/web/src/app/t/[tenantSlug]/courses/[courseId]/learn/page.tsx`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/web/src/app/t/[tenantSlug]/courses/[courseId]/learn/page.tsx): **Student Learning Player** with sidebar syllabus, tabbed live Markdown renderer, video player, and resource attachments.

### E. Actual Backend Routes & Services
- **Courses:** [`apps/api/src/modules/catalog/routes/courses.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/catalog/routes/courses.ts)
  - `POST /t/:tenantSlug/courses` — Create course
  - `GET /t/:tenantSlug/courses` — List courses (supports `?status=` and `?category=`)
  - `GET /t/:tenantSlug/courses/:courseId` — Course detail
  - `PUT /t/:tenantSlug/courses/:courseId` — Update course metadata
  - `POST /t/:tenantSlug/courses/:courseId/publish` — Publish course (Runs readiness gate)
  - `DELETE /t/:tenantSlug/courses/:courseId` — Delete course (Cascade deletion)
- **Curriculum:** [`apps/api/src/modules/catalog/routes/curriculum.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/catalog/routes/curriculum.ts)
  - `GET /t/:tenantSlug/courses/:courseId/curriculum` — Full syllabus tree
  - `POST /t/:tenantSlug/courses/:courseId/modules` — Create module
  - `PUT /t/:tenantSlug/courses/:courseId/modules/reorder` — Reorder modules
  - `POST /t/:tenantSlug/courses/:courseId/modules/:moduleId/lessons` — Create lesson
  - `PUT /t/:tenantSlug/courses/:courseId/lessons/reorder` — Reorder lessons
  - `PUT /t/:tenantSlug/courses/:courseId/lessons/:lessonId` — Update lesson body/video/PDF
- **Resources & Media:** [`apps/api/src/modules/catalog/routes/resources.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/catalog/routes/resources.ts)
  - `POST /t/:tenantSlug/courses/:courseId/lessons/:lessonId/resources/upload` — Multipart file upload
  - `GET /t/:tenantSlug/resources/:resourceId/download` — Stream file download

### F. Database Tables & Relationships
- `courses` (Primary key: `tenant_id, id`)
- `course_modules` (Primary key: `tenant_id, id`, Foreign key: `courses(tenant_id, id)`)
- `lessons` (Primary key: `tenant_id, id`, Foreign key: `course_modules(tenant_id, id)`, `courses(tenant_id, id)`)
- `lesson_resources` (Primary key: `tenant_id, id`, Foreign key: `lessons(tenant_id, id)`)

### G. Step-by-Step Execution Flow: The Publish Readiness Gate

```mermaid
sequenceDiagram
    autonumber
    actor Instructor as Lead Instructor
    participant Web as Next.js Course Builder
    participant API as Fastify (/courses/:id/publish)
    participant DB as PostgreSQL (courses, modules, lessons)

    Instructor->>Web: Clicks "Publish Course"
    Web->>API: POST /api/v1/t/apex/courses/course_1/publish
    API->>API: 1. verifyTenantContext: active membership & tenant
    API->>DB: 2. Query course row WHERE tenant_id = 'apex' AND id = 'course_1'
    API->>API: 3. canEditCourse policy check
    API->>DB: 4. Query modules and published lessons in course
    Note over API: Publish Readiness Gate Invariants:<br/>- Title must not be blank<br/>- Must have >= 1 section (module)<br/>- Must have >= 1 PUBLISHED lesson
    alt Readiness Gate Fails
        API-->>Web: 400 Bad Request { code: 'COURSE_NOT_READY_FOR_PUBLISH', message: 'Course must contain at least one published lesson.' }
        Web-->>Instructor: Displays warning alert
    else Readiness Gate Passes
        API->>DB: UPDATE courses SET status = 'PUBLISHED', updated_at = NOW()
        API->>DB: INSERT INTO audit_events (action: 'COURSE_PUBLISHED')
        API-->>Web: 200 OK { id, status: 'PUBLISHED' }
        Web-->>Instructor: Shows green "Published" badge & live catalog link
    end
```

### H. Business Logic & Decision Conditions
1. **Slug Uniqueness:** `idx_courses_tenant_slug` enforces that course slugs are unique **within that tenant**. Two different organizations can both have a course with slug `intro-to-python`.
2. **Publish Readiness Gate:** A course cannot be published if:
   - Title is missing or whitespace.
   - It contains zero modules (`course_modules.length === 0`).
   - It contains zero published lessons (`lessons.filter(l => l.status === 'PUBLISHED').length === 0`).

### I. Input Validation & Authorization
- Validated via `CreateCourseSchema` and `CreateLessonSchema` in `packages/shared`.
- `canEditCourse(membership, course)`: Returns `false` if caller is an unassigned instructor. Fastify responds with `403 Forbidden`.

### J. Concurrency & Transactions
- When reordering lessons via drag-and-drop, the backend executes an atomic `db.transaction()` updating `sort_order` across all affected lesson rows simultaneously.

### K. Errors & Edge Cases
- **Archived Course:** If a course is `ARCHIVED`, non-instructors cannot view it.
- **Cross-Tenant IDOR:** If an instructor in Tenant A attempts `PUT /t/tenant-b/courses/course_xyz`, `verifyTenantContext` denies access with `404 Not Found`.

### L. Security Considerations
- **Path Traversal Defense:** In [`resources.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/catalog/routes/resources.ts), when serving file downloads, the server strictly sanitizes file paths using `path.basename()` and verifies that the resolved file path resides strictly inside the configured upload directory (`uploads/resources/`). An attacker sending `../../etc/passwd` cannot escape the storage sandbox.

### M. Existing Automated Tests
- [`apps/api/test/integration/catalog/course-lifecycle.test.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/test/integration/catalog/course-lifecycle.test.ts) (10 tests)
- [`apps/api/test/integration/catalog/curriculum-builder.test.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/test/integration/catalog/curriculum-builder.test.ts) (10 tests)
- [`apps/api/test/integration/catalog/resources-and-content.test.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/test/integration/catalog/resources-and-content.test.ts) (7 tests)

### N. Common Bugs & Debugging
- *Bug:* An instructor publishes a course, but students cannot see lessons.
- *Diagnosis:* Check `lessons.status`. A course can be `PUBLISHED`, but individual lessons might still be in `DRAFT` status!

### O. Practical Interview Q&A
- **Q:** *"Why do we enforce composite foreign keys `(tenant_id, course_id)` on `course_modules` instead of just `course_id`?"*
- **A:** *"Because with a simple `course_id` foreign key, a compromised or buggy endpoint could assign a module from Organization A to a course in Organization B. A composite foreign key `(tenant_id, course_id) REFERENCES courses(tenant_id, id)` makes cross-tenant module hijacking physically impossible at the database engine level."*

### P. What is Implemented vs. Planned
- **Implemented (BUILD NOW):** Full course CRUD, curriculum editor, drag-and-drop reordering, Markdown/Video/PDF lesson rendering, publish readiness gate, local disk file uploads.
- **Planned (BUILD NEXT / LATER):** Rich-text WYSIWYG editor (Tiptap ProseMirror), Cloudflare R2 / AWS S3 cloud media storage, HLS video transcoding.

---

## 3. Summary & Next Step

Course catalogs and curriculum content form the backbone of educational material. To see how students enroll in these courses and track their learning progress, proceed to [`12-enrollment-and-progress.md`](./12-enrollment-and-progress.md)!
