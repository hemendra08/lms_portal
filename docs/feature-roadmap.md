# LearnSphere LMS — Feature Roadmap & Delivery Matrix

> **Source of Truth:** Master Blueprint v2.0  
> **Status Convention:** `PLANNED` | `IN_PROGRESS` | `DONE` | `LATER`  
> **Rule:** Never mark a feature `DONE` without automated tests, migrations, and tenant isolation verification.

---

## 1. Scope Classifications

- **BUILD NOW (Priority 0):** Core local multi-tenant prototype. Demonstrates platform tenant provisioning, isolated course catalogs, lesson progress, and MCQ quizzes.
- **BUILD NEXT (Priority 1):** Post-MVP educational enhancements. Rich-text authoring, drag-and-drop curriculum, assignments, rubric grading, certificates, and reports.
- **LATER (Priority 2):** Commercial SaaS, custom domains, enterprise SSO, Stripe monetization, cloud media streaming, live classes, and background queues.
- **FUTURE (Priority 3):** Cloud infrastructure, Kubernetes/ECS, CI/CD pipelines, high-load benchmarking, compliance automation, and generative AI tutors.

---

## 2. Feature Delivery Matrix

### 2.1 BUILD NOW (Priority 0 — Local Interactive Prototype)

| ID | Area | Capability Description | Milestone | Status |
| :--- | :--- | :--- | :--- | :--- |
| **T01** | Tenancy | Platform Admin creates, lists, updates, and suspends tenants | M1 | `DONE` |
| **T02** | Tenancy | Server-side tenant context resolution (`/t/:tenantSlug`); cross-tenant 404 denial | M1 | `DONE` |
| **T03** | Tenancy | Tenant slug, name, status, and default branding records | M1 | `DONE` |
| **T04** | Identity | Multi-tenant memberships (one global user, independent roles per tenant) | M1 | `DONE` |
| **I01** | Identity | Local authentication via Better Auth (sign-in, sessions, secure cookie management) | M1 | `DONE` |
| **I02** | Identity | Tenant-scoped RBAC (Platform Admin, Tenant Admin, Instructor, Learner) | M1 | `DONE` |
| **I03** | Identity | Tenant Admin adds/invites instructors and students | M1 | `DONE` |
| **C01** | Catalog | Course lifecycle (Draft, edit, publish, archive) with tenant ownership | M2 | `DONE` |
| **C02** | Catalog | Course hierarchy (Course → Course Modules → Lessons) with composite FKs | M2 | `DONE` |
| **C03** | Catalog | Lesson content (Structured Markdown, video embeds, PDF documents, local file attachments) | M2 | `DONE` |
| **E01** | Enrollment | Course enrollment (Learner self-enrollment and Admin direct assignment, capacity & prerequisites) | M3 | `DONE` |
| **E02** | Enrollment | Lesson progress tracking & deterministic course completion % calculation | M3 | `DONE` |
| **Q01a** | Assessment | Quiz Builder & Question Authoring (Single/Multiple choice, points, passing criteria, publish validation) | M4 | `DONE` |
| **Q01b** | Assessment | Quiz Runner & Evaluation Engine (Student attempts, time enforcement, server-side grading, answer security) | M4 | `DONE` |
| **D01** | UX/Dashboard| Role-specific dashboards (Platform, Tenant Admin, Instructor, Learner) | M1–M4 | `DONE` |
| **U01** | UX/Shell | Interactive responsive shell with tenant switcher, loading/empty/error states | M1 | `DONE` |
| **A01** | Audit | Baseline immutable audit event logging for sensitive tenant mutations | M1–M4 | `DONE` |
| **X01** | Testing | Automated cross-tenant isolation and security test suite | M0–M4 | `DONE` |

---

### 2.2 BUILD NEXT (Priority 1 — Post-MVP Enhancements)

