# 21 — Technical Glossary & Conceptual Lexicon

> **Audience:** Developers, Architects, and Interview Candidates  
> **Format:** Standard English Definition + Hinglish Conceptual Intuition for difficult concepts.

---

### ACID Transactions
- **English:** A set of database properties (**Atomicity, Consistency, Isolation, Durability**) guaranteeing that a series of database operations either all succeed completely or all fail with zero changes made.
- **Hinglish Intuition:** *"All-or-Nothing rule! Agar transaction ke andar 5 database updates hone hain aur 4th par error aa gaya, toh pehle 3 bhi cancel (rollback) ho jayenge. Koi bhi aadha-adhura data save nahi hoga."*
- **Where Used in LearnSphere:** Creating an organization + initial owner in [`tenants.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/tenancy/routes/tenants.ts), submitting a quiz attempt in [`attempts.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/assessment/routes/attempts.ts).

---

### Better Auth
- **English:** A TypeScript-first, modern authentication and session management library with native Drizzle ORM adapter support.
- **Hinglish Intuition:** *"Ek modern login-signup engine jo user ke passwords ko securely hash karta hai aur session cookies ko manage karta hai."*
- **Where Used in LearnSphere:** [`apps/api/src/plugins/auth.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/plugins/auth.ts).

---

### Composite Foreign Key
- **English:** A database constraint where a child table references multiple columns simultaneously in a parent table (e.g. `FOREIGN KEY (tenant_id, course_id) REFERENCES courses(tenant_id, id)`).
- **Hinglish Intuition:** *"Ek aisi security zanjeer jo database ke andar do columns ko ek sath check karti hai. Iska faayda yeh hai ki Organization A ka lesson kabhi galti se bhi Organization B ke course ke sath attach nahi ho sakta."*
- **Where Used in LearnSphere:** All child schemas under `packages/db/src/schema/` (`modules.ts`, `lessons.ts`, `enrollments.ts`, `quizzes.ts`).

---

### Composite Primary Key
- **English:** A primary key consisting of two or more columns that uniquely identify a database row (e.g. `PRIMARY KEY (tenant_id, id)`).
- **Hinglish Intuition:** *"Row ki unique identity do cheezon ko mila kar banti hai: kaunsa tenant hai + kaunsa ID hai."*

---

### Drizzle ORM
- **English:** A lightweight, TypeScript-first Object-Relational Mapper that mirrors pure SQL syntax without heavy background query engines.
- **Hinglish Intuition:** *"Yeh ek aisa tool hai jo SQL queries ko TypeScript functions ke roop mein likhne deta hai, taaki hume full autocomplete mile aur type errors compile time par hi pakad mein aa jayein."*
- **Where Used in LearnSphere:** `packages/db`.

---

### Fastify Lifecycle Hooks
- **English:** Specific extension points in Fastify's request-response state machine (`onRequest`, `preParsing`, `preValidation`, `preHandler`, `onResponse`) that execute in a deterministic order.
- **Hinglish Intuition:** *"Request aane se lekar response jaane tak ke stops. Jaise railway station par trains fix stops par rukti hain, waise hi request pehle auth check par rukti hai, phir tenant check par, aur phir main code run hota hai."*

---

### IDOR (Insecure Direct Object Reference)
- **English:** A security vulnerability where an attacker accesses unauthorized data by altering a parameter (e.g., changing `/courses/101` to `/courses/102`).
- **Hinglish Intuition:** *"URL mein ID badal kar kisi doosre ka private data chura lena. LearnSphere mein hum unauthorized request par seedha 404 return karte hain taaki attacker ko yeh bhi pata na chale ki woh ID exist karti hai ya nahi."*

---

### Invariant
- **English:** A fundamental architectural rule or condition that must always hold true and can never be broken under any circumstance.
- **Hinglish Intuition:** *"System ka sabse kanooni niyam jo kisi bhi haal mein break nahi ho sakta—jaise LearnSphere mein 'Client par Tenant ID kabhi bharosa nahi karna'."*

---

### Modular Monolith
- **English:** A software architecture where all code lives in a single repository and deploys together, but internal domain modules are strictly separated with clean boundaries.
- **Hinglish Intuition:** *"Ek hi ghar ke alag-alag well-organized kamre! Microservices ka jhanjhat nahi, lekin code itna saaf aur decoupled hai ki kal ko chahein toh kisi ek module ko alag service bana sakte hain."*

---

### Multi-Tenancy
- **English:** A software architecture where a single instance of an application serves multiple distinct customer organizations (tenants), while keeping their data completely isolated.
- **Hinglish Intuition:** *"Ek hi apartment building jisme alag-alag families rehti hain. Lift aur paani ka pipe shared hai, lekin har family ka apna lock aur private flat hai."*

---

### Next.js Proxy Rewrites
- **English:** A feature in `next.config.ts` where Next.js transparently forwards requests matching `/api/:path*` to the backend Fastify server on port 4000.
- **Hinglish Intuition:** *"Browser ko lagta hai ki woh port 3000 se baat kar raha hai, lekin Next.js background mein request port 4000 par Fastify ko bhej deta hai. Isse CORS ki saari pareshaniyan khatam ho jaati hain."*

---

### Pino Logger
- **English:** The fastest JSON logger in the Node.js ecosystem, providing non-blocking asynchronous log output.
- **Hinglish Intuition:** *"Super-fast logger jo server ki speed ko slow kiye bina clean structured logs generate karta hai."*

---

### Pure Domain Policy
- **English:** An authorization function that takes plain JavaScript objects as inputs and returns a boolean, with zero dependencies on HTTP frameworks, requests, or databases.
- **Hinglish Intuition:** *"Ekdum pure function jo sirf data dekhta hai aur batata hai: 'Haan, permission hai' ya 'Nahi, permission nahi hai'. Isko test karna super easy hota hai."*

---

### Publish Readiness Gate
- **English:** A validation rule that verifies a course or quiz meets minimum educational quality standards before it can be published to students.
- **Hinglish Intuition:** *"Quality check barrier! Khali course ya bina questions wala test publish nahi hone dega."*

---

### RBAC (Role-Based Access Control)
- **English:** A security paradigm where system permissions are grouped into roles (`OWNER`, `ADMIN`, `INSTRUCTOR`, `STUDENT`), and users are granted roles rather than individual permission flags.
- **Hinglish Intuition:** *"Role ke hisab se power dena. Jo Principal hai usko school control milega, jo teacher hai usko course banane ka haq milega, jo student hai usko padhne ka haq milega."*

---

### Row-Level Security (RLS)
- **English:** A PostgreSQL database feature that filters rows returned by queries based on user context variables defined in the database session.
- **Hinglish Intuition:** *"Database table ke andar hi filter laga dena taaki query run hote hi database automatically sirf usi tenant ka data dikhaye."*

---

### SaaS (Software-as-a-Service)
- **English:** A software licensing and delivery model in which software is centrally hosted and accessed via a web browser over the Internet.
- **Hinglish Intuition:** *"Software ko install karne ki zaroorat nahi—seedha browser kholo, login karo aur chalana shuru karo."*

---

### Scalar OpenAPI
- **English:** A modern, interactive web-based API documentation viewer that renders OpenAPI 3.1 specifications.
- **Hinglish Intuition:** *"Swagger UI ka modern, stylish version jo hamare `/docs` endpoint par accessible hai."*

---

### TanStack Query
- **English:** A battle-tested server-state management library for React that handles asynchronous fetching, caching, deduplication, and cache invalidation.
- **Hinglish Intuition:** *"Frontend ka smart cache manager jo baar-baar faltu API calls rokta hai aur data update hote hi screen ko refresh kar deta hai."*

---

### Tenant Slug
- **English:** A URL-safe string representing an organization (e.g. `apex-academy`, `nexus-edu`) used in browser routes like `/t/[tenantSlug]/...`.
- **Hinglish Intuition:** *"Har company ka unique web address naam."*

---

### Turborepo
- **English:** A high-speed monorepo build system for JavaScript and TypeScript that caches build and test outputs.
- **Hinglish Intuition:** *"Monorepo ka task master jo smart caching use karke build aur test ko palkan jhapkaate hi execute kar deta hai."*

---

### Zod
- **English:** A TypeScript-first schema declaration and runtime data validation library.
- **Hinglish Intuition:** *"Perimeter guard jo aane wale har input ko check karta hai ki kya title string hai, kya points positive number hain. Agar data galat hai toh request ko turant 400 Bad Request ke sath rok deta hai."*

---

## Congratulations!
You now have the complete architectural knowledge base of LearnSphere. Return to [`README.md`](./README.md) to explore specific tracks or review mock interview questions in [`19-interview-questions-and-answers.md`](./19-interview-questions-and-answers.md)!
