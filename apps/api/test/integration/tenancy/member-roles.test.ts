import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../../src/app';
import { type TestUserSession, createTestUser } from '../../helpers/test-auth';

describe('Workspace Member Role Management & Anti-Escalation Policies', () => {
  let app: FastifyInstance;
  let ownerA: TestUserSession;
  let adminA: TestUserSession;
  let instructorA: TestUserSession;
  let studentA: TestUserSession;
  let studentB: TestUserSession;
  let ownerB: TestUserSession;

  let ownerAMemberId: string;
  let adminAMemberId: string;
  let instructorAMemberId: string;
  let studentAMemberId: string;
  let studentBMemberId: string;
  let tenantBMemberId: string;

  const slugA = `role-mgmt-a-${Date.now()}`;
  const slugB = `role-mgmt-b-${Date.now()}`;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();

    ownerA = await createTestUser({ email: `owner-role-a-${Date.now()}@test.com`, name: 'Owner A' });
    adminA = await createTestUser({ email: `admin-role-a-${Date.now()}@test.com`, name: 'Admin A' });
    instructorA = await createTestUser({ email: `inst-role-a-${Date.now()}@test.com`, name: 'Instructor A' });
    studentA = await createTestUser({ email: `student-role-a-${Date.now()}@test.com`, name: 'Student A' });
    studentB = await createTestUser({ email: `student-role-b-${Date.now()}@test.com`, name: 'Student B' });
    ownerB = await createTestUser({ email: `owner-role-b-${Date.now()}@test.com`, name: 'Owner B' });

    // 1. Create Tenant A
    await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: ownerA.authHeader },
      payload: { name: 'Role Mgmt Academy', slug: slugA },
    });

    // 2. Create Tenant B
    await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: ownerB.authHeader },
      payload: { name: 'External Org B', slug: slugB },
    });

    // 3. Add members to Tenant A
    const inviteAdmin = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/members/invite`,
      headers: { authorization: ownerA.authHeader },
      payload: { email: adminA.user.email, role: 'ADMIN' },
    });
    const { token: tAdmin } = JSON.parse(inviteAdmin.payload);
    await app.inject({
      method: 'POST',
      url: '/api/v1/invitations/accept',
      headers: { authorization: adminA.authHeader },
      payload: { token: tAdmin },
    });

    const inviteInst = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/members/invite`,
      headers: { authorization: ownerA.authHeader },
      payload: { email: instructorA.user.email, role: 'INSTRUCTOR' },
    });
    const { token: tInst } = JSON.parse(inviteInst.payload);
    await app.inject({
      method: 'POST',
      url: '/api/v1/invitations/accept',
      headers: { authorization: instructorA.authHeader },
      payload: { token: tInst },
    });

    const inviteStudentA = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/members/invite`,
      headers: { authorization: ownerA.authHeader },
      payload: { email: studentA.user.email, role: 'STUDENT' },
    });
    const { token: tStudentA } = JSON.parse(inviteStudentA.payload);
    await app.inject({
      method: 'POST',
      url: '/api/v1/invitations/accept',
      headers: { authorization: studentA.authHeader },
      payload: { token: tStudentA },
    });

    const inviteStudentB = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/members/invite`,
      headers: { authorization: ownerA.authHeader },
      payload: { email: studentB.user.email, role: 'STUDENT' },
    });
    const { token: tStudentB } = JSON.parse(inviteStudentB.payload);
    await app.inject({
      method: 'POST',
      url: '/api/v1/invitations/accept',
      headers: { authorization: studentB.authHeader },
      payload: { token: tStudentB },
    });

    // 4. Fetch roster of Tenant A to retrieve member IDs
    const rosterRes = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/members`,
      headers: { authorization: ownerA.authHeader },
    });
    const roster = JSON.parse(rosterRes.payload);
    ownerAMemberId = roster.find((m: { email: string }) => m.email === ownerA.user.email).id;
    adminAMemberId = roster.find((m: { email: string }) => m.email === adminA.user.email).id;
    instructorAMemberId = roster.find((m: { email: string }) => m.email === instructorA.user.email).id;
    studentAMemberId = roster.find((m: { email: string }) => m.email === studentA.user.email).id;
    studentBMemberId = roster.find((m: { email: string }) => m.email === studentB.user.email).id;

    // 5. Fetch roster of Tenant B to retrieve Tenant B member ID for IDOR tests
    const rosterBRes = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugB}/members`,
      headers: { authorization: ownerB.authHeader },
    });
    const rosterB = JSON.parse(rosterBRes.payload);
    tenantBMemberId = rosterB[0].id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('1. Owner can promote a STUDENT to INSTRUCTOR', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/members/${studentAMemberId}`,
      headers: { authorization: ownerA.authHeader },
      payload: { role: 'INSTRUCTOR' },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.id).toBe(studentAMemberId);
    expect(body.role).toBe('INSTRUCTOR');
  });

  it('2. Owner can promote an INSTRUCTOR to ADMIN', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/members/${studentAMemberId}`,
      headers: { authorization: ownerA.authHeader },
      payload: { role: 'ADMIN' },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.role).toBe('ADMIN');
  });

  it('3. Owner can demote an ADMIN to STUDENT', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/members/${studentAMemberId}`,
      headers: { authorization: ownerA.authHeader },
      payload: { role: 'STUDENT' },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.role).toBe('STUDENT');
  });

  it('4. Admin can promote a STUDENT to INSTRUCTOR', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/members/${studentBMemberId}`,
      headers: { authorization: adminA.authHeader },
      payload: { role: 'INSTRUCTOR' },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.id).toBe(studentBMemberId);
    expect(body.role).toBe('INSTRUCTOR');
  });

  it('5. Admin can demote an INSTRUCTOR to STUDENT', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/members/${studentBMemberId}`,
      headers: { authorization: adminA.authHeader },
      payload: { role: 'STUDENT' },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.role).toBe('STUDENT');
  });

  it('6. Anti-Escalation: Admin CANNOT promote a member to ADMIN (403 Forbidden)', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/members/${studentBMemberId}`,
      headers: { authorization: adminA.authHeader },
      payload: { role: 'ADMIN' },
    });

    expect(res.statusCode).toBe(403);
    const body = JSON.parse(res.payload);
    expect(body.code).toBe('FORBIDDEN');
  });

  it('7. Anti-Escalation: Admin CANNOT modify another ADMIN (403 Forbidden)', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/members/${adminAMemberId}`,
      headers: { authorization: adminA.authHeader },
      payload: { role: 'STUDENT' },
    });

    expect(res.statusCode).toBe(403);
    const body = JSON.parse(res.payload);
    expect(body.code).toBe('FORBIDDEN');
  });

  it('8. Anti-Escalation: Nobody can modify the OWNER role (403 Forbidden)', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/members/${ownerAMemberId}`,
      headers: { authorization: ownerA.authHeader },
      payload: { role: 'ADMIN' },
    });

    expect(res.statusCode).toBe(403);
    const body = JSON.parse(res.payload);
    expect(body.code).toBe('FORBIDDEN');
  });

  it('9. Self-Modification Protection: User cannot change their own role (403 Forbidden)', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/members/${adminAMemberId}`,
      headers: { authorization: adminA.authHeader },
      payload: { role: 'INSTRUCTOR' },
    });

    expect(res.statusCode).toBe(403);
    const body = JSON.parse(res.payload);
    expect(body.code).toBe('FORBIDDEN');
  });

  it('10. Instructor and Student CANNOT change any role (403 Forbidden)', async () => {
    const instRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/members/${studentBMemberId}`,
      headers: { authorization: instructorA.authHeader },
      payload: { role: 'INSTRUCTOR' },
    });
    expect(instRes.statusCode).toBe(403);

    const stuRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/members/${instructorAMemberId}`,
      headers: { authorization: studentA.authHeader },
      payload: { role: 'STUDENT' },
    });
    expect(stuRes.statusCode).toBe(403);
  });

  it('11. IDOR Defense: Cross-tenant member ID lookup returns 404 Not Found', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/members/${tenantBMemberId}`,
      headers: { authorization: ownerA.authHeader },
      payload: { role: 'INSTRUCTOR' },
    });

    expect(res.statusCode).toBe(404);
    const body = JSON.parse(res.payload);
    expect(body.code).toBe('MEMBER_NOT_FOUND');
  });
});
