# 01 — Beginner-Level Project Overview & Mental Models

> **Target Audience:** Anyone who understands basic programming (variables, functions, loops) and wants to understand how a professional, commercial-grade software platform is designed and built.

---

## 1. What is LearnSphere? (The Big Picture)

**LearnSphere** is an advanced, **Multi-Tenant Software-as-a-Service (SaaS) Learning Management System (LMS)**.

Let's break down those words in simple language:
- **LMS (Learning Management System):** Software used by schools, universities, coding bootcamps, and companies to host video courses, manage reading lessons, conduct quizzes, assign homework, track student progress, and grade assignments. (Examples you may know: Coursera, Udemy, Canvas, Blackboard, or Teachable).
- **SaaS (Software-as-a-Service):** Instead of every company downloading and installing code on their own expensive computer servers, LearnSphere runs centrally in the cloud. Anyone can open their web browser, create an account, and start using it immediately.
- **Multi-Tenant (The Core Superpower):** Multiple completely independent companies or schools use the **exact same application and the exact same database**, but each company's data is kept completely invisible and inaccessible to every other company.

---

### The Real-World Apartment Building Analogy (Hinglish Intuition)

Imagine a massive, luxurious apartment building:
- The **building infrastructure** (water pipes, electric wiring, security guards, elevators) is shared by everyone. This is like our **Fastify Backend, Next.js Frontend, and PostgreSQL Database**.
- Inside the building, there are multiple apartments: Flat 101 is rented by **"Apex Tech Academy"**, and Flat 102 is rented by **"Nexus Medical College"**.
- Each flat has its own lock and key. People inside Apex Tech cannot peek into Nexus Medical's flat, cannot open their cupboards, and cannot touch their files.
- Even though both tenants live in the same building and drink water from the same main municipal pipe, **their personal living space is 100% isolated**.

> **Hinglish Explanation:**  
> *"Multi-tenancy ka matlab yeh hai ki ek hi software system aur ek hi database ke andar hum alag-alag companies (jaise Apex Academy aur Nexus College) ko unka apna private space dete hain. Apex ke students ya teachers ko Nexus ka data kabhi nahi dikhega, aur Nexus walo ko Apex ka data nahi dikhega. Lekin backend par hume do alag software maintain nahi karne padte—ek hi code run hota hai!"*

---

## 2. What Business Problem Does LearnSphere Solve?

### The Traditional Problem (Single-Tenant Nightmares)
In older software models, if an education technology provider wanted to sell an LMS to 100 different colleges:
1. They had to deploy 100 separate virtual machines or database instances.
2. When a bug was discovered, engineers had to apply software patches 100 times.
3. Server hosting costs multiplied by 100.
4. Maintenance was a chaotic nightmare.

### The LearnSphere Solution (Multi-Tenant SaaS)
With LearnSphere:
1. **One Deployment:** A single instance serves hundreds of educational organizations.
2. **Instant Onboarding:** A new university can sign up, pick a unique web link (e.g., `/t/stanford` or `/t/mit`), invite teachers, and upload courses in 30 seconds.
3. **Drastically Lower Costs:** Shared computing resources, connection pools, and caching mean server hosting bills are reduced by 80–90%.
4. **Guaranteed Data Privacy:** Strict database-level rules ensure no company ever sees another company's tests, courses, student grades, or financials.

---

## 3. Who Uses LearnSphere? (The 4 Core Personas)

Within every organization (tenant) on LearnSphere, people operate under 4 distinct roles:

```mermaid
flowchart TD
    subgraph Organization ["Organization / Tenant Space (e.g., 'Apex Academy')"]
        Owner["Organization Owner\n(Full administrative control, billing, settings)"]
        Admin["Organization Admin\n(Invites instructors, manages all courses)"]
        Instructor["Course Instructor\n(Creates courses, grades quizzes & assignments)"]
        Student["Enrolled Learner / Student\n(Watches lessons, submits quizzes, tracks progress)"]
    end
    Owner --> Admin
    Admin --> Instructor
    Instructor --> Student
```

### 1. Organization Owner (`OWNER`)
- **Who they are:** The founder, school principal, or Chief Technology Officer who created the organization.
- **What they do:** They have total power over that specific organization. They can rename the organization, manage workspace settings, invite administrators, inspect high-level analytics, and delete courses.

