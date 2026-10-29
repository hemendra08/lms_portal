# LearnSphere LMS — Master Project Learning & Architectural Knowledge Base

> **Audience:** Lead Full-Stack Architect, System Designers, Engineering Contributors, and Technical Interviewees  
> **Repository:** LearnSphere — Multi-Tenant Learning Management System (Modular Monolith)  
> **Ratified Stack:** TypeScript 5.7, Next.js 15 App Router, Fastify 5, PostgreSQL 16, Drizzle ORM 0.39, Better Auth 1.7, Tailwind CSS 3.4, shadcn/ui, TanStack Query 5, Vitest 3.0, Turborepo 2.4, pnpm 12  
> **Core Architectural Invariant:** **Strict Multi-Tenant Isolation from Day 1**

---

## 1. Welcome to Your Architectural Mastery Guide

Welcome to the comprehensive, evidence-based learning repository for **LearnSphere**. This documentation series has been built to help you understand your entire codebase from fundamental concepts to staff-level architectural patterns. 

Whether your goal is to:
1. **Explain and defend** your software design decisions in top-tier technical interviews (L4/L5/Staff Full-Stack & System Design rounds),
2. **Confidently modify and debug** tricky business logic without blindly relying on AI prompts,
3. **Audit security boundaries** to ensure absolute data isolation across enterprise tenants, or
4. **Onboard fellow engineers** to the repository with structured clarity,

this knowledge base provides deep, code-backed explanations, real-world analogies, Hinglish conceptual intuition, Mermaid sequence and entity diagrams, and zero hand-wavy assumptions.

---

## 2. Central Document Index & Learning Modules

The learning curriculum is divided into 22 dedicated, cross-referenced modules:

| # | Document | Primary Focus & Coverage | Target Persona / Skill Level |
| :-: | :--- | :--- | :--- |
| **00** | [`00-learning-roadmap.md`](./00-learning-roadmap.md) | Structured 4-week learning plan, checkpoints, reading paths, and mental models | Beginner $\rightarrow$ Advanced |
| **01** | [`01-project-overview.md`](./01-project-overview.md) | What LearnSphere is, business problem, multi-tenancy analogy, complete user journey | Beginner |
| **02** | [`02-technology-stack.md`](./02-technology-stack.md) | Deep breakdown of all 15+ installed technologies, why chosen, alternatives, tradeoffs | Beginner $\rightarrow$ Intermediate |
| **03** | [`03-repository-structure.md`](./03-repository-structure.md) | Exhaustive directory and file inventory (`apps/web`, `apps/api`, `packages/db`, `packages/shared`) | Intermediate |
| **04** | [`04-system-architecture.md`](./04-system-architecture.md) | Modular-monolith architecture, proxy rewrites, decoupled contracts, zero bloat | Advanced / Architect |
| **05** | [`05-authentication-and-sessions.md`](./05-authentication-and-sessions.md) | Better Auth, HTTP-only cookies, session tokens, Fastify `onRequest` hook | Intermediate $\rightarrow$ Advanced |
| **06** | [`06-multi-tenancy-deep-dive.md`](./06-multi-tenancy-deep-dive.md) | **HIGHEST PRIORITY:** Composite keys, tenant context resolution, IDOR defense, cache flushing | Advanced / Security |
| **07** | [`07-roles-and-permissions.md`](./07-roles-and-permissions.md) | RBAC matrix (`OWNER`, `ADMIN`, `INSTRUCTOR`, `STUDENT`), pure domain policy functions | Intermediate $\rightarrow$ Advanced |
| **08** | [`08-database-explained.md`](./08-database-explained.md) | PostgreSQL 16 schema, Drizzle ORM, migrations 0000-0010, composite foreign keys, pooling | Intermediate $\rightarrow$ Advanced |
| **09** | [`09-frontend-explained.md`](./09-frontend-explained.md) | Next.js 15 App Router, `/t/[tenantSlug]`, 5 UI states, TanStack Query, shadcn/ui | Intermediate |
| **10** | [`10-backend-explained.md`](./10-backend-explained.md) | Fastify 5 request lifecycle, plugins, preHandlers, Zod type provider, Scalar `/docs` | Intermediate $\rightarrow$ Advanced |
| **11** | [`11-course-and-content-flows.md`](./11-course-and-content-flows.md) | Course catalog, modules, lessons (Markdown/Video/PDF), publish readiness gate, local media | Intermediate |
| **12** | [`12-enrollment-and-progress.md`](./12-enrollment-and-progress.md) | Self/assigned enrollment, capacity limits, prerequisites, resume learning, completion math | Intermediate $\rightarrow$ Advanced |
| **13** | [`13-quizzes-and-grading.md`](./13-quizzes-and-grading.md) | Assessment engine, question bank, tamper-proof answer key stripping, server-side grading | Advanced |
| **14** | [`14-assignments-and-dashboards.md`](./14-assignments-and-dashboards.md) | Assignment submissions, grading queues, rubrics, PostgreSQL conditional aggregations | Advanced |
| **15** | [`15-complete-api-flow-traces.md`](./15-complete-api-flow-traces.md) | End-to-end request traces for 5 crucial workflows with sequence diagrams | Advanced / Architect |
| **16** | [`16-business-rules-and-algorithms.md`](./16-business-rules-and-algorithms.md) | Concrete algorithms: progress %, quiz evaluation, token hashing, capacity checks | Intermediate $\rightarrow$ Advanced |
| **17** | [`17-security-explained.md`](./17-security-explained.md) | Complete threat model: IDOR, enumeration defense, session hijacking, SHA-256 tokens | Advanced / Security |
| **18** | [`18-debugging-and-performance.md`](./18-debugging-and-performance.md) | Step-by-step diagnostic playbook: Fastify logs, React DevTools, PostgreSQL queries, Bruno | Intermediate |
| **19** | [`19-interview-questions-and-answers.md`](./19-interview-questions-and-answers.md) | 30+ project-specific interview questions (Beginner, Intermediate, Staff/System Design) | All Levels |
| **20** | [`20-practical-exercises.md`](./20-practical-exercises.md) | Hands-on coding exercises, bug reproduction drills, and architectural defense prompts | Active Practice |
| **21** | [`21-glossary.md`](./21-glossary.md) | A-to-Z terminology dictionary with plain English and Hinglish explanations | Reference |

