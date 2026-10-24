# Feature Specification: FEAT-STU-01 Student Learning Experience

> **Feature ID:** `FEAT-STU-01`  
> **Related Blueprint IDs:** `U01`  
> **Module:** `enrollment` / `catalog`  
> **Priority:** `BUILD NOW`  

---

## 1. Feature Name & Purpose
- **Feature Name:** Distraction-Free Lesson Player & Reading Environment
- **Purpose:** Deliver a modern, accessible, and responsive learning interface for studying lesson text, diagrams, and video embeds with seamless sequential navigation.

---

## 2. Priority & Phase
- **Priority:** `BUILD NOW (Priority 0 / Milestone M3)`
- **Implementation Status:** `PLANNED`

---

## 3. Actors & Required Permissions
- **Enrolled Student:** Access lessons for active enrollments (`enrollment:view_own`).
- **Instructor / Admin:** Preview lessons in own courses.

---

## 4. Functional Requirements
1. **FR-STU-01.1:** Renders lesson body with clean typography, responsive images, code blocks, and embedded videos.
2. **FR-STU-01.2:** Collapsible curriculum sidebar displays course outline with completion checkmarks.
3. **FR-STU-01.3:** Sticky footer navigation provides "Previous Lesson" and "Mark as Complete & Next" buttons.
4. **FR-STU-01.4:** Students cannot access lessons of courses they are not enrolled in.
5. **FR-STU-01.5:** Distraction-free toggle collapses sidebar for full-width focus reading.

---

## 5. Detailed User Workflow
1. Student clicks on active course from "My Learning" (`SCR-STU-04`).
2. System loads Lesson Player (`SCR-STU-05`) on the last viewed or first incomplete lesson.
3. Student reads content and follows interactive examples.
4. Clicks "Mark as Complete & Next".
5. Backend idempotently marks lesson complete and returns next lesson ID.
6. Lesson player smoothly advances to the next lesson; sidebar checkmark turns green.

---

## 6. UI Interactions & Component Behavior
- **Screen:** `SCR-STU-05` (Distraction-Free Lesson Player).
- **Curriculum Sidebar:** Checkmark icons (`CheckCircle2`) indicate completed lessons.
- **Mobile Mode:** Sidebar collapses into a bottom-sheet drawer triggered by a header button.
- **Reading Typography:** Max reading width enforced (`max-w-3xl`) for optimal reading ergonomics (60–75 characters per line).

---

## 7. Backend Business Rules
1. Unenrolled students are denied with `403 Forbidden` (`ENROLLMENT_REQUIRED`).
2. Draft lessons are hidden from students even if enrolled.

---

## 8. Database Relationships
- Reads: `lessons`, `course_modules`, `enrollments`, `lesson_progress`.

---

## 9. Proposed APIs
- `GET /api/v1/tenants/:slug/courses/:courseId/learn/:lessonId` — Get lesson player payload.

---

## 10. Input Validation (Zod)
- Parameters: `courseId` (UUID), `lessonId` (UUID).

---

## 11. Loading, Empty, Error, & Success States
- **Loading:** Paragraph and heading skeleton loaders.
- **Error:** 403 Forbidden with prompt to enroll if enrollment is missing.
- **Success:** Rendered sanitized markdown prose.

---

## 12. Edge Cases
- **Last Lesson Completion:** "Mark as Complete & Next" transforms into "Finish Course" or links to the Course Final Quiz.

---

## 13. Tenant Isolation Requirements
- The player strictly enforces that the lesson belongs to the requested course, and both belong to the active tenant.

---

## 14. Test Scenarios
1. Enrolled student loads lesson player → receives lesson content and progress tree.
2. Unenrolled student requests lesson → receives 403 Forbidden.
3. Student from Tenant B requests Tenant A's lesson → receives 404 Not Found.

---

## 15. Acceptance Criteria
- [ ] Sanitized markdown content renders cleanly.
- [ ] Navigation sidebar reflects completion states.
- [ ] Previous/Next navigation functions seamlessly.
- [ ] Mobile responsive layout verified.

---

## 16. Dependencies
- Prerequisites: `FEAT-CAT-02` (Lesson Hierarchy), `FEAT-ENR-01` (Course Enrollment).

---

## 17. Deferred Enhancements
- Video playback speed memory and resume timestamp tracking — Phase `LATER (P2)`.
- Offline reading mode / PWA caching — Phase `FUTURE (P3)`.
