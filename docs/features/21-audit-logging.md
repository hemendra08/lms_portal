# Feature Specification: FEAT-AUD-01 Audit Logging & Compliance Trails

> **Feature ID:** `FEAT-AUD-01`  
> **Related Blueprint IDs:** `A01`  
> **Module:** `audit`  
> **Priority:** `BUILD NOW`  

---

## 1. Feature Name & Purpose
- **Feature Name:** Immutable Audit Logging & Administrative Trails
- **Purpose:** Provide an append-only, tamper-proof audit trail of all sensitive tenant and platform operations (membership changes, role promotions, course publishing, grade overrides), recording the actor, action, timestamp, and metadata.

---

## 2. Priority & Phase
- **Priority:** `BUILD NOW (Priority 0 / Milestone M1)`
- **Implementation Status:** `PLANNED`

---

## 3. Actors & Required Permissions
- **Platform Super Admin:** View platform-wide audit events (`platform:audit:read`).
- **Tenant Admin / Owner:** View organization-scoped audit events (`tenant:audit:read`).

---

## 4. Functional Requirements
1. **FR-AUD-01.1:** System synchronously writes an audit record for all state-altering operations inside the primary transaction.
2. **FR-AUD-01.2:** Each audit entry captures `tenant_id` (nullable for platform events), `actor_user_id`, `action`, `entity_type`, `entity_id`, and contextual `metadata`.
3. **FR-AUD-01.3:** Audit entries are strictly append-only; update and delete operations are prohibited.
4. **FR-AUD-01.4:** Passwords, session tokens, and raw credentials are NEVER recorded in metadata.
5. **FR-AUD-01.5:** Organization admins can view audit logs scoped exclusively to their tenant.

---

## 5. Detailed User Workflow
1. Tenant Admin promotes student to Instructor.
2. Fastify backend executes transaction:
   - Updates `member.role = 'INSTRUCTOR'`.
   - Inserts audit record: `action: 'MEMBER_ROLE_UPDATED'`, `entityType: 'MEMBER'`, `metadata: { previousRole: 'STUDENT', newRole: 'INSTRUCTOR' }`.
3. Admin visits `/t/northstar/settings` -> Audit Tab.
4. System displays chronological audit table showing who changed the role and when.

---

## 6. UI Interactions & Component Behavior
- **Screen:** `SCR-ORG-07` (Tenant Settings - Audit Tab), `SCR-PLT-04` (Platform Tenant Detail).
- **Audit Table:** Displays Timestamp (relative & UTC), Actor Name, Action Chip, Entity Type, and JSON details dialog.

---

## 7. Backend Business Rules
1. Audit logs are written within the same database transaction as the entity mutation. If the transaction rolls back, no orphan audit record is created.
2. No audit record may have its `tenant_id` mutated.

---

## 8. Database Relationships
- Table: `audit_events`
  - PK: `id UUID`
  - FK: `tenant_id` references `organization(id)` ON DELETE SET NULL
  - FK: `actor_user_id` references `user(id)`

---

## 9. Proposed APIs
- `GET /api/v1/tenants/:slug/audit-logs` — List tenant audit events (Tenant Admin only).
- `GET /api/v1/platform/audit-logs` — List platform audit events (Platform Super Admin only).

---

## 10. Input Validation (Zod)
```typescript
export const AuditFilterSchema = z.object({
  action: z.string().optional(),
  entityType: z.string().optional(),
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(100).default(50),
});
```

---

## 11. Loading, Empty, Error, & Success States
- Standard 5 states.

---

## 12. Edge Cases
- **Actor Account Deleted:** `actor_user_id` remains as a permanent foreign key; user display name is preserved in metadata snapshot.

---

## 13. Tenant Isolation Requirements
- Tenant A admins can never view Tenant B's audit events. The route hook applies `WHERE tenant_id = req.tenant.id`.

---

## 14. Test Scenarios
1. Sensitive mutation (e.g. course publish) generates audit record.
2. Audit records cannot be updated or deleted via API.
3. Tenant Admin queries audit log; returns only Tenant A events.

---

## 15. Acceptance Criteria
- [ ] Audit logs captured synchronously.
- [ ] No secrets logged in metadata.
- [ ] Append-only storage verified.
- [ ] Tenant scoping verified.

---

## 16. Dependencies
- Prerequisites: Milestone M0 Database setup.

---

## 17. Deferred Enhancements
- External SIEM / Syslog streaming — Phase `FUTURE (P3)`.
