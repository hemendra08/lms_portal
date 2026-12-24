import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../../src/app';
import { type TestUserSession, createTestUser } from '../../helpers/test-auth';

describe('Enrollment - Student Learning Player & Progress Tracking', () => {
  let app: FastifyInstance;
  let ownerA: TestUserSession;
  let instructorA: TestUserSession;
  let studentA1: TestUserSession;
  let studentA2: TestUserSession; // Un-enrolled student

  let studentB: TestUserSession; // Tenant B student

  const slugA = `tenant-prog-a-${Date.now()}`;
  const slugB = `tenant-prog-b-${Date.now()}`;

  let courseId: string;
  let moduleId: string;
  let lessonId1: string;
  let lessonId2: string;
  let enrollmentIdA1: string;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();

    ownerA = await createTestUser({ email: `owner-prog-a-${Date.now()}@edu.com`, name: 'Owner A' });
    instructorA = await createTestUser({
      email: `inst-prog-a-${Date.now()}@edu.com`,
      name: 'Instructor A',
    });
    studentA1 = await createTestUser({
      email: `stud-prog-a1-${Date.now()}@edu.com`,
      name: 'Student A1',
    });
    studentA2 = await createTestUser({
      email: `stud-prog-a2-${Date.now()}@edu.com`,
      name: 'Student A2',
    });

    studentB = await createTestUser({
      email: `stud-prog-b-${Date.now()}@edu.com`,
      name: 'Student B',
    });

    // 1. Create Organization A & B
    await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: ownerA.authHeader },
      payload: { name: 'Progress Academy A', slug: slugA },
    });

    await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: studentB.authHeader },
      payload: { name: 'Progress Academy B', slug: slugB },
    });

    // 2. Add members to Organization A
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

    // 3. Create course with 1 module and 2 lessons in Tenant A
    const resCourse = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses`,
      headers: { authorization: ownerA.authHeader },
      payload: {
        title: 'Distributed State Machines',
        slug: 'distributed-state-machines',
        category: 'ENGINEERING',
      },
    });
    courseId = JSON.parse(resCourse.payload).id;

    // Publish course
    await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/courses/${courseId}`,
      headers: { authorization: ownerA.authHeader },
      payload: { status: 'PUBLISHED' },
    });

    // Add module
    const resMod = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${courseId}/modules`,
      headers: { authorization: ownerA.authHeader },
      payload: { title: 'Module 1: Consensus Fundamentals' },
    });
    moduleId = JSON.parse(resMod.payload).id;

    // Add Lesson 1
    const resLes1 = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${courseId}/modules/${moduleId}/lessons`,
      headers: { authorization: ownerA.authHeader },
      payload: {
        title: 'Lesson 1: Raft Protocol',
        contentType: 'MARKDOWN',
        body: '# Raft Protocol Explained',
      },
    });
    lessonId1 = JSON.parse(resLes1.payload).id;

    // Add Lesson 2
    const resLes2 = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${courseId}/modules/${moduleId}/lessons`,
      headers: { authorization: ownerA.authHeader },
      payload: {
        title: 'Lesson 2: Paxos Variant',
        contentType: 'MARKDOWN',
        body: '# Paxos Protocol Explained',
      },
    });
    lessonId2 = JSON.parse(resLes2.payload).id;

    // Publish both lessons so enrolled students can view and track progress on them
    for (const lid of [lessonId1, lessonId2]) {
      const pubRes = await app.inject({
        method: 'PATCH',
        url: `/api/v1/t/${slugA}/courses/${courseId}/lessons/${lid}`,
        headers: { authorization: ownerA.authHeader },
        payload: { status: 'PUBLISHED' },
      });
      expect(pubRes.statusCode).toBe(200);
    }

    // 4. Enroll Student A1 in the course
    const resEnroll = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${courseId}/enroll`,
      headers: { authorization: studentA1.authHeader },
      payload: {},
    });
    expect(resEnroll.statusCode).toBe(201);
    enrollmentIdA1 = JSON.parse(resEnroll.payload).id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('1. Enrolled student can access the course learning player and syllabus', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/courses/${courseId}/player`,
      headers: { authorization: studentA1.authHeader },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.course.id).toBe(courseId);
    expect(body.progress.totalLessons).toBe(2);
    expect(body.progress.completedLessons).toBe(0);
    expect(body.progress.progressPercentage).toBe(0);
    expect(body.progress.isCompleted).toBe(false);
    expect(body.modules).toHaveLength(1);
    expect(body.modules[0].lessons).toHaveLength(2);
  });

  it('2. Un-enrolled student is denied access to course player with 403 Forbidden', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/courses/${courseId}/player`,
      headers: { authorization: studentA2.authHeader },
    });

    expect(res.statusCode).toBe(403);
    const body = JSON.parse(res.payload);
    expect(body.code).toBe('ENROLLMENT_REQUIRED');
  });

  it('3. Instructor/Admin can preview course player even without learner enrollment', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/courses/${courseId}/player`,
      headers: { authorization: ownerA.authHeader },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.course.id).toBe(courseId);
    expect(body.progress.totalLessons).toBe(2);
  });

  it('4. Completing Lesson 1 updates progress percentage accurately to 50%', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${courseId}/lessons/${lessonId1}/progress`,
      headers: { authorization: studentA1.authHeader },
      payload: { completed: true },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.completedLessons).toBe(1);
    expect(body.totalLessons).toBe(2);
    expect(body.progressPercentage).toBe(50);
    expect(body.isCompleted).toBe(false);
    expect(body.completedLessonIds).toContain(lessonId1);
  });

  it('5. Completing Lesson 2 reaches 100% and auto-completes enrollment status', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${courseId}/lessons/${lessonId2}/progress`,
      headers: { authorization: studentA1.authHeader },
      payload: { completed: true },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.completedLessons).toBe(2);
    expect(body.progressPercentage).toBe(100);
    expect(body.isCompleted).toBe(true);
    expect(body.enrollmentStatus).toBe('COMPLETED');
    expect(body.completedAt).not.toBeNull();

    // Verify enrollment record in database reflected COMPLETED
    const resMyEnr = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/courses/${courseId}/my-enrollment`,
      headers: { authorization: studentA1.authHeader },
    });
    expect(resMyEnr.statusCode).toBe(200);
    expect(JSON.parse(resMyEnr.payload).status).toBe('COMPLETED');
  });

  it('6. Marking a lesson incomplete reverts progress percentage and status to ACTIVE', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${courseId}/lessons/${lessonId2}/progress`,
      headers: { authorization: studentA1.authHeader },
      payload: { completed: false },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.completedLessons).toBe(1);
    expect(body.progressPercentage).toBe(50);
    expect(body.isCompleted).toBe(false);
    expect(body.enrollmentStatus).toBe('ACTIVE');
    expect(body.completedAt).toBeNull();
  });

  it('7. Un-enrolled student cannot record progress (403 Forbidden)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${courseId}/lessons/${lessonId1}/progress`,
      headers: { authorization: studentA2.authHeader },
      payload: { completed: true },
    });

    expect(res.statusCode).toBe(403);
    const body = JSON.parse(res.payload);
    expect(body.code).toBe('ENROLLMENT_REQUIRED');
  });

  it('8. Cross-Tenant IDOR Attack: Tenant B user cannot access player or update progress in Tenant A (404)', async () => {
    // Tenant B student requests Tenant A course player via Tenant B slug
    const resCross1 = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugB}/courses/${courseId}/player`,
      headers: { authorization: studentB.authHeader },
    });
    expect(resCross1.statusCode).toBe(404);

    // Tenant B student requests progress via Tenant B slug
    const resCross2 = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugB}/courses/${courseId}/lessons/${lessonId1}/progress`,
      headers: { authorization: studentB.authHeader },
      payload: { completed: true },
    });
    expect(resCross2.statusCode).toBe(404);
  });

  it('9. Enrolled student can record lesson access for resume learning tracking', async () => {
    const resAccess = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${courseId}/lessons/${lessonId2}/access`,
      headers: { authorization: studentA1.authHeader },
    });

    expect(resAccess.statusCode).toBe(200);
    const body = JSON.parse(resAccess.payload);
    expect(body.success).toBe(true);
    expect(body.lastAccessedLessonId).toBe(lessonId2);
    expect(body.lastAccessedAt).toBeDefined();

    // Verify GET /progress returns lastAccessedLessonId and remainingLessons
    const resProg = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/courses/${courseId}/progress`,
      headers: { authorization: studentA1.authHeader },
    });
    expect(resProg.statusCode).toBe(200);
    const progBody = JSON.parse(resProg.payload);
    expect(progBody.lastAccessedLessonId).toBe(lessonId2);
    expect(progBody.remainingLessons).toBe(1);
    expect(progBody.completedLessons).toBe(1);
    expect(progBody.totalLessons).toBe(2);
  });

  it('10. Enrolled student can fetch chronological learning activity history', async () => {
    const resHist = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/courses/${courseId}/progress/history`,
      headers: { authorization: studentA1.authHeader },
    });

    expect(resHist.statusCode).toBe(200);
    const historyList = JSON.parse(resHist.payload) as Array<{
      action: string;
      lessonTitle?: string;
    }>;
    expect(historyList.length).toBeGreaterThanOrEqual(2);
    // Recent actions should include ACCESSED, COMPLETED, or UNCOMPLETED
    const actions = historyList.map((h) => h.action);
    expect(actions).toContain('ACCESSED');
    expect(historyList[0].lessonTitle).toBeDefined();
  });

  it('11. Instructor/Admin can view authorized student detailed progress breakdown', async () => {
    const resDetail = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/courses/${courseId}/enrollments/${enrollmentIdA1}/progress`,
      headers: { authorization: ownerA.authHeader },
    });

    expect(resDetail.statusCode).toBe(200);
    const detail = JSON.parse(resDetail.payload);
    expect(detail.learner.name).toBe('Student A1');
    expect(detail.enrollment.id).toBe(enrollmentIdA1);
    expect(detail.progress.totalLessons).toBe(2);
    expect(detail.progress.completedLessons).toBe(1);
    expect(detail.progress.remainingLessons).toBe(1);
    expect(detail.completedLessonsList).toHaveLength(1);
    expect(detail.completedLessonsList[0].lessonId).toBe(lessonId1);
    expect(detail.recentActivity.length).toBeGreaterThanOrEqual(1);
  });

  it('12. Non-instructor student cannot inspect another learner progress breakdown (403 Forbidden)', async () => {
    const resDenied = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/courses/${courseId}/enrollments/${enrollmentIdA1}/progress`,
      headers: { authorization: studentA2.authHeader },
    });

    expect(resDenied.statusCode).toBe(403);
    expect(JSON.parse(resDenied.payload).code).toBe('FORBIDDEN');
  });

  it('13. Cross-Tenant IDOR: Tenant B student cannot access Student A1 progress breakdown (404)', async () => {
    const resCross = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugB}/courses/${courseId}/enrollments/${enrollmentIdA1}/progress`,
      headers: { authorization: studentB.authHeader },
    });

    expect(resCross.statusCode).toBe(404);
  });

  it('14. GET /my-learning returns enriched real progress indicators and lastAccessedLessonId', async () => {
    const resMy = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/my-learning`,
      headers: { authorization: studentA1.authHeader },
    });

    expect(resMy.statusCode).toBe(200);
    const enrollments = JSON.parse(resMy.payload);
    expect(enrollments).toHaveLength(1);
    const myCourse = enrollments[0];
    expect(myCourse.lastAccessedLessonId).toBe(lessonId2);
    expect(myCourse.progress).toBeDefined();
    expect(myCourse.progress.totalLessons).toBe(2);
    expect(myCourse.progress.completedLessons).toBe(1);
    expect(myCourse.progress.remainingLessons).toBe(1);
    expect(myCourse.progress.progressPercentage).toBe(50);
  });

  it('15. Draft lessons stay hidden from enrolled learners in player and reject progress mutations', async () => {
    const resDraftLesson = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${courseId}/modules/${moduleId}/lessons`,
      headers: { authorization: ownerA.authHeader },
      payload: {
        title: 'Lesson 3: Unfinished Draft',
        contentType: 'MARKDOWN',
        body: '# Draft content',
      },
    });
    expect(resDraftLesson.statusCode).toBe(201);
    const draftLessonId = JSON.parse(resDraftLesson.payload).id;

    const playerRes = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/courses/${courseId}/player`,
      headers: { authorization: studentA1.authHeader },
    });
    expect(playerRes.statusCode).toBe(200);
    const playerData = JSON.parse(playerRes.payload) as {
      modules: Array<{ lessons: Array<{ id: string }> }>;
      progress: { totalLessons: number };
    };
    const visibleLessonIds = playerData.modules.flatMap((m) => m.lessons.map((l) => l.id));
    expect(visibleLessonIds).not.toContain(draftLessonId);
    expect(playerData.progress.totalLessons).toBe(2);

    const progDraftRes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${courseId}/lessons/${draftLessonId}/progress`,
      headers: { authorization: studentA1.authHeader },
      payload: { completed: true },
    });
    expect(progDraftRes.statusCode).toBe(404);
  });
});
