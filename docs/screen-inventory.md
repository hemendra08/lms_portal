# LearnSphere LMS — Comprehensive Screen & View Inventory

> **Document Version:** 1.0  
> **Status:** Ratified UX Architecture Specification  
> **Author:** Senior UX Architect & Product Analyst  
> **Target Audience:** Frontend Engineers, Product Managers, UI Designers  

---

## 1. Inventory Summary Matrix

| Screen ID | Screen Name | Route Pattern | Primary Role | Priority |
| :--- | :--- | :--- | :--- | :--- |
| **SCR-PLT-01** | Global Platform Dashboard | `/platform/dashboard` | Platform Super Admin | `BUILD NOW` |
| **SCR-PLT-02** | Organization Directory | `/platform/tenants` | Platform Super Admin | `BUILD NOW` |
| **SCR-PLT-03** | Organization Onboarding / Create | `/platform/tenants/new` | Platform Super Admin | `BUILD NOW` |
| **SCR-PLT-04** | Organization Detail & Lifecycle | `/platform/tenants/:id` | Platform Super Admin | `BUILD NOW` |
| **SCR-PLT-05** | Platform User Oversight | `/platform/users` | Platform Super Admin | `BUILD NEXT` |
| **SCR-PLT-06** | Platform Global Settings | `/platform/settings` | Platform Super Admin | `LATER` |
| **SCR-ORG-01** | Organization Dashboard | `/t/:slug/dashboard` | Org Owner / Admin | `BUILD NOW` |
| **SCR-ORG-02** | Members & Invitations Roster | `/t/:slug/members` | Org Owner / Admin | `BUILD NOW` |
| **SCR-ORG-03** | Member Role & Permissions Editor | `/t/:slug/members/:id/edit` | Org Owner / Admin | `BUILD NOW` |
| **SCR-ORG-04** | Tenant Course Governance | `/t/:slug/admin/courses` | Org Owner / Admin | `BUILD NOW` |
| **SCR-ORG-05** | Learner Management & Rosters | `/t/:slug/admin/learners` | Org Owner / Admin | `BUILD NOW` |
| **SCR-ORG-06** | Organization Reports & Analytics | `/t/:slug/reports` | Org Owner / Admin | `BUILD NEXT` |
| **SCR-ORG-07** | Organization Settings & Branding | `/t/:slug/settings` | Org Owner / Admin | `BUILD NOW` (Basic) / `NEXT` |
| **SCR-INS-01** | Instructor Dashboard | `/t/:slug/instructor/dashboard` | Instructor | `BUILD NOW` |
| **SCR-INS-02** | Course Builder (Overview & Metadata) | `/t/:slug/courses/:id/edit` | Instructor / Admin | `BUILD NOW` |
| **SCR-INS-03** | Section & Lesson Curriculum Editor | `/t/:slug/courses/:id/curriculum` | Instructor / Admin | `BUILD NOW` |
| **SCR-INS-04** | Quiz Builder & Answer Settings | `/t/:slug/quizzes/:id/edit` | Instructor / Admin | `BUILD NOW` |
| **SCR-INS-05** | Course Student Roster | `/t/:slug/courses/:id/students` | Instructor / Admin | `BUILD NOW` |
| **SCR-INS-06** | Quiz Assessment Results & Grading | `/t/:slug/quizzes/:id/results` | Instructor / Admin | `BUILD NOW` |
| **SCR-STU-01** | Student Dashboard | `/t/:slug/dashboard` | Student | `BUILD NOW` |
| **SCR-STU-02** | Organization Course Catalog | `/t/:slug/catalog` | Student | `BUILD NOW` |
| **SCR-STU-03** | Course Detail & Enrollment Landing | `/t/:slug/courses/:id` | Student | `BUILD NOW` |
| **SCR-STU-04** | My Learning Portal | `/t/:slug/my-learning` | Student | `BUILD NOW` |
| **SCR-STU-05** | Distraction-Free Lesson Player | `/t/:slug/courses/:id/learn/:lessonId`| Student | `BUILD NOW` |
| **SCR-STU-06** | Quiz Attempt & Evaluation Screen | `/t/:slug/quizzes/:id/attempt` | Student | `BUILD NOW` |
| **SCR-STU-07** | Progress Timeline & Scores | `/t/:slug/my-progress` | Student | `BUILD NOW` |
| **SCR-STU-08** | Profile & Account Preferences | `/me/profile` | All Roles | `BUILD NOW` |
| **SCR-COM-01** | Global Authentication (Login) | `/login` | All Roles | `BUILD NOW` |
| **SCR-COM-02** | Organization Selection & Switcher | `/select-organization` | All Roles | `BUILD NOW` |
| **SCR-COM-03** | Invitation Acceptance Flow | `/t/:slug/invite` | Invited Users | `BUILD NOW` |
| **SCR-COM-04** | Access Denied & Not Found | `/404`, `/403` | All Roles | `BUILD NOW` |
| **SCR-COM-05** | In-App Notifications Drawer | Slide-over Sheet | All Roles | `BUILD NEXT` |

