import { db, organizations } from '@learnsphere/db';
import type { UserOrganizationResponse } from '@learnsphere/shared';
import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../../src/app';
import { type TestUserSession, createTestUser } from '../../helpers/test-auth';

describe('Tenancy - Cross-Tenant Isolation & Multi-Tenant Switching Matrix', () => {
  let app: FastifyInstance;
  let userA: TestUserSession; // Owner of Tenant A
  let userB: TestUserSession; // Owner of Tenant B
  let crossUser: TestUserSession; // Member in both tenants

  const slugA = `tenant-a-${Date.now()}`;
  const slugB = `tenant-b-${Date.now()}`;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();

    userA = await createTestUser({
      email: `user-a-${Date.now()}@alpha.com`,
      name: 'Alpha Owner',
    });

    userB = await createTestUser({
      email: `user-b-${Date.now()}@beta.com`,
      name: 'Beta Owner',
    });

    crossUser = await createTestUser({
      email: `cross-${Date.now()}@shared.com`,
      name: 'Cross User',
    });

    // 1. User A creates Tenant A
    await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: userA.authHeader },
      payload: { name: 'Alpha Corporation', slug: slugA },
    });

    // 2. User B creates Tenant B
    await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: userB.authHeader },
      payload: { name: 'Beta Industries', slug: slugB },
    });

    // 3. User A invites crossUser to Tenant A as INSTRUCTOR
    const inviteResA = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/members/invite`,
      headers: { authorization: userA.authHeader },
      payload: { email: crossUser.user.email, role: 'INSTRUCTOR' },
    });
    const { token: tokenA } = JSON.parse(inviteResA.payload);
    await app.inject({
      method: 'POST',
      url: '/api/v1/invitations/accept',
      headers: { authorization: crossUser.authHeader },
      payload: { token: tokenA },
    });

    // 4. User B invites crossUser to Tenant B as STUDENT
    const inviteResB = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugB}/members/invite`,
      headers: { authorization: userB.authHeader },
      payload: { email: crossUser.user.email, role: 'STUDENT' },
    });
    const { token: tokenB } = JSON.parse(inviteResB.payload);
    await app.inject({
      method: 'POST',
      url: '/api/v1/invitations/accept',
      headers: { authorization: crossUser.authHeader },
      payload: { token: tokenB },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('IDOR Defense: User B receives 404 Not Found when accessing Tenant A profile', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}`,
      headers: { authorization: userB.authHeader },
    });

    // Must return 404 to avoid confirming existence
    expect(res.statusCode).toBe(404);
    const body = JSON.parse(res.payload);
    expect(body.code).toBe('ORGANIZATION_NOT_FOUND');
  });

  it('IDOR Defense: User B receives 404 Not Found when attempting to list Tenant A members', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/members`,
      headers: { authorization: userB.authHeader },
    });

    expect(res.statusCode).toBe(404);
    const body = JSON.parse(res.payload);
    expect(body.code).toBe('ORGANIZATION_NOT_FOUND');
  });

  it('IDOR Defense: User B receives 404 Not Found when attempting to invite someone into Tenant A', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/members/invite`,
      headers: { authorization: userB.authHeader },
      payload: { email: 'hacker@target.com', role: 'ADMIN' },
    });

    expect(res.statusCode).toBe(404);
    const body = JSON.parse(res.payload);
    expect(body.code).toBe('ORGANIZATION_NOT_FOUND');
  });

  it('Multi-Tenant Switcher: crossUser retrieves both organizations with distinct roles', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/users/me/organizations',
      headers: { authorization: crossUser.authHeader },
    });

    expect(res.statusCode).toBe(200);
    const orgs = JSON.parse(res.payload);
    expect(orgs.length).toBe(2);

    const orgA = orgs.find((o: UserOrganizationResponse) => o.organizationSlug === slugA);
    const orgB = orgs.find((o: UserOrganizationResponse) => o.organizationSlug === slugB);

    expect(orgA).toBeDefined();
    expect(orgA.role).toBe('INSTRUCTOR');

    expect(orgB).toBeDefined();
    expect(orgB.role).toBe('STUDENT');
  });

  it('Suspended Tenant Defense: member of suspended organization receives 404 Not Found', async () => {
    // 1. Suspend Tenant A in the database
    await db
      .update(organizations)
      .set({ status: 'SUSPENDED' })
      .where(eq(organizations.slug, slugA));

    // 2. User A (Owner of Tenant A) requests Tenant A profile
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}`,
      headers: { authorization: userA.authHeader },
    });

    expect(res.statusCode).toBe(404);
    const body = JSON.parse(res.payload);
    expect(body.code).toBe('ORGANIZATION_UNAVAILABLE');

    // Restore to ACTIVE for clean state
    await db.update(organizations).set({ status: 'ACTIVE' }).where(eq(organizations.slug, slugA));
  });
});
