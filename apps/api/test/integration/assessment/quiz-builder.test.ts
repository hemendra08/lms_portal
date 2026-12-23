import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../../src/app';
import { type TestUserSession, createTestUser } from '../../helpers/test-auth';

describe('Assessment - Quiz Builder & Authoring Lifecycle', () => {
  let app: FastifyInstance;
  let ownerA: TestUserSession;
  let instructorA: TestUserSession;
  let studentA: TestUserSession;
  let ownerB: TestUserSession;

  const slugA = `tenant-quiz-a-${Date.now()}`;
  const slugB = `tenant-quiz-b-${Date.now()}`;

  let courseId: string;
  let quizId: string;
  let question1Id: string;
  let question2Id: string;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();

    ownerA = await createTestUser({
      email: `owner-quiz-a-${Date.now()}@test.com`,
      name: 'Owner A',
    });
    instructorA = await createTestUser({
      email: `inst-quiz-a-${Date.now()}@test.com`,
      name: 'Instructor A',
    });
    studentA = await createTestUser({
      email: `stud-quiz-a-${Date.now()}@test.com`,
      name: 'Student A',
    });
    ownerB = await createTestUser({
      email: `owner-quiz-b-${Date.now()}@test.com`,
      name: 'Owner B',
    });

    // 1. Create Tenant A & Tenant B
    await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: ownerA.authHeader },
      payload: { name: 'Assessment Academy A', slug: slugA },
    });

    await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: ownerB.authHeader },
      payload: { name: 'Assessment Academy B', slug: slugB },
    });

    // 2. Invite Instructor and Student to Tenant A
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

    const inviteStud = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/members/invite`,
      headers: { authorization: ownerA.authHeader },
      payload: { email: studentA.user.email, role: 'STUDENT' },
    });
    const { token: tokenStud } = JSON.parse(inviteStud.payload);
    await app.inject({
      method: 'POST',
      url: '/api/v1/invitations/accept',
      headers: { authorization: studentA.authHeader },
      payload: { token: tokenStud },
    });

    // 3. Create a course in Tenant A (created by instructorA so instructorA owns course editing rights)
    const resCourse = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses`,
      headers: { authorization: instructorA.authHeader },
      payload: {
        title: 'Cloud Architecture & Security',
        slug: 'cloud-architecture-and-security',
        category: 'ENGINEERING',
      },
    });
    expect(resCourse.statusCode).toBe(201);
    courseId = JSON.parse(resCourse.payload).id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('1. should allow instructor to create a draft quiz with metadata', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes`,
      headers: { authorization: instructorA.authHeader },
      payload: {
        courseId,
        title: 'Cloud Security Fundamentals',
        slug: 'cloud-security-fundamentals',
        description: 'Test your understanding of IAM, encryption, and VPC peering.',
        instructions: 'Answer all questions. You have 30 minutes.',
        timeLimitMinutes: 30,
        passingScorePercentage: 70,
        maxAttempts: 3,
        shuffleQuestions: true,
      },
    });

    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.payload);
    expect(body.id).toBeDefined();
    expect(body.title).toBe('Cloud Security Fundamentals');
    expect(body.status).toBe('DRAFT');
    expect(body.timeLimitMinutes).toBe(30);
    expect(body.passingScorePercentage).toBe(70);
    expect(body.maxAttempts).toBe(3);
    quizId = body.id;
  });

  it('2. should reject quiz publishing when it has no questions', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}/publish`,
      headers: { authorization: instructorA.authHeader },
    });

    expect(res.statusCode).toBe(400);
    const body = JSON.parse(res.payload);
    expect(body.code).toBe('QUIZ_NOT_PUBLISHABLE');
  });

  it('3. should allow instructor to add a single choice question with options', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}/questions`,
      headers: { authorization: instructorA.authHeader },
      payload: {
        questionText: 'Which AWS service is used for identity and access management?',
        questionType: 'SINGLE_CHOICE',
        points: 5,
        explanation: 'AWS IAM manages authentication and authorization.',
        options: [
          { optionText: 'AWS IAM', isCorrect: true, explanation: 'Correct!' },
          { optionText: 'AWS S3', isCorrect: false },
          { optionText: 'AWS EC2', isCorrect: false },
        ],
      },
    });

    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.payload);
    expect(body.id).toBeDefined();
    expect(body.questionType).toBe('SINGLE_CHOICE');
    expect(body.points).toBe(5);
    expect(body.options).toHaveLength(3);
    question1Id = body.id;
  });

  it('4. should reject single choice question if multiple options are marked correct', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}/questions`,
      headers: { authorization: instructorA.authHeader },
      payload: {
        questionText: 'Invalid single choice question',
        questionType: 'SINGLE_CHOICE',
        points: 2,
        options: [
          { optionText: 'Choice A', isCorrect: true },
          { optionText: 'Choice B', isCorrect: true },
        ],
      },
    });

    expect(res.statusCode).toBe(400);
  });

  it('5. should allow instructor to add a multiple choice (multi-select) question', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}/questions`,
      headers: { authorization: instructorA.authHeader },
      payload: {
        questionText:
          'Which of the following are asymmetric encryption algorithms? (Choose all that apply)',
        questionType: 'MULTIPLE_CHOICE',
        points: 10,
        options: [
          { optionText: 'RSA', isCorrect: true },
          { optionText: 'ECC', isCorrect: true },
          { optionText: 'AES', isCorrect: false },
        ],
      },
    });

    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.payload);
    expect(body.id).toBeDefined();
    expect(body.options).toHaveLength(3);
    question2Id = body.id;
  });

  it('6. should allow instructor to reorder questions', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}/questions/reorder`,
      headers: { authorization: instructorA.authHeader },
      payload: {
        questionIds: [question2Id, question1Id],
      },
    });

    expect(res.statusCode).toBe(200);

    const getRes = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}`,
      headers: { authorization: instructorA.authHeader },
    });
    const body = JSON.parse(getRes.payload);
    expect(body.questions[0].id).toBe(question2Id);
    expect(body.questions[1].id).toBe(question1Id);
    expect(body.totalPoints).toBe(15);
  });

  it('7. should successfully publish quiz once questions are valid', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}/publish`,
      headers: { authorization: instructorA.authHeader },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.status).toBe('PUBLISHED');
  });

  it('8. should deny student from editing quiz or questions (403 Forbidden)', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}`,
      headers: { authorization: studentA.authHeader },
      payload: {
        title: 'Hacked Quiz Title',
      },
    });

    expect(res.statusCode).toBe(403);
  });

  it('9. should enforce cross-tenant isolation (IDOR Attack -> 404 Not Found)', async () => {
    // Tenant B owner attempts to access Tenant A quiz
    const getRes = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugB}/quizzes/${quizId}`,
      headers: { authorization: ownerB.authHeader },
    });
    expect(getRes.statusCode).toBe(404);

    // Tenant B owner attempts to mutate Tenant A quiz
    const mutateRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugB}/quizzes/${quizId}`,
      headers: { authorization: ownerB.authHeader },
      payload: { title: 'Cross Tenant Overwrite' },
    });
    expect(mutateRes.statusCode).toBe(404);

    // Tenant B owner attempts to add question to Tenant A quiz
    const addQRes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugB}/quizzes/${quizId}/questions`,
      headers: { authorization: ownerB.authHeader },
      payload: {
        questionText: 'Malicious question',
        questionType: 'SINGLE_CHOICE',
        points: 5,
        options: [
          { optionText: 'A', isCorrect: true },
          { optionText: 'B', isCorrect: false },
        ],
      },
    });
    expect(addQRes.statusCode).toBe(404);
  });

  it('10. should allow instructor to archive quiz', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}/archive`,
      headers: { authorization: instructorA.authHeader },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.status).toBe('ARCHIVED');
  });
});