### 2. Organization Administrator (`ADMIN`)
- **Who they are:** Operations managers, program coordinators, or department heads.
- **What they do:** They can invite new teachers and students, review student enrollments, inspect course progress across the organization, and view performance dashboards. (They cannot delete the organization or remove the Owner).

### 3. Instructor (`INSTRUCTOR`)
- **Who they are:** Teachers, professors, teaching assistants, or subject matter experts.
- **What they do:** They use the **Course Builder** to structure sections and lessons, write Markdown explanations, embed educational videos, upload PDF notes, author quizzes with automated scoring, create homework assignments, and grade student submissions.

### 4. Learner / Student (`STUDENT`)
- **Who they are:** Students, employees taking corporate training, or self-paced learners.
- **What they do:** They browse the course catalog, enroll in courses, read lessons in a distraction-free **Learning Player**, track their completion percentage (0% to 100%), take timed quizzes with instant grading, submit homework assignments, and view their personal learning dashboard.

> [!IMPORTANT]
> **One User, Multiple Organizations:** A single person (one login email) can be an **Instructor** at "Apex Coding Bootcamp" by day, and simultaneously be a **Student** learning Spanish at "Polyglot Language School" by night. LearnSphere keeps their identity unified, while cleanly separating their organization permissions.

---

## 4. The 3 Tiers of Architecture: How the System Works Together

LearnSphere is built out of three major engineering layers:

```mermaid
flowchart LR
    Browser["Frontend Client\nNext.js 15 (Port 3000)\nReact 19 + Tailwind"] 
    <-->|"Same-Origin HTTP Proxy\n(/api/* -> :4000)"| Backend["Backend API Server\nFastify 5 (Port 4000)\nZod + Better Auth"]
    <-->|"SQL Queries & Pools\n(Drizzle ORM)"| Database[("Relational Database\nPostgreSQL 16 (Port 5432)\nStrict Composite Keys")]
```

### Layer 1: The Frontend (The User Interface)
- Built with **Next.js 15 App Router** and **React 19**.
- This is the interactive website the user sees in Google Chrome, Safari, or on their phone.
- It displays beautiful buttons, course cards, video players, and forms styled with **Tailwind CSS** and **shadcn/ui**.
- It uses **TanStack Query** to fetch data in the background and cache it so the website feels lightning fast.

### Layer 2: The Backend (The Brain and Security Guard)
- Built with **Fastify 5** running on **Node.js 22**.
- Fastify is a high-speed web server that receives instructions from the frontend.
- It checks: *"Who are you? (Authentication)"*, *"Which school are you trying to access? (Tenant Context)"*, and *"Do you have permission to edit this course? (Authorization)"*.
- It validates every incoming piece of data using **Zod** so hackers cannot inject malicious inputs.

### Layer 3: The Database (The Permanent Memory)
- Built with **PostgreSQL 16**, managed through **Drizzle ORM**.
- This is where all courses, lessons, users, passwords, quiz questions, and grades are permanently saved on disk.
- It enforces strict relational integrity: if a course is deleted, all its chapters, lessons, and quizzes are cleanly cleaned up via cascading rules.

---

## 5. End-to-End Walkthrough: What Happens When a User Takes a Course?

Let's trace a complete, real-world user story from start to finish:

