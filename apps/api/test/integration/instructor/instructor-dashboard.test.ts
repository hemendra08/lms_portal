import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../../src/app';
import { type TestUserSession, createTestUser } from '../../helpers/test-auth';

describe('Instructor - Real Tenant-Scoped Dashboard & Activity Analytics', () => {
  let app: FastifyInstance;
  let ownerA: TestUserSession;
  let instructorA1: TestUserSession;
  let instructorA2: TestUserSession;
  let studentA: TestUserSession;
  let instructorB: TestUserSession;

  const slugA = `tenant-inst-a-${Date.now()}`;
  const slugB = `tenant-inst-b-${Date.now()}`;

  let course1Id: string;
  let course2Id: string;
  let quizId: string;
  let lesson1Id: string;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();

    ownerA = await createTestUser({
      email: `owner-inst-a-${Date.now()}@test.com`,
      name: 'Owner A',
    });
    instructorA1 = await createTestUser({
      email: `inst1-a-${Date.now()}@test.com`,
      name: 'Instructor A1',
    });
    instructorA2 = await createTestUser({
      email: `inst2-a-${Date.now()}@test.com`,
      name: 'Instructor A2',
    });
    studentA = await createTestUser({
      email: `stud-inst-a-${Date.now()}@test.com`,
      name: 'Student A',
    });
    instructorB = await createTestUser({
      email: `inst-b-${Date.now()}@test.com`,
      name: 'Instructor B',
    });

    // 1. Create Tenant A & Tenant B
    await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: ownerA.authHeader },
      payload: { name: 'Faculty Academy A', slug: slugA },
    });

    await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: instructorB.authHeader },
      payload: { name: 'Faculty Academy B', slug: slugB },
    });

    // 2. Add members to Tenant A
    const inviteInst1 = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/members/invite`,
      headers: { authorization: ownerA.authHeader },
      payload: { email: instructorA1.user.email, role: 'INSTRUCTOR' },
    });
    const { token: t1 } = JSON.parse(inviteInst1.payload);
    await app.inject({
      method: 'POST',
      url: '/api/v1/invitations/accept',
      headers: { authorization: instructorA1.authHeader },
      payload: { token: t1 },
    });

    const inviteInst2 = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/members/invite`,
      headers: { authorization: ownerA.authHeader },
      payload: { email: instructorA2.user.email, role: 'INSTRUCTOR' },
    });
    const { token: t2 } = JSON.parse(inviteInst2.payload);
    await app.inject({
      method: 'POST',
      url: '/api/v1/invitations/accept',
      headers: { authorization: instructorA2.authHeader },
      payload: { token: t2 },
    });

    const inviteStud = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/members/invite`,
      headers: { authorization: ownerA.authHeader },
      payload: { email: studentA.user.email, role: 'STUDENT' },
    });
    const { token: tS } = JSON.parse(inviteStud.payload);
    await app.inject({
      method: 'POST',
      url: '/api/v1/invitations/accept',
      headers: { authorization: studentA.authHeader },
      payload: { token: tS },
    });

    // Query instructorA1 membership id
    const resMembers = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/members`,
      headers: { authorization: ownerA.authHeader },
    });
    const membersList = JSON.parse(resMembers.payload) as Array<{ userId: string; id: string }>;
    const mInst1 = membersList.find((m) => m.userId === instructorA1.user.id);
    const mInst2 = membersList.find((m) => m.userId === instructorA2.user.id);
    if (!mInst1 || !mInst2) throw new Error('Instructors not found in members list');

    // 3. Create Course 1 assigned to Instructor A1
    const resC1 = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses`,
      headers: { authorization: ownerA.authHeader },
      payload: {
        title: 'Kubernetes Cluster Architecture',
        slug: 'kubernetes-cluster-architecture',
        category: 'ENGINEERING',
        instructorMembershipId: mInst1.id,
      },
    });
    course1Id = JSON.parse(resC1.payload).id;

    // Publish Course 1
    await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/courses/${course1Id}`,
      headers: { authorization: ownerA.authHeader },
      payload: { status: 'PUBLISHED' },
    });

    // Add module and lesson to Course 1
    const resMod = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${course1Id}/modules`,
      headers: { authorization: instructorA1.authHeader },
      payload: { title: 'Module 1: Control Plane' },
    });
    const modId = JSON.parse(resMod.payload).id;

    const resLes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${course1Id}/modules/${modId}/lessons`,
      headers: { authorization: instructorA1.authHeader },
      payload: { title: 'Lesson 1: etcd and API Server' },
    });
    lesson1Id = JSON.parse(resLes.payload).id;

    // Publish lesson 1
    const pubLessonRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/courses/${course1Id}/lessons/${lesson1Id}`,
      headers: { authorization: instructorA1.authHeader },
      payload: { status: 'PUBLISHED' },
    });
    expect(pubLessonRes.statusCode).toBe(200);

    // 4. Create Course 2 assigned to Instructor A2
    const resC2 = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses`,
      headers: { authorization: ownerA.authHeader },
      payload: {
        title: 'Cybersecurity Threat Modeling',
        slug: 'cybersecurity-threat-modeling',
        category: 'SCIENCE',
        instructorMembershipId: mInst2.id,
      },
    });
    expect(resC2.statusCode).toBe(201);
    course2Id = JSON.parse(resC2.payload).id;

    // 5. Enroll Student A in Course 1
    const enrRes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${course1Id}/enroll`,
      headers: { authorization: studentA.authHeader },
      payload: {},
    });
    const enrId = JSON.parse(enrRes.payload).id;
    expect(enrId).toBeDefined();

    // Student completes lesson 1
    const progRes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${course1Id}/lessons/${lesson1Id}/progress`,
      headers: { authorization: studentA.authHeader },
      payload: { completed: true },
    });
    expect(progRes.statusCode).toBe(200);

    // 6. Create Quiz on Course 1
    const resQuiz = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes`,
      headers: { authorization: instructorA1.authHeader },
      payload: {
        courseId: course1Id,
        title: 'Control Plane Evaluation',
        slug: 'control-plane-evaluation',
        timeLimitMinutes: 20,
        passingScorePercentage: 70,
      },
    });
    quizId = JSON.parse(resQuiz.payload).id;

    const resQ1 = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}/questions`,
      headers: { authorization: instructorA1.authHeader },
      payload: {
        questionText: 'What is the primary datastore in Kubernetes?',
        questionType: 'SINGLE_CHOICE',
        points: 10,
        options: [
          { optionText: 'etcd', isCorrect: true },
          { optionText: 'Redis', isCorrect: false },
        ],
      },
    });
    const q1Body = JSON.parse(resQ1.payload);

    await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}/publish`,
      headers: { authorization: instructorA1.authHeader },
    });

    // Student A takes and submits the quiz
    const attRes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}/attempts`,
      headers: { authorization: studentA.authHeader },
    });
    const attId = JSON.parse(attRes.payload).id;

    await app.inject({
      method: 'PUT',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}/attempts/${attId}/answers`,
      headers: { authorization: studentA.authHeader },
      payload: { questionId: q1Body.id, selectedOptionIds: [q1Body.options[0].id] },
    });

    await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}/attempts/${attId}/submit`,
      headers: { authorization: studentA.authHeader },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('1. should allow instructor to view dashboard scoped only to assigned courses', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/instructor/dashboard`,
      headers: { authorization: instructorA1.authHeader },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);

    // Instructor A1 only teaches Course 1, NOT Course 2
    expect(body.stats.totalCourses).toBe(1);
    expect(body.stats.publishedCourses).toBe(1);
    expect(body.stats.draftCourses).toBe(0);
    expect(body.stats.totalEnrollments).toBe(1);
    expect(body.stats.activeEnrollments).toBe(0);
    expect(body.stats.completedEnrollments).toBe(1);
    expect(body.stats.totalQuizzes).toBe(1);
    expect(body.stats.totalQuizAttempts).toBe(1);
    expect(body.stats.averageQuizScore).toBe(100);
    expect(body.stats.quizPassRate).toBe(100);

    // Verify assigned courses list
    expect(body.assignedCourses).toHaveLength(1);
    expect(body.assignedCourses[0].id).toBe(course1Id);
    expect(body.assignedCourses[0].enrolledCount).toBe(1);

    // Verify recent enrollments
    expect(body.recentEnrollments).toHaveLength(1);
    expect(body.recentEnrollments[0].learnerName).toBe('Student A');
    expect(body.recentEnrollments[0].progressPercentage).toBe(100);

    // Verify recent quiz submissions
    expect(body.recentQuizSubmissions).toHaveLength(1);
    expect(body.recentQuizSubmissions[0].quizTitle).toBe('Control Plane Evaluation');
    expect(body.recentQuizSubmissions[0].passed).toBe(true);

    // Verify recent activity
    expect(body.recentActivity.length).toBeGreaterThanOrEqual(1);
    expect(body.recentActivity[0].learnerName).toBe('Student A');
  });

  it('2. should allow organization owner to view tenant-wide instructor aggregate', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/instructor/dashboard`,
      headers: { authorization: ownerA.authHeader },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);

    // Owner sees both Course 1 and Course 2
    expect(body.stats.totalCourses).toBe(2);
    expect(body.assignedCourses).toHaveLength(2);
    expect(body.assignedCourses.some((c: { id: string }) => c.id === course2Id)).toBe(true);
  });

  it('3. should deny learner access to instructor dashboard (403 Forbidden)', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/instructor/dashboard`,
      headers: { authorization: studentA.authHeader },
    });

    expect(res.statusCode).toBe(403);
    const body = JSON.parse(res.payload);
    expect(body.code).toBe('FORBIDDEN');
  });

  it('4. should enforce cross-tenant isolation (IDOR Attack -> 404 Not Found)', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/instructor/dashboard`,
      headers: { authorization: instructorB.authHeader },
    });

    // Instructor B is not a member of Tenant A
    expect(res.statusCode).toBe(404);
    const body = JSON.parse(res.payload);
    expect(body.code).toBe('ORGANIZATION_NOT_FOUND');
  });
});
