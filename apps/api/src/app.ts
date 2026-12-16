import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import fastifySwagger from '@fastify/swagger';
import { checkDatabaseConnection } from '@learnsphere/db';
import { HealthResponseSchema } from '@learnsphere/shared';
import { fromNodeHeaders } from 'better-auth/node';
import Fastify, {
  type FastifyInstance,
  type FastifyReply,
  type FastifyRequest,
  type FastifyServerOptions,
} from 'fastify';
import {
  type ZodTypeProvider,
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
} from 'fastify-type-provider-zod';
import { authSecret, rateLimitConfig } from './config.js';
import { authenticateSession } from './hooks/auth-context.js';
import { assignmentRoutes } from './modules/assessment/routes/assignments.js';
import { attemptRoutes } from './modules/assessment/routes/attempts.js';
import { quizRoutes } from './modules/assessment/routes/quizzes.js';
import { courseRoutes } from './modules/catalog/routes/courses.js';
import { curriculumRoutes } from './modules/catalog/routes/curriculum.js';
import { resourceRoutes } from './modules/catalog/routes/resources.js';
import { enrollmentRoutes } from './modules/enrollment/routes/enrollment.js';
import { progressRoutes } from './modules/enrollment/routes/progress.js';
import { instructorDashboardRoutes } from './modules/instructor/routes/dashboard.js';
import { announcementRoutes } from './modules/notifications/routes/announcements.js';
import { notificationRoutes } from './modules/notifications/routes/notifications.js';
import { notificationPreferencesRoutes } from './modules/notifications/routes/preferences.js';
import { analyticsRoutes } from './modules/tenancy/routes/analytics.js';
import { discoveryRoutes } from './modules/tenancy/routes/discovery.js';
import { membershipRequestRoutes } from './modules/tenancy/routes/requests.js';
import { tenancyRoutes } from './modules/tenancy/routes/tenants.js';
import { auth } from './plugins/auth.js';

const startTime = Date.now();

