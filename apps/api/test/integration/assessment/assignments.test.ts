import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../../src/app';
import { type TestUserSession, createTestUser } from '../../helpers/test-auth';

describe('Assessment - Assignments, Submissions & Instructor Grading Workflows', () => {
  let app: FastifyInstance;
  let ownerA: TestUserSession;
  let instructorA: TestUserSession;
  let studentA1: TestUserSession;
  let studentA2: TestUserSession; // Unenrolled in Course
  let instructorB: TestUserSession; // Tenant B
  let studentB: TestUserSession; // Tenant B

  const slugA = `tenant-asg-a-${Date.now()}`;
  const slugB = `tenant-asg-b-${Date.now()}`;

  let courseId: string;
  let assignment1Id: string;
  let assignmentDeadlineId: string;
  let submission1Id: string;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();

    ownerA = await createTestUser({ email: `owner-asg-a-${Date.now()}@test.com`, name: 'Owner A' });
    instructorA = await createTestUser({
      email: `inst-asg-a-${Date.now()}@test.com`,
      name: 'Instructor A',
    });
    studentA1 = await createTestUser({
      email: `stud-asg-a1-${Date.now()}@test.com`,
      name: 'Student A1',
    });
    studentA2 = await createTestUser({
      email: `stud-asg-a2-${Date.now()}@test.com`,
      name: 'Student A2',
    });
    instructorB = await createTestUser({
      email: `inst-asg-b-${Date.now()}@test.com`,
      name: 'Instructor B',
    });
    studentB = await createTestUser({
      email: `stud-asg-b-${Date.now()}@test.com`,
      name: 'Student B',
    });

    // 1. Create Tenant A & Tenant B
    await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: ownerA.authHeader },
      payload: { name: 'Assignment Academy A', slug: slugA },
    });

    await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: instructorB.authHeader },
      payload: { name: 'Assignment Academy B', slug: slugB },
    });

    // 2. Add members to Tenant A
    const invInstA = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/members/invite`,
      headers: { authorization: ownerA.authHeader },
      payload: { email: instructorA.user.email, role: 'INSTRUCTOR' },
    });
    const { token: tInstA } = JSON.parse(invInstA.payload);
    await app.inject({
      method: 'POST',
      url: '/api/v1/invitations/accept',
      headers: { authorization: instructorA.authHeader },
      payload: { token: tInstA },
    });

    const invS1 = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/members/invite`,
      headers: { authorization: ownerA.authHeader },
      payload: { email: studentA1.user.email, role: 'STUDENT' },
    });
    const { token: tS1 } = JSON.parse(invS1.payload);
    await app.inject({
      method: 'POST',
      url: '/api/v1/invitations/accept',
      headers: { authorization: studentA1.authHeader },
      payload: { token: tS1 },
    });

    const invS2 = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/members/invite`,
      headers: { authorization: ownerA.authHeader },
      payload: { email: studentA2.user.email, role: 'STUDENT' },
    });
    const { token: tS2 } = JSON.parse(invS2.payload);
    await app.inject({
      method: 'POST',
      url: '/api/v1/invitations/accept',
      headers: { authorization: studentA2.authHeader },
      payload: { token: tS2 },
    });

    // Add Student B to Tenant B
    const invSB = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugB}/members/invite`,
      headers: { authorization: instructorB.authHeader },
      payload: { email: studentB.user.email, role: 'STUDENT' },
    });
    const { token: tSB } = JSON.parse(invSB.payload);
    await app.inject({
      method: 'POST',
      url: '/api/v1/invitations/accept',
      headers: { authorization: studentB.authHeader },
      payload: { token: tSB },
    });

    // Query instructorA membership id
    const resMembers = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/members`,
      headers: { authorization: ownerA.authHeader },
    });
    const membersList = JSON.parse(resMembers.payload) as Array<{ id: string; userId: string }>;
    const mInstA = membersList.find((m) => m.userId === instructorA.user.id);
    if (!mInstA) throw new Error('Instructor A membership not found');

    // 3. Create course in Tenant A assigned to Instructor A
    const resCourse = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses`,
      headers: { authorization: ownerA.authHeader },
      payload: {
        title: 'Quantum Algorithms & Complexity',
        slug: 'quantum-algorithms-and-complexity',
        category: 'ENGINEERING',
        instructorMembershipId: mInstA.id,
      },
    });
    expect(resCourse.statusCode).toBe(201);
    courseId = JSON.parse(resCourse.payload).id;

    // Publish Course
    await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/courses/${courseId}`,
      headers: { authorization: ownerA.authHeader },
      payload: { status: 'PUBLISHED' },
    });

    // 4. Enroll Student A1 in Course
    const enrRes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${courseId}/enroll`,
      headers: { authorization: studentA1.authHeader },
      payload: {},
    });
    expect(enrRes.statusCode).toBe(201);
  });

  afterAll(async () => {
    await app.close();
  });

  it('1. should allow instructor to create a draft assignment', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${courseId}/assignments`,
      headers: { authorization: instructorA.authHeader },
      payload: {
        title: "Shor's Algorithm Mathematical Derivation",
        instructions: 'Derive the period-finding step in detail using modular arithmetic.',
        maxPoints: 100,
        passingPoints: 75,
        allowedAttempts: 2,
        allowFileUploads: true,
        allowTextSubmissions: true,
        maxFileSizeMb: 15,
        allowedFileTypes: ['pdf', 'docx', 'zip', 'txt'],
      },
    });

    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.payload);
    expect(body.title).toBe("Shor's Algorithm Mathematical Derivation");
    expect(body.status).toBe('DRAFT');
    expect(body.maxPoints).toBe(100);
    expect(body.passingPoints).toBe(75);
    expect(body.allowedAttempts).toBe(2);
    assignment1Id = body.id;
  });

  it('2. should prevent un-enrolled learner from accessing draft assignment', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/assignments/${assignment1Id}`,
      headers: { authorization: studentA2.authHeader },
    });

    expect(res.statusCode).toBe(403);
  });

  it('3. should allow instructor to publish assignment and view detail', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/assignments/${assignment1Id}`,
      headers: { authorization: instructorA.authHeader },
      payload: { status: 'PUBLISHED' },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.status).toBe('PUBLISHED');

    // Enrolled student can now view the published assignment
    const viewRes = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/assignments/${assignment1Id}`,
      headers: { authorization: studentA1.authHeader },
    });
    expect(viewRes.statusCode).toBe(200);
    const viewBody = JSON.parse(viewRes.payload);
    expect(viewBody.title).toBe("Shor's Algorithm Mathematical Derivation");
  });

  it('4. should allow enrolled student to submit assignment solution', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/assignments/${assignment1Id}/submissions`,
      headers: { authorization: studentA1.authHeader },
      payload: {
        submissionText:
          'Here is the step-by-step derivation: let r be the period such that a^r = 1 mod N...',
      },
    });

    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.payload);
    expect(body.status).toBe('SUBMITTED');
    expect(body.attemptNumber).toBe(1);
    expect(body.submissionText).toContain('step-by-step derivation');
    submission1Id = body.id;
  });

  it('5. should allow instructor to review submission queue and grade attempt', async () => {
    // 1. Fetch queue
    const queueRes = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/assignments/${assignment1Id}/submissions`,
      headers: { authorization: instructorA.authHeader },
    });

    expect(queueRes.statusCode).toBe(200);
    const queue = JSON.parse(queueRes.payload);
    expect(queue).toHaveLength(1);
    expect(queue[0].id).toBe(submission1Id);
    expect(queue[0].learnerName).toBe('Student A1');

    // 2. Grade submission
    const gradeRes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/assignments/${assignment1Id}/submissions/${submission1Id}/grade`,
      headers: { authorization: instructorA.authHeader },
      payload: {
        gradePoints: 90,
        feedback: 'Superb breakdown of the quantum Fourier transform step.',
      },
    });

    expect(gradeRes.statusCode).toBe(200);
    const graded = JSON.parse(gradeRes.payload);
    expect(graded.status).toBe('GRADED');
    expect(graded.gradePoints).toBe(90);
    expect(graded.gradePercentage).toBe(90);
    expect(graded.passed).toBe(true);
    expect(graded.feedback).toContain('Superb breakdown');
  });

  it('6. should allow instructor to request student resubmission', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/assignments/${assignment1Id}/submissions/${submission1Id}/request-resubmission`,
      headers: { authorization: instructorA.authHeader },
      payload: {
        feedback: 'Please expand on section 3 regarding continued fractions.',
      },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.status).toBe('RESUBMISSION_REQUESTED');
    expect(body.feedback).toContain('continued fractions');
  });

  it('7. should allow student to submit revised attempt (attempt #2)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/assignments/${assignment1Id}/submissions`,
      headers: { authorization: studentA1.authHeader },
      payload: {
        submissionText:
          'Revised derivation with expanded continued fractions algorithm convergence proof.',
      },
    });

    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.payload);
    expect(body.status).toBe('SUBMITTED');
    expect(body.attemptNumber).toBe(2);
  });

  it('8. should deny unenrolled student from submitting assignments (403 Forbidden)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/assignments/${assignment1Id}/submissions`,
      headers: { authorization: studentA2.authHeader },
      payload: { submissionText: 'Unauthorized attempt' },
    });

    expect(res.statusCode).toBe(403);
    const body = JSON.parse(res.payload);
    expect(body.code).toBe('FORBIDDEN');
  });

  it('9. should enforce deadline invariant and block expired submissions', async () => {
    // Create an assignment whose deadline passed 1 day ago
    const pastDate = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    const createRes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${courseId}/assignments`,
      headers: { authorization: ownerA.authHeader },
      payload: {
        title: 'Expired Timed Assignment',
        instructions: 'This assignment has already closed.',
        dueDate: pastDate,
      },
    });
    expect(createRes.statusCode).toBe(201);
    assignmentDeadlineId = JSON.parse(createRes.payload).id;

    // Publish it
    await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/assignments/${assignmentDeadlineId}`,
      headers: { authorization: ownerA.authHeader },
      payload: { status: 'PUBLISHED' },
    });

    // Student A1 attempts submission past deadline
    const subRes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/assignments/${assignmentDeadlineId}/submissions`,
      headers: { authorization: studentA1.authHeader },
      payload: { submissionText: 'Late submission attempt' },
    });

    expect(subRes.statusCode).toBe(400);
    const subBody = JSON.parse(subRes.payload);
    expect(subBody.code).toBe('SUBMISSION_NOT_ALLOWED');
    expect(subBody.message).toContain('deadline has passed');
  });

  it('10. should enforce cross-tenant isolation (IDOR Attack -> 404 Not Found)', async () => {
    // Student B in Tenant B tries to access Tenant A assignment
    const res1 = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugB}/assignments/${assignment1Id}`,
      headers: { authorization: studentB.authHeader },
    });
    expect(res1.statusCode).toBe(404);

    // Instructor B in Tenant B tries to grade Tenant A submission
    const res2 = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugB}/assignments/${assignment1Id}/submissions/${submission1Id}/grade`,
      headers: { authorization: instructorB.authHeader },
      payload: { gradePoints: 100, feedback: 'Malicious cross-tenant grade' },
    });
    expect(res2.statusCode).toBe(404);
  });

  it('11. enforces submission mode flags and handles multipart PDF upload/download safely', async () => {
    const fileOnlyCreate = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${courseId}/assignments`,
      headers: { authorization: ownerA.authHeader },
      payload: {
        title: 'File-Only Proof Upload',
        instructions: 'Upload PDF solution only.',
        allowFileUploads: true,
        allowTextSubmissions: false,
        allowedFileTypes: ['pdf'],
      },
    });
    expect(fileOnlyCreate.statusCode).toBe(201);
    const fileAssignmentId = JSON.parse(fileOnlyCreate.payload).id;

    await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/assignments/${fileAssignmentId}`,
      headers: { authorization: ownerA.authHeader },
      payload: { status: 'PUBLISHED' },
    });

    // Rejects text submission when allowTextSubmissions=false (and ignores spoofed attachmentUrl)
    const rejectedText = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/assignments/${fileAssignmentId}/submissions`,
      headers: { authorization: studentA1.authHeader },
      payload: {
        submissionText: 'Attempt text bypass',
        attachmentUrl: 'javascript:alert(1)',
      },
    });
    expect(rejectedText.statusCode).toBe(400);

    // Multipart upload with PDF magic bytes succeeds
    const boundary = `----LearnSphereAssign${Date.now()}`;
    const pdfBytes = '%PDF-1.4\n%Assignment submission test\n';
    const multipartBody = [
      `--${boundary}`,
      'Content-Disposition: form-data; name="file"; filename="solution\\";test.pdf"',
      'Content-Type: application/pdf',
      '',
      pdfBytes,
      `--${boundary}--`,
      '',
    ].join('\r\n');

    const uploadRes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/assignments/${fileAssignmentId}/submissions`,
      headers: {
        authorization: studentA1.authHeader,
        'content-type': `multipart/form-data; boundary=${boundary}`,
      },
      payload: multipartBody,
    });
    expect(uploadRes.statusCode).toBe(201);
    const submission = JSON.parse(uploadRes.payload);
    expect(submission.attachmentFilename).toBeDefined();
    expect(submission.attachmentUrl).toContain(`/submissions/${submission.id}/download`);

    const downloadRes = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/assignments/${fileAssignmentId}/submissions/${submission.id}/download`,
      headers: { authorization: studentA1.authHeader },
    });
    expect(downloadRes.statusCode).toBe(200);
    expect(downloadRes.payload).toBe(pdfBytes);
    expect(downloadRes.headers['content-disposition']).toMatch(/^attachment; filename="/);
    expect(downloadRes.headers['content-disposition']).not.toContain(';"');
  });
});
