# Feature Specification: FEAT-ASM-03 Assignments & Manual Grading

> **Feature ID:** `FEAT-ASM-03`  
> **Related Blueprint IDs:** `Q03` (Assignments & Grading), `V02` (Local Storage)  
> **Module:** `assessment`  
> **Priority:** `BUILD NEXT (Priority 1 / Milestone M15)`  
> **Implementation Status:** `READINESS_DOCUMENTED (Awaiting P1 Approval)`  

---

## 1. Feature Name & Purpose
- **Feature Name:** Assignments, File Submissions & Instructor Manual Grading
- **Purpose:** Provide an end-to-end assignment workflow allowing instructors to publish open-ended coursework with deadlines, accept rich-text and validated file attachments from enrolled learners, conduct manual evaluation with qualitative feedback, enforce resubmission rules, and maintain strict multi-tenant isolation.

---

## 2. Scope & Priority Clarification
- **Scope Classification:** `BUILD NEXT (Priority 1)` — Follows Milestone 13/14 and belongs to Milestone M15 (*Assignments & Rubrics*).
- **In-Scope for M15 (when activated):**
  - Instructor assignment authoring (title, instructions, max points, passing score, deadlines, max attempts).
  - Course and module association with lesson ordering.
  - Student text submission and protected file attachment upload.
  - File validation (size ceiling 15MB, MIME type whitelist).
  - Submission lifecycle (`DRAFT`, `SUBMITTED`, `UNDER_REVIEW`, `GRADED`, `RESUBMISSION_REQUESTED`).
  - Instructor review queue with qualitative feedback and numeric scoring.
  - Student results view with grade breakdown and resubmission triggers.
  - Strict tenant isolation: composite keys `(tenant_id, course_id)` and `(tenant_id, assignment_id)`.
- **Deferred to Later Tiers:**
  - Automated rubric matrix calculations (`BUILD NEXT — M15 phase 2`).
  - Plagiarism detection & AI similarity scoring (`FUTURE — P3`).
  - Cloud S3 / GCS presigned file streaming (`LATER — P2`).

---

## 3. Actors & Role Permissions

| Role | Permissions & Boundaries |
| :--- | :--- |
| **Tenant Owner / Admin** | Create, edit, delete, publish assignments across all tenant courses; grade any submission. |
| **Course Instructor** | Author and manage assignments for assigned courses (`instructorMembershipId`); review and grade submissions. |
| **Enrolled Student** | Read published assignments in enrolled courses; submit text/files before deadline; view own grades/feedback. |
| **Unenrolled Student** | Denied access to assignment details and submission routes (`403 Forbidden`). |
| **Cross-Tenant Actor** | Cannot view or access other tenant assignments or submissions (`404 Not Found`). |

---

## 4. Database Schema Design (Drizzle ORM)

### 4.1 Table: `assignments`
```typescript
export const assignments = pgTable(
  'assignments',
  {
    id: uuid('id').defaultRandom().notNull(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    courseId: uuid('course_id').notNull(),
    moduleId: uuid('module_id'),
    title: varchar('title', { length: 255 }).notNull(),
    slug: varchar('slug', { length: 255 }).notNull(),
    instructions: text('instructions').notNull(),
    maxPoints: integer('max_points').notNull().default(100),
    passingPoints: integer('passing_points').notNull().default(70),
    dueDate: timestamp('due_date', { withTimezone: true }),
    allowedAttempts: integer('allowed_attempts').notNull().default(1),
    allowFileUploads: boolean('allow_file_uploads').notNull().default(true),
    allowTextSubmissions: boolean('allow_text_submissions').notNull().default(true),
    maxFileSizeMb: integer('max_file_size_mb').notNull().default(15),
    allowedFileTypes: text('allowed_file_types').array(), // ['pdf', 'docx', 'zip', 'txt']
    isPublished: boolean('is_published').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.tenantId, table.id] }),
    tenantCourseFk: foreignKey({
      columns: [table.tenantId, table.courseId],
      foreignColumns: [courses.tenantId, courses.id],
    }).onDelete('cascade'),
    uniqueSlug: uniqueIndex('assignments_tenant_slug_idx').on(table.tenantId, table.slug),
    courseIdx: index('assignments_course_idx').on(table.tenantId, table.courseId),
  }),
);
```

### 4.2 Table: `assignment_submissions`
```typescript
export const assignmentSubmissions = pgTable(
  'assignment_submissions',
  {
    id: uuid('id').defaultRandom().notNull(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    assignmentId: uuid('assignment_id').notNull(),
    enrollmentId: uuid('enrollment_id').notNull(),
    learnerMembershipId: uuid('learner_membership_id').notNull(),
    attemptNumber: integer('attempt_number').notNull().default(1),
    submissionText: text('submission_text'),
    attachmentUrl: text('attachment_url'),
    attachmentFilename: varchar('attachment_filename', { length: 255 }),
    attachmentMimeType: varchar('attachment_mime_type', { length: 128 }),
    attachmentSizeBytes: integer('attachment_size_bytes'),
    status: varchar('status', { length: 32 }).notNull().default('SUBMITTED'), // 'DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'GRADED', 'RESUBMISSION_REQUESTED'
    gradePoints: integer('grade_points'),
    gradePercentage: integer('grade_percentage'),
    passed: boolean('passed'),
    feedback: text('feedback'),
    gradedByMembershipId: uuid('graded_by_membership_id'),
    gradedAt: timestamp('graded_at', { withTimezone: true }),
    submittedAt: timestamp('submitted_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.tenantId, table.id] }),
    tenantAssignmentFk: foreignKey({
      columns: [table.tenantId, table.assignmentId],
      foreignColumns: [assignments.tenantId, assignments.id],
    }).onDelete('cascade'),
    tenantEnrollmentFk: foreignKey({
      columns: [table.tenantId, table.enrollmentId],
      foreignColumns: [courseEnrollments.tenantId, courseEnrollments.id],
    }).onDelete('cascade'),
    uniqueAttempt: uniqueIndex('assignment_sub_unique_attempt_idx').on(
      table.tenantId,
      table.assignmentId,
      table.enrollmentId,
      table.attemptNumber,
    ),
  }),
);
```

