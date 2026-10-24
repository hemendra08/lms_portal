import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import { checkDatabaseConnection } from '@learnsphere/db';
import { HealthResponseSchema } from '@learnsphere/shared';
import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import {
  type ZodTypeProvider,
  serializerCompiler,
  validatorCompiler,
} from 'fastify-type-provider-zod';

const startTime = Date.now();

export async function buildApp(opts: FastifyServerOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({
    logger:
      process.env.NODE_ENV === 'test'
        ? false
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
    origin: process.env.CLIENT_URL || 'http://localhost:3000',
    credentials: true,
  });
  await app.register(cookie, {
    secret: process.env.BETTER_AUTH_SECRET || 'development_secret_key_at_least_32_characters_long',
  });

  // Root endpoint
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

  return app;
}
