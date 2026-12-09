import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../../src/app';
import { type TestUserSession, createTestUser } from '../../helpers/test-auth';

describe('Assessment - Bulk Quiz Questions CSV Import', () => {
  let app: FastifyInstance;
  let ownerA: TestUserSession;
  let instructorA: TestUserSession;
  let studentA: TestUserSession;
  let ownerB: TestUserSession;

  const slugA = `bulk-quiz-a-${Date.now()}`;
  const slugB = `bulk-quiz-b-${Date.now()}`;
  let quizId: string;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();

    ownerA = await createTestUser({ email: `owner-bq-a-${Date.now()}@test.com`, name: 'Owner A' });
    instructorA = await createTestUser({
      email: `inst-bq-a-${Date.now()}@test.com`,
      name: 'Instructor A',
    });
    studentA = await createTestUser({
      email: `stud-bq-a-${Date.now()}@test.com`,
      name: 'Student A',
    });
    ownerB = await createTestUser({ email: `owner-bq-b-${Date.now()}@test.com`, name: 'Owner B' });

    await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: ownerA.authHeader },
      payload: { name: 'Quiz Import Academy A', slug: slugA },
    });

    await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: ownerB.authHeader },
      payload: { name: 'Quiz Import Academy B', slug: slugB },
    });

    for (const [user, role] of [
      [instructorA, 'INSTRUCTOR'],
      [studentA, 'STUDENT'],
    ] as const) {
      const inv = await app.inject({
        method: 'POST',
        url: `/api/v1/t/${slugA}/members/invite`,
        headers: { authorization: ownerA.authHeader },
        payload: { email: user.user.email, role },
      });
      const { token } = JSON.parse(inv.payload);
      await app.inject({
        method: 'POST',
        url: '/api/v1/invitations/accept',
        headers: { authorization: user.authHeader },
        payload: { token },
      });
    }

    const resQuiz = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes`,
      headers: { authorization: instructorA.authHeader },
      payload: {
        title: 'Bulk Import Quiz',
        slug: `bulk-import-quiz-${Date.now()}`,
        passingScorePercentage: 70,
      },
    });
    quizId = JSON.parse(resQuiz.payload).id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('1. Instructor can bulk import valid SINGLE_CHOICE and MULTIPLE_CHOICE questions', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}/questions/bulk-import`,
      headers: { authorization: instructorA.authHeader },
      payload: {
        questions: [
          {
            questionText: 'What is the time complexity of binary search?',
            questionType: 'SINGLE_CHOICE',
            points: 5,
            explanation: 'Halves the search space each step.',
            options: [
              { optionText: 'O(log n)', isCorrect: true },
              { optionText: 'O(n)', isCorrect: false },
              { optionText: 'O(n^2)', isCorrect: false },
            ],
          },
          {
            questionText: 'Which are HTTP safe methods?',
            questionType: 'MULTIPLE_CHOICE',
            points: 10,
            options: [
              { optionText: 'GET', isCorrect: true },
              { optionText: 'HEAD', isCorrect: true },
              { optionText: 'POST', isCorrect: false },
            ],
          },
        ],
      },
    });

    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.payload);
    expect(body.importedCount).toBe(2);
    expect(body.questions).toHaveLength(2);
    expect(body.questions[0].options).toHaveLength(3);
    expect(body.questions[1].sortOrder).toBe(1);
  });

  it('2. Rejects batch when a SINGLE_CHOICE question has multiple correct options', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}/questions/bulk-import`,
      headers: { authorization: instructorA.authHeader },
      payload: {
        questions: [
          {
            questionText: 'Invalid single choice',
            questionType: 'SINGLE_CHOICE',
            points: 5,
            options: [
              { optionText: 'A', isCorrect: true },
              { optionText: 'B', isCorrect: true },
            ],
          },
        ],
      },
    });

    expect(res.statusCode).toBe(400);
    expect(JSON.parse(res.payload).code).toBe('VALIDATION_ERROR');
  });

  it('3. Student cannot bulk import quiz questions (403 Forbidden)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}/questions/bulk-import`,
      headers: { authorization: studentA.authHeader },
      payload: {
        questions: [
          {
            questionText: 'Student attempt',
            questionType: 'SINGLE_CHOICE',
            points: 1,
            options: [
              { optionText: 'Yes', isCorrect: true },
              { optionText: 'No', isCorrect: false },
            ],
          },
        ],
      },
    });

    expect(res.statusCode).toBe(403);
  });

  it('4. Cross-tenant IDOR returns 404 Not Found', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}/questions/bulk-import`,
      headers: { authorization: ownerB.authHeader },
      payload: {
        questions: [
          {
            questionText: 'Cross tenant',
            questionType: 'SINGLE_CHOICE',
            points: 1,
            options: [
              { optionText: 'Yes', isCorrect: true },
              { optionText: 'No', isCorrect: false },
            ],
          },
        ],
      },
    });

    expect(res.statusCode).toBe(404);
  });
});
