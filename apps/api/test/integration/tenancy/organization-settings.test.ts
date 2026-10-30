import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../../src/app';
import { type TestUserSession, createTestUser } from '../../helpers/test-auth';

describe('Organization Settings & Metadata Management (SCR-ORG-07)', () => {
  let app: FastifyInstance;
  let ownerA: TestUserSession;
  let adminA: TestUserSession;
  let instructorA: TestUserSession;
  let studentA: TestUserSession;
  let ownerB: TestUserSession;

  const slugA = `tenant-settings-a-${Date.now()}`;
  const slugB = `tenant-settings-b-${Date.now()}`;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();

    ownerA = await createTestUser({
      email: `owner-sett-a-${Date.now()}@test.com`,
      name: 'Owner A',
    });
    adminA = await createTestUser({
      email: `admin-sett-a-${Date.now()}@test.com`,
      name: 'Admin A',
    });
    instructorA = await createTestUser({
      email: `inst-sett-a-${Date.now()}@test.com`,
      name: 'Instructor A',
    });
    studentA = await createTestUser({
      email: `student-sett-a-${Date.now()}@test.com`,
      name: 'Student A',
    });
    ownerB = await createTestUser({
      email: `owner-sett-b-${Date.now()}@test.com`,
      name: 'Owner B',
    });

    // 1. Create Tenant A
    await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: ownerA.authHeader },
      payload: { name: 'Initial Academy A', slug: slugA },
    });

    // 2. Create Tenant B
    await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: ownerB.authHeader },
      payload: { name: 'Tenant B Org', slug: slugB },
    });

    // 3. Invite Admin, Instructor, Student into Tenant A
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

    const inviteStudent = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/members/invite`,
      headers: { authorization: ownerA.authHeader },
      payload: { email: studentA.user.email, role: 'STUDENT' },
    });
    const { token: tStudent } = JSON.parse(inviteStudent.payload);
    await app.inject({
      method: 'POST',
      url: '/api/v1/invitations/accept',
      headers: { authorization: studentA.authHeader },
      payload: { token: tStudent },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('1. Owner successfully updates organization name and logo', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/settings`,
      headers: { authorization: ownerA.authHeader },
      payload: {
        name: 'Apex Academy Global',
        logo: 'https://images.unsplash.com/photo-1546410531-bb4caa6b424d',
      },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.name).toBe('Apex Academy Global');
    expect(body.logo).toBe('https://images.unsplash.com/photo-1546410531-bb4caa6b424d');
    expect(body.slug).toBe(slugA);

    // Verify GET /t/:slug reflects the updated name and logo
    const getRes = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}`,
      headers: { authorization: ownerA.authHeader },
    });
    expect(getRes.statusCode).toBe(200);
    const getBody = JSON.parse(getRes.payload);
    expect(getBody.name).toBe('Apex Academy Global');
    expect(getBody.logo).toBe('https://images.unsplash.com/photo-1546410531-bb4caa6b424d');
  });

  it('2. Tenant Admin is rejected with 403 Forbidden when attempting to update settings', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/settings`,
      headers: { authorization: adminA.authHeader },
      payload: { name: 'Admin Renamed Org' },
    });

    expect(res.statusCode).toBe(403);
    const body = JSON.parse(res.payload);
    expect(body.code).toBe('FORBIDDEN');
  });

  it('3. Instructor and Student are rejected with 403 Forbidden', async () => {
    const resInst = await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/settings`,
      headers: { authorization: instructorA.authHeader },
      payload: { name: 'Instructor Attempt' },
    });
    expect(resInst.statusCode).toBe(403);

    const resStudent = await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/settings`,
      headers: { authorization: studentA.authHeader },
      payload: { name: 'Student Attempt' },
    });
    expect(resStudent.statusCode).toBe(403);
  });

  it('4. Cross-tenant IDOR attack: Tenant B Owner receives 404 Not Found for Tenant A', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/settings`,
      headers: { authorization: ownerB.authHeader },
      payload: { name: 'Malicious Takeover' },
    });

    expect(res.statusCode).toBe(404);
  });

  it('5. Invalid payload validation: invalid logo URL is rejected with 400 Bad Request', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/settings`,
      headers: { authorization: ownerA.authHeader },
      payload: { logo: 'not-a-valid-url' },
    });

    expect(res.statusCode).toBe(400);
  });
});
