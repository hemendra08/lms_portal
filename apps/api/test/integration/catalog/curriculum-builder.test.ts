import type {
  CourseCurriculumResponse,
  CourseResponse,
  LessonDetailResponse,
  ModuleResponse,
} from '@learnsphere/shared';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../../src/app';
import { type TestUserSession, createTestUser } from '../../helpers/test-auth';

describe('Catalog - Interactive Curriculum Builder & Multi-Tenant Isolation', () => {
  let app: FastifyInstance;
  let ownerA: TestUserSession;
  let instructorA1: TestUserSession;
  let instructorA2: TestUserSession;
  let studentA: TestUserSession;
  let ownerB: TestUserSession;

  const slugA = `tenant-curric-a-${Date.now()}`;
  const slugB = `tenant-curric-b-${Date.now()}`;

  let courseAId: string;
  let module1Id: string;
  let module2Id: string;
  let lesson1Id: string;
  let lesson2Id: string;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();

    ownerA = await createTestUser({
      email: `owner-curric-a-${Date.now()}@edu.com`,
      name: 'Owner A',
    });
    instructorA1 = await createTestUser({
      email: `inst-curric-a1-${Date.now()}@edu.com`,
      name: 'Instructor A1',
    });
    instructorA2 = await createTestUser({
      email: `inst-curric-a2-${Date.now()}@edu.com`,
      name: 'Instructor A2',
    });
    studentA = await createTestUser({
      email: `student-curric-a-${Date.now()}@edu.com`,
      name: 'Student A',
    });

    ownerB = await createTestUser({
      email: `owner-curric-b-${Date.now()}@other.com`,
      name: 'Owner B',
    });

    // 1. Create Organization A
    await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: ownerA.authHeader },
      payload: { name: 'Curriculum Academy Alpha', slug: slugA },
    });

    // 2. Create Organization B
    await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: ownerB.authHeader },
      payload: { name: 'Curriculum Academy Beta', slug: slugB },
    });

    // 3. Invite and accept memberships in Tenant A
    for (const [user, role] of [
      [instructorA1, 'INSTRUCTOR'],
      [instructorA2, 'INSTRUCTOR'],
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

    // 4. Create Course in Tenant A assigned to Instructor A1
    const createCourseRes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses`,
      headers: { authorization: instructorA1.authHeader },
      payload: {
        title: 'Full Stack Distributed Systems',
        slug: 'fullstack-dist-sys',
        category: 'ENGINEERING',
        description: 'Advanced curriculum authoring test course',
      },
    });

    expect(createCourseRes.statusCode).toBe(201);
    const course = JSON.parse(createCourseRes.payload) as CourseResponse;
    courseAId = course.id;
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('1. Assigned instructor can add sections (modules) to course', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${courseAId}/modules`,
      headers: { authorization: instructorA1.authHeader },
      payload: {
        title: 'Module 1: Foundations of Distributed State',
        description: 'Core concepts including CAP theorem and consensus',
      },
    });

    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.payload) as ModuleResponse;
    expect(body.title).toBe('Module 1: Foundations of Distributed State');
    expect(body.sortOrder).toBe(1);
    module1Id = body.id;
  });

  it('2. Assigned instructor can add lessons inside a section', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${courseAId}/modules/${module1Id}/lessons`,
      headers: { authorization: instructorA1.authHeader },
      payload: {
        title: 'Lesson 1.1: The Raft Consensus Algorithm',
        contentType: 'MARKDOWN',
        body: '# Raft Consensus\nRaft is a consensus algorithm designed to be easy to understand.',
      },
    });

    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.payload) as LessonDetailResponse;
    expect(body.title).toBe('Lesson 1.1: The Raft Consensus Algorithm');
    expect(body.status).toBe('DRAFT');
    expect(body.sortOrder).toBe(1);
    lesson1Id = body.id;
  });

  it('3. Assigned instructor can update lesson body and publish lesson', async () => {
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/t/${slugA}/courses/${courseAId}/lessons/${lesson1Id}`,
      headers: { authorization: instructorA1.authHeader },
      payload: {
        title: 'Lesson 1.1: Raft Consensus in Practice',
        body: 'Updated lesson notes with diagrams',
        status: 'PUBLISHED',
      },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload) as LessonDetailResponse;
    expect(body.title).toBe('Lesson 1.1: Raft Consensus in Practice');
    expect(body.status).toBe('PUBLISHED');
  });

  it('4. Full curriculum outline navigation returns ordered modules and lessons', async () => {
    // Add second lesson in module 1
    const l2Res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${courseAId}/modules/${module1Id}/lessons`,
      headers: { authorization: instructorA1.authHeader },
      payload: {
        title: 'Lesson 1.2: Leader Election & Log Replication',
        contentType: 'MARKDOWN',
        body: 'Details on leader heartbeats.',
      },
    });
    lesson2Id = (JSON.parse(l2Res.payload) as LessonDetailResponse).id;

    // Add second module
    const m2Res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${courseAId}/modules`,
      headers: { authorization: instructorA1.authHeader },
      payload: {
        title: 'Module 2: Gossip Protocols and Failure Detection',
      },
    });
    module2Id = (JSON.parse(m2Res.payload) as ModuleResponse).id;

    // Fetch curriculum outline
    const outlineRes = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/courses/${courseAId}/curriculum`,
      headers: { authorization: instructorA1.authHeader },
    });

    expect(outlineRes.statusCode).toBe(200);
    const outline = JSON.parse(outlineRes.payload) as CourseCurriculumResponse;
    expect(outline.courseTitle).toBe('Full Stack Distributed Systems');
    expect(outline.modules.length).toBe(2);
    expect(outline.modules[0].id).toBe(module1Id);
    expect(outline.modules[0].lessons.length).toBe(2);
    expect(outline.modules[1].id).toBe(module2Id);
  });

  it('5. Reordering modules updates sort_order atomically', async () => {
    // Reorder: Module 2 first, then Module 1
    const res = await app.inject({
      method: 'PUT',
      url: `/api/v1/t/${slugA}/courses/${courseAId}/modules/reorder`,
      headers: { authorization: instructorA1.authHeader },
      payload: { moduleIds: [module2Id, module1Id] },
    });

    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.payload).success).toBe(true);

    const outlineRes = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/courses/${courseAId}/curriculum`,
      headers: { authorization: instructorA1.authHeader },
    });

    const outline = JSON.parse(outlineRes.payload) as CourseCurriculumResponse;
    expect(outline.modules[0].id).toBe(module2Id);
    expect(outline.modules[0].sortOrder).toBe(1);
    expect(outline.modules[1].id).toBe(module1Id);
    expect(outline.modules[1].sortOrder).toBe(2);
  });

  it('6. Reordering lessons updates sort_order inside module', async () => {
    // Reorder: Lesson 2 first, then Lesson 1
    const res = await app.inject({
      method: 'PUT',
      url: `/api/v1/t/${slugA}/courses/${courseAId}/modules/${module1Id}/lessons/reorder`,
      headers: { authorization: instructorA1.authHeader },
      payload: { lessonIds: [lesson2Id, lesson1Id] },
    });

    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.payload).success).toBe(true);

    const outlineRes = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/courses/${courseAId}/curriculum`,
      headers: { authorization: instructorA1.authHeader },
    });

    const outline = JSON.parse(outlineRes.payload) as CourseCurriculumResponse;
    const mod1 = outline.modules.find((m) => m.id === module1Id);
    expect(mod1).toBeDefined();
    expect(mod1?.lessons[0]?.id).toBe(lesson2Id);
    expect(mod1?.lessons[0]?.sortOrder).toBe(1);
    expect(mod1?.lessons[1]?.id).toBe(lesson1Id);
    expect(mod1?.lessons[1]?.sortOrder).toBe(2);
  });

  it('7. Authorization Invariant: Unassigned instructor A2 cannot mutate curriculum (403)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/courses/${courseAId}/modules`,
      headers: { authorization: instructorA2.authHeader },
      payload: { title: 'Unauthorized Module' },
    });

    expect(res.statusCode).toBe(403);
  });

  it('8. Cross-Tenant IDOR Attack: Tenant B user cannot view Tenant A course curriculum (404)', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugB}/courses/${courseAId}/curriculum`,
      headers: { authorization: ownerB.authHeader },
    });

    expect(res.statusCode).toBe(404);
  });

  it('9. Cross-Tenant IDOR Attack: Tenant B user cannot add section or lesson to Tenant A course (404)', async () => {
    const addModRes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugB}/courses/${courseAId}/modules`,
      headers: { authorization: ownerB.authHeader },
      payload: { title: 'Cross Tenant Module' },
    });
    expect(addModRes.statusCode).toBe(404);

    const addLesRes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugB}/courses/${courseAId}/modules/${module1Id}/lessons`,
      headers: { authorization: ownerB.authHeader },
      payload: { title: 'Cross Tenant Lesson' },
    });
    expect(addLesRes.statusCode).toBe(404);
  });

  it('10. Deleting a section cascades deletion to its child lessons', async () => {
    const delRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/t/${slugA}/courses/${courseAId}/modules/${module1Id}`,
      headers: { authorization: instructorA1.authHeader },
    });

    expect(delRes.statusCode).toBe(204);

    // Verify child lesson lookup returns 404
    const lessonCheck = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/courses/${courseAId}/lessons/${lesson1Id}`,
      headers: { authorization: instructorA1.authHeader },
    });

    expect(lessonCheck.statusCode).toBe(404);
  });
});
