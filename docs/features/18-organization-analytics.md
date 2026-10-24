# Feature Specification: FEAT-REP-01 Organization Analytics & CSV Reporting

> **Feature ID:** `FEAT-REP-01`  
> **Related Blueprint IDs:** `R01`  
> **Module:** `analytics`  
> **Priority:** `BUILD NEXT`  

---

## 1. Feature Name & Purpose
- **Feature Name:** Tenant Learning Intelligence & CSV Data Export
- **Purpose:** Provide organization administrators and cohort managers with aggregated learning metrics, course completion trends, assessment score distributions, and exportable CSV reports.

---

## 2. Priority & Phase
- **Priority:** `BUILD NEXT (Priority 1 / Milestone M5)`
- **Implementation Status:** `PLANNED`

---

## 3. Actors & Required Permissions
- **Tenant Admin / Owner:** Access organization-wide reports and exports (`reports:view_tenant`, `reports:export_csv`).
- **Mentor / Cohort Manager:** Access cohort-scoped learning analytics (`reports:view_cohort`).

---

## 4. Functional Requirements
1. **FR-REP-01.1:** Visualizes overall enrollment count, completion rate percentage, and average quiz scores.
2. **FR-REP-01.2:** Displays enrollment and completion trends over time (monthly/weekly).
3. **FR-REP-01.3:** Provides course-by-course breakdown table showing active students, dropouts, and average scores.
4. **FR-REP-01.4:** Generates secure, downloadable CSV export of student completion records.
5. **FR-REP-01.5:** Data calculations strictly isolated by `tenant_id`.

---

## 5. Detailed User Workflow
1. Tenant Admin visits `/t/northstar/reports`.
2. Inspects completion rate charts and course outcome tables.
3. Selects "Astrophysics 101" from dropdown filter.
4. Clicks "Export CSV".
5. Backend streams tenant-scoped CSV file containing student names, enrollment dates, completion dates, and final quiz scores.

---

## 6. UI Interactions & Component Behavior
- **Screen:** `SCR-ORG-06` (Reports & Analytics).
- **Charts:** Lightweight declarative SVG charts (`Recharts`) for completion trends and score distribution histograms.
- **Export Action:** Direct download trigger with progress toast.

---

## 7. Backend Business Rules
1. All queries are strictly read-only and scoped to `tenant_id`.
2. Large exports use streaming responses to prevent memory spikes in Node.js.

---

## 8. Database Relationships
- Read-only joins across `courses`, `enrollments`, `lesson_progress`, `quiz_attempts`.

---

## 9. Proposed APIs
- `GET /api/v1/tenants/:slug/analytics/overview` — High-level metrics.
- `GET /api/v1/tenants/:slug/analytics/courses/:courseId` — Course-level metrics.
- `GET /api/v1/tenants/:slug/analytics/export/csv` — Stream CSV download.

---

## 10. Input Validation (Zod)
```typescript
export const AnalyticsFilterSchema = z.object({
  courseId: z.string().uuid().optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
});
```

---

## 11. Loading, Empty, Error, & Success States
- Standard 5 states with chart skeleton placeholders.

---

## 12. Edge Cases
- **0 Data Points:** Charts display empty placeholder with message "Insufficient data to render trends."

---

## 13. Tenant Isolation Requirements
- Cross-tenant queries are impossible; every aggregate calculation strictly includes `WHERE tenant_id = req.tenant.id`.

---

## 14. Test Scenarios
1. Admin exports CSV; verify file contains only Tenant A students.
2. Tenant B students are excluded from Tenant A aggregate totals.
3. Student cannot access analytics routes (returns 403 Forbidden).

---

## 15. Acceptance Criteria
- [ ] Aggregate statistics match database reality.
- [ ] CSV export streams valid CSV headers and data.
- [ ] Absolute tenant isolation preserved in exports.

---

## 16. Dependencies
- Prerequisites: `FEAT-ENR-01` (Enrollment), `FEAT-PRG-01` (Progress Tracking).

---

## 17. Deferred Enhancements
- Automated weekly scheduled email summaries — Phase `LATER (P2)`.
