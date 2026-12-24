import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../../src/app';
import { resolveAuthSecret } from '../../../src/config';
import { createTestUser } from '../../helpers/test-auth';

describe('Security Hardening - Secret Validation & Rate Limiting (Tasks D & E)', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('Task D: throws in production when BETTER_AUTH_SECRET is missing or too short', () => {
    expect(() => resolveAuthSecret({ NODE_ENV: 'production' })).toThrow(
      /BETTER_AUTH_SECRET must be set/,
    );
    expect(() =>
      resolveAuthSecret({ NODE_ENV: 'production', BETTER_AUTH_SECRET: 'too-short-secret' }),
    ).toThrow(/BETTER_AUTH_SECRET must be set/);

    const validSecret = 'a'.repeat(32);
    expect(resolveAuthSecret({ NODE_ENV: 'production', BETTER_AUTH_SECRET: validSecret })).toBe(
      validSecret,
    );
  });

  it('Task E: returns 429 Too Many Requests on the 11th sign-in attempt within the window', async () => {
    let lastStatus = 0;

    for (let i = 1; i <= 11; i++) {
      const res = await app.inject({
        method: 'POST',
        url: '/api/auth/sign-in/email',
        payload: {
          email: `ratelimit-test-${i}@example.com`,
          password: 'WrongPassword123!',
        },
      });
      lastStatus = res.statusCode;

      if (i <= 10) {
        expect(res.statusCode).not.toBe(429);
      }
    }

    expect(lastStatus).toBe(429);
  });

  it('authenticates sessions via __Secure-better-auth.session_token production cookie', async () => {
    const userSession = await createTestUser({
      email: `secure-cookie-${Date.now()}@example.com`,
      name: 'Secure Cookie User',
    });

    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/users/me/organizations',
      headers: {
        cookie: `__Secure-better-auth.session_token=${userSession.token}.dummySignature`,
      },
    });
    expect(res.statusCode).toBe(200);
    expect(Array.isArray(JSON.parse(res.payload))).toBe(true);
  });
});
