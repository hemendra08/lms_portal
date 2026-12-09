import { db, users } from '@learnsphere/db';
import { parseCsv } from '@learnsphere/shared';
import { inArray } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../../src/app';
import { type TestUserSession, createTestUser } from '../../helpers/test-auth';

describe('Tenancy - Bulk Member CSV Import & Roster Export', () => {
  let app: FastifyInstance;
  let ownerA: TestUserSession;
  let adminA: TestUserSession;
  let studentA: TestUserSession;
  let ownerB: TestUserSession;

  const slugA = `bulk-member-a-${Date.now()}`;
  const slugB = `bulk-member-b-${Date.now()}`;
  const createdEmails = [
    `bulk-s1-${Date.now()}@test.com`,
    `bulk-i1-${Date.now()}@test.com`,
    `bulk-admin-esc-${Date.now()}@test.com`,
  ];

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();

    ownerA = await createTestUser({ email: `owner-bm-a-${Date.now()}@test.com`, name: 'Owner A' });
    adminA = await createTestUser({ email: `admin-bm-a-${Date.now()}@test.com`, name: 'Admin A' });
    studentA = await createTestUser({
      email: `stud-bm-a-${Date.now()}@test.com`,
      name: 'Student A',
    });
    ownerB = await createTestUser({ email: `owner-bm-b-${Date.now()}@test.com`, name: 'Owner B' });

    await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: ownerA.authHeader },
      payload: { name: 'Bulk Academy A', slug: slugA },
    });

    await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: ownerB.authHeader },
      payload: { name: 'Bulk Academy B', slug: slugB },
    });

    // Invite & accept Admin A and Student A into Tenant A
    for (const [user, role] of [
      [adminA, 'ADMIN'],
      [studentA, 'STUDENT'],
    ] as const) {
      const inv = await app.inject({
        method: 'POST',
        url: `/api/v1/t/${slugA}/members/invite`,
        headers: { authorization: ownerA.authHeader },
        payload: { email: user.user.email, role },
      });
      const { token } = JSON.parse(inv.payload);
      await app.inject({
        method: 'POST',
        url: '/api/v1/invitations/accept',
        headers: { authorization: user.authHeader },
        payload: { token },
      });
    }
  });

  afterAll(async () => {
    await db.delete(users).where(inArray(users.email, createdEmails));
    await app.close();
  });

  it('1. Owner can bulk import new students and instructors, skipping duplicates and existing members', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/members/bulk-import`,
      headers: { authorization: ownerA.authHeader },
      payload: {
        sendWelcomeEmail: false,
        rows: [
          { name: 'Bulk Student One', email: createdEmails[0], role: 'STUDENT' },
          { name: 'Bulk Instructor One', email: createdEmails[1], role: 'INSTRUCTOR' },
          { name: 'Duplicate Student', email: createdEmails[0], role: 'STUDENT' },
          { name: 'Existing Student A', email: studentA.user.email, role: 'STUDENT' },
        ],
      },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.totalRows).toBe(4);
    expect(body.createdUsersCount).toBe(2);
    expect(body.addedMembershipsCount).toBe(2);
    expect(body.skippedExistingCount).toBe(1);
    expect(body.failedRows).toHaveLength(1);
    expect(body.failedRows[0].reason).toContain('Duplicate');
  });

  it('2. Admin cannot escalate a bulk-imported user to ADMIN role', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/members/bulk-import`,
      headers: { authorization: adminA.authHeader },
      payload: {
        sendWelcomeEmail: false,
        rows: [{ name: 'Escalated Admin', email: createdEmails[2], role: 'ADMIN' }],
      },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.createdUsersCount).toBe(0);
    expect(body.failedRows).toHaveLength(1);
    expect(body.failedRows[0].reason).toContain('cannot assign role ADMIN');
  });

  it('3. Student is denied bulk import and roster export (403 Forbidden)', async () => {
    const importRes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/members/bulk-import`,
      headers: { authorization: studentA.authHeader },
      payload: {
        sendWelcomeEmail: false,
        rows: [{ name: 'Unauthorized', email: 'unauth@test.com', role: 'STUDENT' }],
      },
    });
    expect(importRes.statusCode).toBe(403);

    const exportRes = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/members/export`,
      headers: { authorization: studentA.authHeader },
    });
    expect(exportRes.statusCode).toBe(403);
  });

  it('4. Cross-tenant IDOR on bulk import and roster export returns 404 Not Found', async () => {
    const importRes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/members/bulk-import`,
      headers: { authorization: ownerB.authHeader },
      payload: {
        sendWelcomeEmail: false,
        rows: [{ name: 'Cross Tenant', email: 'cross@test.com', role: 'STUDENT' }],
      },
    });
    expect(importRes.statusCode).toBe(404);

    const exportRes = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/members/export`,
      headers: { authorization: ownerB.authHeader },
    });
    expect(exportRes.statusCode).toBe(404);
  });

  it('5. Owner can export member roster as CSV with registration and join timestamps', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/members/export`,
      headers: { authorization: ownerA.authHeader },
    });

    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/csv');
    const parsed = parseCsv(res.payload);
    expect(parsed[0]).toEqual([
      'Name',
      'Email',
      'Role',
      'Status',
      'Email Verified',
      'Registered At',
      'Joined At',
    ]);
    const emailsInCsv = parsed.slice(1).map((r) => r[1]);
    expect(emailsInCsv).toContain(createdEmails[0]);
    expect(emailsInCsv).toContain(createdEmails[1]);
  });
});
