import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../../src/app';
import { type TestUserSession, createTestUser } from '../../helpers/test-auth';

describe('Announcements System Integration (SCR-ANNC-01)', () => {
  let app: FastifyInstance;
  let ownerA: TestUserSession;
  let instructorA: TestUserSession;
  let studentA: TestUserSession;
  let ownerB: TestUserSession;

  const slugA = `tenant-annc-a-${Date.now()}`;
  const slugB = `tenant-annc-b-${Date.now()}`;
  let courseAId: string;
  let announcementId: string;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();

    ownerA = await createTestUser({
      email: `owner-annc-${Date.now()}@test.com`,
      name: 'Owner Annc A',
    });
    instructorA = await createTestUser({
      email: `instructor-annc-${Date.now()}@test.com`,
      name: 'Instructor Annc A',
    });
    studentA = await createTestUser({
      email: `student-annc-${Date.now()}@test.com`,
      name: 'Student Annc A',
    });
    ownerB = await createTestUser({
      email: `owner-annc-b-${Date.now()}@test.com`,
      name: 'Owner Annc B',
    });

    // 1. Create Tenant A & Tenant B
    await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: ownerA.authHeader },
      payload: { name: 'Academy Alpha', slug: slugA },
    });

    await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: ownerB.authHeader },
      payload: { name: 'Academy Beta', slug: slugB },
    });

    // 2. Add Instructor and Student to Tenant A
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

    // 3. Create a course in Tenant A by Instructor A
    const courseRes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses`,
      headers: { authorization: instructorA.authHeader },
      payload: {
        title: 'Fullstack Systems',
        slug: `course-fs-${Date.now()}`,
        description: 'Deep dive into fullstack architectures',
        category: 'ENGINEERING',
      },
    });
    expect(courseRes.statusCode).toBe(201);
    const courseData = JSON.parse(courseRes.payload);
    courseAId = courseData.id;
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('1. Owner creates organization-wide announcement (dispatches notifications)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/announcements`,
      headers: { authorization: ownerA.authHeader },
      payload: {
        title: 'Midterm Break Schedule',
        content: 'Campus library will remain open 24/7 during the break.',
        targetAudience: 'ALL_MEMBERS',
        status: 'PUBLISHED',
      },
    });

    expect(res.statusCode).toBe(201);
    const data = JSON.parse(res.payload);
    expect(data.id).toBeDefined();
    expect(data.title).toBe('Midterm Break Schedule');
    expect(data.targetAudience).toBe('ALL_MEMBERS');
    expect(data.status).toBe('PUBLISHED');
    announcementId = data.id;

    // Student should immediately see the announcement in their feed
    const studentFeedRes = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/announcements`,
      headers: { authorization: studentA.authHeader },
    });
    expect(studentFeedRes.statusCode).toBe(200);
    const feed = JSON.parse(studentFeedRes.payload) as { items: Array<{ id: string }> };
    expect(feed.items.some((a) => a.id === announcementId)).toBe(true);

    // Student should have an unread notification generated
    const notifRes = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/notifications?type=ANNOUNCEMENT`,
      headers: { authorization: studentA.authHeader },
    });
    expect(notifRes.statusCode).toBe(200);
    const notifs = JSON.parse(notifRes.payload) as {
      items: Array<{ resourceId?: string | null }>;
    };
    expect(notifs.items.some((n) => n.resourceId === announcementId)).toBe(true);
  });

  it('2. Student cannot create organization announcement (403 Forbidden)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/announcements`,
      headers: { authorization: studentA.authHeader },
      payload: {
        title: 'Unauthorized Post',
        content: 'This should be blocked',
        targetAudience: 'ALL_MEMBERS',
        status: 'PUBLISHED',
      },
    });

    expect(res.statusCode).toBe(403);
    const data = JSON.parse(res.payload);
    expect(data.code).toBe('FORBIDDEN');
  });

  it('3. Instructor creates course-specific announcement', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/announcements`,
      headers: { authorization: instructorA.authHeader },
      payload: {
        courseId: courseAId,
        title: 'Project Submission Deadline Extended',
        content: 'You have an additional 48 hours for the term project.',
        targetAudience: 'ENROLLED_STUDENTS',
        status: 'PUBLISHED',
      },
    });

    expect(res.statusCode).toBe(201);
    const data = JSON.parse(res.payload);
    expect(data.courseId).toBe(courseAId);
    expect(data.targetAudience).toBe('ENROLLED_STUDENTS');
  });

  it('4. Cross-tenant IDOR defense: Tenant B cannot access Tenant A announcement (404 Not Found)', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugB}/announcements/${announcementId}`,
      headers: { authorization: ownerB.authHeader },
    });

    // Invariant: Cross-tenant lookup returns 404
    expect(res.statusCode).toBe(404);
  });

  it('5. Author updates announcement title and content', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/announcements/${announcementId}`,
      headers: { authorization: ownerA.authHeader },
      payload: {
        title: 'Updated: Midterm Break Schedule',
        content: 'Library hours extended to 24/7 with cafe service included.',
      },
    });

    expect(res.statusCode).toBe(200);
    const data = JSON.parse(res.payload);
    expect(data.title).toBe('Updated: Midterm Break Schedule');
  });

  it('6. Author deletes announcement cleanly', async () => {
    const res = await app.inject({
      method: 'DELETE',
      url: `/api/v1/t/${slugA}/announcements/${announcementId}`,
      headers: { authorization: ownerA.authHeader },
    });

    expect(res.statusCode).toBe(200);
    const data = JSON.parse(res.payload);
    expect(data.success).toBe(true);

    // Verify it is gone
    const checkRes = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/announcements/${announcementId}`,
      headers: { authorization: ownerA.authHeader },
    });
    expect(checkRes.statusCode).toBe(404);
  });

  it('7. Rejects invalid scheduledFor dates and dispatches notifications when DRAFT transitions to PUBLISHED', async () => {
    const pastRes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/announcements`,
      headers: { authorization: ownerA.authHeader },
      payload: {
        title: 'Past Scheduled Notice',
        content: 'Should fail validation because date is in the past.',
        targetAudience: 'ALL_MEMBERS',
        status: 'SCHEDULED',
        scheduledFor: new Date(Date.now() - 60_000).toISOString(),
      },
    });
    expect(pastRes.statusCode).toBe(400);
    expect(JSON.parse(pastRes.payload).code).toBe('INVALID_SCHEDULE_TIME');

    // Create as DRAFT first
    const draftRes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/announcements`,
      headers: { authorization: ownerA.authHeader },
      payload: {
        title: 'Draft Notice Ready For Publish',
        content: 'Publishing this notice later should alert members.',
        targetAudience: 'STUDENTS_ONLY',
        status: 'DRAFT',
      },
    });
    expect(draftRes.statusCode).toBe(201);
    const draftData = JSON.parse(draftRes.payload);

    // Publish via PATCH
    const publishRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/announcements/${draftData.id}`,
      headers: { authorization: ownerA.authHeader },
      payload: { status: 'PUBLISHED' },
    });
    expect(publishRes.statusCode).toBe(200);
    expect(JSON.parse(publishRes.payload).status).toBe('PUBLISHED');

    // Student receives dispatched notification
    const notifRes = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/notifications?type=ANNOUNCEMENT`,
      headers: { authorization: studentA.authHeader },
    });
    expect(notifRes.statusCode).toBe(200);
    const notifData = JSON.parse(notifRes.payload) as {
      items: Array<{ resourceId?: string | null }>;
    };
    expect(notifData.items.some((n) => n.resourceId === draftData.id)).toBe(true);
  });
});