```mermaid
sequenceDiagram
    autonumber
    actor Alice as Student (Alice)
    participant Web as Next.js Web (localhost:3000)
    participant API as Fastify API (localhost:4000)
    participant DB as PostgreSQL (localhost:5432)

    Alice->>Web: Opens /t/apex-academy/courses
    Web->>API: GET /api/v1/t/apex-academy/courses
    API->>DB: SELECT * FROM courses WHERE tenant_id = 'apex_id' AND status = 'PUBLISHED'
    DB-->>API: List of published courses
    API-->>Web: 200 OK [Course List]
    Web-->>Alice: Renders course catalog grid

    Alice->>Web: Clicks "Enroll Now" on "TypeScript Masterclass"
    Web->>API: POST /api/v1/t/apex-academy/courses/:courseId/enroll
    API->>DB: Check prerequisites & capacity limit
    API->>DB: INSERT INTO course_enrollments (tenant_id, course_id, learner_id)
    DB-->>API: Enrollment created
    API-->>Web: 201 Created
    Web-->>Alice: Shows "Resume Learning" button

    Alice->>Web: Opens Lesson 1 in Learning Player
    Web->>API: GET /api/v1/t/apex-academy/courses/:courseId/player
    API-->>Web: Lesson content (Markdown/Video) + syllabus completion
    Alice->>Web: Clicks "Mark Complete"
    Web->>API: POST /api/v1/t/apex-academy/courses/:courseId/lessons/:id/progress
    API->>DB: UPSERT lesson_progress & recalculate % complete
    DB-->>API: 100% complete!
    API->>DB: UPDATE course_enrollments SET status = 'COMPLETED'
    API-->>Web: Updated progress state
    Web-->>Alice: Celebrates completion!
```

### Step-by-Step Breakdown:
1. **Alice visits the portal:** Alice navigates to `http://localhost:3000/t/apex-academy/courses`. The Next.js frontend asks the Fastify backend for all published courses belonging to `apex-academy`.
2. **Tenant Verification:** Fastify looks up the URL slug `apex-academy` in the `organizations` database table. It confirms that the organization is active, checks that Alice is an active member, and queries only courses with `tenant_id = apex_id`.
3. **Enrollment Check:** Alice clicks "Enroll". Fastify checks:
   - Is the course published? (Yes)
   - Has the course reached its maximum student capacity? (No)
   - Does this course require a prerequisite course that Alice hasn't completed yet? (Checked and passed)
   - Fastify creates a row in `course_enrollments`.
4. **Learning Experience:** Alice opens the **Student Learning Player** at `/t/apex-academy/courses/:id/learn`. She reads the Markdown lesson, watches an embedded lecture video, and clicks **"Mark Complete"**.
5. **Progress Engine Execution:** Fastify records Alice's completion in `lesson_progress`. It calculates:
   $$\text{Progress \%} = \text{round}\left(\frac{\text{Completed Lessons}}{\text{Total Lessons}} \times 100\right)$$
   If Alice has completed 10 out of 10 lessons, the backend automatically transitions her enrollment status from `ACTIVE` to `COMPLETED` and logs an audit event!

---

## 6. What Makes LearnSphere Unique? (Architectural Invariants)

In software architecture, an **invariant** is a rule that must **never, under any circumstance, be broken**. LearnSphere has 4 core invariants:

1. **Never Trust the Client for Tenant ID:** The frontend never sends `{ tenantId: "xyz" }` in JSON payloads. If the client could send the tenant ID, a malicious user could tamper with the request and modify another company's records. Instead, Fastify **always** extracts the organization strictly from the URL slug (`/t/[tenantSlug]`) and verifies that the logged-in user actually belongs to that organization.
2. **Composite Foreign Keys at the Database Engine Level:** We don't just rely on TypeScript code to keep data isolated. The PostgreSQL database itself enforces that every section, lesson, quiz, and enrollment must have a `(tenant_id, course_id)` that matches the parent `courses(tenant_id, id)`.
3. **404 Instead of 403 on Cross-Tenant Probes:** If a student from Tenant A tries to guess the URL of Tenant B's private exam, the system returns `404 Not Found` (instead of `403 Forbidden`). This prevents hackers from finding out whether the resource even exists!
4. **Tamper-Proof Grading:** When students fetch a quiz, the answer key (`isCorrect: true`) is completely stripped off by the server before the JSON reaches their browser. A student cannot open Chrome DevTools to cheat.

---

## 7. Summary & Next Step

You now have a solid mental model of:
- What LearnSphere is and why multi-tenancy matters.
- The 4 user personas (`OWNER`, `ADMIN`, `INSTRUCTOR`, `STUDENT`).
- How the Next.js frontend, Fastify backend, and PostgreSQL database collaborate.
- The lifecycle of taking a course from enrollment to 100% completion.

Ready to understand the tools powering this engine? Move on to [`02-technology-stack.md`](./02-technology-stack.md) to explore every technology installed in the repository!
