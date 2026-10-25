import type { MemberResponse } from '@learnsphere/shared';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../../src/app';
import { type TestUserSession, createTestUser } from '../../helpers/test-auth';

describe('Tenancy - Organization Lifecycle & Membership Roster', () => {
  let app: FastifyInstance;
  let owner: TestUserSession;
  let instructor: TestUserSession;
  let student: TestUserSession;

  const testSlug = `apex-${Date.now()}`;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();

    owner = await createTestUser({
      email: `owner-${Date.now()}@apex.edu`,
      name: 'Apex Owner',
    });

    instructor = await createTestUser({
      email: `instructor-${Date.now()}@apex.edu`,
      name: 'Apex Instructor',
    });

    student = await createTestUser({
      email: `student-${Date.now()}@apex.edu`,
      name: 'Apex Student',
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('allows authenticated user to create an organization and assigns OWNER role', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: owner.authHeader },
      payload: {
        name: 'Apex Institute of Technology',
        slug: testSlug,
      },
    });

    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.payload);
    expect(body.name).toBe('Apex Institute of Technology');
    expect(body.slug).toBe(testSlug);
    expect(body.status).toBe('ACTIVE');
    expect(body.id).toBeDefined();
  });

  it('rejects duplicate organization slug with 409 Conflict', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: owner.authHeader },
      payload: {
        name: 'Duplicate Apex Attempt',
        slug: testSlug,
      },
    });

    expect(res.statusCode).toBe(409);
    const body = JSON.parse(res.payload);
    expect(body.code).toBe('SLUG_ALREADY_EXISTS');
  });

  it('handles concurrent organization creation race condition returning 409 Conflict (API-001)', async () => {
    const raceSlug = `race-${Date.now()}`;
    const [res1, res2] = await Promise.all([
      app.inject({
        method: 'POST',
        url: '/api/v1/organizations',
        headers: { authorization: owner.authHeader },
        payload: {
          name: 'Race Org 1',
          slug: raceSlug,
        },
      }),
      app.inject({
        method: 'POST',
        url: '/api/v1/organizations',
        headers: { authorization: owner.authHeader },
        payload: {
          name: 'Race Org 2',
          slug: raceSlug,
        },
      }),
    ]);

    const statuses = [res1.statusCode, res2.statusCode].sort();
    expect(statuses).toEqual([201, 409]);
  });

  it('rejects organization creation with reserved slug', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: owner.authHeader },
      payload: {
        name: 'Admin Reserved',
        slug: 'admin',
      },
    });

    expect(res.statusCode).toBe(400);
  });

  it('retrieves tenant profile for active member', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${testSlug}`,
      headers: { authorization: owner.authHeader },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.slug).toBe(testSlug);
    expect(body.name).toBe('Apex Institute of Technology');
  });

  it('allows OWNER to invite an INSTRUCTOR', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${testSlug}/members/invite`,
      headers: { authorization: owner.authHeader },
      payload: {
        email: instructor.user.email,
        role: 'INSTRUCTOR',
      },
    });

    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.payload);
    expect(body.email).toBe(instructor.user.email);
    expect(body.role).toBe('INSTRUCTOR');
    expect(body.token).toBeDefined();

    // Now accept the invitation
    const acceptRes = await app.inject({
      method: 'POST',
      url: '/api/v1/invitations/accept',
      headers: { authorization: instructor.authHeader },
      payload: {
        token: body.token,
      },
    });

    expect(acceptRes.statusCode).toBe(200);
    const acceptBody = JSON.parse(acceptRes.payload);
    expect(acceptBody.role).toBe('INSTRUCTOR');
  });

  it('rejects duplicate pending invitation to the same email address with 409 Conflict (SEC-003)', async () => {
    const pendingEmail = `pending-${Date.now()}@test.com`;

    // First invitation succeeds
    const res1 = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${testSlug}/members/invite`,
      headers: { authorization: owner.authHeader },
      payload: {
        email: pendingEmail,
        role: 'INSTRUCTOR',
      },
    });
    expect(res1.statusCode).toBe(201);

    // Second invitation to the same pending email is rejected
    const res2 = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${testSlug}/members/invite`,
      headers: { authorization: owner.authHeader },
      payload: {
        email: pendingEmail,
        role: 'INSTRUCTOR',
      },
    });

    expect(res2.statusCode).toBe(409);
    const body = JSON.parse(res2.payload);
    expect(body.code).toBe('INVITATION_ALREADY_PENDING');
  });

  it('rejects invitation acceptance when invited email does not match user email', async () => {
    // Owner invites student
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${testSlug}/members/invite`,
      headers: { authorization: owner.authHeader },
      payload: {
        email: student.user.email,
        role: 'STUDENT',
      },
    });

    expect(res.statusCode).toBe(201);
    const { token } = JSON.parse(res.payload);

    // Instructor attempts to claim invitation addressed to Student!
    const interceptRes = await app.inject({
      method: 'POST',
      url: '/api/v1/invitations/accept',
      headers: { authorization: instructor.authHeader },
      payload: { token },
    });

    expect(interceptRes.statusCode).toBe(403);
    const body = JSON.parse(interceptRes.payload);
    expect(body.code).toBe('INVITATION_EMAIL_MISMATCH');

    // Student claims their own invitation legitimately
    const validClaimRes = await app.inject({
      method: 'POST',
      url: '/api/v1/invitations/accept',
      headers: { authorization: student.authHeader },
      payload: { token },
    });
    expect(validClaimRes.statusCode).toBe(200);
  });

  it('denies STUDENT role from inviting new members (403 Forbidden)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${testSlug}/members/invite`,
      headers: { authorization: student.authHeader },
      payload: {
        email: 'random@somewhere.com',
        role: 'STUDENT',
      },
    });

    expect(res.statusCode).toBe(403);
    const body = JSON.parse(res.payload);
    expect(body.code).toBe('FORBIDDEN');
  });

  it('returns complete member roster to authorized members', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${testSlug}/members`,
      headers: { authorization: instructor.authHeader },
    });

    expect(res.statusCode).toBe(200);
    const members = JSON.parse(res.payload);
    expect(members.length).toBe(3); // Owner, Instructor, Student

    const roles = members.map((m: MemberResponse) => m.role);
    expect(roles).toContain('OWNER');
    expect(roles).toContain('INSTRUCTOR');
    expect(roles).toContain('STUDENT');
  });
});