| ID | Area | Capability Description | Milestone | Status |
| :--- | :--- | :--- | :--- | :--- |
| **T05** | Tenancy | Tenant custom branding (Logos, primary/accent colors, theme overrides) | M5 | `PLANNED` |
| **C04** | Catalog | Advanced authoring (Tiptap rich text, dnd-kit curriculum reordering, prerequisites) | M5 | `PLANNED` |
| **Q02** | Assessment | Advanced quizzes (Question pools, randomized question order, time limits) | M5 | `PLANNED` |
| **Q03** | Assessment | Assignments & rubric grading (Student submissions, grading workflows, feedback) | M5 | `PLANNED` |
| **R01** | Reporting | Tenant learning analytics and CSV data export | M5 | `PLANNED` |
| **B01** | Credentials | Digital PDF certificates with tenant-scoped verification codes | M5 | `PLANNED` |
| **N01** | Comms | In-app notification feeds (Enrollment alerts, deadline reminders) | M5 | `PLANNED` |
| **F01** | Community | Course discussion forums, announcements, and instructor moderation | M5 | `PLANNED` |
| **M01** | Governance | Cohort/Team manager role for scoped corporate team reporting | M5 | `PLANNED` |
| **V02** | Media | Local filesystem storage adapter for course assets and downloadable lesson resources | M2 | `DONE` |
| **T07** | Tenancy | Organization Discovery & Public Directory (search, public bio, policy inspection) | M21 | `DONE` |
| **T08** | Identity | Self-service membership requests, applicant cancellation, and admin approval queue | M21 | `DONE` |

---

### 2.3 LATER (Priority 2 — Commercial SaaS & Enterprise Extensions)

| ID | Area | Capability Description | Status |
| :--- | :--- | :--- | :--- |
| **T06** | Tenancy | Tenant custom domains (`learn.client.com`) and dedicated database routing | `LATER` |
| **I04** | Identity | Enterprise SSO (SAML 2.0 / OIDC, SCIM auto-provisioning, MFA) | `LATER` |
| **P01** | Commerce | Course monetization (Stripe integration, coupons, subscriptions, invoices) | `LATER` |
| **V01** | Media | Cloud object storage (S3/R2 presigned URLs, HLS video transcoding, CDN) | `LATER` |
| **L01** | Classroom | Live meeting integration (Zoom / LiveKit sessions, attendance sync) | `LATER` |
| **S01** | Standards | Educational interoperability standards (SCORM 1.2/2004, LTI 1.3 Advantage, xAPI) | `LATER` |
| **G01** | Engagement | Gamification engine (Badges, points, tenant-scoped leaderboards) | `LATER` |
| **J01** | Background | Redis + BullMQ asynchronous job queues and scheduled tasks | `LATER` |

---

### 2.4 FUTURE (Priority 3 — Infrastructure, Scale, & AI)

| ID | Area | Capability Description | Status |
| :--- | :--- | :--- | :--- |
| **O01** | Operations | Cloud infrastructure, Docker/Kubernetes, CI/CD pipelines, secrets management | `FUTURE` |
| **O02** | Scalability | Distributed caching, database read replicas, connection pooling, high-load SLOs | `FUTURE` |
| **O03** | Compliance | Enterprise compliance audits, SOC2/GDPR data retention, tenant export/deletion | `FUTURE` |
| **A02** | AI Assistant | Grounded AI tutor (RAG over authorized course lessons), draft quiz generation | `FUTURE` |

---

## 3. Milestone Execution Sequence

```mermaid
gantt
    title LearnSphere Local Prototype Delivery Sequence
    dateFormat  YYYY-MM-DD
    section Foundation
    M0 - Monorepo & DB Schema :active, m0, 2026-10-24, 2d
    section Core Prototype (NOW)
    M1 - Tenancy & Identity Vertical Slice :m1, after m0, 3d
    M2 - Course Authoring Engine :m2, after m1, 3d
    M3 - Enrollment & Progress Tracking :m3, after m2, 3d
    M4 - Assessment Engine & Prototype Demo :m4, after m3, 3d
    section Post-MVP (NEXT)
    M5 - Assignments, Certificates & Reports :m5, after m4, 7d
```

### Milestone Details:
- **Milestone M0 — Architecture & Foundation Setup:** Monorepo skeleton, PostgreSQL connection, Drizzle schema with composite foreign keys, seed script with 2 sample tenants (`northstar-academy`, `horizon-corp`), Better Auth setup.
- **Milestone M1 — Tenancy & Identity Slice:** Platform admin routes, Fastify tenant context resolution hook, user login, tenant switcher UI, cross-tenant isolation tests.
- **Milestone M2 — Course Authoring:** Course, module, and lesson entities; draft/publish lifecycle; instructor ownership checks; course editor UI.
- **Milestone M3 — Enrollment & Learning:** Learner enrollment, lesson reader, idempotent mark-complete progress engine, progress bar calculation.
- **Milestone M4 — Quizzes & E2E Demo:** MCQ quiz authoring, attempt session state machine, server-side grading, answer key security, end-to-end prototype demo.
- **Milestone M5 — Educational Expansion:** Assignments, certificates, reports, Tiptap editor, dnd-kit curriculum ordering.
