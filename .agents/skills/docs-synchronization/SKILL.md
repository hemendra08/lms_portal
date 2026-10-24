---
name: docs-synchronization
description: Synchronizes project documentation, feature roadmap status, OpenAPI schemas, and Architecture Decision Records (ADRs) whenever features, entities, routes, or workflows are added or modified.
---

# Documentation Synchronization Skill

## 1. When to Use
Use this skill when:
- Completing a feature vertical slice to transition status from `PLANNED` to `IN_PROGRESS` or `DONE` in `docs/feature-roadmap.md`.
- Adding or modifying API routes to ensure Fastify route schemas and OpenAPI documentation stay 100% synchronized.
- Introducing a non-trivial architectural trade-off or deviation requiring a new ADR under `docs/decisions/`.
- Adding new database tables or columns, updating `docs/database-design.md` and `docs/database-erd.md`.
- Updating `README.md` or getting-started instructions when new environment variables or setup steps are introduced.

Do **NOT** use for raw application coding (use implementation skills) or code reviews (use `code-review-refactoring`).

---

## 2. Required Inputs & Documentation
Agents executing this skill must inspect:
- [Feature Roadmap](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/feature-roadmap.md)
- [Architecture Decisions Index](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/decisions/README.md)
- [API Conventions](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/api-conventions.md)
- [Database Design](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/database-design.md)
- Target feature spec under `docs/features/`
- The list of modified files or completed implementation tasks.

---

## 3. Step-by-Step Workflow

### Step 1: Identify Changed Entities, Routes, and States
1. Inspect the recent commits or file modifications.
2. Catalog:
   - What database entities or columns were added/modified?
   - What Fastify endpoints were added, changed, or deprecated?
   - What feature ID was delivered or progressed?
   - Were any architectural invariants modified or trade-offs negotiated?

### Step 2: Update Feature Roadmap (`docs/feature-roadmap.md`)
1. Locate the feature ID (e.g. `C01`, `E01`, `T02`) in `docs/feature-roadmap.md`.
2. Update the status column from `PLANNED` to `IN PROGRESS` or `DONE`.
3. Add reference links to the implemented PR, route files, and test files.
4. Verify overall milestone progress percentages are adjusted accurately.

### Step 3: Synchronize Feature Specification (`docs/features/<feature-file>.md`)
1. Open the specific feature specification.
2. Confirm the implemented API endpoints, request schemas, and responses match the actual contracts in `packages/contracts`.
3. If minor edge cases were discovered during implementation, document them in the feature spec.

### Step 4: Synchronize Database Documentation
If Drizzle schemas were updated:
1. Update `docs/database-design.md` with table definitions, composite foreign keys, and indexes.
2. Update the Mermaid ERD diagram in `docs/database-erd.md` to reflect new tables or relationship cardinality.

### Step 5: Fastify OpenAPI / Swagger Schema Verification
1. Verify each route handler in Fastify has complete Zod schema definitions attached to `schema`:
   - `summary` and `description`
   - `tags` (e.g. `["Catalog"]`, `["Tenancy"]`)
   - `params`, `querystring`, `body`
   - `response[200]`, `response[201]`, `response[400]`, `response[401]`, `response[403]`, `response[404]`
2. Verify route definitions auto-generate clean OpenAPI specs accessible via Scalar API reference (`/docs`).

### Step 6: Architecture Decision Records (ADR)
If an architectural decision was made (e.g., choice of library, deviation from blueprint, database indexing strategy):
1. Allocate the next sequential ADR number (e.g., `docs/decisions/ADR-0002-<kebab-case-title>.md`).
2. Follow standard ADR structure: Context, Decision, Rationale, Alternatives Considered, Consequences.
3. Update `docs/decisions/README.md` to list the new ADR.

---

## 4. Quality & Security Checkpoints
- [ ] **No Secret Disclosures:** Never document live production secrets, real API keys, or private internal URLs.
- [ ] **Accurate Status Invariants:** Never mark a feature `DONE` in `docs/feature-roadmap.md` unless the automated test suite confirms passing tests and full test matrix compliance.
- [ ] **Consistent Markdown & Diagrams:** Mermaid syntax in updated documentation must be syntactically valid and quote node labels with parentheses.
- [ ] **Cross-Link Integrity:** Ensure internal document links are valid relative paths or standard workspace links.

---

## 5. Expected Outputs
A Documentation Synchronization Summary:
```markdown
### Documentation Synchronization Summary: <Feature ID / Task Name>
- **Feature Roadmap:** Updated `C01 Course Management` to `DONE` in `docs/feature-roadmap.md`.
- **Database Docs:** Added `course_prerequisites` table to `docs/database-design.md` and updated `docs/database-erd.md`.
- **OpenAPI / Fastify Schemas:** Verified all 6 endpoints in `apps/api/src/modules/catalog/routes/courses.ts` have Zod schemas and Scalar tags.
- **ADR Generated:** None required (standard pattern followed).
- **Link Integrity:** All markdown references verified.
```

---

## 6. Completion Criteria
- All documentation accurately reflects the current state of the codebase.
- No discrepancy between database schemas, API route contracts, and written markdown.
- `docs/feature-roadmap.md` is strictly truthful and verified against test output.

---

## 7. Actions the Agent Must Avoid
- ❌ Do NOT falsely mark features `DONE` without executing and inspecting passing test results.
- ❌ Do NOT leave orphaned documentation when database tables or API routes are renamed or refactored.
- ❌ Do NOT write inconsistent OpenAPI types that contradict Zod schemas in `packages/contracts`.
- ❌ Do NOT bypass creating an ADR when adopting new patterns or altering system boundaries.
