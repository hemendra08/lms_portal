import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';

describe('Fastify API Foundation & Health Check', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET / returns active API metadata', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/',
    });

    expect(response.statusCode).toBe(200);
    const body = JSON.parse(response.payload);
    expect(body.name).toBe('LearnSphere API');
    expect(body.status).toBe('active');
  });

  it('GET /health returns valid health check payload structure', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/health',
    });

    // Expect either 200 (if local db reachable) or 503 (if db down) with valid schema
    expect([200, 503]).toContain(response.statusCode);
    const body = JSON.parse(response.payload);
    expect(body.timestamp).toBeDefined();
    expect(body.uptime).toBeGreaterThanOrEqual(0);
    expect(body.database).toBeDefined();
    expect(['connected', 'disconnected']).toContain(body.database.status);
    expect(body.version).toBe('0.1.0');
  });

  it('GET /docs serves interactive Scalar OpenAPI documentation (API-002)', async () => {
    // Scalar redirects /docs to /docs/ with 301, and serves HTML on /docs/
    const redirectResponse = await app.inject({
      method: 'GET',
      url: '/docs',
    });
    expect([200, 301]).toContain(redirectResponse.statusCode);

    const response = await app.inject({
      method: 'GET',
      url: '/docs/',
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toContain('text/html');
    expect(response.payload).toContain('LearnSphere API');
  });
});
