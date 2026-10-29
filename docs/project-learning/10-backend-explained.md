# 10 — Backend Architecture Masterclass: Fastify 5 & Modular Monolith

> **Audience:** Senior Backend Engineers, API Designers, and Staff Software Architects  
> **Source of Truth:** Verified directly from `apps/api/src/app.ts`, `apps/api/src/hooks/`, and `apps/api/src/modules/`.

---

## 1. Fastify Request Lifecycle Deep Dive

Fastify operates as a deterministic, asynchronous execution pipeline. Every HTTP request entering port 4000 flows through this precise sequence:

```mermaid
flowchart TD
    TCP["Incoming TCP Connection"] --> onRequest["1. onRequest Hook\n(Session Authentication)"]
    onRequest --> preParsing["2. preParsing Hook"]
    preParsing --> parseBody["3. Parse Request Body\n(JSON / Multipart)"]
    parseBody --> preValidation["4. preValidation Hook"]
    preValidation --> zodValidation["5. Schema Validation\n(Zod Type Provider)"]
    zodValidation -->|Validation Failed| Err400["400 Bad Request\n(Structured Zod Error)"]
    zodValidation -->|Valid| preHandler["6. preHandler Hook\n(verifyTenantContext)"]
    preHandler -->|Cross-Tenant / Inactive| Err404["404 Not Found\n(IDOR Defense)"]
    preHandler -->|Valid| Handler["7. Route Handler\n(Domain Policies & Drizzle Queries)"]
    Handler --> preSerialization["8. preSerialization Hook"]
    preSerialization --> onSend["9. onSend Hook"]
    onSend --> onResponse["10. onResponse Hook\n(Pino Log Request Duration)"]
    onResponse --> Client["Response sent to Client"]
```

---

## 2. Plugin Architecture & Encapsulation

Fastify's superpower is its **encapsulated plugin system**:
- Code is registered via `app.register(plugin, options)`.
- Plugins can be globally shared or locally scoped with route prefixes (`{ prefix: '/api/v1' }`).

In [`apps/api/src/app.ts`](file:///c:/Users/hemen/OneDrive/Desktop/Resume-Project/LMS/apps/api/src/app.ts):
```typescript
// 1. Security & Transport Plugins
await app.register(helmet, { contentSecurityPolicy: false });
await app.register(cors, {
  origin: process.env.CLIENT_URL || 'http://localhost:3000',
  credentials: true,
});
await app.register(cookie, { secret: process.env.BETTER_AUTH_SECRET });
await app.register(multipart, { limits: { fileSize: 25 * 1024 * 1024 } });

// 2. OpenAPI & Scalar Documentation Plugins
await app.register(fastifySwagger, { ... });
await app.register(scalarFastifyApiReference, {
  routePrefix: '/docs',
  configuration: { theme: 'purple', title: 'LearnSphere API Reference' },
});

// 3. Domain Route Modules
await app.register(tenancyRoutes, { prefix: '/api/v1' });
await app.register(courseRoutes, { prefix: '/api/v1' });
await app.register(curriculumRoutes, { prefix: '/api/v1' });
await app.register(resourceRoutes, { prefix: '/api/v1' });
await app.register(enrollmentRoutes, { prefix: '/api/v1' });
await app.register(progressRoutes, { prefix: '/api/v1' });
await app.register(quizRoutes, { prefix: '/api/v1' });
await app.register(attemptRoutes, { prefix: '/api/v1' });
await app.register(assignmentRoutes, { prefix: '/api/v1' });
await app.register(instructorDashboardRoutes, { prefix: '/api/v1' });
```

---

## 3. Perimeter Validation via `fastify-type-provider-zod`

Rather than manually checking `if (!req.body.title)` inside route handlers, Fastify automatically compiles and validates incoming payloads using Zod:

```typescript
app.post(
  '/t/:tenantSlug/courses',
  {
    preHandler: [verifyTenantContext],
    schema: {
      summary: 'Create a new course in the active tenant',
      tags: ['Catalog'],
      params: z.object({ tenantSlug: z.string() }),
      body: CreateCourseSchema,
      response: {
        201: CourseResponseSchema,
        400: ApiErrorResponseSchema,
        401: ApiErrorResponseSchema,
        403: ApiErrorResponseSchema,
        404: ApiErrorResponseSchema,
      },
    },
  },
  async (request, reply) => {
    // TypeScript automatically infers request.body type from CreateCourseSchema!
    const { title, slug, category, capacity } = request.body;
    ...
  }
);
```

### Benefits:
1. **Zero Boilerplate:** Compile-time static TypeScript types are inferred directly from the runtime Zod schema.
2. **Automatic OpenAPI Generation:** `@fastify/swagger` and `jsonSchemaTransform` convert Zod schemas directly into OpenAPI 3.1 specifications.
3. **Interactive Documentation:** Anyone can visit `http://localhost:4000/docs` to see the live Scalar interactive API documentation with mock requests and response models.

---

## 4. Standardized HTTP Status Codes & Error Conventions

LearnSphere follows strict REST and security conventions for HTTP status codes:

| Status Code | Meaning | When Used in LearnSphere |
| :--- | :--- | :--- |
| **`200 OK`** | Success with body | GET queries, successful updates (PUT/PATCH), quiz submissions |
| **`201 Created`** | Resource created | POST requests creating an organization, course, lesson, or quiz attempt |
| **`204 No Content`** | Success with no body | DELETE endpoints (e.g. deleting a draft course or section) |
| **`400 Bad Request`** | Validation or state failure | Malformed input payload, or attempting to submit an expired quiz |
| **`401 Unauthorized`** | Authentication missing | Missing or invalid Better Auth session token / cookie |
| **`403 Forbidden`** | Role permission denied | Student attempting to create a course; unassigned instructor editing another's course |
| **`404 Not Found`** | Resource not found / IDOR defense | Nonexistent resource, OR resource belonging to another tenant |
| **`409 Conflict`** | Unique constraint collision | Duplicate organization slug, duplicate course enrollment |
| **`500 Server Error`** | Uncaught internal error | Database crash, unhandled runtime exception |

### Structured Error DTO:
Every error response emitted across the API conforms to the standardized `ApiErrorResponseSchema`:
```json
{
  "code": "SLUG_ALREADY_EXISTS",
  "message": "The organization slug \"apex\" is already taken.",
  "errors": [
    { "field": "slug", "message": "Slug must contain only lowercase letters and dashes" }
  ]
}
```

---

## 5. Structured Logging with Pino

Standard `console.log` is synchronous in Node.js and can block the event loop under heavy load. Fastify uses **Pino**, the fastest structured JSON logger in the Node.js ecosystem:
- In production, Pino emits raw, single-line JSON streams optimized for log aggregators (Datadog, Loki, CloudWatch).
- In development, `pino-pretty` colorizes output for human inspection.
- In automated test runs (`NODE_ENV === 'test'`), logger is disabled (`logger: false`) to keep test logs pristine and fast.

> [!CAUTION]
> **Data Privacy Directives:** Passwords, session tokens, and cryptographic secrets are strictly excluded from Pino log statements.

---

## 6. Summary & Next Step

You now understand:
- Fastify's 10-step request lifecycle.
- How plugin encapsulation keeps route modules isolated and maintainable.
- How `fastify-type-provider-zod` derives static types and interactive Scalar OpenAPI documentation.
- Standardized HTTP status codes and structured error conventions.

To see how individual educational LMS modules are built on top of this backend, proceed to [`11-course-and-content-flows.md`](./11-course-and-content-flows.md)!