---

## 3. Recommended Reading Orders

Depending on your immediate objective, follow one of these curated pathways:

### Path A: The "Explain My Whole Project in an Interview" Track (4 Hours)
1. [`01-project-overview.md`](./01-project-overview.md) — Elevator pitch and business domain.
2. [`02-technology-stack.md`](./02-technology-stack.md) — Why this stack was selected over competitors.
3. [`06-multi-tenancy-deep-dive.md`](./06-multi-tenancy-deep-dive.md) — The signature architectural differentiator.
4. [`15-complete-api-flow-traces.md`](./15-complete-api-flow-traces.md) — Tracing a request from button click to database row.
5. [`19-interview-questions-and-answers.md`](./19-interview-questions-and-answers.md) — Mock Q&A practice with bulletproof technical reasoning.

### Path B: The "I Want to Build & Debug Without Getting Lost" Track (Full Stack Dev)
1. [`03-repository-structure.md`](./03-repository-structure.md) — Mental map of files and packages.
2. [`08-database-explained.md`](./08-database-explained.md) — Understand tables, foreign keys, and Drizzle models.
3. [`10-backend-explained.md`](./10-backend-explained.md) — Fastify routes, preHandlers, and plugins.
4. [`09-frontend-explained.md`](./09-frontend-explained.md) — Next.js 15 App Router and TanStack Query cache.
5. [`18-debugging-and-performance.md`](./18-debugging-and-performance.md) — How to pinpoint and resolve errors quickly.

### Path C: The "Domain Logic & Business Rules Deep Dive" Track (Feature Engineer)
1. [`11-course-and-content-flows.md`](./11-course-and-content-flows.md) — Course builder & publishing rules.
2. [`12-enrollment-and-progress.md`](./12-enrollment-and-progress.md) — Prerequisites, capacity, and progress math.
3. [`13-quizzes-and-grading.md`](./13-quizzes-and-grading.md) — Quiz attempts and automated scoring.
4. [`14-assignments-and-dashboards.md`](./14-assignments-and-dashboards.md) — Assignments & SQL aggregate dashboards.
5. [`16-business-rules-and-algorithms.md`](./16-business-rules-and-algorithms.md) — Algorithms, time complexity, and edge cases.

---

## 4. Current Repository Status & Verification Summary

As verified by automated test suites executed on `2026-10-26`:
- **Automated Tests:** **135 passed across 4 packages** (`@learnsphere/api`: 116, `@learnsphere/web`: 13, `@learnsphere/db`: 2, `@learnsphere/shared`: 4).
- **TypeScript Strictness:** Exits with code 0 across all workspaces with `strict: true` and `exactOptionalPropertyTypes: true`.
- **Database Engine:** PostgreSQL 16 on port 5432 with 11 sequential Drizzle SQL migrations (`0000` to `0010`).
- **BUILD NOW (Priority 0) Scope:** **100% Delivered (Milestones 01 through 13)**.
- **BUILD NEXT (Priority 1) Scope:** **14% Delivered (Milestone 15 Assignments & Submissions delivered)**. Other P1 modules (Certificates `B01`, In-app notifications `N01`, CSV report export `R01`) remain planned and are deliberately NOT yet implemented.

> [!NOTE]
> All code snippets and database structures cited in these documents reflect the exact state of the LearnSphere codebase at the time of writing. No hypothetical pseudo-abstractions are presented as real code.