---

## 2. Platform Administrator Screens

### SCR-PLT-01: Global Platform Dashboard
1. **Purpose:** High-level executive overview of all organizations across the platform.
2. **Authorized Roles:** `PLATFORM_SUPER_ADMIN`.
3. **Navigation Entry Point:** Top-level URL `/platform/dashboard`.
4. **Required UI Components:** KPI Metric Cards, Recent Organization Onboarding Table, Platform Health Status Badge.
5. **Displayed Data:** Total Organizations, Total Active Users, Total Published Courses, Global Ingestion Metrics.
6. **User Actions:** Click to inspect organization, shortcut to create new organization.
7. **Backend API Dependencies:** `GET /api/v1/platform/metrics`, `GET /api/v1/platform/tenants?limit=5`.
8. **Validation:** Read-only dashboard; platform role guard.
9. **Component States:**
   - Loading: 4-card skeleton grid.
   - Empty: Initial setup card prompting to create the first tenant.
   - Error: Alert card with retry button.
   - Success: Fully interactive metrics.
10. **Responsive Behavior:** 4 columns on desktop, 2x2 grid on tablet, single column stack on mobile.
11. **Related Screens:** `SCR-PLT-02`, `SCR-PLT-03`.
12. **Priority:** `BUILD NOW`.

### SCR-PLT-02: Organization Directory
1. **Purpose:** Searchable, filterable directory of all registered organizations.
2. **Authorized Roles:** `PLATFORM_SUPER_ADMIN`.
3. **Navigation Entry Point:** `/platform/tenants`.
4. **Required UI Components:** Data Table (`DataTable`), Status Filter Select, Search Bar, "Create Organization" Button.
5. **Displayed Data:** Organization Name, Slug, Status (`ACTIVE`, `SUSPENDED`, `ARCHIVED`), Owner Email, Member Count, Created Date.
6. **User Actions:** Search by name/slug, filter by status, click row to open detail view, quick-action status suspension.
7. **Backend API Dependencies:** `GET /api/v1/platform/tenants?page=1&limit=20&search=&status=`.
8. **Validation:** Search query sanitized to max 100 characters.
9. **Component States:**
   - Loading: Table row skeletons (5 rows).
   - Empty: Empty illustration with "No organizations found".
   - Error: Error banner with correlation tracking ID.
   - Success: Paginated data table.
10. **Responsive Behavior:** Full table on desktop (`>= 1024px`); table columns collapse on tablet; converts to card list on mobile.
11. **Related Screens:** `SCR-PLT-03`, `SCR-PLT-04`.
12. **Priority:** `BUILD NOW`.

