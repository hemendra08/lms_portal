# LearnSphere LMS — Development & Demo Data Architecture

> **Document Version:** 1.0  
> **Status:** Ratified QA & Demo Data Specification  
> **Author:** Senior QA Architect & Development Data Designer  
> **Rule:** All accounts use fictional credentials. Zero real personal identifiable information (PII).  

---

## 1. Demo Data Strategy & Principles

To thoroughly test multi-tenancy, cross-organization role transitions, and complex curriculum states during local development without flaky external mock services, LearnSphere defines a **deterministic, three-organization seed dataset**:

```mermaid
flowchart TD
    PSA["Platform Super Admin\n(superadmin@learnsphere.local)"]
    
    subgraph Org1 ["Organization 1: Technical College"]
        O1["Northstar Academy of Science\n(slug: northstar)"]
        O1_ROLES["Owner: Dean Vance\nAdmin: Rachel Green\nInstructors: Dr. Chen, Raj Patel\nStudents: Alice, Ben, Carol"]
        O1_COURSES["Courses: CS101 (Pub), CS204 (Pub),\nCS305 (Draft), CS199 (Archived)"]
    end

    subgraph Org2 ["Organization 2: Corporate Training"]
        O2["Horizon Global Enterprise\n(slug: horizon)"]
        O2_ROLES["Owner: David Miller\nAdmin: Elena Rostova\nInstructor: Marcus Brody\nEmployees: Sam Lee, Dr. Chen (Student!)"]
        O2_COURSES["Courses: SEC-101 (Pub),\nOPS-201 (Pub), EXEC-500 (Draft)"]
    end

    subgraph Org3 ["Organization 3: Professional Coaching"]
        O3["Catalyst Coaching Academy\n(slug: catalyst)"]
        O3_ROLES["Owner: Kavita Sharma\nAdmin: Vikram Joshi\nInstructor: Dr. Neha Rao\nStudents: Rohan, Priya, Alex Mercer"]
        O3_COURSES["Courses: MCAT-01 (Pub),\nLSAT-01 (Pub), GRE-01 (Archived)"]
    end

    PSA -.->|"Manages Global Lifecycle"| O1
    PSA -.->|"Manages Global Lifecycle"| O2
    PSA -.->|"Manages Global Lifecycle"| O3
```

---

## 2. Standard Local Credentials & Security Conventions

To ensure zero cognitive friction for developers while maintaining strict password hashing standards:
- **Default Universal Local Password:** `Password123!`
- **Password Hash in Database:** Pre-hashed via Argon2id (`$argon2id$v=19$m=65536,t=3,p=4$...`).
- **Safety Invariant:** These credentials are valid **strictly on `localhost`** and test environments. The seed script checks `process.env.NODE_ENV !== 'production'`.

---

## 3. The Three Fictional Organizations

### 3.1 Organization 1: Northstar Academy of Science (`northstar`)
- **Type:** Engineering University / Technical College
- **Slug:** `northstar`
- **Branding:** Primary Navy Blue (`#1e3a8a` / `221 83% 53%`), Accent `#3b82f6`
- **Settings:** `allow_self_enrollment = true`, `require_quiz_pass_for_completion = true`

#### User Rosters & Personas:
| Full Name | Email Address | Tenant Role | Persona Focus |
| :--- | :--- | :--- | :--- |
| **Dr. Arthur Vance** | `dean@northstar.edu` | `OWNER` | University Dean; full administrative control |
| **Rachel Green** | `admin@northstar.edu` | `ADMIN` | Academic Registrar; member invitations, catalog governance |
| **Dr. Sarah Chen** | `prof.chen@northstar.edu` | `INSTRUCTOR` | CS Professor; authors CS101 and CS204 *(Also Student in Horizon!)* |
| **Raj Patel** | `prof.patel@northstar.edu` | `INSTRUCTOR` | Physics Faculty; authors CS305 (Draft) |
| **Alice Taylor** | `alice@northstar.edu` | `STUDENT` | High-achieving student; 100% completion on CS101 |
| **Ben Walker** | `ben@northstar.edu` | `STUDENT` | Struggling student; 1 failed quiz attempt, 1 passed attempt |
| **Carol King** | `carol@northstar.edu` | `STUDENT` | Inactive/in-progress student; unsubmitted quiz attempt |

