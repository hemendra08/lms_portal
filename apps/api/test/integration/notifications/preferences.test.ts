import { db, notifications } from '@learnsphere/db';
import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../../src/app';
import { dispatchNotification } from '../../../src/modules/notifications/services/notification-service';
import { type TestUserSession, createTestUser } from '../../helpers/test-auth';

describe('Notification Preferences Integration (SCR-PREF-01)', () => {
  let app: FastifyInstance;
  let testUser: TestUserSession;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();

    testUser = await createTestUser({
      email: `pref-user-${Date.now()}@test.com`,
      name: 'Preference User',
    });
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('1. Returns default system preferences (all enabled) when no record exists', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/users/me/notification-preferences',
      headers: { authorization: testUser.authHeader },
    });

    expect(res.statusCode).toBe(200);
    const data = JSON.parse(res.payload);
    expect(data.userId).toBe(testUser.user.id);
    expect(data.emailAlerts).toBe(true);
    expect(data.announcements).toBe(true);
    expect(data.assignmentUpdates).toBe(true);
    expect(data.quizResults).toBe(true);
    expect(data.courseEnrollments).toBe(true);
  });

  it('2. Updates notification preferences to disable quizResults and emailAlerts', async () => {
    const patchRes = await app.inject({
      method: 'PATCH',
      url: '/api/v1/users/me/notification-preferences',
      headers: { authorization: testUser.authHeader },
      payload: {
        quizResults: false,
        emailAlerts: false,
      },
    });

    expect(patchRes.statusCode).toBe(200);
    const updated = JSON.parse(patchRes.payload);
    expect(updated.quizResults).toBe(false);
    expect(updated.emailAlerts).toBe(false);
    expect(updated.announcements).toBe(true); // Untouched remains true

    // Verify persistence via GET
    const getRes = await app.inject({
      method: 'GET',
      url: '/api/v1/users/me/notification-preferences',
      headers: { authorization: testUser.authHeader },
    });
    expect(getRes.statusCode).toBe(200);
    const persisted = JSON.parse(getRes.payload);
    expect(persisted.quizResults).toBe(false);
    expect(persisted.emailAlerts).toBe(false);
  });

  it('3. Suppresses optional notification category when disabled by user', async () => {
    const noticeId = await dispatchNotification({
      userId: testUser.user.id,
      type: 'ACADEMIC',
      title: 'Quiz Evaluated',
      message: 'You scored 90% on Midterm Quiz',
      preferenceCategory: 'quizResults', // Suppressed by preferences!
    });

    // Should return null and not create record
    expect(noticeId).toBeNull();

    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, testUser.user.id));
    expect(rows.some((r) => r.title === 'Quiz Evaluated')).toBe(false);
  });

  it('4. Mandatory security & membership notifications bypass preference suppressions', async () => {
    const mandatoryId = await dispatchNotification({
      userId: testUser.user.id,
      type: 'MEMBERSHIP',
      title: 'Security Alert: Password Changed',
      message: 'Your account security credentials were updated.',
      // No preference category -> mandatory non-suppressible
    });

    expect(mandatoryId).not.toBeNull();
    if (!mandatoryId) return;

    const [saved] = await db
      .select()
      .from(notifications)
      .where(eq(notifications.id, mandatoryId));
    expect(saved).toBeDefined();
    expect(saved.title).toBe('Security Alert: Password Changed');
  });
});