### SCR-PLT-03: Organization Onboarding & Creation
1. **Purpose:** Provision a new organization and assign an initial owner account.
2. **Authorized Roles:** `PLATFORM_SUPER_ADMIN`.
3. **Navigation Entry Point:** `/platform/tenants/new` or Modal from Directory.
4. **Required UI Components:** Multi-step or grouped form: Organization Name, Slug (with auto-generation and availability check), Owner Full Name, Owner Email.
5. **Displayed Data:** Form inputs and live slug availability badge.
6. **User Actions:** Type name (auto-fills slug), test slug availability, click "Create Organization".
7. **Backend API Dependencies:** `POST /api/v1/platform/tenants`.
8. **Validation:** Name (3-255 chars), Slug (lowercase alphanumeric and hyphens, 3-64 chars, unique), Email (valid email format).
9. **Component States:**
   - Loading/Submitting: Submit button disabled with spinner.
   - Error: Inline field validation errors or 409 Conflict banner ("Slug already taken").
   - Success: Redirect to `SCR-PLT-04` with success toast notification.
10. **Responsive Behavior:** Centered single-column card (`max-w-xl mx-auto`).
11. **Related Screens:** `SCR-PLT-02`, `SCR-PLT-04`.
12. **Priority:** `BUILD NOW`.

### SCR-PLT-04: Organization Detail & Lifecycle Management
1. **Purpose:** Manage organization status, view administrative audit logs, and trigger administrative holds.
2. **Authorized Roles:** `PLATFORM_SUPER_ADMIN`.
3. **Navigation Entry Point:** `/platform/tenants/:id`.
4. **Required UI Components:** Status Header with action dropdown, Tabs (Overview, Members, Settings, Audit Log), Danger Zone panel.
5. **Displayed Data:** Tenant ID, Name, Slug, Status, Owner Details, Storage footprint, Audit History.
6. **User Actions:** Suspend tenant, reactivate tenant, archive tenant, update administrative notes.
7. **Backend API Dependencies:** `GET /api/v1/platform/tenants/:id`, `PATCH /api/v1/platform/tenants/:id/status`.
8. **Validation:** Confirmation dialog with required confirmation text typing for suspension/archival.
9. **Component States:**
   - Loading: Detail card skeleton.
   - Error: 404 if tenant ID does not exist.
   - Success: Interactive tabbed view.
10. **Responsive Behavior:** Tabs scroll horizontally on mobile.
11. **Related Screens:** `SCR-PLT-02`.
12. **Priority:** `BUILD NOW`.

---

## 3. Organization Administrator Screens

### SCR-ORG-01: Organization Dashboard
1. **Purpose:** Central operational hub for Tenant Admins and Owners.
2. **Authorized Roles:** `OWNER`, `ADMIN`.
3. **Navigation Entry Point:** `/t/:slug/dashboard`.
4. **Required UI Components:** Organization Header with branding, Metric Cards (Total Members, Active Courses, Total Enrollments, Completion Rate), Quick Action Bar.
5. **Displayed Data:** Tenant-scoped metrics, recent enrollments feed, pending invitation list.
6. **User Actions:** Click "Invite Member", click "Create Course", click metric cards to jump to respective lists.
7. **Backend API Dependencies:** `GET /api/v1/tenants/:slug/dashboard`.
8. **Validation:** Tenant context resolution via Fastify preHandler.
9. **Component States:**
   - Loading: 4-card metric skeleton + activity feed skeleton.
   - Error: Friendly tenant error container.
   - Success: Data rendered with tenant primary accent styling.
10. **Responsive Behavior:** Metric grid adapts `1 col (mobile) -> 2 col (tablet) -> 4 col (desktop)`.
11. **Related Screens:** `SCR-ORG-02`, `SCR-ORG-04`.
12. **Priority:** `BUILD NOW`.

### SCR-ORG-02: Members & Invitations Roster
1. **Purpose:** Manage active members, view roles, and issue new invitations.
2. **Authorized Roles:** `OWNER`, `ADMIN`.
3. **Navigation Entry Point:** `/t/:slug/members`.
4. **Required UI Components:** Tabs ("Active Members", "Pending Invitations"), Search Bar, "Invite Member" Dialog Trigger, Members Data Table.
5. **Displayed Data:** Name, Email, Role (`OWNER`, `ADMIN`, `INSTRUCTOR`, `STUDENT`), Status, Joined Date, Actions Menu.
6. **User Actions:** Send invitation, resend invitation, revoke invitation, change member role, deactivate member.
7. **Backend API Dependencies:** `GET /api/v1/tenants/:slug/members`, `POST /api/v1/tenants/:slug/invitations`.
8. **Validation:** Email validation; role whitelist (`ADMIN`, `INSTRUCTOR`, `STUDENT`, `MENTOR_MANAGER`).
9. **Component States:**
   - Loading: Table skeleton.
   - Empty: "No members found. Send an invitation to get started."
   - Error: Inline error toast.
   - Success: Paginated member table.
