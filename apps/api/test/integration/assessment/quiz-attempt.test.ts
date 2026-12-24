import { db, quizAttempts } from '@learnsphere/db';
import type { QuizAttemptDetailResponse } from '@learnsphere/shared';
import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../../src/app';
import { type TestUserSession, createTestUser } from '../../helpers/test-auth';

describe('Assessment - Quiz Runner, Attempt Lifecycle & Server-Side Evaluation', () => {
  let app: FastifyInstance;
  let ownerA: TestUserSession;
  let instructorA: TestUserSession;
  let studentA1: TestUserSession;
  let studentA2: TestUserSession; // Un-enrolled
  let studentB: TestUserSession; // Tenant B

  const slugA = `tenant-attempt-a-${Date.now()}`;
  const slugB = `tenant-attempt-b-${Date.now()}`;

  let courseId: string;
  let quizId: string;
  let q1Id: string;
  let q1OptA: string;
  let q2Id: string;
  let q2OptX: string;
  let q2OptY: string;
  let q2OptZ: string;

  let attempt1Id: string;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();

    ownerA = await createTestUser({ email: `owner-att-a-${Date.now()}@test.com`, name: 'Owner A' });
    instructorA = await createTestUser({
      email: `inst-att-a-${Date.now()}@test.com`,
      name: 'Instructor A',
    });
    studentA1 = await createTestUser({
      email: `stud-att-a1-${Date.now()}@test.com`,
      name: 'Student A1',
    });
    studentA2 = await createTestUser({
      email: `stud-att-a2-${Date.now()}@test.com`,
      name: 'Student A2',
    });
    studentB = await createTestUser({
      email: `stud-att-b-${Date.now()}@test.com`,
      name: 'Student B',
    });

    // 1. Create Tenant A & Tenant B
    await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: ownerA.authHeader },
      payload: { name: 'Attempt Academy A', slug: slugA },
    });

    await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: studentB.authHeader },
      payload: { name: 'Attempt Academy B', slug: slugB },
    });

    // 2. Add members to Tenant A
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

    const inviteS1 = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/members/invite`,
      headers: { authorization: ownerA.authHeader },
      payload: { email: studentA1.user.email, role: 'STUDENT' },
    });
    const { token: tS1 } = JSON.parse(inviteS1.payload);
    await app.inject({
      method: 'POST',
      url: '/api/v1/invitations/accept',
      headers: { authorization: studentA1.authHeader },
      payload: { token: tS1 },
    });

    const inviteS2 = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/members/invite`,
      headers: { authorization: ownerA.authHeader },
      payload: { email: studentA2.user.email, role: 'STUDENT' },
    });
    const { token: tS2 } = JSON.parse(inviteS2.payload);
    await app.inject({
      method: 'POST',
      url: '/api/v1/invitations/accept',
      headers: { authorization: studentA2.authHeader },
      payload: { token: tS2 },
    });

    // 3. Create course and enroll Student A1
    const resCourse = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses`,
      headers: { authorization: instructorA.authHeader },
      payload: {
        title: 'Distributed Systems & Consensus',
        slug: 'distributed-systems-and-consensus',
        category: 'ENGINEERING',
      },
    });
    expect(resCourse.statusCode).toBe(201);
    courseId = JSON.parse(resCourse.payload).id;

    // Publish course
    await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/courses/${courseId}`,
      headers: { authorization: instructorA.authHeader },
      payload: { status: 'PUBLISHED' },
    });

    // Self-enroll Student A1
    const enrollRes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${courseId}/enroll`,
      headers: { authorization: studentA1.authHeader },
      payload: {},
    });
    expect(enrollRes.statusCode).toBe(201);

    // 4. Create Quiz in Tenant A
    const resQuiz = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes`,
      headers: { authorization: instructorA.authHeader },
      payload: {
        courseId,
        title: 'Raft Consensus Quiz',
        slug: 'raft-consensus-quiz',
        timeLimitMinutes: 15,
        passingScorePercentage: 70,
        maxAttempts: 2,
        showCorrectAnswersOnSubmission: true,
      },
    });
    quizId = JSON.parse(resQuiz.payload).id;

    // Add Q1 (Single Choice, 5 pts)
    const resQ1 = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}/questions`,
      headers: { authorization: instructorA.authHeader },
      payload: {
        questionText: 'What role in Raft initiates log replication?',
        questionType: 'SINGLE_CHOICE',
        points: 5,
        explanation: 'Only the Leader handles client writes and replication.',
        options: [
          { optionText: 'Leader', isCorrect: true, explanation: 'Leader replicates entries.' },
          { optionText: 'Follower', isCorrect: false },
          { optionText: 'Candidate', isCorrect: false },
        ],
      },
    });
    const bodyQ1 = JSON.parse(resQ1.payload);
    q1Id = bodyQ1.id;
    q1OptA = bodyQ1.options[0].id;

    // Add Q2 (Multiple Choice, 10 pts)
    const resQ2 = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}/questions`,
      headers: { authorization: instructorA.authHeader },
      payload: {
        questionText: 'Which terms represent valid states of a Raft node? (Select all that apply)',
        questionType: 'MULTIPLE_CHOICE',
        points: 10,
        explanation: 'Raft nodes cycle through Follower, Candidate, and Leader.',
        options: [
          { optionText: 'Follower', isCorrect: true },
          { optionText: 'Candidate', isCorrect: true },
          { optionText: 'Observer', isCorrect: false },
        ],
      },
    });
    const bodyQ2 = JSON.parse(resQ2.payload);
    q2Id = bodyQ2.id;
    q2OptX = bodyQ2.options[0].id;
    q2OptY = bodyQ2.options[1].id;
    q2OptZ = bodyQ2.options[2].id;

    // Publish quiz
    await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}/publish`,
      headers: { authorization: instructorA.authHeader },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('1. should reject un-enrolled learner from starting attempt on course quiz', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}/attempts`,
      headers: { authorization: studentA2.authHeader },
    });

    expect(res.statusCode).toBe(400);
    const body = JSON.parse(res.payload);
    expect(body.code).toBe('ATTEMPT_NOT_ALLOWED');
  });

  it('2. should allow enrolled learner to start an authorized quiz attempt', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}/attempts`,
      headers: { authorization: studentA1.authHeader },
    });

    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.payload);
    expect(body.id).toBeDefined();
    expect(body.status).toBe('IN_PROGRESS');
    expect(body.attemptNumber).toBe(1);
    expect(body.expiresAt).toBeDefined();
    attempt1Id = body.id;
  });

  it('3. should protect answer keys during ongoing attempt (no isCorrect or explanation)', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}/attempts/${attempt1Id}`,
      headers: { authorization: studentA1.authHeader },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.questions).toHaveLength(2);

    // Verify option correctness is NOT revealed to student while IN_PROGRESS
    for (const q of body.questions) {
      expect(q.explanation).toBeUndefined();
      for (const opt of q.options) {
        expect(opt.isCorrect).toBeUndefined();
        expect(opt.explanation).toBeUndefined();
      }
    }
  });

  it('4. should allow learner to save answers progressively', async () => {
    // Answer Q1 with Choice A
    const resQ1 = await app.inject({
      method: 'PUT',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}/attempts/${attempt1Id}/answers`,
      headers: { authorization: studentA1.authHeader },
      payload: {
        questionId: q1Id,
        selectedOptionIds: [q1OptA],
      },
    });
    expect(resQ1.statusCode).toBe(200);

    // Answer Q2 with Choices X and Y
    const resQ2 = await app.inject({
      method: 'PUT',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}/attempts/${attempt1Id}/answers`,
      headers: { authorization: studentA1.authHeader },
      payload: {
        questionId: q2Id,
        selectedOptionIds: [q2OptX, q2OptY],
      },
    });
    expect(resQ2.statusCode).toBe(200);
  });

  it('5. should resume existing active attempt if user re-triggers start', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}/attempts`,
      headers: { authorization: studentA1.authHeader },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.id).toBe(attempt1Id);
    expect(body.status).toBe('IN_PROGRESS');
  });

  it('6. should submit attempt and perform deterministic server-side grading', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}/attempts/${attempt1Id}/submit`,
      headers: { authorization: studentA1.authHeader },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.status).toBe('SUBMITTED');
    expect(body.score).toBe(15); // 5 + 10 = 15
    expect(body.totalPoints).toBe(15);
    expect(body.scorePercentage).toBe(100);
    expect(body.passed).toBe(true);
    expect(body.submittedAt).toBeDefined();
  });

  it('7. should handle duplicate submission safely and idempotently', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}/attempts/${attempt1Id}/submit`,
      headers: { authorization: studentA1.authHeader },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.status).toBe('SUBMITTED');
    expect(body.score).toBe(15);
  });

  it('8. should reveal correct answers and explanations after submission', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}/attempts/${attempt1Id}`,
      headers: { authorization: studentA1.authHeader },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload) as QuizAttemptDetailResponse;
    expect(body.status).toBe('SUBMITTED');

    // Explanations and correctness are now exposed
    expect(body.questions[0].explanation).toBeDefined();
    expect(body.questions[0].options[0].isCorrect).toBe(true);

    const ans1 = body.answers.find((a) => a.questionId === q1Id);
    expect(ans1).toBeDefined();
    expect(ans1?.isCorrect).toBe(true);
    expect(ans1?.pointsEarned).toBe(5);
  });

  it('9. should allow second attempt and correctly grade partially correct answers', async () => {
    // Start attempt 2
    const startRes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}/attempts`,
      headers: { authorization: studentA1.authHeader },
    });

    expect(startRes.statusCode).toBe(201);
    const attempt2 = JSON.parse(startRes.payload);
    expect(attempt2.attemptNumber).toBe(2);

    // Q1 answered correctly (5 pts)
    await app.inject({
      method: 'PUT',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}/attempts/${attempt2.id}/answers`,
      headers: { authorization: studentA1.authHeader },
      payload: { questionId: q1Id, selectedOptionIds: [q1OptA] },
    });

    // Q2 answered incorrectly (missed Y, chose Z) -> 0 pts
    await app.inject({
      method: 'PUT',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}/attempts/${attempt2.id}/answers`,
      headers: { authorization: studentA1.authHeader },
      payload: { questionId: q2Id, selectedOptionIds: [q2OptX, q2OptZ] },
    });

    // Submit attempt 2
    const subRes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}/attempts/${attempt2.id}/submit`,
      headers: { authorization: studentA1.authHeader },
    });

    expect(subRes.statusCode).toBe(200);
    const subBody = JSON.parse(subRes.payload);
    expect(subBody.score).toBe(5);
    expect(subBody.totalPoints).toBe(15);
    expect(subBody.scorePercentage).toBe(33);
    expect(subBody.passed).toBe(false); // Passing threshold was 70%
  });

  it('10. should enforce max attempts limit', async () => {
    // Attempt 3 should be rejected because maxAttempts = 2
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}/attempts`,
      headers: { authorization: studentA1.authHeader },
    });

    expect(res.statusCode).toBe(400);
    const body = JSON.parse(res.payload);
    expect(body.code).toBe('ATTEMPT_NOT_ALLOWED');
    expect(body.message).toContain('Maximum attempt limit');
  });

  it('11. should allow instructor to view all attempts and student performance', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/quizzes/${quizId}/attempts`,
      headers: { authorization: instructorA.authHeader },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body).toHaveLength(2); // 2 attempts by studentA1
    expect(body[0].learnerName).toBe('Student A1');
  });

  it('12. should enforce cross-tenant isolation (IDOR Attack -> 404 Not Found)', async () => {
    // Tenant B student attempts to query Tenant A attempt
    const getRes = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugB}/quizzes/${quizId}/attempts/${attempt1Id}`,
      headers: { authorization: studentB.authHeader },
    });
    expect(getRes.statusCode).toBe(404);

    // Tenant B student attempts to save answers on Tenant A attempt
    const saveRes = await app.inject({
      method: 'PUT',
      url: `/api/v1/t/${slugB}/quizzes/${quizId}/attempts/${attempt1Id}/answers`,
      headers: { authorization: studentB.authHeader },
      payload: { questionId: q1Id, selectedOptionIds: [q1OptA] },
    });
    expect(saveRes.statusCode).toBe(404);

    // Tenant B student attempts to submit Tenant A attempt
    const submitRes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugB}/quizzes/${quizId}/attempts/${attempt1Id}/submit`,
      headers: { authorization: studentB.authHeader },
    });
    expect(submitRes.statusCode).toBe(404);
  });

  it('13. should reject quiz submission when time limit has expired (Task A)', async () => {
    const resTimedQuiz = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes`,
      headers: { authorization: instructorA.authHeader },
      payload: {
        courseId,
        title: 'Timed Expiry Quiz',
        slug: `timed-expiry-quiz-${Date.now()}`,
        timeLimitMinutes: 1,
        passingScorePercentage: 50,
        maxAttempts: 3,
      },
    });
    expect(resTimedQuiz.statusCode).toBe(201);
    const timedQuizId = JSON.parse(resTimedQuiz.payload).id;

    const qRes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes/${timedQuizId}/questions`,
      headers: { authorization: instructorA.authHeader },
      payload: {
        questionText: '2 + 2 = ?',
        questionType: 'SINGLE_CHOICE',
        points: 10,
        options: [
          { optionText: '4', isCorrect: true },
          { optionText: '5', isCorrect: false },
        ],
      },
    });
    expect(qRes.statusCode).toBe(201);
    const qBody = JSON.parse(qRes.payload);
    const correctOptId = qBody.options[0].id;

    await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes/${timedQuizId}/publish`,
      headers: { authorization: instructorA.authHeader },
    });

    const startRes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes/${timedQuizId}/attempts`,
      headers: { authorization: studentA1.authHeader },
    });
    expect(startRes.statusCode).toBe(201);
    const expiredAttempt = JSON.parse(startRes.payload);

    await app.inject({
      method: 'PUT',
      url: `/api/v1/t/${slugA}/quizzes/${timedQuizId}/attempts/${expiredAttempt.id}/answers`,
      headers: { authorization: studentA1.authHeader },
      payload: { questionId: qBody.id, selectedOptionIds: [correctOptId] },
    });

    // Force expiresAt into the past
    await db
      .update(quizAttempts)
      .set({ expiresAt: new Date(Date.now() - 60_000) })
      .where(eq(quizAttempts.id, expiredAttempt.id));

    const submitRes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes/${timedQuizId}/attempts/${expiredAttempt.id}/submit`,
      headers: { authorization: studentA1.authHeader },
    });

    expect(submitRes.statusCode).toBe(400);
    const submitBody = JSON.parse(submitRes.payload);
    expect(submitBody.code).toBe('ATTEMPT_EXPIRED');

    const [dbAttempt] = await db
      .select()
      .from(quizAttempts)
      .where(eq(quizAttempts.id, expiredAttempt.id))
      .limit(1);
    expect(dbAttempt.status).toBe('EXPIRED');
    expect(dbAttempt.score).toBe(0);
    expect(dbAttempt.submittedAt).toBeNull();
  });

  it('14. should handle concurrent quiz submissions atomically with consistent result (Task B)', async () => {
    const resConcurrentQuiz = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes`,
      headers: { authorization: instructorA.authHeader },
      payload: {
        courseId,
        title: 'Concurrent Submit Quiz',
        slug: `concurrent-submit-quiz-${Date.now()}`,
        timeLimitMinutes: 10,
        passingScorePercentage: 50,
        maxAttempts: 2,
      },
    });
    expect(resConcurrentQuiz.statusCode).toBe(201);
    const concurrentQuizId = JSON.parse(resConcurrentQuiz.payload).id;

    const qRes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes/${concurrentQuizId}/questions`,
      headers: { authorization: instructorA.authHeader },
      payload: {
        questionText: 'Capital of France?',
        questionType: 'SINGLE_CHOICE',
        points: 10,
        options: [
          { optionText: 'Paris', isCorrect: true },
          { optionText: 'Lyon', isCorrect: false },
        ],
      },
    });
    expect(qRes.statusCode).toBe(201);
    const qBody = JSON.parse(qRes.payload);
    const correctOptId = qBody.options[0].id;

    await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes/${concurrentQuizId}/publish`,
      headers: { authorization: instructorA.authHeader },
    });

    const startRes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/quizzes/${concurrentQuizId}/attempts`,
      headers: { authorization: studentA1.authHeader },
    });
    expect(startRes.statusCode).toBe(201);
    const attempt = JSON.parse(startRes.payload);

    await app.inject({
      method: 'PUT',
      url: `/api/v1/t/${slugA}/quizzes/${concurrentQuizId}/attempts/${attempt.id}/answers`,
      headers: { authorization: studentA1.authHeader },
      payload: { questionId: qBody.id, selectedOptionIds: [correctOptId] },
    });

    const [res1, res2] = await Promise.all([
      app.inject({
        method: 'POST',
        url: `/api/v1/t/${slugA}/quizzes/${concurrentQuizId}/attempts/${attempt.id}/submit`,
        headers: { authorization: studentA1.authHeader },
      }),
      app.inject({
        method: 'POST',
        url: `/api/v1/t/${slugA}/quizzes/${concurrentQuizId}/attempts/${attempt.id}/submit`,
        headers: { authorization: studentA1.authHeader },
      }),
    ]);

    expect(res1.statusCode).toBe(200);
    expect(res2.statusCode).toBe(200);

    const body1 = JSON.parse(res1.payload);
    const body2 = JSON.parse(res2.payload);

    expect(body1.status).toBe('SUBMITTED');
    expect(body2.status).toBe('SUBMITTED');
    expect(body1.score).toBe(10);
    expect(body2.score).toBe(10);
    expect(body1.submittedAt).toBe(body2.submittedAt);
    expect(body1.scorePercentage).toBe(body2.scorePercentage);
  });
});
