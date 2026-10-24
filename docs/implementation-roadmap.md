# LearnSphere LMS — Implementation Roadmap

> **Program Lead:** Technical Program Manager & Software Architect  
> **Source of Truth:** `LMS_AGENT_MASTER_BLUEPRINT.md`, `AGENTS.md`, and `docs/`  
> **Core Mandate:** Multi-tenancy is a Day-1 architectural invariant. Milestones are delivered in short, testable, vertical slices with zero unverified assumptions.

---

## 1. Roadmap Architecture & Tiered Scope

The implementation plan is structured into four sequential priority tiers, breaking down complex requirements into 12 tightly bounded milestones:

```mermaid
flowchart TD
    subgraph T0["BUILD NOW (Priority 0) — Local Multi-Tenant Prototype"]
        M01["M01: Repository Foundation"] --> M02["M02: Database & Auth Foundations"]
        M02 --> M03["M03: Organization (Tenant) Lifecycle"]
        M03 --> M04["M04: Multi-Tenant Membership Management"]
        M04 --> M05["M05: Tenant Context & Switching"]
        M05 --> M06["M06: Authorization & Isolation Testing"]
        M06 --> M07["M07: Interactive Dashboard & App Shell"]
    end

    subgraph T1["BUILD NEXT (Priority 1) — Core Educational Slices"]
        M07 --> M08["M08: Course & Curriculum Management"]
        M08 --> M09["M09: Enrollment & Access Control"]
        M09 --> M10["M10: Student Learning & Progress"]
        M10 --> M11["M11: Assessments & Grading Engine"]
    end

    subgraph T2["LATER (Priority 2) — Extended LMS Capabilities"]
        M11 --> M12["M12: Extended Capabilities\n(Assignments, Certificates, Analytics, Comms)"]
    end

    subgraph T3["FUTURE (Priority 3) — Enterprise, Cloud & AI"]
        M12 --> M13["Future Milestones\n(Cloud Infra, Kubernetes, CI/CD, Stripe, SSO, AI)"]
    end
```

---

## 2. Milestone Summary Index

| Milestone ID | Title | Tier | Core Deliverables | Target Velocity |
| :--- | :--- | :--- | :--- | :--- |
| **M01** | [Repository Foundation](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/milestones.md#m01-repository-foundation) | **BUILD NOW** | Monorepo structure, Turborepo, shared packages (`contracts`, `config`), scripts | 1 Day |
| **M02** | [Database & Auth Foundations](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/milestones.md#m02-database--authentication-foundations) | **BUILD NOW** | PostgreSQL 16 schema, Drizzle ORM, Better Auth integration, session cookies | 2 Days |
| **M03** | [Organization (Tenant) Lifecycle](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/milestones.md#m03-organization-creation--tenant-management) | **BUILD NOW** | Platform Admin tenant onboarding, slug reservation, status management | 2 Days |
| **M04** | [Multi-Tenant Membership Management](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/milestones.md#m04-multi-tenant-membership-management) | **BUILD NOW** | Memberships, role assignment (Admin, Instructor, Learner), invitations | 2 Days |
| **M05** | [Tenant Context & Switching](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/milestones.md#m05-tenant-context-resolution--switching) | **BUILD NOW** | Server-side slug resolution hook, Fastify preHandler, multi-org switcher | 2 Days |
| **M06** | [Authorization & Isolation Testing](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/milestones.md#m06-authorization--isolation-testing-suite) | **BUILD NOW** | 4-point isolation test harness, IDOR defense verification, zero leakage | 1 Day |
| **M07** | [Interactive Dashboard & App Shell](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/milestones.md#m07-interactive-dashboard-foundation--app-shell) | **BUILD NOW** | Next.js 15 App Router shell, role-aware navigation, 5 UI states, tenant switcher | 2 Days |
| **M08** | [Course & Curriculum Management](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/milestones.md#m08-course--lesson-management) | **BUILD NEXT** | Course builder, modules, lessons, publishing workflow, composite FKs | 3 Days |
| **M09** | [Enrollment & Access Control](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/milestones.md#m09-enrollment--access-control) | **BUILD NEXT** | Self-enrollment, admin assignment, capacity limits, enrollment status | 2 Days |
| **M10** | [Student Learning & Progress](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/milestones.md#m10-student-learning-experience--progress-tracking) | **BUILD NEXT** | Distraction-free lesson player, markdown renderer, deterministic progress % | 2 Days |
| **M11** | [Assessments & Grading Engine](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/milestones.md#m11-assessments--grading-engine) | **BUILD NEXT** | MCQ quiz authoring, attempt lifecycle, server-side grading, answer key defense | 3 Days |
| **M12** | [Extended LMS Capabilities](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/milestones.md#m12-extended-lms-capabilities) | **LATER** | Assignments, PDF certificates, in-app notification feeds, basic analytics | 4 Days |

---

## 3. Milestone Execution Protocol

Every milestone must strictly proceed through the defined engineering lifecycle:

1. **Pre-Implementation Verification:**
   - Review milestone definition in [`docs/milestones.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/milestones.md).
   - Activate project skill `.agents/skills/feature-planning`.
   - Ensure all prerequisite milestones are fully marked `DONE` in [`docs/progress-tracker.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/progress-tracker.md).

2. **Vertical Slice Execution Sequence:**
   - Define contracts in `packages/contracts` (Zod schemas).
   - Update database tables with composite foreign keys in `apps/api/src/db`.
   - Run migration and verify safety (`pnpm db:generate`, `pnpm db:migrate`).
   - Write pure authorization policies in `apps/api/src/modules/<domain>/policies`.
   - Implement Fastify route handlers with Zod type providers and tenant hooks.
   - Execute integration tests with the mandatory **4-point isolation matrix**.
   - Build Next.js 15 UI with all 5 mandatory states (Loading, Empty, Error, Populated, Submitting).

3. **Sign-Off & Tracking:**
   - Run `pnpm typecheck`, `pnpm lint`, and `pnpm test`.
   - Paste real terminal execution output in PR description.
   - Update [`docs/progress-tracker.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/progress-tracker.md) and [`docs/feature-roadmap.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/feature-roadmap.md).

---

## 4. Scope Governance & Forbidden Tasks

The following areas are strictly **out of scope** for the current local MVP development:
- ❌ **No Cloud Infrastructure:** No AWS, GCP, Azure Terraform, or Pulumi scripts.
- ❌ **No Container Orchestration:** No Kubernetes manifests, Helm charts, or Docker Compose for production.
- ❌ **No CI/CD Pipelines:** No GitHub Actions, GitLab CI, or deployment runners until local MVP is verified.
- ❌ **No External Event Brokers:** No RabbitMQ, Kafka, or microservice service-meshes.
- ❌ **No High-Concurrency Load Testing:** No k6 or Locust load testing scripts during initial feature slices.
