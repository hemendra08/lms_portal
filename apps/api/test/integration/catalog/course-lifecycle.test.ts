import type { CourseResponse } from '@learnsphere/shared';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../../src/app';
import { type TestUserSession, createTestUser } from '../../helpers/test-auth';

describe('Catalog - Course Lifecycle & Multi-Tenant Authorization Matrix', () => {
  let app: FastifyInstance;
  let ownerA: TestUserSession;
  let instructorA1: TestUserSession;
  let instructorA2: TestUserSession;
  let studentA: TestUserSession;

  let ownerB: TestUserSession; // Belongs to separate Tenant B

  const slugA = `tenant-cat-a-${Date.now()}`;
  const slugB = `tenant-cat-b-${Date.now()}`;
  const courseSlug = 'intro-to-algorithms';

  let createdCourseId: string;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();

    ownerA = await createTestUser({ email: `owner-a-${Date.now()}@cat.edu`, name: 'Owner A' });
    instructorA1 = await createTestUser({
      email: `inst-a1-${Date.now()}@cat.edu`,
      name: 'Instructor A1',
    });
    instructorA2 = await createTestUser({
      email: `inst-a2-${Date.now()}@cat.edu`,
      name: 'Instructor A2',
    });
    studentA = await createTestUser({
      email: `student-a-${Date.now()}@cat.edu`,
      name: 'Student A',
    });

    ownerB = await createTestUser({ email: `owner-b-${Date.now()}@other.edu`, name: 'Owner B' });

    // 1. Create Tenant A
    await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: ownerA.authHeader },
      payload: { name: 'Catalog Academy Alpha', slug: slugA },
    });

    // 2. Create Tenant B
    await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: ownerB.authHeader },
      payload: { name: 'Catalog Academy Beta', slug: slugB },
    });

    // 3. Invite instructorA1, instructorA2, studentA into Tenant A
    const inviteInst1 = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/members/invite`,
      headers: { authorization: ownerA.authHeader },
      payload: { email: instructorA1.user.email, role: 'INSTRUCTOR' },
    });
    const { token: tokenInst1 } = JSON.parse(inviteInst1.payload);
    await app.inject({
      method: 'POST',
      url: '/api/v1/invitations/accept',
      headers: { authorization: instructorA1.authHeader },
      payload: { token: tokenInst1 },
    });

    const inviteInst2 = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/members/invite`,
      headers: { authorization: ownerA.authHeader },
      payload: { email: instructorA2.user.email, role: 'INSTRUCTOR' },
    });
    const { token: tokenInst2 } = JSON.parse(inviteInst2.payload);
    await app.inject({
      method: 'POST',
      url: '/api/v1/invitations/accept',
      headers: { authorization: instructorA2.authHeader },
      payload: { token: tokenInst2 },
    });

    const inviteStudent = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/members/invite`,
      headers: { authorization: ownerA.authHeader },
      payload: { email: studentA.user.email, role: 'STUDENT' },
    });
    const { token: tokenStudent } = JSON.parse(inviteStudent.payload);
    await app.inject({
      method: 'POST',
      url: '/api/v1/invitations/accept',
      headers: { authorization: studentA.authHeader },
      payload: { token: tokenStudent },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('allows Instructor A1 to create a course in DRAFT status', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses`,
      headers: { authorization: instructorA1.authHeader },
      payload: {
        title: 'Introduction to Algorithms',
        slug: courseSlug,
        description: 'Comprehensive data structures and algorithms course.',
        category: 'ENGINEERING',
      },
    });

    expect(res.statusCode).toBe(201);
    const body: CourseResponse = JSON.parse(res.payload);
    expect(body.title).toBe('Introduction to Algorithms');
    expect(body.slug).toBe(courseSlug);
    expect(body.status).toBe('DRAFT');
    expect(body.category).toBe('ENGINEERING');
    expect(body.instructorName).toBe('Instructor A1');
    expect(body.id).toBeDefined();

    createdCourseId = body.id;
  });

  it('denies STUDENT role from creating a course (403 Forbidden)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses`,
      headers: { authorization: studentA.authHeader },
      payload: {
        title: 'Unauthorized Student Course',
        slug: 'student-course',
      },
    });

    expect(res.statusCode).toBe(403);
    const body = JSON.parse(res.payload);
    expect(body.code).toBe('FORBIDDEN');
  });

  it('rejects duplicate course slug within the same tenant (409 Conflict)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses`,
      headers: { authorization: ownerA.authHeader },
      payload: {
        title: 'Duplicate Slug Attempt',
        slug: courseSlug,
      },
    });

    expect(res.statusCode).toBe(409);
    const body = JSON.parse(res.payload);
    expect(body.code).toBe('SLUG_ALREADY_EXISTS');
  });

  it('hides DRAFT course from student course catalog', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/courses`,
      headers: { authorization: studentA.authHeader },
    });

    expect(res.statusCode).toBe(200);
    const coursesList: CourseResponse[] = JSON.parse(res.payload);
    const found = coursesList.find((c) => c.id === createdCourseId);
    expect(found).toBeUndefined();
  });

  it('denies non-owning Instructor A2 from editing Instructor A1 course (403 Forbidden)', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/courses/${createdCourseId}`,
      headers: { authorization: instructorA2.authHeader },
      payload: {
        title: 'Tampered Title by Other Instructor',
      },
    });

    expect(res.statusCode).toBe(403);
    const body = JSON.parse(res.payload);
    expect(body.code).toBe('FORBIDDEN');
  });

  it('allows Instructor A1 to publish their course', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/courses/${createdCourseId}`,
      headers: { authorization: instructorA1.authHeader },
      payload: {
        status: 'PUBLISHED',
      },
    });

    expect(res.statusCode).toBe(200);
    const body: CourseResponse = JSON.parse(res.payload);
    expect(body.status).toBe('PUBLISHED');
  });

  it('allows Student A to view the PUBLISHED course', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/courses/${createdCourseId}`,
      headers: { authorization: studentA.authHeader },
    });

    expect(res.statusCode).toBe(200);
    const body: CourseResponse = JSON.parse(res.payload);
    expect(body.id).toBe(createdCourseId);
    expect(body.status).toBe('PUBLISHED');
  });

  it('allows Owner A (Admin) to edit any course in the tenant', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/courses/${createdCourseId}`,
      headers: { authorization: ownerA.authHeader },
      payload: {
        description: 'Admin enhanced course description.',
      },
    });

    expect(res.statusCode).toBe(200);
    const body: CourseResponse = JSON.parse(res.payload);
    expect(body.description).toBe('Admin enhanced course description.');
  });

  it('IDOR Defense: User from Tenant B receives 404 Not Found when accessing Tenant A course', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/courses/${createdCourseId}`,
      headers: { authorization: ownerB.authHeader },
    });

    // Invariant: Must return 404 to avoid confirming existence
    expect(res.statusCode).toBe(404);
  });

  it('allows Tenant B to create a course with the EXACT SAME slug (Tenant Slug Independence)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugB}/courses`,
      headers: { authorization: ownerB.authHeader },
      payload: {
        title: 'Beta Introduction to Algorithms',
        slug: courseSlug, // Same slug as Tenant A's course
        category: 'ENGINEERING',
      },
    });

    expect(res.statusCode).toBe(201);
    const body: CourseResponse = JSON.parse(res.payload);
    expect(body.slug).toBe(courseSlug);
    expect(body.tenantId).not.toBe(slugA);
  });

  it('clears prerequisite references cleanly when deleting a prerequisite course', async () => {
    const prereqRes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses`,
      headers: { authorization: ownerA.authHeader },
      payload: {
        title: 'Prereq 101',
        slug: `prereq-101-${Date.now()}`,
        category: 'ENGINEERING',
      },
    });
    expect(prereqRes.statusCode).toBe(201);
    const prereqId = JSON.parse(prereqRes.payload).id;

    const depRes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses`,
      headers: { authorization: ownerA.authHeader },
      payload: {
        title: 'Followup 201',
        slug: `followup-201-${Date.now()}`,
        category: 'ENGINEERING',
        prerequisiteCourseId: prereqId,
      },
    });
    expect(depRes.statusCode).toBe(201);
    const depId = JSON.parse(depRes.payload).id;

    const delRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/t/${slugA}/courses/${prereqId}`,
      headers: { authorization: ownerA.authHeader },
    });
    expect(delRes.statusCode).toBe(204);

    const getDepRes = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/courses/${depId}`,
      headers: { authorization: ownerA.authHeader },
    });
    expect(getDepRes.statusCode).toBe(200);
    expect(JSON.parse(getDepRes.payload).prerequisiteCourseId).toBeNull();
  });
});