#### Courses & Content:
1. **CS101: Distributed Systems & Micro-Architectures**
   - **Status:** `PUBLISHED`
   - **Instructor:** Dr. Sarah Chen (`prof.chen@northstar.edu`)
   - **Structure:** 2 Modules, 4 Lessons, 1 Quiz ("CS101 Final Assessment", 10 Questions, Passing: 70%).
2. **CS204: Advanced Cryptography & Zero-Knowledge Proofs**
   - **Status:** `PUBLISHED`
   - **Instructor:** Dr. Sarah Chen
   - **Structure:** 1 Module, 2 Lessons, 1 Quiz.
3. **CS305: Quantum Computing Principles**
   - **Status:** `DRAFT` (Invisible to students)
   - **Instructor:** Raj Patel
   - **Structure:** 1 Module, 1 Lesson.
4. **CS199: Legacy Pascal Programming**
   - **Status:** `ARCHIVED` (Enrollments closed, read-only for past students).

---

### 3.2 Organization 2: Horizon Global Enterprise (`horizon`)
- **Type:** Corporate Employee Training & Compliance Provider
- **Slug:** `horizon`
- **Branding:** Primary Deep Emerald (`#065f46` / `162 93% 20%`), Accent `#10b981`
- **Settings:** `allow_self_enrollment = false` (Mandatory Admin Assignment Only)

#### User Rosters & Personas:
| Full Name | Email Address | Tenant Role | Persona Focus |
| :--- | :--- | :--- | :--- |
| **David Miller** | `owner@horizon.com` | `OWNER` | Chief Learning Officer |
| **Elena Rostova** | `hr.admin@horizon.com` | `ADMIN` | HR Director; assigns mandatory compliance training |
| **Marcus Brody** | `trainer@horizon.com` | `INSTRUCTOR` | Corporate Security Trainer |
| **Sam Lee** | `sam@horizon.com` | `STUDENT` | Employee; completed compliance training |
| **Dr. Sarah Chen** | `prof.chen@northstar.edu` | `STUDENT` | **Multi-Org Persona:** External contractor taking employee training |

#### Courses & Content:
1. **SEC-101: Enterprise Security Awareness & Phishing Defense**
   - **Status:** `PUBLISHED`
   - **Instructor:** Marcus Brody
   - **Structure:** 1 Module, 3 Lessons, 1 Mandatory Quiz (Passing: 80%).
2. **OPS-201: Cloud FinOps & Infrastructure Cost Optimization**
   - **Status:** `PUBLISHED`
   - **Instructor:** Marcus Brody
3. **EXEC-500: Executive Leadership & Conflict Resolution**
   - **Status:** `DRAFT`

---

### 3.3 Organization 3: Catalyst Coaching Academy (`catalyst`)
- **Type:** Professional Coaching & Standardized Test Prep Institute
- **Slug:** `catalyst`
- **Branding:** Primary Warm Rust (`#7c2d12` / `15 76% 28%`), Accent `#f97316`
- **Settings:** `allow_self_enrollment = true`, open public catalog

#### User Rosters & Personas:
| Full Name | Email Address | Tenant Role | Persona Focus |
| :--- | :--- | :--- | :--- |
| **Kavita Sharma** | `director@catalystprep.org` | `OWNER` | Academy Director |
| **Vikram Joshi** | `admissions@catalystprep.org` | `ADMIN` | Operations Lead |
| **Dr. Neha Rao** | `lead.tutor@catalystprep.org` | `INSTRUCTOR` | Lead Science Tutor |
| **Rohan Gupta** | `student.one@catalystprep.org` | `STUDENT` | Medical aspirant |
| **Priya Nair** | `student.two@catalystprep.org` | `STUDENT` | Law aspirant |
| **Alex Mercer** | `alex.mercer@shared.local` | `STUDENT` | **Multi-Org Persona:** Student in Northstar and Catalyst |

