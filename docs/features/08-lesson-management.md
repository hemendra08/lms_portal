# Feature Specification: FEAT-CAT-02 Section & Lesson Hierarchy

> **Feature ID:** `FEAT-CAT-02`  
> **Related Blueprint IDs:** `C02`, `C03`  
> **Module:** `catalog`  
> **Priority:** `BUILD NOW`  

---

## 1. Feature Name & Purpose
- **Feature Name:** Course Curriculum Structure (Modules, Lessons & Content)
- **Purpose:** Provide hierarchical curriculum authoring (Course → Modules/Sections → Lessons) with structured text, markdown, and external links, strictly preserving tenant data integrity via composite foreign keys.

---

## 2. Priority & Phase
- **Priority:** `BUILD NOW (Priority 0 / Milestone M2)`
- **Implementation Status:** `PLANNED`

---

## 3. Actors & Required Permissions
- **Tenant Admin / Assigned Instructor:** Create, edit, reorder, and delete modules and lessons (`content:manage_owned`, `content:manage_all`).
- **Enrolled Student:** Read published lessons (`courses:read_published`).

---

## 4. Functional Requirements
1. **FR-CAT-02.1:** Courses contain ordered `course_modules` (sections).
2. **FR-CAT-02.2:** Modules contain ordered `lessons`.
3. **FR-CAT-02.3:** Lessons support formatted markdown text, video URLs (YouTube/Vimeo), and external resource links.
4. **FR-CAT-02.4:** Database enforces composite foreign keys `(tenant_id, course_id)` and `(tenant_id, module_id)`.
5. **FR-CAT-02.5:** Lessons support `DRAFT` and `PUBLISHED` states.

---

## 5. Detailed User Workflow
1. Instructor opens Curriculum Editor (`/t/northstar/courses/:id/curriculum`).
2. Clicks "Add Section" -> Enters "Module 1: Special Relativity".
3. System inserts row in `course_modules` with `sort_order = 1`.
4. Instructor clicks "Add Lesson" inside Module 1 -> Enters "Time Dilation".
5. Editor opens; instructor writes markdown content and pastes an explanatory diagram link.
6. Instructor clicks "Save Lesson".
7. System writes lesson record.

---

## 6. UI Interactions & Component Behavior
- **Screen:** `SCR-INS-03` (Curriculum Editor).
- **Structure:** Collapsible accordion for modules with nested lesson items.
- **Ordering Controls:** "Move Up" / "Move Down" buttons for local prototype (dnd-kit in Phase NEXT).
- **Markdown Preview:** Live split-pane or tabbed preview rendering sanitized HTML.

---

## 7. Backend Business Rules
1. A module cannot belong to a course in a different tenant.
2. A lesson cannot belong to a module in a different tenant.
3. Sorting orders default to sequential positive integers (`1, 2, 3...`).
4. Deleting a module cascades deletion to its child lessons.

---

## 8. Database Relationships
- Table: `course_modules`
  - PK: `(tenant_id, id)`
  - Composite FK: `(tenant_id, course_id)` references `courses(tenant_id, id)` ON DELETE CASCADE
- Table: `lessons`
  - PK: `(tenant_id, id)`
  - Composite FK: `(tenant_id, module_id)` references `course_modules(tenant_id, id)` ON DELETE CASCADE

---

## 9. Proposed APIs
- `POST /api/v1/tenants/:slug/courses/:courseId/modules` — Create module.
- `PATCH /api/v1/tenants/:slug/modules/:moduleId` — Update module title / sort order.
- `DELETE /api/v1/tenants/:slug/modules/:moduleId` — Delete module.
- `POST /api/v1/tenants/:slug/modules/:moduleId/lessons` — Create lesson.
- `GET /api/v1/tenants/:slug/lessons/:lessonId` — Get lesson content.
- `PATCH /api/v1/tenants/:slug/lessons/:lessonId` — Update lesson body / title.
- `DELETE /api/v1/tenants/:slug/lessons/:lessonId` — Delete lesson.

---

## 10. Input Validation (Zod)
```typescript
export const CreateModuleSchema = z.object({
  title: z.string().trim().min(2).max(255),
  sortOrder: z.number().int().min(0).default(0),
});

export const CreateLessonSchema = z.object({
  title: z.string().trim().min(2).max(255),
  contentType: z.enum(["MARKDOWN", "VIDEO_EMBED"]).default("MARKDOWN"),
  body: z.string().default(""),
  videoUrl: z.string().url().optional(),
  sortOrder: z.number().int().min(0).default(0),
});
```

---

## 11. Loading, Empty, Error, & Success States
- **Loading:** Accordion item skeletons.
- **Empty:** Empty state card with "Add your first section to begin building your curriculum."
- **Error:** Error toast if network fails during lesson save.
- **Success:** Instant accordion tree update with auto-save badge.

---

## 12. Edge Cases
- **Cross-Tenant Nested Injection:** If an attacker attempts to inject a `course_id` belonging to Tenant B while making a request under Tenant A, PostgreSQL composite foreign key constraint `fk_module_course` immediately throws an abort error (`23503`).

---

## 13. Tenant Isolation Requirements
- Lessons and Modules are completely isolated by `tenant_id`. Accessing a lesson UUID through another tenant's route yields `404 Not Found`.

---

## 14. Test Scenarios
1. Instructor creates module and lesson in Tenant A; verify database composite keys.
2. Cross-tenant module injection attack fails at database layer.
3. Student in Tenant A can read published lesson.
4. Student in Tenant B querying Tenant A's lesson receives 404 Not Found.

---

## 15. Acceptance Criteria
- [ ] Module and lesson hierarchy fully functional.
- [ ] Composite foreign keys physically enforced in PostgreSQL.
- [ ] Markdown text sanitized and rendered safely.
- [ ] Ordering preserved sequentially.
- [ ] Cross-tenant isolation verified by automated tests.

---

## 16. Dependencies
- Prerequisites: `FEAT-CAT-01` (Course Management).

---

## 17. Deferred Enhancements
- Tiptap WYSIWYG rich text editor — Phase `BUILD NEXT (P1)`.
- Drag-and-drop ordering with `dnd-kit` — Phase `BUILD NEXT (P1)`.