10. **Responsive Behavior:** Table transforms to card list on screens `< 768px`.
11. **Related Screens:** `SCR-ORG-03`.
12. **Priority:** `BUILD NOW`.

### SCR-ORG-03: Member Role & Permissions Editor
1. **Purpose:** Modify member role and operational permissions.
2. **Authorized Roles:** `OWNER`, `ADMIN` (cannot edit Owner).
3. **Navigation Entry Point:** Modal from `SCR-ORG-02` or `/t/:slug/members/:id/edit`.
4. **Required UI Components:** Role Radio Group, Status Toggle (`ACTIVE` / `SUSPENDED`), Warning Alert for privilege escalation.
5. **Displayed Data:** User Name, Email, Current Role, Join Date.
6. **User Actions:** Select new role, click "Save Changes".
7. **Backend API Dependencies:** `PATCH /api/v1/tenants/:slug/members/:id`.
8. **Validation:** Prevent self-demotion; prevent non-Owners from assigning the `OWNER` role.
9. **Component States:**
   - Submitting: Button disabled with spinner.
   - Error: 403 Forbidden alert if attempting unauthorized promotion.
   - Success: Closes dialog, invalidates TanStack member queries, shows success toast.
10. **Responsive Behavior:** Standard responsive modal (max-w-md).
11. **Related Screens:** `SCR-ORG-02`.
12. **Priority:** `BUILD NOW`.

### SCR-ORG-04: Tenant Course Governance
1. **Purpose:** Administrative oversight over all courses (Drafts, Published, Archived).
2. **Authorized Roles:** `OWNER`, `ADMIN`.
3. **Navigation Entry Point:** `/t/:slug/admin/courses`.
4. **Required UI Components:** Course Data Table, Filter by Status, Filter by Instructor, Direct Course Publish/Archive Actions.
5. **Displayed Data:** Course Title, Instructor Name, Modules Count, Enrollment Count, Status Badge, Last Updated.
6. **User Actions:** Review draft course, override publish status, assign new instructor, archive course.
7. **Backend API Dependencies:** `GET /api/v1/tenants/:slug/courses?all=true`.
8. **Validation:** Confirmation modal before archiving.
9. **Component States:**
   - Loading: Skeleton table.
   - Empty: "No courses created in this organization yet."
   - Success: Comprehensive administrative course table.
10. **Responsive Behavior:** Desktop table; mobile stacked card list.
11. **Related Screens:** `SCR-INS-02`.
12. **Priority:** `BUILD NOW`.

### SCR-ORG-07: Organization Settings & Branding
1. **Purpose:** Configure organization profile, logo, primary/accent branding colors, and self-enrollment policies.
2. **Authorized Roles:** `OWNER`, `ADMIN`.
3. **Navigation Entry Point:** `/t/:slug/settings`.
4. **Required UI Components:** Form with Name, Slug (read-only), Logo URL input, Color Pickers (Primary, Accent) with live contrast checker, Self-enrollment toggle.
5. **Displayed Data:** Current tenant settings and live preview container.
6. **User Actions:** Adjust colors, preview live contrast ratio, save settings.
7. **Backend API Dependencies:** `GET /api/v1/tenants/:slug/settings`, `PATCH /api/v1/tenants/:slug/settings`.
8. **Validation:** WCAG 4.5:1 contrast validation on submitted primary color against white text.
9. **Component States:**
   - Submitting: Pending button state.
   - Success: Immediate live re-theme of application shell without page reload.
10. **Responsive Behavior:** 2-column desktop (settings on left, live preview on right); single-column on mobile.
11. **Related Screens:** `SCR-ORG-01`.
12. **Priority:** `BUILD NOW` (Basic) / `BUILD NEXT` (Advanced Branding).

