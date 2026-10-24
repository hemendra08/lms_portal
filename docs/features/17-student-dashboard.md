# Feature Specification: FEAT-DSH-02 Student Dashboard

> **Feature ID:** `FEAT-DSH-02`  
> **Related Blueprint IDs:** `D01`  
> **Module:** `enrollment` / `progress`  
> **Priority:** `BUILD NOW`  

---

## 1. Feature Name & Purpose
- **Feature Name:** Student Learning Portal & Progress Center
- **Purpose:** Serve as the personalized homepage for learners to track in-progress courses, resume studying with one click, review completed milestones, and explore new courses.

---

## 2. Priority & Phase
- **Priority:** `BUILD NOW (Priority 0 / Milestone M3)`
- **Implementation Status:** `PLANNED`

---

## 3. Actors & Required Permissions
- **Enrolled Student:** Access personal learning dashboard (`enrollment:view_own`).

---

## 4. Functional Requirements
1. **FR-DSH-02.1:** Displays a "Continue Learning" hero spotlight featuring the most recently active course and lesson.
2. **FR-DSH-02.2:** Lists all active enrollments with progress percentage bars (`0% - 100%`).
3. **FR-DSH-02.3:** "Resume" button links directly to the last unfinished lesson.
4. **FR-DSH-02.4:** Dedicated section for "Completed Courses" with completion timestamps.

---

## 5. Detailed User Workflow
1. Student logs into Northstar Academy and lands on `/t/northstar/dashboard`.
2. Hero card shows "Astrophysics 101 — 50% Complete".
3. Student clicks "Resume Lesson".
4. System navigates directly to Lesson 2 in the Lesson Player (`SCR-STU-05`).

---

## 6. UI Interactions & Component Behavior
- **Screen:** `SCR-STU-01` (Student Dashboard).
- **Progress Bar:** Smooth emerald animated progress bar.
- **Empty State:** If student has 0 enrollments, hero card transforms into an invitation to explore the organization catalog with a "Browse Courses" button.

---

## 7. Backend Business Rules
1. Only returns enrollments where `learner_membership_id = req.membership.id` and `tenant_id = req.tenant.id`.

---

## 8. Database Relationships
- Reads from `enrollments`, `courses`, `lesson_progress`.

---

## 9. Proposed APIs
- `GET /api/v1/tenants/:slug/me/enrollments` — List user's active enrollments with computed progress.

---

## 10. Input Validation (Zod)
- Empty body; tenant slug in path.

---

## 11. Loading, Empty, Error, & Success States
- **Loading:** Hero card skeleton + 2 course card skeletons.
- **Empty:** "You are not enrolled in any courses yet. Browse catalog to start learning."
- **Success:** Dynamic personal learning overview.

---

## 12. Edge Cases
- **Archived Course Enrolled:** If a course was archived after enrollment, student retains read-only access to already completed content.

---

## 13. Tenant Isolation Requirements
- Only displays courses enrolled in the current active organization. Courses enrolled in other organizations do not appear.

---

## 14. Test Scenarios
1. Enrolled student views correct active courses and calculated progress.
2. Unenrolled student sees catalog discovery empty state.
3. Switching organizations displays only the target organization's enrollments.

---

## 15. Acceptance Criteria
- [ ] Student dashboard displays only personal enrollments.
- [ ] Progress bars reflect accurate server-computed progress.
- [ ] "Resume" links to the correct unfinished lesson.

---

## 16. Dependencies
- Prerequisites: `FEAT-ENR-01` (Enrollment), `FEAT-PRG-01` (Progress Tracking).

---

## 17. Deferred Enhancements
- Daily learning streak counters & study goal trackers — Phase `LATER (P2)`.
