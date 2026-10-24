# LearnSphere LMS — Git & Version Control Conventions

> **Audience:** Senior Engineers, AI Coding Agents, and Contributors  
> **Guiding Principle:** Every commit tells a clear, atomic story. History is clean, linear, and searchable. Multi-tenancy invariants and architectural boundaries are respected in every changeset.

---

## 1. Branching Strategy: Trunk-Based Development

LearnSphere follows a **Trunk-Based Development** model with short-lived feature branches:

```mermaid
gitGraph
   commit id: "Initial setup"
   branch feat/C01-course-builder
   checkout feat/C01-course-builder
   commit id: "feat(catalog): add course schema"
   commit id: "feat(catalog): add fastify routes"
   commit id: "test(catalog): add isolation tests"
   checkout main
   merge feat/C01-course-builder id: "Merge PR #14"
   branch fix/T02-tenant-cookie
   checkout fix/T02-tenant-cookie
   commit id: "fix(tenancy): preserve cookie on switch"
   checkout main
   merge fix/T02-tenant-cookie id: "Merge PR #15"
```

### 1.1 Branch Naming Conventions
Branch names must be lowercase, hyphenated, and prefixed with the category and ticket/feature ID:

| Format | Pattern | Example |
| :--- | :--- | :--- |
| **Features** | `feat/<feature-id>-<short-description>` | `feat/C01-course-builder` |
| **Bug Fixes** | `fix/<feature-id>-<short-description>` | `fix/T02-tenant-cookie` |
| **Refactoring** | `refactor/<module>-<short-description>` | `refactor/catalog-policy` |
| **Documentation** | `docs/<short-description>` | `docs/testing-guide` |
| **Chores / Tooling** | `chore/<short-description>` | `chore/update-drizzle` |

Feature branches must have a lifespan of no more than **2 days**. Large features must be broken into smaller, independently shippable vertical slices.

---

## 2. Commit Message Structure (Conventional Commits)

We enforce the [Conventional Commits v1.0.0](https://www.conventionalcommits.org/) specification:

```text
<type>(<scope>): <short imperative summary>

[optional detailed body explaining context and tenant isolation impact]

[optional footer: Closes #123, Breaking Changes]
```

### 2.1 Commit Types

| Type | When to Use | Example |
| :--- | :--- | :--- |
| `feat` | Adding a new user-facing feature or API endpoint | `feat(catalog): add lesson reordering endpoint` |
| `fix` | Resolving a bug or defect | `fix(auth): return 404 for cross-tenant member lookup` |
| `refactor` | Code restructuring with zero functional or API changes | `refactor(tenancy): extract membership query to service` |
| `test` | Adding or updating tests without changing production code | `test(enrollment): add 4-point isolation matrix` |
| `docs` | Modifying markdown documentation, diagrams, or ADRs | `docs(api): update course endpoint OpenAPI schema` |
| `chore` | Build scripts, dependencies, configuration tweaks | `chore(deps): bump fastify to 5.2.0` |
| `style` | Formatting, whitespace, or linting fixes | `style(web): align course card button padding` |

### 2.2 Approved Commit Scopes
The scope must correspond to a workspace package or domain module:

| Scope | Target Area |
| :--- | :--- |
| `contracts` | Shared Zod schemas in `packages/contracts` |
| `web` | Next.js frontend application (`apps/web`) |
| `api` | Fastify backend application root (`apps/api`) |
| `tenancy` | Tenant resolution, organization management, invitations |
| `catalog` | Courses, sections, lessons, content blocks |
| `enrollment` | Student enrollments, waitlists, cohort access |
| `assessment` | Quizzes, questions, attempts, grading, certificates |
| `auth` | Better Auth integration, sessions, credentials |
| `db` | Database migrations, seeds, Drizzle table definitions |
| `docs` | Project specifications, ADRs, roadmaps |

---

## 3. High-Quality Commit Examples

### Example 1: New Vertical Slice Endpoint
```text
feat(catalog): add course publishing endpoint with tenant policy

- Add PUT /api/v1/t/:tenantSlug/courses/:id/publish route
- Enforce canPublishCourse domain policy (Tenant Admin or assigned Instructor)
- Validate request params and response DTO using @learnsphere/contracts
- Add composite tenant foreign key check in Drizzle query
- Include 4-point isolation test suite verifying cross-tenant 404
```

### Example 2: Security Fix
```text
fix(assessment): prevent IDOR leak in quiz attempt submission

Ensure quiz attempt lookup verifies both attemptId and tenantId from
the authenticated session. Previously, an attacker in Tenant B could
trigger grading on Tenant A attempts by guessing the UUID.

Closes #42
```

### Example 3: Documentation Synchronization
```text
docs(roadmap): mark C01 Course Management as DONE

- Update docs/feature-roadmap.md status to DONE
- Document 6 new endpoints in OpenAPI Scalar registry
- Add integration test execution logs to verification report
```

---

## 4. Pull Request & Code Review Process

1. **Self-Review Checklist First:** Before requesting human or peer review, the author/agent must run the full test suite and verify `docs/code-review-checklist.md`.
2. **Atomic Commits:** Squash or rebase messy exploratory commits into clean, descriptive commits before merge.
3. **Linear History:** Rebase onto `main` rather than creating merge bubbles. Fast-forward or squash merges are preferred.
4. **Required Command Output:** PR descriptions must include the terminal output of `pnpm test` and `pnpm lint`.

---

## 5. Prohibited Git Actions

- ❌ **NEVER Force Push to `main`:** Destructive rewrites of the trunk branch are forbidden.
- ❌ **NEVER Commit Broken Builds:** Every commit in git history should compile (`pnpm typecheck`) and pass tests (`pnpm test`).
- ❌ **NEVER Commit Secrets or `.env` Files:** Real API keys, private passwords, and `.env.local` files must never be staged. Use `.env.example`.
- ❌ **NEVER Bypass Multi-Tenancy:** Never commit code that bypasses `tenant_id` filtering under the pretext of a "temporary shortcut."
- ❌ **NEVER Commit Unscoped Generics:** Avoid vague messages like `fix: stuff`, `wip`, or `updates`. Always specify the scope.