---

## 4. Instructor Screens

### SCR-INS-01: Instructor Dashboard
1. **Purpose:** Workspace for instructors to manage authored courses, track grading tasks, and review student progress.
2. **Authorized Roles:** `INSTRUCTOR`, `OWNER`, `ADMIN`.
3. **Navigation Entry Point:** `/t/:slug/instructor/dashboard`.
4. **Required UI Components:** "My Courses" Grid, "Pending Grading" Action List, Quick Create Course Button.
5. **Displayed Data:** Owned course cards, enrollment counts, quiz attempt submission volume.
6. **User Actions:** Click "New Course", click existing course to edit curriculum, click quiz attempt to review.
7. **Backend API Dependencies:** `GET /api/v1/tenants/:slug/instructor/overview`.
8. **Validation:** Instructor context enforcement.
9. **Component States:**
   - Loading: Course card skeletons (3 cards).
   - Empty: "You haven't created any courses yet. Click 'Create Course' to start."
   - Success: Active courses and pending grading queues.
10. **Responsive Behavior:** 3-column card grid on desktop, 1-column on mobile.
11. **Related Screens:** `SCR-INS-02`, `SCR-INS-03`.
12. **Priority:** `BUILD NOW`.

### SCR-INS-02: Course Builder (Overview & Metadata)
1. **Purpose:** Create or edit high-level course metadata and manage publishing state.
2. **Authorized Roles:** `INSTRUCTOR` (assigned only), `OWNER`, `ADMIN`.
3. **Navigation Entry Point:** `/t/:slug/courses/new` or `/t/:slug/courses/:id/edit`.
4. **Required UI Components:** Form: Course Title, Slug, Description, Thumbnail URL, Status Badge, "Publish Course" Header Button.
5. **Displayed Data:** Course details, completeness checklist (e.g. "Has at least 1 module and 1 lesson").
6. **User Actions:** Save draft, publish course, jump to curriculum editor tab.
7. **Backend API Dependencies:** `POST /api/v1/tenants/:slug/courses`, `PATCH /api/v1/tenants/:slug/courses/:id`, `POST /api/v1/tenants/:slug/courses/:id/publish`.
8. **Validation:** Title (3-255 chars), slug uniqueness, completeness verification before publish.
9. **Component States:**
   - Submitting: Auto-save or explicit save button spinner.
   - Error: Validation error banner (e.g. "Cannot publish course without published lessons").
10. **Responsive Behavior:** Single column container (`max-w-4xl mx-auto`).
11. **Related Screens:** `SCR-INS-03`.
12. **Priority:** `BUILD NOW`.

### SCR-INS-03: Section & Lesson Curriculum Editor
1. **Purpose:** Build and organize hierarchical learning path: Course → Modules → Lessons.
2. **Authorized Roles:** `INSTRUCTOR` (assigned only), `OWNER`, `ADMIN`.
3. **Navigation Entry Point:** `/t/:slug/courses/:id/curriculum`.
4. **Required UI Components:** Accordion list of Modules, "Add Module" Dialog, "Add Lesson" Dialog, Lesson Content Editor (Markdown/Text), Reorder Controls (Move Up/Down in P0; dnd-kit in P1).
5. **Displayed Data:** Module Titles, Lesson Titles, Content Type indicators, Sort Order.
6. **User Actions:** Add section, add lesson, edit lesson body, reorder items, preview lesson.
7. **Backend API Dependencies:** `POST/PATCH/DELETE /api/v1/tenants/:slug/courses/:id/modules`, `POST/PATCH/DELETE /api/v1/tenants/:slug/modules/:moduleId/lessons`.
8. **Validation:** Titles required; sort order numeric validation.
9. **Component States:**
   - Loading: Accordion skeleton.
   - Empty: "No modules created yet. Add your first section."
   - Success: Fully interactive tree editor.
10. **Responsive Behavior:** Full width on desktop with side-by-side lesson preview; full-width modal on mobile.
11. **Related Screens:** `SCR-INS-02`, `SCR-INS-04`.
12. **Priority:** `BUILD NOW`.

