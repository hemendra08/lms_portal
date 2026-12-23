import { db } from '@learnsphere/db';
import { users, verifications } from '@learnsphere/db/schema';
import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../../src/app';

describe('Better Auth Email OTP Verification & Password Reset', () => {
  let app: FastifyInstance;
  const testEmail = `otp-test-${Date.now()}@example.com`;
  const initialPassword = 'Password123!';
  const updatedPassword = 'NewPassword456!';

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await db
      .delete(verifications)
      .where(eq(verifications.identifier, `email-verification-otp-${testEmail}`));
    await db
      .delete(verifications)
      .where(eq(verifications.identifier, `forget-password-otp-${testEmail}`));
    await db.delete(users).where(eq(users.email, testEmail));
    await app.close();
  });

  it('stores 6-digit verification OTP in verifications table and verifies email', async () => {
    const signUpRes = await app.inject({
      method: 'POST',
      url: '/api/auth/sign-up/email',
      payload: {
        name: 'OTP Test User',
        email: testEmail,
        password: initialPassword,
      },
    });
    expect(signUpRes.statusCode).toBe(200);

    const [row] = await db
      .select()
      .from(verifications)
      .where(eq(verifications.identifier, `email-verification-otp-${testEmail}`));

    expect(row).toBeDefined();
    const otp = row.value.split(':')[0];
    expect(otp).toMatch(/^\d{6}$/);

    const verifyRes = await app.inject({
      method: 'POST',
      url: '/api/auth/email-otp/verify-email',
      payload: {
        email: testEmail,
        otp,
      },
    });
    expect(verifyRes.statusCode).toBe(200);

    const [user] = await db.select().from(users).where(eq(users.email, testEmail));
    expect(user.emailVerified).toBe(true);
  });

  it('stores 6-digit password reset OTP in verifications table and resets password', async () => {
    const reqResetRes = await app.inject({
      method: 'POST',
      url: '/api/auth/email-otp/request-password-reset',
      payload: { email: testEmail },
    });
    expect(reqResetRes.statusCode).toBe(200);

    const [row] = await db
      .select()
      .from(verifications)
      .where(eq(verifications.identifier, `forget-password-otp-${testEmail}`));

    expect(row).toBeDefined();
    const otp = row.value.split(':')[0];
    expect(otp).toMatch(/^\d{6}$/);

    const resetRes = await app.inject({
      method: 'POST',
      url: '/api/auth/email-otp/reset-password',
      payload: {
        email: testEmail,
        otp,
        password: updatedPassword,
      },
    });
    expect(resetRes.statusCode).toBe(200);

    const signInRes = await app.inject({
      method: 'POST',
      url: '/api/auth/sign-in/email',
      payload: {
        email: testEmail,
        password: updatedPassword,
      },
    });
    expect(signInRes.statusCode).toBe(200);
  });
});
