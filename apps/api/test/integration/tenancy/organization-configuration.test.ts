import { cleanupTrackedArtifacts } from '../../helpers/test-cleanup';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../../src/app';
import { type TestUserSession, createTestUser } from '../../helpers/test-auth';

describe('Milestone M14 — Organization Configuration, Types & Feature Management', () => {
  let app: FastifyInstance;
  let ownerA: TestUserSession;
  let adminA: TestUserSession;
  let studentA: TestUserSession;
  let ownerB: TestUserSession;

  const slugPublic = `m14-public-${Date.now()}`;
  const slugUnlisted = `m14-unlisted-${Date.now()}`;
  const slugPrivate = `m14-private-${Date.now()}`;
  const slugTenantB = `m14-tenant-b-${Date.now()}`;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();

    ownerA = await createTestUser({
      email: `owner-m14-a-${Date.now()}@test.com`,
      name: 'M14 Owner A',
    });
    adminA = await createTestUser({
      email: `admin-m14-a-${Date.now()}@test.com`,
      name: 'M14 Admin A',
    });
    studentA = await createTestUser({
      email: `student-m14-a-${Date.now()}@test.com`,
      name: 'M14 Student A',
    });
    ownerB = await createTestUser({
      email: `owner-m14-b-${Date.now()}@test.com`,
      name: 'M14 Owner B',
    });

    // 1. Create Public Organization (School)
    const pubRes = await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: ownerA.authHeader },
      payload: {
        name: 'St. Mary High School',
        slug: slugPublic,
        organizationType: 'SCHOOL',
        visibility: 'PUBLIC',
        membershipPolicy: 'REQUEST_APPROVAL',
        defaultLanguage: 'en',
        timezone: 'America/New_York',
        dateFormat: 'MM/DD/YYYY',
        primaryColor: '#1d4ed8',
      },
    });
    expect(pubRes.statusCode).toBe(201);

    // 2. Create Unlisted Organization (University)
    const unlistedRes = await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: ownerA.authHeader },
      payload: {
        name: 'Private Research University',
        slug: slugUnlisted,
        organizationType: 'UNIVERSITY',
        visibility: 'UNLISTED',
        membershipPolicy: 'INVITE_ONLY',
      },
    });
    expect(unlistedRes.statusCode).toBe(201);

    // 3. Create Private Organization (Corporate)
    const privRes = await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: ownerA.authHeader },
      payload: {
        name: 'Internal Enterprise Academy',
        slug: slugPrivate,
        organizationType: 'CORPORATE',
        visibility: 'PRIVATE',
      },
    });
    expect(privRes.statusCode).toBe(201);

    // 4. Create Tenant B Org
    const tbRes = await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: ownerB.authHeader },
      payload: {
        name: 'Tenant B Competitor',
        slug: slugTenantB,
        organizationType: 'ONLINE_ACADEMY',
      },
    });
    expect(tbRes.statusCode).toBe(201);

    // 5. Add Admin & Student to Public Org
    const inviteAdmin = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugPublic}/members/invite`,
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

    const inviteStudent = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugPublic}/members/invite`,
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
    await cleanupTrackedArtifacts();
    await app.close();
  });

  it('1. Initializes organization with selected organizationType and configuration defaults', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugPublic}`,
      headers: { authorization: ownerA.authHeader },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.name).toBe('St. Mary High School');
    expect(body.slug).toBe(slugPublic);
    expect(body.organizationType).toBe('SCHOOL');
    expect(body.visibility).toBe('PUBLIC');
    expect(body.isDiscoverable).toBe(true);
    expect(body.defaultLanguage).toBe('en');
    expect(body.timezone).toBe('America/New_York');
    expect(body.dateFormat).toBe('MM/DD/YYYY');
    expect(body.primaryColor).toBe('#1d4ed8');
    // SCHOOL defaults selfEnrollment to false
    expect(body.features.selfEnrollment).toBe(false);
    expect(body.features.quizzes).toBe(true);
    expect(body.features.assignments).toBe(true);
  });

  it('2. Owner successfully updates organization settings, type, branding and features', async () => {
    const updateRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugPublic}/settings`,
      headers: { authorization: ownerA.authHeader },
      payload: {
        name: 'St. Mary College & Academy',
        organizationType: 'COLLEGE',
        defaultLanguage: 'es',
        timezone: 'Europe/Madrid',
        dateFormat: 'DD/MM/YYYY',
        primaryColor: '#059669',
        features: {
          quizzes: false,
          assignments: true,
          selfEnrollment: true,
        },
      },
    });

    expect(updateRes.statusCode).toBe(200);
    const updated = JSON.parse(updateRes.payload);
    expect(updated.name).toBe('St. Mary College & Academy');
    expect(updated.organizationType).toBe('COLLEGE');
    expect(updated.defaultLanguage).toBe('es');
    expect(updated.timezone).toBe('Europe/Madrid');
    expect(updated.dateFormat).toBe('DD/MM/YYYY');
    expect(updated.primaryColor).toBe('#059669');
    expect(updated.features.quizzes).toBe(false);
    expect(updated.features.assignments).toBe(true);
    expect(updated.features.selfEnrollment).toBe(true);
  });

  it('3. Feature Policy Guard: Quizzes return 403 FEATURE_DISABLED when disabled for tenant', async () => {
    // Attempt to list quizzes in slugPublic where quizzes = false
    const quizRes = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugPublic}/quizzes`,
      headers: { authorization: ownerA.authHeader },
    });

    expect(quizRes.statusCode).toBe(403);
    const errBody = JSON.parse(quizRes.payload);
    expect(errBody.code).toBe('FEATURE_DISABLED');
    expect(errBody.message).toContain('quizzes');
  });

  it('4. Re-enabling quizzes restores access immediately', async () => {
    const enableRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugPublic}/settings`,
      headers: { authorization: ownerA.authHeader },
      payload: {
        features: {
          quizzes: true,
        },
      },
    });
    expect(enableRes.statusCode).toBe(200);

    const quizRes = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugPublic}/quizzes`,
      headers: { authorization: ownerA.authHeader },
    });
    expect(quizRes.statusCode).toBe(200);
  });

  it('5. Self-Enrollment Feature Guard: Blocks self-enrollment when selfEnrollment is false', async () => {
    // First disable selfEnrollment
    await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugPublic}/settings`,
      headers: { authorization: ownerA.authHeader },
      payload: {
        features: {
          selfEnrollment: false,
        },
      },
    });

    // Student attempts to self-enroll
    const enrollRes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugPublic}/courses/any-course-id/enroll`,
      headers: { authorization: studentA.authHeader },
      payload: {},
    });

    expect(enrollRes.statusCode).toBe(403);
    const errBody = JSON.parse(enrollRes.payload);
    expect(errBody.code).toBe('FEATURE_DISABLED');
    expect(errBody.message).toContain('selfEnrollment');
  });

  it('6. Visibility Security: Public orgs appear in directory search; Unlisted and Private are excluded', async () => {
    const discoverRes = await app.inject({
      method: 'GET',
      url: '/api/v1/organizations/discover?q=St.+Mary',
      headers: { authorization: studentA.authHeader },
    });

    expect(discoverRes.statusCode).toBe(200);
    const body = JSON.parse(discoverRes.payload);
    const slugs = body.items.map((i: { slug: string }) => i.slug);

    // Public org must be listed
    expect(slugs).toContain(slugPublic);
    // Unlisted & Private orgs must NOT be listed in search results
    expect(slugs).not.toContain(slugUnlisted);
    expect(slugs).not.toContain(slugPrivate);
  });

  it('7. Visibility Security: Unlisted orgs are accessible via direct slug lookup', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/organizations/discover/${slugUnlisted}`,
      headers: { authorization: studentA.authHeader },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.slug).toBe(slugUnlisted);
    expect(body.visibility).toBe('UNLISTED');
    expect(body.organizationType).toBe('UNIVERSITY');
  });

  it('8. Visibility Security: Private org returns 404 Not Found on public discovery lookup', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/organizations/discover/${slugPrivate}`,
      headers: { authorization: studentA.authHeader },
    });

    expect(res.statusCode).toBe(404);
    const body = JSON.parse(res.payload);
    expect(body.code).toBe('ORGANIZATION_NOT_FOUND');
  });

  it('9. Organization Type Discovery Filter: returns only requested organizationType', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/organizations/discover?type=ONLINE_ACADEMY',
      headers: { authorization: studentA.authHeader },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    for (const item of body.items) {
      expect(item.organizationType).toBe('ONLINE_ACADEMY');
    }
  });

  it('10. Role Security: Tenant Admin and Student cannot modify organization configuration', async () => {
    const adminRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugPublic}/settings`,
      headers: { authorization: adminA.authHeader },
      payload: { name: 'Admin Malicious Rename' },
    });
    expect(adminRes.statusCode).toBe(403);

    const studentRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugPublic}/settings`,
      headers: { authorization: studentA.authHeader },
      payload: { name: 'Student Malicious Rename' },
    });
    expect(studentRes.statusCode).toBe(403);
  });

  it('11. Cross-Tenant IDOR Attack: Tenant B Owner receives 404 Not Found targeting Tenant A', async () => {
    const attackRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugPublic}/settings`,
      headers: { authorization: ownerB.authHeader },
      payload: { name: 'Hostile Takeover' },
    });

    expect(attackRes.statusCode).toBe(404);
  });
});