#### Courses & Content:
1. **MCAT-01: High-Yield Organic Chemistry & Biochemistry**
   - **Status:** `PUBLISHED` (2 Modules, 4 Lessons, 1 Quiz).
2. **LSAT-01: Logical Reasoning & Analytical Deduction**
   - **Status:** `PUBLISHED` (1 Module, 3 Lessons, 1 Quiz).
3. **GRE-01: Quantitative Mastery & Data Interpretation**
   - **Status:** `ARCHIVED`.

---

## 4. Multi-Organization Cross-Tenant Personas

These accounts specifically test that a single authenticated identity maintains independent, non-leaking contextual roles across organizations:

```text
1. Dr. Sarah Chen ("prof.chen@northstar.edu"):
   - Northstar Academy (tenant: northstar): Role = INSTRUCTOR (Can author CS101, edit lessons, grade quizzes)
   - Horizon Corp (tenant: horizon):       Role = STUDENT    (Must take SEC-101, cannot author courses)

2. Alex Mercer ("alex.mercer@shared.local"):
   - Northstar Academy (tenant: northstar): Role = STUDENT    (Enrolled in CS101, progress: 50%)
   - Catalyst Academy (tenant: catalyst):   Role = STUDENT    (Enrolled in MCAT-01, progress: 0%)

3. Jordan Reed ("jordan.reed@shared.local"):
   - Horizon Corp (tenant: horizon):       Role = ADMIN      (Manages HR employee rosters)
   - Catalyst Academy (tenant: catalyst):   Role = INSTRUCTOR (Authors LSAT-01 course)
```

---

## 5. Invitation Lifecycle Test Cases

The seed script provisions invitations in four distinct states:

| Invitation Target Email | Target Tenant | Assigned Role | State | Token Status |
| :--- | :--- | :--- | :--- | :--- |
| `dr.foster@northstar.edu` | `northstar` | `INSTRUCTOR` | **`PENDING`** | Valid token (`sec_northstar_pending_01`); expires in 5 days. |
| `alice@northstar.edu` | `northstar` | `STUDENT` | **`ACCEPTED`** | Used token; membership active. |
| `stale.contractor@horizon.com` | `horizon` | `STUDENT` | **`EXPIRED`** | Expired token (`sec_horizon_expired_01`); expired 4 days ago. |
| `revoked.user@catalystprep.org`| `catalyst` | `INSTRUCTOR` | **`CANCELED`** | Explicitly canceled by Admin Vikram Joshi. |

---

## 6. Assessment Attempts & Scoring Matrix

| Student | Course Quiz | Attempt # | Status | Score % | Result | Notes |
| :--- | :--- | :---: | :--- | :---: | :---: | :--- |
| **Alice Taylor** | CS101 Final Exam | 1 | `GRADED` | **100.00%** | `PASSED` | All answers correct. Completed course. |
| **Ben Walker** | CS101 Final Exam | 1 | `GRADED` | **45.00%** | `FAILED` | Failed threshold (Passing is 70%). |
| **Ben Walker** | CS101 Final Exam | 2 | `GRADED` | **80.00%** | `PASSED` | Retake successful. Completed course. |
| **Carol King** | CS101 Final Exam | 1 | `STARTED` | — | — | Active attempt in progress; unsubmitted. |
| **Sam Lee** | SEC-101 Compliance Quiz | 1 | `GRADED` | **100.00%** | `PASSED` | Verified compliance record. |

---

## 7. Deterministic Data Reset Strategy

Developers can wipe and rebuild the entire demo state within 5 seconds using:

```bash
# Full local reset: Rollback -> Migrate -> Deterministic Seed
pnpm db:reset
```

### Reset Invariants:
1. Deletes records in reverse foreign-key order: `attempt_answers` → `quiz_attempts` → `lesson_progress` → `enrollments` → `question_options` → `quiz_questions` → `quizzes` → `lessons` → `course_modules` → `courses` → `tenant_settings` → `invitation` → `member` → `organization` → `session` → `account` → `user`.
2. Seeds identical UUIDs and timestamp offsets, ensuring frontend integration tests are 100% reproducible across different developer machines.
