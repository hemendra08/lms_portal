import type {
  CourseResponse,
  LessonDetailResponse,
  ModuleResponse,
  ResourceResponse,
} from '@learnsphere/shared';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../../src/app';
import { type TestUserSession, createTestUser } from '../../helpers/test-auth';

describe('Catalog - Lesson Learning Content & Resources Multi-Tenant Isolation', () => {
  let app: FastifyInstance;
  let ownerA: TestUserSession;
  let instructorA: TestUserSession;
  let studentA: TestUserSession;
  let ownerB: TestUserSession;

  const slugA = `tenant-res-a-${Date.now()}`;
  const slugB = `tenant-res-b-${Date.now()}`;

  let courseId: string;
  let moduleId: string;
  let lessonId: string;
  let urlResourceId: string;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();

    ownerA = await createTestUser({ email: `owner-res-a-${Date.now()}@edu.com`, name: 'Owner A' });
    instructorA = await createTestUser({
      email: `inst-res-a-${Date.now()}@edu.com`,
      name: 'Instructor A',
    });
    studentA = await createTestUser({
      email: `student-res-a-${Date.now()}@edu.com`,
      name: 'Student A',
    });
    ownerB = await createTestUser({
      email: `owner-res-b-${Date.now()}@other.com`,
      name: 'Owner B',
    });

    // 1. Create Tenant A
    await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: ownerA.authHeader },
      payload: { name: 'Resources Academy A', slug: slugA },
    });

    // 2. Create Tenant B
    await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: ownerB.authHeader },
      payload: { name: 'Resources Academy B', slug: slugB },
    });

    // 3. Invite instructorA and studentA to Tenant A
    for (const [user, role] of [
      [instructorA, 'INSTRUCTOR'],
      [studentA, 'STUDENT'],
    ] as const) {
      const inviteRes = await app.inject({
        method: 'POST',
        url: `/api/v1/t/${slugA}/members/invite`,
        headers: { authorization: ownerA.authHeader },
        payload: { email: user.user.email, role },
      });
      const { token } = JSON.parse(inviteRes.payload);
      await app.inject({
        method: 'POST',
        url: '/api/v1/invitations/accept',
        headers: { authorization: user.authHeader },
        payload: { token },
      });
    }

    // 4. Create Course in Tenant A
    const createCourseRes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses`,
      headers: { authorization: instructorA.authHeader },
      payload: {
        title: 'Deep Learning with PyTorch',
        slug: 'deep-learning-pytorch',
        category: 'SCIENCE',
        description: 'Comprehensive course on neural networks and tensors',
      },
    });
    courseId = (JSON.parse(createCourseRes.payload) as CourseResponse).id;

    // 5. Create Module in Course A
    const createModRes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${courseId}/modules`,
      headers: { authorization: instructorA.authHeader },
      payload: { title: 'Module 1: Tensors and Automatic Differentiation' },
    });
    moduleId = (JSON.parse(createModRes.payload) as ModuleResponse).id;

    // 6. Create Lesson in Module
    const createLesRes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${courseId}/modules/${moduleId}/lessons`,
      headers: { authorization: instructorA.authHeader },
      payload: {
        title: 'Lesson 1.1: Autograd Fundamentals',
        contentType: 'PDF_DOCUMENT',
        body: 'Please review the attached lecture slide deck and reference papers.',
        documentUrl: 'https://arxiv.org/pdf/1706.03762.pdf',
        estimatedDurationMinutes: 45,
      },
    });
    lessonId = (JSON.parse(createLesRes.payload) as LessonDetailResponse).id;
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('1. Assigned instructor can attach external URL resources to a lesson', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${courseId}/lessons/${lessonId}/resources`,
      headers: { authorization: instructorA.authHeader },
      payload: {
        title: 'PyTorch Autograd Official Documentation',
        resourceType: 'URL_LINK',
        url: 'https://pytorch.org/docs/stable/autograd.html',
      },
    });

    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.payload) as ResourceResponse;
    expect(body.title).toBe('PyTorch Autograd Official Documentation');
    expect(body.resourceType).toBe('URL_LINK');
    expect(body.url).toBe('https://pytorch.org/docs/stable/autograd.html');
    urlResourceId = body.id;
  });

  it('2. Fetching lesson details includes attached educational resources', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/courses/${courseId}/lessons/${lessonId}`,
      headers: { authorization: instructorA.authHeader },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload) as LessonDetailResponse;
    expect(body.contentType).toBe('PDF_DOCUMENT');
    expect(body.documentUrl).toBe('https://arxiv.org/pdf/1706.03762.pdf');
    expect(body.estimatedDurationMinutes).toBe(45);
    expect(body.resources.length).toBe(1);
    expect(body.resources[0].id).toBe(urlResourceId);
  });

  it('3. Instructor can update lesson metadata and publish the lesson', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/courses/${courseId}/lessons/${lessonId}`,
      headers: { authorization: instructorA.authHeader },
      payload: {
        estimatedDurationMinutes: 50,
        status: 'PUBLISHED',
      },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload) as LessonDetailResponse;
    expect(body.estimatedDurationMinutes).toBe(50);
    expect(body.status).toBe('PUBLISHED');
  });

  it('4. Enrolled student can view published lesson and its attached resources', async () => {
    // Publish course first so students can access it
    await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/courses/${courseId}`,
      headers: { authorization: instructorA.authHeader },
      payload: { status: 'PUBLISHED' },
    });

    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/courses/${courseId}/lessons/${lessonId}`,
      headers: { authorization: studentA.authHeader },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload) as LessonDetailResponse;
    expect(body.title).toBe('Lesson 1.1: Autograd Fundamentals');
    expect(body.resources.length).toBe(1);
  });

  it('5. Cross-Tenant IDOR Attack: Tenant B user cannot access Tenant A lesson resources (404)', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugB}/courses/${courseId}/lessons/${lessonId}/resources`,
      headers: { authorization: ownerB.authHeader },
    });

    expect(res.statusCode).toBe(404);
  });

  it('6. Cross-Tenant IDOR Attack: Tenant B user cannot attach resource to Tenant A lesson (404)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugB}/courses/${courseId}/lessons/${lessonId}/resources`,
      headers: { authorization: ownerB.authHeader },
      payload: {
        title: 'Malicious External Resource',
        resourceType: 'URL_LINK',
        url: 'https://malicious.site/exploit',
      },
    });

    expect(res.statusCode).toBe(404);
  });

  it('7. Instructor can delete a lesson resource', async () => {
    const delRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/t/${slugA}/courses/${courseId}/lessons/${lessonId}/resources/${urlResourceId}`,
      headers: { authorization: instructorA.authHeader },
    });

    expect(delRes.statusCode).toBe(204);

    const listRes = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/courses/${courseId}/lessons/${lessonId}/resources`,
      headers: { authorization: instructorA.authHeader },
    });

    const list = JSON.parse(listRes.payload) as ResourceResponse[];
    expect(list.length).toBe(0);
  });
});
