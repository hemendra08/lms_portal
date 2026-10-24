---
name: api-contract-documentation
description: >-
  Use this skill when defining Zod contracts in packages/contracts, registering Fastify
  OpenAPI 3.1 route schemas, or verifying interactive documentation via Scalar.
---

# API Contract Documentation Skill

## 1. When to Use
Activate this skill whenever creating new API endpoints, updating request/response payloads, or modifying shared types between frontend and backend in `packages/contracts/`.

## 2. Required Inputs & Documentation
- Target route requirements.
- [`docs/api-conventions.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/api-conventions.md) — URL taxonomy, status codes, response envelopes.
- [`docs/backend-architecture.md`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/docs/backend-architecture.md) — Zod TypeProvider integration.

## 3. Step-by-Step Contract Workflow
1. **Define Schema in `packages/contracts`:**
   - Write input validation schema: `CreateCourseSchema = z.object({ ... })`.
   - Write response DTO schema: `CourseResponseSchema = z.object({ data: ... })`.
   - Export inferred static TypeScript types: `export type CreateCourseInput = z.infer<typeof CreateCourseSchema>;`.
2. **Register Route with Fastify Zod TypeProvider:**
   - Import schemas into route file (`apps/api/src/modules/<module>/routes.ts`).
   - Use `fastify.withTypeProvider<ZodTypeProvider>()`.
3. **Declare Complete OpenAPI Metadata:**
   - Assign domain `tags: ["Catalog"]`.
   - Provide concise `summary` and detailed `description`.
   - Declare schemas for all possible response codes (`200`/`201`, `400`, `401`, `404`).
4. **Standardize Error Envelopes:**
   - Ensure error responses conform to `{ error: { code, message, details?, correlationId } }`.
5. **Interactive Scalar Verification:**
   - Start API server (`pnpm dev`).
   - Open `http://localhost:4000/docs` in browser or curl `/docs/json`.
   - Confirm new endpoint appears with correct parameters, schemas, and example payloads.

## 4. Quality & Security Checkpoints
- [ ] No raw database entities returned; explicit DTO schemas strip sensitive columns (`password_hash`, `is_correct`).
- [ ] URL parameters (`:tenantSlug`, `:id`) have explicit Zod UUID/slug validation.
- [ ] Query strings for pagination (`page`, `limit`) have default and max bounds.

## 5. Expected Outputs
- Exported Zod schemas and inferred types in `packages/contracts/`.
- Documented Fastify route schemas reflecting in OpenAPI specification.
- Clean interactive API visualization in Scalar.

## 6. Completion Criteria
- Route compiles with strict type safety.
- `http://localhost:4000/docs` renders the endpoint without schema generation warnings.

## 7. Actions the Agent Must Avoid
- ❌ Do NOT use `z.any()` or unvalidated request bodies.
- ❌ Do NOT create untyped endpoint handlers.
- ❌ Do NOT omit `404 Not Found` response schema definitions on tenant routes.