### SCR-INS-04: Quiz Builder & Answer Settings
1. **Purpose:** Author MCQ quizzes, configure questions, point values, and set correct answer options.
2. **Authorized Roles:** `INSTRUCTOR` (assigned only), `OWNER`, `ADMIN`.
3. **Navigation Entry Point:** `/t/:slug/quizzes/:id/edit`.
4. **Required UI Components:** Quiz Settings Form (Passing Score, Attempts Allowed), Question List, "Add Question" Card, Option Input Rows with Radio Checkboxes for `is_correct`.
5. **Displayed Data:** Question prompts, option texts, point tallies.
6. **User Actions:** Add question, add option, toggle correct answer, save quiz.
7. **Backend API Dependencies:** `POST/PATCH /api/v1/tenants/:slug/quizzes/:id`.
8. **Validation:** Exactly one correct option per single-choice question; passing score between 0 and 100.
9. **Component States:**
   - Loading: Question card skeletons.
   - Error: Alert if saving question with no correct answer selected.
   - Success: Saved notification with live total points tally.
10. **Responsive Behavior:** Questions stack vertically; touch targets on mobile checkboxes enforce 44px min height.
11. **Related Screens:** `SCR-INS-03`, `SCR-INS-06`.
12. **Priority:** `BUILD NOW`.

---

## 5. Student Screens

### SCR-STU-01: Student Dashboard
1. **Purpose:** Personalized student homepage displaying active courses, overall progress, and upcoming milestones.
2. **Authorized Roles:** `STUDENT`, `INSTRUCTOR`, `ADMIN`, `OWNER`.
3. **Navigation Entry Point:** `/t/:slug/dashboard` (rendered for Student role).
4. **Required UI Components:** "Continue Learning" Hero Card, In-Progress Course Grid with Progress Bars, Completed Courses Section.
5. **Displayed Data:** Active courses, progress percentages (`0% - 100%`), recent quiz scores.
6. **User Actions:** Click "Resume Course" (jumps directly to last incomplete lesson), browse catalog.
7. **Backend API Dependencies:** `GET /api/v1/tenants/:slug/me/enrollments`.
8. **Validation:** Tenant context resolution.
9. **Component States:**
   - Loading: Hero skeleton + 2 course card skeletons.
   - Empty: "You are not enrolled in any courses yet. Browse the catalog to start learning!" + CTA Button.
   - Success: Interactive progress cards.
10. **Responsive Behavior:** Hero card full width; course grid `1 col (mobile) -> 2 col (tablet) -> 3 col (desktop)`.
11. **Related Screens:** `SCR-STU-02`, `SCR-STU-04`, `SCR-STU-05`.
12. **Priority:** `BUILD NOW`.

### SCR-STU-02: Organization Course Catalog
1. **Purpose:** Discover and enroll in published courses available within the organization.
2. **Authorized Roles:** `STUDENT`, `INSTRUCTOR`, `ADMIN`, `OWNER`.
3. **Navigation Entry Point:** `/t/:slug/catalog`.
4. **Required UI Components:** Search input, Course Cards Grid, Enrollment Status Badges ("Enrolled", "Available").
5. **Displayed Data:** Course Title, Description, Thumbnail, Instructor Name, Module/Lesson counts.
6. **User Actions:** Search courses, click course card to view details or self-enroll.
7. **Backend API Dependencies:** `GET /api/v1/tenants/:slug/courses?status=PUBLISHED`.
8. **Validation:** Filters strictly to published courses belonging to current active tenant.
9. **Component States:**
   - Loading: 6-card skeleton grid.
   - Empty: "No courses currently available in this organization."
   - Success: Grid of course discovery cards.
10. **Responsive Behavior:** Responsive grid (`1 col -> 2 col -> 3 col`).
11. **Related Screens:** `SCR-STU-03`.
12. **Priority:** `BUILD NOW`.

