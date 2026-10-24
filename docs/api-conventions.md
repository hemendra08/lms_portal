# LearnSphere LMS — API Standards & Contract Conventions

> **Document Version:** 1.0  
> **Status:** Ratified API Specification Standard  
> **Target Audience:** Backend Engineers, Frontend Engineers, AI Coding Agents  
> **Protocol:** REST over HTTP/1.1 & HTTP/2 with JSON payloads  

---

## 1. Route Path Conventions & URL Taxonomy

All LearnSphere endpoints follow strict, predictable URL hierarchies:

```text
Root Prefix: /api/v1

1. Platform Tier:
   /api/v1/platform/tenants
   /api/v1/platform/tenants/:tenantId/status

2. Identity & Global Context Tier:
   /api/v1/auth/*                    # Better Auth catch-all (login, signup, session)
   /api/v1/me                        # Current authenticated user profile
   /api/v1/me/memberships            # List of user's active tenant memberships

3. Tenant-Scoped Operational Tier:
   /api/v1/tenants/:tenantSlug/...   # All tenant-owned resources
```

### Route Design Rules:
- **Plural Nouns:** Use plural nouns for resource collections (`/courses`, `/members`, `/quizzes`).
- **Kebab-Case:** Path segments use lowercase kebab-case (`/lesson-progress`, `/attempt-answers`).
- **Sub-Resources:** Model parent-child hierarchies naturally:
  - Course Modules: `/tenants/:tenantSlug/courses/:courseId/modules`
  - Module Lessons: `/tenants/:tenantSlug/modules/:moduleId/lessons`
  - Quiz Questions: `/tenants/:tenantSlug/quizzes/:quizId/questions`
- **State Transition Verbs:** Use explicit `POST` sub-actions for business state transitions rather than ambiguous patch updates:
  - ✅ `POST /tenants/:tenantSlug/courses/:courseId/publish`
  - ✅ `POST /tenants/:tenantSlug/quizzes/:quizId/attempts`
  - ✅ `POST /tenants/:tenantSlug/attempts/:attemptId/submit`
  - ❌ `PATCH /tenants/:tenantSlug/courses/:courseId` (with `{ isPublished: true }`)

---

## 2. HTTP Methods & Status Code Semantics

| HTTP Method | Purpose | Typical Success Status Code | Idempotent? |
| :--- | :--- | :--- | :---: |
| **`GET`** | Retrieve resource or collection | `200 OK` | Yes |
| **`POST`** | Create a new resource or execute a state transition | `201 Created` or `200 OK` | No |
| **`PATCH`** | Partial update of an existing resource | `200 OK` | Yes |
| **`PUT`** | Complete replacement or idempotent upsert | `200 OK` | Yes |
| **`DELETE`**| Soft-delete or archive an existing resource | `200 OK` or `204 No Content` | Yes |

### Error Status Codes:
- **`400 Bad Request`:** Malformed request, JSON syntax error, or Zod schema validation failure.
- **`401 Unauthorized`:** Session cookie missing, expired, or invalid.
- **`403 Forbidden`:** Authenticated user lacks permission (insufficient role or resource ownership).
- **`404 Not Found`:** Resource does not exist **OR belongs to another organization** (preserves tenant isolation).
- **`409 Conflict`:** Unique constraint violation (e.g. duplicate course slug or already enrolled).
- **`422 Unprocessable Entity`:** Syntactically valid request violating domain business rules (e.g., publishing a course with zero lessons).
- **`500 Internal Server Error`:** Unhandled server error. Error stack is redacted in responses.

---

## 3. Standard Response Envelopes

### 3.1 Single Resource Success Response
```json
{
  "data": {
    "id": "c1a2b3c4-d5e6-7f8a-9b0c-1d2e3f4a5b6c",
    "title": "Introduction to Quantum Mechanics",
    "slug": "intro-quantum-mechanics",
    "status": "PUBLISHED",
    "createdAt": "2026-10-23T22:00:00.000Z"
  }
}
```

### 3.2 Collection Response with Standard Pagination
```json
{
  "data": [
    {
      "id": "c1a2b3c4-d5e6-7f8a-9b0c-1d2e3f4a5b6c",
      "title": "Introduction to Quantum Mechanics",
      "slug": "intro-quantum-mechanics",
      "status": "PUBLISHED"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 20,
    "totalItems": 45,
    "totalPages": 3,
    "hasNextPage": true,
    "hasPrevPage": false
  }
}
```

### 3.3 Standardized Error Response Envelope
Every error response returns a structured JSON envelope containing a machine-readable code, a human-readable message, optional field-level validation details, and a correlation tracking ID:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The request payload failed validation checks.",
    "correlationId": "req_01JC8XYZ9876543210ABCDEF",
    "details": [
      {
        "field": "title",
        "message": "Title must be between 3 and 255 characters long."
      },
      {
        "field": "passingScore",
        "message": "Passing score must be an integer between 0 and 100."
      }
    ]
  }
}
```

---

## 4. Query Parameter Standards: Pagination, Sorting, Filtering, & Search

### 4.1 Pagination Parameters
All collection list routes support standard offset pagination:
- `page` (integer, default: `1`, minimum: `1`)
- `limit` (integer, default: `20`, maximum: `100`)

### 4.2 Sorting Parameters
Sorting follows explicit parameter names:
- `sort_by` (string, allowed fields whitelist: `createdAt`, `title`, `sortOrder`)
- `order` (string: `asc` or `desc`, default: `desc`)

*Example:* `GET /api/v1/tenants/northstar/courses?sort_by=title&order=asc`

### 4.3 Filtering & Search
- Exact filters use field equality: `?status=PUBLISHED&role=INSTRUCTOR`
- Full-text or substring search uses the `q` or `search` parameter: `?search=quantum`

---

## 5. OpenAPI 3.1 & Scalar Documentation Standards

All Fastify routes are documented using `fastify-type-provider-zod` and automatically aggregated via `@fastify/swagger` and `@scalar/fastify-api-reference`.

### Route Definition Requirements:
Every route must declare:
1. `tags` (grouping by domain: `Catalog`, `Enrollment`, `Assessment`)
2. `summary` (concise human-readable description)
3. `description` (detailed technical explanation and security requirements)
4. `response` schema definition for all returned HTTP codes (`200`, `400`, `401`, `404`)

```typescript
// apps/api/src/modules/catalog/routes.ts
import { FastifyInstance } from "fastify";
import { ZodTypeProvider } from "fastify-type-provider-zod";
import { CreateCourseSchema, CourseResponseSchema, ErrorResponseSchema } from "@learnsphere/contracts";

export async function catalogRoutes(fastify: FastifyInstance) {
  fastify.withTypeProvider<ZodTypeProvider>().post(
    "/courses",
    {
      schema: {
        tags: ["Catalog"],
        summary: "Create a new course",
        description: "Creates a draft course in the currently active organization.",
        body: CreateCourseSchema,
        response: {
          201: CourseResponseSchema,
          400: ErrorResponseSchema,
          404: ErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      // Controller logic
    }
  );
}
```

Interactive API documentation is accessible locally at `http://localhost:4000/docs`.
