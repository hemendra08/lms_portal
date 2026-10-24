# LearnSphere Architecture Decision Records (ADRs)

> **Purpose:** Document all significant architectural decisions, trade-offs, and design invariants.  
> **Rule:** Never make a major architectural change without an accepted ADR.

---

## 1. What is an ADR?

An Architecture Decision Record (ADR) captures an important architectural choice made in LearnSphere, along with its context, considered alternatives, and positive/negative consequences.

### When to Write an ADR:
- Introducing or replacing a core technology or dependency.
- Altering multi-tenant isolation patterns or database boundary rules.
- Changing authentication, session, or cookie management strategies.
- Modifying cross-package boundaries or internal module contracts.

---

## 2. ADR Lifecycle & Statuses

- **`Proposed`:** Submitted for review and discussion; not yet ratified.
- **`Accepted`:** Approved by technical lead/architect and active as a project standard.
- **`Superseded`:** Replaced by a newer ADR (must link to the replacing ADR).

---

## 3. ADR Index

| Number | Title | Status | Date | Primary Subject |
| :--- | :--- | :--- | :--- | :--- |
| [ADR-0001](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/decisions/ADR-0001-technology-stack.md) | Modern Multi-Tenant Full-Stack Technology Selection | `Accepted` | 2026-10-23 | Core stack: Fastify, Next.js, Drizzle, Better Auth, Tailwind |
| *ADR-0002* | *Multi-Tenant Data Isolation & Composite Foreign Keys* | *Planned (M0)* | — | Shared DB, composite keys `(tenant_id, id)` |
| *ADR-0003* | *Better Auth & Organization Schema Mapping* | *Planned (M0)* | — | Direct alignment between Better Auth and domain tenants |
| *ADR-0004* | *Same-Origin Local Development Reverse Proxy* | *Planned (M0)* | — | Next.js API rewrites for cookie/CORS simplification |
| *ADR-0005* | *Course Progress Engine & Quiz State Transitions* | *Planned (M3)* | — | Idempotent progress tracking & transactional evaluation |

---

## 4. Standard ADR Template

Every new ADR must follow this Markdown structure:

```markdown
# ADR-XXXX — Short Decision Title

Status: Proposed | Accepted | Superseded
Date: YYYY-MM-DD

## 1. Context
What technical problem or architectural trade-off are we addressing? What constraints apply?

## 2. Decision
What solution are we choosing, and how will it be implemented?

## 3. Alternatives Considered
- **Option A:** Pros, cons, and reasons for rejection.
- **Option B:** Pros, cons, and reasons for rejection.

## 4. Consequences & Risk Mitigation
- **Positive Consequences:** Direct benefits and architectural guarantees.
- **Negative Consequences & Trade-offs:** Potential complexities.
- **Mitigations:** How negative side-effects are controlled.
```