---

## 5. API Contracts & Endpoints

| Method | Path | Target Actor | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/t/:tenantSlug/courses/:courseId/assignments` | Instructor / Admin | Create assignment |
| `GET` | `/api/v1/t/:tenantSlug/courses/:courseId/assignments` | Instructor / Enrolled | List assignments for course |
| `GET` | `/api/v1/t/:tenantSlug/assignments/:assignmentId` | Instructor / Enrolled | Get assignment details |
| `PATCH` | `/api/v1/t/:tenantSlug/assignments/:assignmentId` | Instructor / Admin | Update assignment instructions/deadlines |
| `DELETE` | `/api/v1/t/:tenantSlug/assignments/:assignmentId` | Instructor / Admin | Soft delete or archive assignment |
| `POST` | `/api/v1/t/:tenantSlug/assignments/:assignmentId/submissions` | Enrolled Learner | Submit text & file attachment |
| `GET` | `/api/v1/t/:tenantSlug/assignments/:assignmentId/my-submission` | Enrolled Learner | View own submission, grade, and feedback |
| `GET` | `/api/v1/t/:tenantSlug/assignments/:assignmentId/submissions` | Instructor / Admin | View submissions queue for grading |
| `POST` | `/api/v1/t/:tenantSlug/assignments/:assignmentId/submissions/:id/grade` | Instructor / Admin | Grade submission and leave qualitative feedback |
| `POST` | `/api/v1/t/:tenantSlug/assignments/:assignmentId/submissions/:id/request-resubmission` | Instructor / Admin | Request student resubmission |
| `GET` | `/api/v1/t/:tenantSlug/assignments/:assignmentId/submissions/:id/download` | Instructor / Submitter | Stream protected uploaded file |

---

## 6. Shared Zod Contracts (`packages/shared`)

```typescript
export const CreateAssignmentSchema = z.object({
  title: z.string().trim().min(3).max(255),
  instructions: z.string().trim().min(10),
  maxPoints: z.number().int().min(1).max(1000).default(100),
  passingPoints: z.number().int().min(1).max(1000).default(70),
  dueDate: z.string().datetime().nullable().optional(),
  allowedAttempts: z.number().int().min(1).max(10).default(1),
  allowFileUploads: z.boolean().default(true),
  allowTextSubmissions: z.boolean().default(true),
  maxFileSizeMb: z.number().int().min(1).max(50).default(15),
  allowedFileTypes: z.array(z.string()).default(['pdf', 'docx', 'zip', 'txt']),
});

export const SubmitAssignmentSchema = z.object({
  submissionText: z.string().max(20000).optional(),
  // For file uploads: Multipart form parsing validates mime type and size <= maxFileSizeMb
});

export const GradeAssignmentSubmissionSchema = z.object({
  gradePoints: z.number().int().min(0),
  feedback: z.string().trim().min(2).max(5000),
});

export const RequestResubmissionSchema = z.object({
  feedback: z.string().trim().min(5).max(2000),
});
```

---

## 7. Protected Local Storage Security Protocol
- **Path Storage Pattern:** Local storage uses strict isolation:  
  `storage/tenants/{tenantId}/assignments/{assignmentId}/{submissionId}/{safeFilename}`
- **Validation Perimeter:**
  - Whitelisted MIME Types: `application/pdf`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `application/zip`, `text/plain`.
  - Max File Size: Hard maximum 15MB enforced at the Fastify `@fastify/multipart` boundary.
  - File extension sanitization: Strips non-alphanumeric characters, forces safe naming.
- **Authorization on Download:**
  - Files are **never served directly** via public static directory.
  - Served exclusively through authenticated Fastify route verifying `tenant_id` and confirming the requester is either the **submitting student** or an **authorized instructor/admin**.

---

## 8. Test Matrix (Cross-Tenant Security Invariants)

1. **Authorized Student Submission:** Enrolled student in Tenant A submits assignment within deadline $\rightarrow$ `201 Created`, status `SUBMITTED`.
2. **Authorized Instructor Grading:** Assigned instructor in Tenant A reviews submission, assigns grade 85/100, and leaves feedback $\rightarrow$ `200 OK`, status `GRADED`.
3. **Deadline Invariant:** Student attempting submission past `due_date` receives `400 Bad Request` (`ASSIGNMENT_DEADLINE_EXCEEDED`).
4. **Attempt Limit:** Submissions exceeding `allowed_attempts` are blocked (`ATTEMPTS_EXHAUSTED`).
5. **Role Denial:** Unenrolled user attempting assignment submission receives `403 Forbidden`.
6. **Cross-Tenant IDOR Attack (Learner):** Student in Tenant B attempting to read or submit Tenant A assignment receives `404 Not Found`.
7. **Cross-Tenant IDOR Attack (Instructor):** Instructor in Tenant B attempting to grade Tenant A submission receives `404 Not Found`.

---

## 9. Implementation Readiness Checklist

- [x] Scope boundary validated: Confirmed as `BUILD NEXT (Priority 1)`.
- [x] Database tables and composite foreign keys planned.
- [x] Shared Zod contracts specified.
- [x] Fastify API routes and multipart file handling planned.
- [x] Domain authorization policies defined.
- [x] 4-point cross-tenant testing scenarios specified.
- [ ] User approval received to initiate `BUILD NEXT (P1)`.