### SCR-STU-03: Course Detail & Enrollment Landing
1. **Purpose:** Overview of syllabus, instructor credentials, and self-enrollment action.
2. **Authorized Roles:** `STUDENT`, `INSTRUCTOR`, `ADMIN`, `OWNER`.
3. **Navigation Entry Point:** `/t/:slug/courses/:id`.
4. **Required UI Components:** Course Hero Banner, Curriculum Accordion (Read-only outline), "Enroll Now" / "Go to Course" Action Button.
5. **Displayed Data:** Full description, syllabus modules/lessons list, enrollment status.
6. **User Actions:** Click "Enroll in Course", or click "Resume Learning" if already enrolled.
7. **Backend API Dependencies:** `GET /api/v1/tenants/:slug/courses/:id`, `POST /api/v1/tenants/:slug/courses/:id/enrollments`.
8. **Validation:** Checks if self-enrollment is allowed in tenant settings; returns error if already enrolled.
9. **Component States:**
   - Submitting: Enrollment button displays spinner.
   - Success: Transitions button state to "Enrolled" and redirects to `SCR-STU-05`.
10. **Responsive Behavior:** Sticky enrollment sidebar on desktop; sticky bottom enrollment bar on mobile.
11. **Related Screens:** `SCR-STU-02`, `SCR-STU-05`.
12. **Priority:** `BUILD NOW`.

### SCR-STU-05: Distraction-Free Lesson Player
1. **Purpose:** Primary learning interface for reading lesson content and tracking completion.
2. **Authorized Roles:** Enrolled `STUDENT`, assigned `INSTRUCTOR`, `ADMIN`.
3. **Navigation Entry Point:** `/t/:slug/courses/:id/learn/:lessonId`.
4. **Required UI Components:** Collapsible Sidebar (Curriculum Tree with checkmarks), Markdown/Video Content Pane, Topbar Progress Indicator, "Mark as Complete & Next" Sticky Action Bar.
5. **Displayed Data:** Lesson Title, Lesson Body, Progress percentage, Next/Previous lesson titles.
6. **User Actions:** Read content, watch video, click "Mark as Complete", click previous/next buttons.
7. **Backend API Dependencies:** `GET /api/v1/tenants/:slug/lessons/:lessonId`, `PUT /api/v1/tenants/:slug/lessons/:lessonId/complete`.
8. **Validation:** Verifies active enrollment and lesson membership in course.
9. **Component States:**
   - Loading: Text paragraph skeletons.
   - Success: Clean, distraction-free reading canvas with full markdown support.
10. **Responsive Behavior:** Sidebar becomes slide-over drawer on mobile; sticky bottom bar for easy one-handed navigation.
11. **Related Screens:** `SCR-STU-06`, `SCR-STU-07`.
12. **Priority:** `BUILD NOW`.

### SCR-STU-06: Quiz Attempt & Evaluation Screen
1. **Purpose:** Take assessment, select answers, submit for grading, and review scores.
2. **Authorized Roles:** Enrolled `STUDENT`.
3. **Navigation Entry Point:** `/t/:slug/quizzes/:id/attempt`.
4. **Required UI Components:** Question Cards, Full-Width Radio Option Tiles, Progress Bar (e.g. "Question 3 of 10"), "Submit Quiz" Confirmation Dialog, Results Banner.
5. **Displayed Data:** Question Prompts, Answer Options (NO answer keys!), Score & Result upon submission.
6. **User Actions:** Select option, advance question, review answers, confirm submission.
7. **Backend API Dependencies:** `POST /api/v1/tenants/:slug/quizzes/:id/attempts`, `PUT /api/v1/tenants/:slug/attempts/:attemptId/answers`, `POST /api/v1/tenants/:slug/attempts/:attemptId/submit`.
8. **Validation:** Checks attempt limits; ensures answers cannot be modified once status is `SUBMITTED`.
9. **Component States:**
   - Active Attempt: Clean quiz-taking mode.
   - Grading: Inline calculation spinner.
   - Results: Score percentage, Pass/Fail status chip, review feedback (if allowed by quiz policy).
10. **Responsive Behavior:** Full-width touch-friendly cards on mobile devices.
11. **Related Screens:** `SCR-STU-05`, `SCR-STU-07`.
12. **Priority:** `BUILD NOW`.

