import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../../src/app';
import { type TestUserSession, createTestUser } from '../../helpers/test-auth';

describe('Organization Dashboard - Real PostgreSQL Analytics & Security Matrix', () => {
  let app: FastifyInstance;
  let ownerA: TestUserSession;
  let adminA: TestUserSession;
  let instructorA: TestUserSession;
  let studentA: TestUserSession;
  let ownerB: TestUserSession;
  let emptyOwner: TestUserSession;

  const slugA = `tenant-org-a-${Date.now()}`;
  const slugB = `tenant-org-b-${Date.now()}`;
  const slugEmpty = `tenant-org-empty-${Date.now()}`;

  let course1Id: string;
  let course2Id: string;
  let lesson1Id: string;
  let enrollment1Id: string;
  let quizId: string;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();

    ownerA = await createTestUser({
      email: `owner-org-a-${Date.now()}@test.com`,
      name: 'Org Owner A',
    });
    adminA = await createTestUser({
      email: `admin-org-a-${Date.now()}@test.com`,
      name: 'Org Admin A',
    });
    instructorA = await createTestUser({
      email: `inst-org-a-${Date.now()}@test.com`,
      name: 'Instructor A',
    });
    studentA = await createTestUser({
      email: `student-org-a-${Date.now()}@test.com`,
      name: 'Student A',
    });
    ownerB = await createTestUser({ email: `owner-org-b-${Date.now()}@test.com`, name: 'Owner B' });
    emptyOwner = await createTestUser({
      email: `owner-org-empty-${Date.now()}@test.com`,
      name: 'Empty Owner',
    });

    // 1. Create Organization A
    await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: ownerA.authHeader },
      payload: { name: 'LearnSphere Org A', slug: slugA },
    });

    // 2. Create Organization B (for cross-tenant attack test)
    await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: ownerB.authHeader },
      payload: { name: 'LearnSphere Org B', slug: slugB },
    });

    // 3. Create Empty Organization
    await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: emptyOwner.authHeader },
      payload: { name: 'LearnSphere Org Empty', slug: slugEmpty },
    });

    // 4. Invite and accept Admin, Instructor, Student into Organization A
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

    // 5. Create 2 Courses in Organization A (1 Published, 1 Draft)
    const resCourse1 = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses`,
      headers: { authorization: ownerA.authHeader },
      payload: {
        title: 'Fullstack TypeScript Architecture',
        slug: `ts-arch-${Date.now()}`,
        description: 'Complete architecture course',
        category: 'ENGINEERING',
      },
    });
    course1Id = JSON.parse(resCourse1.payload).id;

    // Publish Course 1
    await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/courses/${course1Id}`,
      headers: { authorization: ownerA.authHeader },
      payload: { status: 'PUBLISHED' },
    });

    const resCourse2 = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses`,
      headers: { authorization: ownerA.authHeader },
      payload: {
        title: 'Advanced UI Design Systems',
        slug: `ui-design-${Date.now()}`,
        description: 'Draft course on design systems',
        category: 'DESIGN',
      },
    });
    course2Id = JSON.parse(resCourse2.payload).id;

    // 6. Add Module and Lesson to Course 1
    const resModule = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${course1Id}/modules`,
      headers: { authorization: ownerA.authHeader },
      payload: { title: 'Module 1: Foundations' },
    });
    const moduleId = JSON.parse(resModule.payload).id;

    const resLesson = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${course1Id}/modules/${moduleId}/lessons`,
      headers: { authorization: ownerA.authHeader },
      payload: { title: 'Lesson 1.1 Intro', contentType: 'MARKDOWN', body: 'Welcome!' },
    });
    expect(resLesson.statusCode).toBe(201);
    lesson1Id = JSON.parse(resLesson.payload).id;

    // Publish lesson
    const resPubLesson = await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/courses/${course1Id}/lessons/${lesson1Id}`,
      headers: { authorization: ownerA.authHeader },
      payload: { status: 'PUBLISHED' },
    });
    expect(resPubLesson.statusCode).toBe(200);

    // 7. Enroll Student A into Course 1
    const resEnroll = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${course1Id}/enroll`,
      headers: { authorization: studentA.authHeader },
      payload: {},
    });
    enrollment1Id = JSON.parse(resEnroll.payload).id;

    // 8. Complete Lesson 1.1 for Student A (triggers progress & learning history)
    await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${course1Id}/lessons/${lesson1Id}/progress`,
      headers: { authorization: studentA.authHeader },
      payload: { completed: true },
    });

    // 9. Create and Submit a Quiz in Course 1
    const resQuiz = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes`,
      headers: { authorization: ownerA.authHeader },
      payload: {
        courseId: course1Id,
        title: 'Course 1 Checkpoint',
        slug: `c1-checkpoint-${Date.now()}`,
        timeLimitMinutes: 15,
        passingScorePercentage: 70,
      },
    });
    quizId = JSON.parse(resQuiz.payload).id;

    // Add Question to Quiz
    const resQuestion = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}/questions`,
      headers: { authorization: ownerA.authHeader },
      payload: {
        questionText: 'What is TypeScript?',
        questionType: 'SINGLE_CHOICE',
        points: 10,
        options: [
          { optionText: 'A superset of JS', isCorrect: true },
          { optionText: 'A database', isCorrect: false },
        ],
      },
    });
    const qBody = JSON.parse(resQuestion.payload);

    // Publish quiz
    await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}/publish`,
      headers: { authorization: ownerA.authHeader },
    });

    // Student starts attempt
    const resAttempt = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}/attempts`,
      headers: { authorization: studentA.authHeader },
    });
    const attemptId = JSON.parse(resAttempt.payload).id;

    // Student records answer
    await app.inject({
      method: 'PUT',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}/attempts/${attemptId}/answers`,
      headers: { authorization: studentA.authHeader },
      payload: {
        questionId: qBody.id,
        selectedOptionIds: [qBody.options[0].id],
      },
    });

    // Student submits attempt
    await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}/attempts/${attemptId}/submit`,
      headers: { authorization: studentA.authHeader },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('1. Organization Owner receives 200 OK with accurate, real PostgreSQL metrics', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/organization/dashboard`,
      headers: { authorization: ownerA.authHeader },
    });

    expect(res.statusCode).toBe(200);
    const data = JSON.parse(res.payload);

    // Tenant info
    expect(data.tenant.name).toBe('LearnSphere Org A');
    expect(data.tenant.slug).toBe(slugA);

    // Member stats: Owner, Admin, Instructor, Student = 4 total active members
    expect(data.memberStats.totalMembers).toBe(4);
    expect(data.memberStats.activeAdmins).toBe(2); // Owner + Admin
    expect(data.memberStats.activeInstructors).toBe(1);
    expect(data.memberStats.activeStudents).toBe(1);

    // Course stats: 1 Published, 1 Draft = 2 total
    expect(data.courseStats.totalCourses).toBe(2);
    expect(data.courseStats.publishedCourses).toBe(1);
    expect(data.courseStats.draftCourses).toBe(1);
    expect(data.courseStats.archivedCourses).toBe(0);

    // Enrollment stats: 1 Active enrollment, completed = 1 (since 1/1 lesson completed)
    expect(enrollment1Id).toBeDefined();
    expect(data.enrollmentStats.totalEnrollments).toBe(1);
    expect(data.enrollmentStats.completedEnrollments).toBe(1);
    expect(data.enrollmentStats.overallCompletionRate).toBe(100);

    // Quiz stats: 1 Published quiz, 1 submitted attempt, 100% score, 100% pass rate
    expect(data.quizStats.totalQuizzes).toBe(1);
    expect(data.quizStats.publishedQuizzes).toBe(1);
    expect(data.quizStats.totalAttempts).toBe(1);
    expect(data.quizStats.passedAttempts).toBe(1);
    expect(data.quizStats.averageScorePercentage).toBe(100);
    expect(data.quizStats.passRatePercentage).toBe(100);

    // Engagement stats: 1 lesson, 1 completed, at least 1 activity event
    expect(data.engagementStats.totalLessons).toBe(1);
    expect(data.engagementStats.completedLessons).toBe(1);
    expect(data.engagementStats.totalActivityEvents).toBeGreaterThanOrEqual(1);

    // Course performance breakdown list
    expect(data.courses).toHaveLength(2);
    expect(data.courses.some((c: { id: string }) => c.id === course2Id)).toBe(true);
    const c1 = data.courses.find((c: { id: string }) => c.id === course1Id);
    expect(c1).toBeDefined();
    expect(c1.title).toBe('Fullstack TypeScript Architecture');
    expect(c1.lessonsCount).toBe(1);
    expect(c1.totalEnrolled).toBe(1);
    expect(c1.completedEnrolled).toBe(1);
    expect(c1.completionRate).toBe(100);
    expect(c1.quizzesCount).toBe(1);
    expect(c1.averageQuizScore).toBe(100);

    // Recent activity list
    expect(data.recentActivity.length).toBeGreaterThanOrEqual(1);
    expect(data.recentActivity[0].learnerName).toBe('Student A');
    expect(data.recentActivity[0].action).toBe('COMPLETED');
  });

  it('2. Organization Admin receives 200 OK with full organization metrics', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/organization/dashboard`,
      headers: { authorization: adminA.authHeader },
    });

    expect(res.statusCode).toBe(200);
    const data = JSON.parse(res.payload);
    expect(data.tenant.slug).toBe(slugA);
    expect(data.courseStats.totalCourses).toBe(2);
  });

  it('3. Instructor receives 403 Forbidden when accessing organization dashboard', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/organization/dashboard`,
      headers: { authorization: instructorA.authHeader },
    });

    expect(res.statusCode).toBe(403);
    const data = JSON.parse(res.payload);
    expect(data.code).toBe('FORBIDDEN');
  });

  it('4. Student receives 403 Forbidden when accessing organization dashboard', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/organization/dashboard`,
      headers: { authorization: studentA.authHeader },
    });

    expect(res.statusCode).toBe(403);
    const data = JSON.parse(res.payload);
    expect(data.code).toBe('FORBIDDEN');
  });

  it('5. Cross-tenant IDOR attack: Organization B Owner receives 404 Not Found for Org A', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/organization/dashboard`,
      headers: { authorization: ownerB.authHeader },
    });

    expect(res.statusCode).toBe(404);
  });

  it('6. Empty Organization returns clean 0s and empty arrays without math/runtime errors', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugEmpty}/organization/dashboard`,
      headers: { authorization: emptyOwner.authHeader },
    });

    expect(res.statusCode).toBe(200);
    const data = JSON.parse(res.payload);
    expect(data.tenant.slug).toBe(slugEmpty);
    expect(data.memberStats.totalMembers).toBe(1); // 1 owner
    expect(data.memberStats.activeStudents).toBe(0);
    expect(data.memberStats.activeInstructors).toBe(0);
    expect(data.memberStats.activeAdmins).toBe(1);

    expect(data.courseStats.totalCourses).toBe(0);
    expect(data.enrollmentStats.totalEnrollments).toBe(0);
    expect(data.enrollmentStats.overallCompletionRate).toBe(0);

    expect(data.quizStats.totalQuizzes).toBe(0);
    expect(data.quizStats.averageScorePercentage).toBe(0);
    expect(data.quizStats.passRatePercentage).toBe(0);

    expect(data.engagementStats.totalLessons).toBe(0);
    expect(data.engagementStats.completedLessons).toBe(0);
    expect(data.engagementStats.totalActivityEvents).toBe(0);

    expect(data.courses).toEqual([]);
    expect(data.recentActivity).toEqual([]);
  });
});