export async function buildApp(opts: FastifyServerOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({
    logger:
      process.env.NODE_ENV === 'test'
        ? false
        : process.env.NODE_ENV === 'production'
          ? true
          : {
              transport: {
                target: 'pino-pretty',
                options: { colorize: true },
              },
            },
    ...opts,
  }).withTypeProvider<ZodTypeProvider>();

  // Set Zod compilers
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  // Security & Middleware Plugins
  await app.register(helmet, { contentSecurityPolicy: false });
  await app.register(cors, {
    origin: (process.env.CLIENT_URL || 'http://localhost:3000').replace(/\/+$/, ''),
    credentials: true,
  });
  await app.register(cookie, {
    secret: authSecret,
  });
  await app.register(rateLimit, {
    global: false,
  });
  await app.register(multipart, {
    limits: {
      fileSize: 25 * 1024 * 1024, // 25 MB max
    },
  });

  // OpenAPI Swagger specification generator
  await app.register(fastifySwagger, {
    openapi: {
      info: {
        title: 'LearnSphere API',
        description: 'Advanced Multi-Tenant LMS REST API with strict tenant isolation',
        version: '0.1.0',
      },
      servers: [
        {
          url: 'http://localhost:4000',
          description: 'Local Development Server',
        },
      ],
      tags: [
        { name: 'System', description: 'System health and diagnostics' },
        { name: 'Tenancy', description: 'Organizations, memberships, and invitations' },
        { name: 'Catalog', description: 'Course and curriculum management' },
        { name: 'Enrollment', description: 'Learner enrollment and progress tracking' },
        { name: 'Assessment', description: 'Quizzes, assignments, and grading' },
        { name: 'Instructor', description: 'Instructor analytics and student rosters' },
        { name: 'Notifications', description: 'In-app notifications, announcements, and preferences' },
      ],
    },
    transform: jsonSchemaTransform,
  });

  // Scalar interactive API reference documentation (disabled in production)
  if (process.env.NODE_ENV !== 'production') {
    const { default: scalarFastifyApiReference } = await import('@scalar/fastify-api-reference');
    await app.register(scalarFastifyApiReference, {
      routePrefix: '/docs',
      configuration: {
        theme: 'purple',
        title: 'LearnSphere API Reference',
      },
    });
  }

  // Global Session Authentication Hook
  app.addHook('onRequest', authenticateSession);

  // Mount Better Auth Native Handler (rate-limit POST auth actions)
  async function handleBetterAuth(request: FastifyRequest, reply: FastifyReply) {
    try {
      const protoHeader = request.headers['x-forwarded-proto'];
      const proto = Array.isArray(protoHeader) ? protoHeader[0] : protoHeader || 'http';
      const url = new URL(request.url, `${proto}://${request.headers.host || 'localhost:4000'}`);
      const headers = fromNodeHeaders(request.headers);
      const req = new Request(url.toString(), {
        method: request.method,
        headers,
        ...(request.body && ['POST', 'PUT', 'PATCH'].includes(request.method)
          ? { body: JSON.stringify(request.body) }
          : {}),
      });

      const response = await auth.handler(req);
      reply.status(response.status);

      const setCookies = response.headers.getSetCookie?.() || [];
      response.headers.forEach((value, key) => {
        if (key.toLowerCase() !== 'set-cookie') {
          reply.header(key, value);
        }
      });
      if (setCookies.length > 0) {
        reply.header('set-cookie', setCookies);
      }

      const responseData = response.body ? await response.text() : null;
      return reply.send(responseData);
    } catch (error) {
      request.log.error(error);
      return reply.status(500).send({ error: 'Internal Server Error' });
    }
  }

  app.route({
    method: 'GET',
    url: '/api/auth/*',
    handler: handleBetterAuth,
  });

  app.route({
    method: 'POST',
    url: '/api/auth/*',
    config: {
      rateLimit: {
        max: rateLimitConfig.authMax,
        timeWindow: rateLimitConfig.authWindowMs,
      },
    },
    handler: handleBetterAuth,
  });

  // Root metadata endpoint
  app.get('/', async () => {
    return {
      name: 'LearnSphere API',
      version: '0.1.0',
      status: 'active',
      docs: '/docs',
    };
  });

  // System Health Check Endpoint
  app.get(
    '/health',
    {
      schema: {
        description: 'Comprehensive system and database health check',
        tags: ['System'],
        response: {
          200: HealthResponseSchema,
          503: HealthResponseSchema,
        },
      },
    },
    async (_request, reply) => {
      const dbHealth = await checkDatabaseConnection();
      const uptime = Math.round((Date.now() - startTime) / 1000);
      const isHealthy = dbHealth.connected;

      const response = {
        status: isHealthy ? ('ok' as const) : ('degraded' as const),
        timestamp: new Date().toISOString(),
        uptime,
        environment: process.env.NODE_ENV || 'development',
        database: {
          status: dbHealth.connected ? ('connected' as const) : ('disconnected' as const),
          latencyMs: dbHealth.latencyMs,
        },
        version: '0.1.0',
      };

      if (!isHealthy) {
        return reply.status(503).send(response);
      }

      return reply.status(200).send(response);
    },
  );

  // Mount Tenancy & Organization Module
  await app.register(tenancyRoutes, { prefix: '/api/v1' });
  await app.register(discoveryRoutes, { prefix: '/api/v1' });
  await app.register(membershipRequestRoutes, { prefix: '/api/v1' });
  await app.register(analyticsRoutes, { prefix: '/api/v1' });

  // Mount Course Catalog Module
  await app.register(courseRoutes, { prefix: '/api/v1' });

  // Mount Course Curriculum Builder Module
  await app.register(curriculumRoutes, { prefix: '/api/v1' });

  // Mount Course Resources & Local Media Module
  await app.register(resourceRoutes, { prefix: '/api/v1' });

  // Mount Course Enrollment & Access Control Module
  await app.register(enrollmentRoutes, { prefix: '/api/v1' });

  // Mount Student Learning & Progress Module
  await app.register(progressRoutes, { prefix: '/api/v1' });

  // Mount Assessment & Quiz Builder Module
  await app.register(quizRoutes, { prefix: '/api/v1' });
  await app.register(attemptRoutes, { prefix: '/api/v1' });
  await app.register(assignmentRoutes, { prefix: '/api/v1' });

  // Mount Instructor Dashboard Module
  await app.register(instructorDashboardRoutes, { prefix: '/api/v1' });

  // Mount Notifications & Announcements Module
  await app.register(notificationRoutes, { prefix: '/api/v1' });
  await app.register(announcementRoutes, { prefix: '/api/v1' });
  await app.register(notificationPreferencesRoutes, { prefix: '/api/v1' });

  return app;
}

let cachedApp: Promise<FastifyInstance> | null = null;

/**
 * Default handler for Vercel's Fastify entrypoint detector (src/app.ts).
 */
export default async function handler(
  req: import('node:http').IncomingMessage,
  res: import('node:http').ServerResponse,
): Promise<void> {
  if (!cachedApp) {
    cachedApp = buildApp().then(async (app) => {
      await app.ready();
      return app;
    });
  }
  const app = await cachedApp;
  app.server.emit('request', req, res);
}
