import { randomUUID } from 'node:crypto';
import { db, notifications } from '@learnsphere/db';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../../src/app';
import { type TestUserSession, createTestUser } from '../../helpers/test-auth';

describe('Notifications System Integration (SCR-NOTIF-01)', () => {
  let app: FastifyInstance;
  let ownerA: TestUserSession;
  let studentA: TestUserSession;
  let userB: TestUserSession;

  const slugA = `tenant-notif-a-${Date.now()}`;
  let tenantAId: string;
  let notif1Id: string;
  let notif2Id: string;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();

    ownerA = await createTestUser({
      email: `owner-notif-${Date.now()}@test.com`,
      name: 'Owner Notif A',
    });
    studentA = await createTestUser({
      email: `student-notif-${Date.now()}@test.com`,
      name: 'Student Notif A',
    });
    userB = await createTestUser({
      email: `user-b-${Date.now()}@test.com`,
      name: 'External User B',
    });

    // 1. Create Organization A
    const orgRes = await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: ownerA.authHeader },
      payload: { name: 'Notification Academy', slug: slugA },
    });
    const orgData = JSON.parse(orgRes.payload);
    tenantAId = orgData.id;

    // 2. Add Student A to Org A
    const inviteRes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/members/invite`,
      headers: { authorization: ownerA.authHeader },
      payload: { email: studentA.user.email, role: 'STUDENT' },
    });
    const { token } = JSON.parse(inviteRes.payload);
    await app.inject({
      method: 'POST',
      url: '/api/v1/invitations/accept',
      headers: { authorization: studentA.authHeader },
      payload: { token },
    });

    // 3. Seed notifications directly
    notif1Id = randomUUID();
    notif2Id = randomUUID();

    await db.insert(notifications).values([
      {
        id: notif1Id,
        userId: studentA.user.id,
        tenantId: tenantAId,
        type: 'ACADEMIC',
        title: 'Course Enrollment Confirmed',
        message: 'Welcome to Advanced TypeScript!',
        linkUrl: `/t/${slugA}/courses/test-course`,
        resourceType: 'COURSE',
        resourceId: 'test-course',
        isRead: false,
      },
      {
        id: notif2Id,
        userId: studentA.user.id,
        tenantId: tenantAId,
        type: 'ANNOUNCEMENT',
        title: 'Campus Maintenance',
        message: 'Scheduled downtime on Sunday midnight.',
        linkUrl: `/t/${slugA}/announcements/123`,
        resourceType: 'ANNOUNCEMENT',
        isRead: false,
      },
    ]);
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('1. Fetches unread count and notifications list for active student in tenant', async () => {
    const countRes = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/notifications/unread-count`,
      headers: { authorization: studentA.authHeader },
    });
    expect(countRes.statusCode).toBe(200);
    const countData = JSON.parse(countRes.payload);
    expect(countData.count).toBeGreaterThanOrEqual(2);

    const listRes = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/notifications?status=UNREAD`,
      headers: { authorization: studentA.authHeader },
    });
    expect(listRes.statusCode).toBe(200);
    const listData = JSON.parse(listRes.payload) as {
      items: Array<{ id: string }>;
      unreadCount: number;
    };
    expect(listData.items.length).toBeGreaterThanOrEqual(2);
    expect(listData.unreadCount).toBeGreaterThanOrEqual(2);
    expect(listData.items.some((n) => n.id === notif1Id)).toBe(true);
  });

  it('2. Filters notifications by category type (ACADEMIC vs ANNOUNCEMENT)', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/notifications?type=ACADEMIC`,
      headers: { authorization: studentA.authHeader },
    });
    expect(res.statusCode).toBe(200);
    const data = JSON.parse(res.payload) as { items: Array<{ type: string }> };
    expect(data.items.length).toBeGreaterThanOrEqual(1);
    expect(data.items.every((n) => n.type === 'ACADEMIC')).toBe(true);
  });

  it('3. Marks single notification as read', async () => {
    const markRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/notifications/${notif1Id}/read`,
      headers: { authorization: studentA.authHeader },
    });
    expect(markRes.statusCode).toBe(200);
    const markData = JSON.parse(markRes.payload);
    expect(markData.isRead).toBe(true);
    expect(markData.readAt).toBeDefined();

    // Verify unread count decreases
    const countRes = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/notifications/unread-count`,
      headers: { authorization: studentA.authHeader },
    });
    const countData = JSON.parse(countRes.payload);
    expect(countData.count).toBe(1);
  });

  it('4. Marks all notifications as read in tenant', async () => {
    const markAllRes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/notifications/mark-all-read`,
      headers: { authorization: studentA.authHeader },
    });
    expect(markAllRes.statusCode).toBe(200);
    const markAllData = JSON.parse(markAllRes.payload);
    expect(markAllData.updatedCount).toBeGreaterThanOrEqual(1);

    const countRes = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/notifications/unread-count`,
      headers: { authorization: studentA.authHeader },
    });
    const countData = JSON.parse(countRes.payload);
    expect(countData.count).toBe(0);
  });

  it('5. Global user notifications feed retrieves notices across tenant workspaces', async () => {
    const globalRes = await app.inject({
      method: 'GET',
      url: '/api/v1/notifications',
      headers: { authorization: studentA.authHeader },
    });
    expect(globalRes.statusCode).toBe(200);
    const globalData = JSON.parse(globalRes.payload) as { items: Array<{ id: string }> };
    expect(globalData.items.length).toBeGreaterThanOrEqual(2);
    expect(globalData.items.some((n) => n.id === notif1Id)).toBe(true);
  });

  it('6. Strict Tenant Isolation: User B cannot see or manipulate Student A notifications', async () => {
    // User B tries to view notifications in Tenant A (not a member -> 404)
    const listRes = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/notifications`,
      headers: { authorization: userB.authHeader },
    });
    expect(listRes.statusCode).toBe(404);

    // User B tries to mark Student A notification as read in global feed -> 404
    const markRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/notifications/${notif1Id}/read`,
      headers: { authorization: userB.authHeader },
    });
    expect(markRes.statusCode).toBe(404);
  });

  it('7. Marks single notification as read via global /notifications/:notificationId/read and denies cross-user access', async () => {
    const freshNotifId = randomUUID();
    await db.insert(notifications).values({
      id: freshNotifId,
      userId: studentA.user.id,
      tenantId: tenantAId,
      type: 'SYSTEM',
      title: 'Global Feed Read Check',
      message: 'Testing global mark-read endpoint',
      isRead: false,
    });

    // External user B cannot mark Student A notification as read
    const idorRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/notifications/${freshNotifId}/read`,
      headers: { authorization: userB.authHeader },
    });
    expect(idorRes.statusCode).toBe(404);

    // Owner Student A marks notification as read globally
    const okRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/notifications/${freshNotifId}/read`,
      headers: { authorization: studentA.authHeader },
    });
    expect(okRes.statusCode).toBe(200);
    const body = JSON.parse(okRes.payload);
    expect(body.id).toBe(freshNotifId);
    expect(body.isRead).toBe(true);
  });
});
