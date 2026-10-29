# 20 — Hands-On Practical Exercises & Debugging Drills

> **Objective:** Bridge the gap between reading explanations and writing production-ready code through safe, guided drills.

---

## 1. Practice Track 1: Tracing Tenant Isolation (The 404 Attack Drill)

### Scenario:
A student belonging to `Apex Academy` attempts to inspect course details for `Nexus University`.

### Exercise 1.1: Code Tracing Without Running Code
1. Open [`apps/api/src/modules/catalog/routes/courses.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/modules/catalog/routes/courses.ts).
2. Locate `GET /t/:tenantSlug/courses/:courseId`.
3. Notice `preHandler: [verifyTenantContext]`.
4. Open [`apps/api/src/hooks/tenant-context.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/hooks/tenant-context.ts).
5. Trace: What lines of code run?
   - Line 42: Queries `organizations` table where `slug = 'nexus-edu'`.
   - Line 72: Queries `tenant_memberships` table where `organizationId = 'nexus_id'` and `userId = student.id`.
   - Line 86: Because the student only belongs to `apex_id`, `membership` is `undefined`.
   - Line 86 returns:
     ```json
     { "code": "ORGANIZATION_NOT_FOUND", "message": "Organization not found" }
     ```
   - **Verification:** Does the query for `courses` ever execute? **No!** Execution halts before the route handler is even invoked.

### Exercise 1.2: Hands-On Test Execution
Run the automated cross-tenant isolation test:
```bash
pnpm --filter @learnsphere/api test test/integration/tenancy/cross-tenant-isolation.test.ts
```
Inspect the output. Notice test case:
`3. Cross-Tenant IDOR Attack: Active user in Tenant B receives 404 Not Found when accessing Tenant A resources`.

---

## 2. Practice Track 2: Safe Sabotage Drill (Breaking Composite FKs)

### Objective:
Experience firsthand how PostgreSQL composite foreign keys physically reject invalid data.

### Instructions:
1. Create a temporary exploration branch:
   ```bash
   git checkout -b drill-composite-keys
   ```
2. Open [`apps/api/test/integration/catalog/curriculum-builder.test.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/test/integration/catalog/curriculum-builder.test.ts).
3. Find the test where a module is inserted.
4. Temporarily alter the test code so that it tries to insert a module where `tenantId = 'tenant_apex'` but `courseId = 'course_belonging_to_nexus'`.
5. Run the test:
   ```bash
   pnpm --filter @learnsphere/api test test/integration/catalog/curriculum-builder.test.ts
   ```
6. **Expected Failure:** The database engine halts with:
   `error: insert or update on table "course_modules" violates foreign key constraint "fk_course_modules_course_tenant"`
7. Revert your git branch:
   ```bash
   git checkout main
   git branch -D drill-composite-keys
   ```

---

## 3. Practice Track 3: Enhancing Business Rules (Safe Feature Exercise)

### Challenge:
Suppose you want to add a new business rule: **"Courses with category 'FINANCE' must have a maximum capacity of at most 20 students."**

### Where Would You Implement This?
1. **Contract Layer (`packages/shared/src/catalog.ts`):**
   Add a Zod refinement to `CreateCourseSchema`:
   ```typescript
   export const CreateCourseSchema = z.object({ ... }).refine(
     (data) => {
       if (data.category === 'FINANCE' && data.capacity !== undefined && data.capacity !== null) {
         return data.capacity <= 20;
       }
       return true;
     },
     { message: 'Finance courses cannot exceed a capacity of 20 students', path: ['capacity'] }
   );
   ```
2. **Compile Check:**
   Run `pnpm typecheck`. Notice that TypeScript verifies the contract monorepo-wide.
3. **Test Check:**
   Run `pnpm test`.

---

## 4. Practice Track 4: The 10-Minute Architecture Defense Simulation

Stand in front of a mirror or grab a fellow developer. Answer these three questions out loud without pausing:

1. *"How does LearnSphere ensure that an instructor from Harvard cannot see courses from MIT?"*  
   (Hit points: URL slug resolution $\rightarrow$ `verifyTenantContext` $\rightarrow$ `tenant_memberships` lookup $\rightarrow$ `404 Not Found` denial $\rightarrow$ composite foreign keys).
2. *"Where do sessions live, and why don't we store session tokens in `localStorage`?"*  
   (Hit points: `sessions` table in PostgreSQL $\rightarrow$ `HttpOnly` cookie $\rightarrow$ JavaScript cannot access it via XSS $\rightarrow$ `SameSite=Lax` CSRF protection).
3. *"Why didn't you build this with microservices?"*  
   (Hit points: Modular monolith benefits $\rightarrow$ atomic transactions $\rightarrow$ zero network latency between modules $\rightarrow$ single connection pool $\rightarrow$ zero premature complexity).

---

## 5. Summary & Next Step

Complete these exercises to build deep muscle memory.

To review an A-to-Z glossary of all terms used in this project with clear English and Hinglish definitions, proceed to [`21-glossary.md`](./21-glossary.md)!
