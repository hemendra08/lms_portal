# LearnSphere — Multi-Tenant Learning Management System

> **Architecture:** Decoupled Modular Monolith  
> **Stack:** TypeScript, Next.js (App Router), Fastify, PostgreSQL, Drizzle ORM, Better Auth, Tailwind CSS, shadcn/ui, TanStack Query, Turborepo  
> **Development Phase:** Local Interactive Multi-Tenant Prototype (Phase NOW / Milestones M0–M4)  

---

## 1. Project Overview

**LearnSphere** is an advanced, multi-tenant SaaS Learning Management System (LMS) designed to power independent educational institutions, corporate academies, and training providers from a single unified application and shared database infrastructure.

### Core Capabilities
- **Platform Governance:** Platform Super Admins manage tenant organizations, operational status, and global platform metrics.
- **Tenant Administration:** Tenant Admins manage users, role memberships, and catalog publishing within their isolated organization.
- **Course & Content Authoring:** Instructors build structured learning paths (Courses → Modules → Lessons) with rich learning content.
- **Assessment Engine:** Multi-choice question (MCQ) quizzes with server-side evaluation, attempt limits, and answer key protection.
- **Learner Experience:** Course enrollment, progress tracking, and accessible, responsive learning interfaces.
- **Tenant Isolation Invariant:** Zero data leakage across tenants, enforced at the database engine level via composite foreign keys and server-side request verification.

---

## 2. Architecture & Technology Stack

LearnSphere is designed as a **TypeScript-first modular monolith** inside a native `pnpm` workspace orchestrated by Turborepo.

```mermaid
flowchart TD
    subgraph Client ["Frontend: Next.js 15 (Port 3000)"]
        UI["App Shell & Tenant Switcher\n/t/[tenantSlug]/..."]
        QUERY["TanStack Query Client"]
        PROXY["Next.js API Rewrites Proxy\n/api/* -> :4000/api/*"]
    end

    subgraph Server ["Backend: Fastify 5 (Port 4000)"]
        HOOK["Tenant Context & Auth Hooks"]
        AUTH["Better Auth Engine (Drizzle Adapter)"]
        MODULES["Modular Domain Services\nTenancy | Catalog | Enrollment | Assessment"]
    end

    subgraph Storage ["Database: PostgreSQL 16 (Port 5432)"]
        DB[(Shared DB with Composite Tenant Foreign Keys)]
    end

    UI --> QUERY
    QUERY --> PROXY
    PROXY --> HOOK
    HOOK --> AUTH
    HOOK --> MODULES
    AUTH --> DB
    MODULES --> DB
```

For full details, see the ratified [docs/tech-stack.md](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/tech-stack.md) and [docs/decisions/ADR-0001-technology-stack.md](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/decisions/ADR-0001-technology-stack.md).

---

## 3. Repository Structure

```text
learnsphere/
├── AGENTS.md                      # AI agent workflow rules & directives
├── LMS_AGENT_MASTER_BLUEPRINT.md  # Master product & architectural blueprint
├── README.md                      # Project landing page & documentation index
├── package.json                   # Root package scripts & Turborepo config
├── pnpm-workspace.yaml            # Monorepo workspace configuration
├── docs/                          # Architecture, roadmaps, and decision records
│   ├── architecture.md            # Detailed system & tenant isolation design
│   ├── blueprint-review.md        # Comprehensive blueprint review & gap analysis
│   ├── tech-stack.md              # Ratified stack, versions & integration design
│   ├── feature-roadmap.md         # Phased feature breakdown (NOW/NEXT/LATER/FUTURE)
│   ├── development-workflow.md    # Developer & agent implementation guide
│   ├── definition-of-done.md      # Quality & security criteria for completion
│   └── decisions/                 # Architecture Decision Records (ADRs)
│       ├── README.md              # ADR index and submission guidelines
│       └── ADR-0001-technology-stack.md
├── apps/
│   ├── web/                       # Next.js 15 App Router frontend (Port 3000)
│   │   ├── src/app/               # Route segments & pages
│   │   ├── src/components/        # UI components (shadcn/ui + Radix + Lucide)
│   │   └── src/lib/               # Client utilities (cn helper, query providers)
│   └── api/                       # Fastify 5 REST API backend (Port 4000)
│       ├── src/app.ts             # Fastify instance, plugins, health route
│       ├── src/index.ts           # Server bootstrap
│       └── test/                  # Automated integration tests
└── packages/
    ├── shared/                    # Shared Zod contracts, DTOs, and types
    └── db/                        # Drizzle ORM schema, client & migrations
```