---

## 6. Common & Shared System Screens

### SCR-COM-01: Global Authentication (Login)
1. **Purpose:** Sign in to global user account.
2. **Authorized Roles:** Public / Unauthenticated.
3. **Navigation Entry Point:** `/login`.
4. **Required UI Components:** Email/Password Form, "Sign In" Button, Forgot Password Link.
5. **Displayed Data:** Clean branding card, validation alerts.
6. **User Actions:** Submit login credentials.
7. **Backend API Dependencies:** `POST /api/auth/sign-in/email` (Better Auth).
8. **Validation:** Email format, password non-empty.
9. **Component States:**
   - Submitting: Button disabled with spinner.
   - Error: "Invalid email or password" alert banner.
   - Success: Redirects to `/select-organization` or user's last active tenant.
10. **Responsive Behavior:** Centered card container (`max-w-md mx-auto`).
11. **Related Screens:** `SCR-COM-02`.
12. **Priority:** `BUILD NOW`.

### SCR-COM-02: Organization Selection & Switcher
1. **Purpose:** Allow multi-organization users to select their active organization.
2. **Authorized Roles:** Authenticated User with at least 1 membership.
3. **Navigation Entry Point:** `/select-organization` or Dropdown from Topbar.
4. **Required UI Components:** Organization Card List, Search Filter, Role Badges per Tenant.
5. **Displayed Data:** Tenant Name, Slug, Logo, User's Role in that Tenant (`INSTRUCTOR`, `STUDENT`).
6. **User Actions:** Click organization card to switch context.
7. **Backend API Dependencies:** `GET /api/v1/me/memberships`.
8. **Validation:** Active membership verification.
9. **Component States:**
   - Loading: 2-card skeleton list.
   - Empty: "You do not belong to any organizations yet. Contact your administrator for an invite."
   - Success: Renders clickable organization cards.
10. **Responsive Behavior:** Centered responsive grid.
11. **Related Screens:** `SCR-ORG-01`, `SCR-STU-01`.
12. **Priority:** `BUILD NOW`.

### SCR-COM-03: Invitation Acceptance Flow
1. **Purpose:** Claim an organization invitation sent via email.
2. **Authorized Roles:** Public or Authenticated Invitee.
3. **Navigation Entry Point:** `/t/:slug/invite?token=...`.
4. **Required UI Components:** Invitation Card, Organization Logo, Invited Role Badge, "Accept Invitation" Button.
5. **Displayed Data:** Tenant Name, Inviter Name, Assigned Role, Expiration Notice.
6. **User Actions:** Click "Accept Invitation", prompt to sign in or create account if unauthenticated.
7. **Backend API Dependencies:** `GET /api/v1/tenants/:slug/invitations/validate`, `POST /api/v1/tenants/:slug/invitations/accept`.
8. **Validation:** Checks token expiration (7-day window) and email match.
9. **Component States:**
   - Error: Expired or invalid token banner ("This invitation has expired or has already been used.").
   - Success: Redirects to target tenant dashboard with welcome banner.
10. **Responsive Behavior:** Centered card (`max-w-md`).
11. **Related Screens:** `SCR-COM-01`, `SCR-ORG-01`.
12. **Priority:** `BUILD NOW`.

### SCR-COM-04: Access Denied & Not Found Boundaries
1. **Purpose:** Provide secure, user-friendly feedback when an entity does not exist or user lacks permission.
2. **Authorized Roles:** All Users.
3. **Navigation Entry Point:** Rendered automatically on `404` or `403`.
4. **Required UI Components:** Error Icon, Title, Friendly Description, "Back to Dashboard" CTA.
5. **Displayed Data:** Status Code (`404` or `403`), User-friendly text.
6. **User Actions:** Click to navigate safely back to authorized active tenant dashboard.
7. **Backend API Dependencies:** None (Perimeter client error boundary).
8. **Security Invariant:** Never reveals whether an ID belongs to another tenant.
9. **Responsive Behavior:** Centered viewport card.
10. **Priority:** `BUILD NOW`.
