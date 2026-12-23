import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../../src/app';
import { type TestUserSession, createTestUser } from '../../helpers/test-auth';

describe('Enrollment - Course Enrollment & Multi-Tenant Access Control', () => {
  let app: FastifyInstance;
  let ownerA: TestUserSession;
  let instructorA: TestUserSession;
  let studentA1: TestUserSession;
  let studentA2: TestUserSession;

  let ownerB: TestUserSession;
  let studentB: TestUserSession;

  const slugA = `tenant-enr-a-${Date.now()}`;
  const slugB = `tenant-enr-b-${Date.now()}`;

  let publishedCourseId: string;
  let draftCourseId: string;
  let limitedCourseId: string;
  let prereqCourseId: string;
  let advancedCourseId: string;

  let studentA2MembershipId: string;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();

    ownerA = await createTestUser({ email: `owner-enr-a-${Date.now()}@edu.com`, name: 'Owner A' });
    instructorA = await createTestUser({
      email: `inst-enr-a-${Date.now()}@edu.com`,
      name: 'Instructor A',
    });
    studentA1 = await createTestUser({
      email: `stud-enr-a1-${Date.now()}@edu.com`,
      name: 'Student A1',
    });
    studentA2 = await createTestUser({
      email: `stud-enr-a2-${Date.now()}@edu.com`,
      name: 'Student A2',
    });

    ownerB = await createTestUser({ email: `owner-enr-b-${Date.now()}@edu.com`, name: 'Owner B' });
    studentB = await createTestUser({
      email: `stud-enr-b-${Date.now()}@edu.com`,
      name: 'Student B',
    });

    // 1. Create Organization A
    await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: ownerA.authHeader },
      payload: { name: 'Enrollment Academy A', slug: slugA },
    });

    // 2. Create Organization B
    await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: ownerB.authHeader },
      payload: { name: 'Enrollment Academy B', slug: slugB },
    });

    // 3. Add instructorA, studentA1, studentA2 to Tenant A
    const inviteInst = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/members/invite`,
      headers: { authorization: ownerA.authHeader },
      payload: { email: instructorA.user.email, role: 'INSTRUCTOR' },
    });
    const { token: tokenInst } = JSON.parse(inviteInst.payload);
    await app.inject({
      method: 'POST',
      url: '/api/v1/invitations/accept',
      headers: { authorization: instructorA.authHeader },
      payload: { token: tokenInst },
    });

    const inviteS1 = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/members/invite`,
      headers: { authorization: ownerA.authHeader },
      payload: { email: studentA1.user.email, role: 'STUDENT' },
    });
    const { token: tokenS1 } = JSON.parse(inviteS1.payload);
    await app.inject({
      method: 'POST',
      url: '/api/v1/invitations/accept',
      headers: { authorization: studentA1.authHeader },
      payload: { token: tokenS1 },
    });

    const inviteS2 = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/members/invite`,
      headers: { authorization: ownerA.authHeader },
      payload: { email: studentA2.user.email, role: 'STUDENT' },
    });
    const { token: tokenS2 } = JSON.parse(inviteS2.payload);
    await app.inject({
      method: 'POST',
      url: '/api/v1/invitations/accept',
      headers: { authorization: studentA2.authHeader },
      payload: { token: tokenS2 },
    });

    const membersRes = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/members`,
      headers: { authorization: ownerA.authHeader },
    });
    const membersList = JSON.parse(membersRes.payload) as Array<{ id: string; email: string }>;
    studentA2MembershipId = membersList.find((m) => m.email === studentA2.user.email)?.id ?? '';

    // 4. Add studentB to Tenant B
    const inviteSB = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugB}/members/invite`,
      headers: { authorization: ownerB.authHeader },
      payload: { email: studentB.user.email, role: 'STUDENT' },
    });
    const { token: tokenSB } = JSON.parse(inviteSB.payload);
    await app.inject({
      method: 'POST',
      url: '/api/v1/invitations/accept',
      headers: { authorization: studentB.authHeader },
      payload: { token: tokenSB },
    });

    // 5. Create published course in Tenant A
    const resPub = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses`,
      headers: { authorization: ownerA.authHeader },
      payload: {
        title: 'Published Systems Architecture',
        slug: 'pub-sys-arch',
        category: 'ENGINEERING',
      },
    });
    publishedCourseId = JSON.parse(resPub.payload).id;
    await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/courses/${publishedCourseId}`,
      headers: { authorization: ownerA.authHeader },
      payload: { status: 'PUBLISHED' },
    });

    // 6. Create draft course in Tenant A
    const resDraft = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses`,
      headers: { authorization: ownerA.authHeader },
      payload: {
        title: 'Draft Course In Progress',
        slug: 'draft-course',
        category: 'ENGINEERING',
      },
    });
    draftCourseId = JSON.parse(resDraft.payload).id;

    // 7. Create limited capacity course in Tenant A (capacity: 1)
    const resLimited = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses`,
      headers: { authorization: ownerA.authHeader },
      payload: {
        title: 'Exclusive Seminar',
        slug: 'exclusive-seminar',
        category: 'BUSINESS',
        capacity: 1,
      },
    });
    limitedCourseId = JSON.parse(resLimited.payload).id;
    await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/courses/${limitedCourseId}`,
      headers: { authorization: ownerA.authHeader },
      payload: { status: 'PUBLISHED' },
    });

    // 8. Create prerequisite chain: Course P -> Course Advanced
    const resPrereq = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses`,
      headers: { authorization: ownerA.authHeader },
      payload: {
        title: 'Prerequisite Foundations 101',
        slug: 'foundations-101',
        category: 'SCIENCE',
      },
    });
    prereqCourseId = JSON.parse(resPrereq.payload).id;
    await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/courses/${prereqCourseId}`,
      headers: { authorization: ownerA.authHeader },
      payload: { status: 'PUBLISHED' },
    });

    const resAdv = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses`,
      headers: { authorization: ownerA.authHeader },
      payload: {
        title: 'Advanced Mastery 201',
        slug: 'advanced-201',
        category: 'SCIENCE',
        prerequisiteCourseId: prereqCourseId,
      },
    });
    advancedCourseId = JSON.parse(resAdv.payload).id;
    await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/courses/${advancedCourseId}`,
      headers: { authorization: ownerA.authHeader },
      payload: { status: 'PUBLISHED' },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('1. Student can self-enroll into a published course', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${publishedCourseId}/enroll`,
      headers: { authorization: studentA1.authHeader },
      payload: {},
    });

    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.payload);
    expect(body.status).toBe('ACTIVE');
    expect(body.enrollmentType).toBe('SELF');
    expect(body.courseId).toBe(publishedCourseId);
    expect(body.learner.email).toBe(studentA1.user.email);
  });

  it('2. Duplicate self-enrollment attempt returns 409 Conflict', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${publishedCourseId}/enroll`,
      headers: { authorization: studentA1.authHeader },
      payload: {},
    });

    expect(res.statusCode).toBe(409);
    const body = JSON.parse(res.payload);
    expect(body.code).toBe('ALREADY_ENROLLED');
  });

  it('3. Student self-enrollment into a DRAFT course fails with 400 Bad Request', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${draftCourseId}/enroll`,
      headers: { authorization: studentA1.authHeader },
      payload: {},
    });

    expect(res.statusCode).toBe(400);
    const body = JSON.parse(res.payload);
    expect(body.code).toBe('ENROLLMENT_NOT_ALLOWED');
  });

  it('4. Course capacity limit is strictly enforced', async () => {
    // First student enrolls into course with capacity 1
    const res1 = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${limitedCourseId}/enroll`,
      headers: { authorization: studentA1.authHeader },
      payload: {},
    });
    expect(res1.statusCode).toBe(201);

    // Second student attempts to enroll into full course
    const res2 = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${limitedCourseId}/enroll`,
      headers: { authorization: studentA2.authHeader },
      payload: {},
    });
    expect(res2.statusCode).toBe(400);
    const body2 = JSON.parse(res2.payload);
    expect(body2.code).toBe('ENROLLMENT_NOT_ALLOWED');
    expect(body2.message).toContain('maximum student capacity');
  });

  it('5. Prerequisite course completion is validated prior to enrollment', async () => {
    // Student A2 tries to enroll in Advanced 201 without completing Foundations 101
    const resDenied = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${advancedCourseId}/enroll`,
      headers: { authorization: studentA2.authHeader },
      payload: {},
    });
    expect(resDenied.statusCode).toBe(400);
    const bodyDenied = JSON.parse(resDenied.payload);
    expect(bodyDenied.message).toContain('prerequisite');

    // Student A2 enrolls in Foundations 101
    const resPrereqEnroll = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${prereqCourseId}/enroll`,
      headers: { authorization: studentA2.authHeader },
      payload: {},
    });
    expect(resPrereqEnroll.statusCode).toBe(201);
    const prereqEnrollmentId = JSON.parse(resPrereqEnroll.payload).id;

    // Instructor marks Foundations 101 as COMPLETED
    const resComplete = await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/courses/${prereqCourseId}/enrollments/${prereqEnrollmentId}/status`,
      headers: { authorization: ownerA.authHeader },
      payload: { status: 'COMPLETED' },
    });
    expect(resComplete.statusCode).toBe(200);

    // Student A2 can now successfully enroll in Advanced 201!
    const resSuccess = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${advancedCourseId}/enroll`,
      headers: { authorization: studentA2.authHeader },
      payload: {},
    });
    expect(resSuccess.statusCode).toBe(201);
    expect(JSON.parse(resSuccess.payload).status).toBe('ACTIVE');
  });

  it('6. Instructor/Admin can directly assign students to courses', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${publishedCourseId}/assign`,
      headers: { authorization: ownerA.authHeader },
      payload: {
        learnerMembershipId: studentA2MembershipId,
        reason: 'Assigned for cohort training',
      },
    });

    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.payload);
    expect(body.status).toBe('ACTIVE');
    expect(body.enrollmentType).toBe('ASSIGNED');
    expect(body.learner.email).toBe(studentA2.user.email);
  });

  it('7. Course roster returns enrolled learners and capacity metrics for instructors, denies learners', async () => {
    // Instructor/Admin view
    const resRoster = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/courses/${publishedCourseId}/roster`,
      headers: { authorization: ownerA.authHeader },
    });

    expect(resRoster.statusCode).toBe(200);
    const body = JSON.parse(resRoster.payload);
    expect(body.course.id).toBe(publishedCourseId);
    expect(body.course.activeEnrollmentCount).toBe(2);
    expect(body.enrollments).toHaveLength(2);

    // Learner denied access to roster
    const resDenied = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/courses/${publishedCourseId}/roster`,
      headers: { authorization: studentA1.authHeader },
    });
    expect(resDenied.statusCode).toBe(403);
  });

  it('8. My Learning endpoint returns enrolled courses for authenticated learner', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/my-learning`,
      headers: { authorization: studentA1.authHeader },
    });

    expect(res.statusCode).toBe(200);
    const list = JSON.parse(res.payload) as Array<{ courseId: string }>;
    expect(list.length).toBeGreaterThanOrEqual(1);
    const enrolledCourseIds = list.map((e) => e.courseId);
    expect(enrolledCourseIds).toContain(publishedCourseId);
  });

  it('9. Dropping an enrollment updates status, logs history, and enables reactivation', async () => {
    // Student A1 drops published course
    const myEnrollment = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/courses/${publishedCourseId}/my-enrollment`,
      headers: { authorization: studentA1.authHeader },
    });
    const enrollmentId = JSON.parse(myEnrollment.payload).id;

    const resDrop = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${publishedCourseId}/enrollments/${enrollmentId}/drop`,
      headers: { authorization: studentA1.authHeader },
      payload: { reason: 'Need to focus on other coursework' },
    });
    expect(resDrop.statusCode).toBe(200);
    expect(JSON.parse(resDrop.payload).status).toBe('DROPPED');

    // Inspect history
    const resHistory = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/courses/${publishedCourseId}/enrollments/${enrollmentId}/history`,
      headers: { authorization: studentA1.authHeader },
    });
    expect(resHistory.statusCode).toBe(200);
    const history = JSON.parse(resHistory.payload);
    expect(history.length).toBeGreaterThanOrEqual(2);
    expect(history[0].toStatus).toBe('DROPPED');

    // Re-enrollment reactivates enrollment back to ACTIVE
    const resReenroll = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${publishedCourseId}/enroll`,
      headers: { authorization: studentA1.authHeader },
      payload: {},
    });
    expect(resReenroll.statusCode).toBe(201);
    expect(JSON.parse(resReenroll.payload).status).toBe('ACTIVE');
  });

  it('10. Cross-Tenant IDOR Attack Denial: Tenant B learner cannot enroll or access Tenant A courses', async () => {
    // Tenant B student attempts to self-enroll in Tenant A course using Tenant B URL slug
    const resCross1 = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugB}/courses/${publishedCourseId}/enroll`,
      headers: { authorization: studentB.authHeader },
      payload: {},
    });
    expect(resCross1.statusCode).toBe(404);

    // Tenant B student attempts to access Tenant A URL slug (not a member of Tenant A)
    const resCross2 = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${publishedCourseId}/enroll`,
      headers: { authorization: studentB.authHeader },
      payload: {},
    });
    expect(resCross2.statusCode).toBe(404);

    // Tenant B admin attempts to view Tenant A roster
    const resCross3 = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugB}/courses/${publishedCourseId}/roster`,
      headers: { authorization: ownerB.authHeader },
    });
    expect(resCross3.statusCode).toBe(404);
  });

  it('11. Concurrent self-enrollment requests respect maxCapacity without exceeding seat limit', async () => {
    const capRes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses`,
      headers: { authorization: ownerA.authHeader },
      payload: {
        title: 'Single Seat Seminar',
        slug: `single-seat-${Date.now()}`,
        category: 'ENGINEERING',
        capacity: 1,
      },
    });
    expect(capRes.statusCode).toBe(201);
    const singleSeatCourseId = JSON.parse(capRes.payload).id;

    await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/courses/${singleSeatCourseId}`,
      headers: { authorization: ownerA.authHeader },
      payload: { status: 'PUBLISHED' },
    });

    const [r1, r2] = await Promise.all([
      app.inject({
        method: 'POST',
        url: `/api/v1/t/${slugA}/courses/${singleSeatCourseId}/enroll`,
        headers: { authorization: studentA1.authHeader },
        payload: {},
      }),
      app.inject({
        method: 'POST',
        url: `/api/v1/t/${slugA}/courses/${singleSeatCourseId}/enroll`,
        headers: { authorization: studentA2.authHeader },
        payload: {},
      }),
    ]);

    const statuses = [r1.statusCode, r2.statusCode].sort((a, b) => a - b);
    expect(statuses[0]).toBe(201);
    expect(statuses[1]).toBe(400);
  });
});