---

## 4. Documentation Index

- **AI Agent Directives:** [`AGENTS.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/AGENTS.md)
- **Multi-Tenancy Architecture:** [`docs/multi-tenancy.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/multi-tenancy.md)
- **Tenant Lifecycle & Workflows:** [`docs/tenant-workflows.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/tenant-workflows.md)
- **Tenant Security & Isolation Test Plan:** [`docs/tenant-security-test-plan.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/tenant-security-test-plan.md)
- **Roles & Permissions (RBAC):** [`docs/roles-permissions.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/roles-permissions.md)
- **Authorization Rules & Enforcement:** [`docs/authorization-rules.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/authorization-rules.md)
- **System Architecture:** [`docs/architecture.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/architecture.md)
- **UI Design System & Visual Specification:** [`docs/design-system.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/design-system.md)
- **UI Component & Layout Guidelines:** [`docs/ui-component-guidelines.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/ui-component-guidelines.md)
- **Responsive Design & Mobile Adaptability:** [`docs/responsive-design.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/responsive-design.md)
- **Screen Inventory & View Specifications:** [`docs/screen-inventory.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/screen-inventory.md)
- **User Journeys & Scenarios:** [`docs/user-journeys.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/user-journeys.md)
- **Navigation Map & Route Architecture:** [`docs/navigation-map.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/navigation-map.md)
- **Backend Architecture & Request Lifecycle:** [`docs/backend-architecture.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/backend-architecture.md)
- **API Standards & Conventions:** [`docs/api-conventions.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/api-conventions.md)
- **Domain Module Boundaries:** [`docs/module-boundaries.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/module-boundaries.md)
- **Database Architecture & Design:** [`docs/database-design.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/database-design.md)
- **Database Entity-Relationship Diagrams (ERD):** [`docs/database-erd.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/database-erd.md)
- **Database Schema Conventions:** [`docs/schema-conventions.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/schema-conventions.md)
- **Technology Stack:** [`docs/tech-stack.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/tech-stack.md)
- **Feature Roadmap:** [`docs/feature-roadmap.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/feature-roadmap.md)
- **Feature Specifications Index:** [`docs/features/README.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/features/README.md)
- **Development Workflow:** [`docs/development-workflow.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/development-workflow.md)
- **Demo Data Architecture & Personas:** [`docs/demo-data.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/demo-data.md)
- **QA Verification & Test Scenarios:** [`docs/test-scenarios.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/test-scenarios.md)
- **Definition of Done:** [`docs/definition-of-done.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/definition-of-done.md)
- **Architecture Decisions:** [`docs/decisions/README.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/decisions/README.md)
- **Blueprint Review:** [`docs/blueprint-review.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/blueprint-review.md)

---

## 5. Getting Started (Local Development)

### 5.1 Prerequisites
- **Node.js:** `v22.x LTS` (or `v20.x LTS`)
- **Package Manager:** `pnpm` (`v9.x`)
- **Database:** Local PostgreSQL 16 running on port `5432`

### 5.2 Quick Setup
```bash
# 1. Install workspace dependencies
pnpm install

# 2. Configure environment variables
cp .env.example .env

# 3. Generate and run database migrations
pnpm db:generate
pnpm db:migrate

# 4. Seed development tenants, users, and courses
pnpm db:seed

# 5. Start development servers
pnpm dev
```

### 5.3 Local Ports
- **Frontend App:** `http://localhost:3000`
- **Backend API:** `http://localhost:4000` (proxied via `http://localhost:3000/api`)
- **Interactive API Documentation:** `http://localhost:4000/docs` (Scalar UI)

---

## 6. Development Milestones

- **Milestone M0 (Current):** Foundation, Architecture Agreements, Monorepo Skeleton, Database Schema & Seed Data.
- **Milestone M1:** Tenancy & Identity Vertical Slice (Platform Admin, Tenant Resolution, Tenant Switcher).
- **Milestone M2:** Course Authoring (Modules, Lessons, Draft/Publish Lifecycle).
- **Milestone M3:** Enrollment & Progress Engine (Lesson Tracking, Course Completion Calculations).
- **Milestone M4:** Assessment Engine & End-to-End Prototype Demo (Quizzes, Attempts, Scoring).
- **Milestone M5+:** Post-MVP Functional Enhancements (Assignments, Certificates, Reports).
