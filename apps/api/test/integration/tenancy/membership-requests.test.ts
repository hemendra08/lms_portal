import { courseEnrollments, db, tenantMemberships } from '@learnsphere/db';
import type {
  DiscoverOrganizationsResponse,
  TenantMembershipRequestItem,
  UserMembershipRequestResponse,
  UserOrganizationResponse,
} from '@learnsphere/shared';
import { and, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../../../src/app';
import { type TestUserSession, createTestUser } from '../../helpers/test-auth';

describe('Tenancy - Organization Discovery & Membership Requests Lifecycle Suite', () => {
  let app: FastifyInstance;

  // Personas
  let ownerA: TestUserSession; // Owner of Org A (REQUEST_APPROVAL)
  let adminA: TestUserSession; // Admin in Org A
  let ownerB: TestUserSession; // Owner of Org B (INVITE_ONLY, private)
  let ownerC: TestUserSession; // Owner of Org C (OPEN_JOIN)
  let studentUser: TestUserSession; // Existing student in Org A
  let newApplicant1: TestUserSession; // Global user without any org role
  let newApplicant2: TestUserSession; // Global user without any org role

  const slugA = `discovery-org-a-${Date.now()}`;
  const slugB = `private-org-b-${Date.now()}`;
  const slugC = `open-org-c-${Date.now()}`;

  let orgAId: string;
  let orgBId: string;
  let orgCId: string;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();

    // 1. Create Test Users
    ownerA = await createTestUser({ email: `ownera-${Date.now()}@alpha.com`, name: 'Owner Alpha' });
    adminA = await createTestUser({ email: `admina-${Date.now()}@alpha.com`, name: 'Admin Alpha' });
    ownerB = await createTestUser({ email: `ownerb-${Date.now()}@beta.com`, name: 'Owner Beta' });
    ownerC = await createTestUser({ email: `ownerc-${Date.now()}@gamma.com`, name: 'Owner Gamma' });
    studentUser = await createTestUser({
      email: `student-${Date.now()}@user.com`,
      name: 'Student Member',
    });
    newApplicant1 = await createTestUser({
      email: `applicant1-${Date.now()}@user.com`,
      name: 'Jane Applicant',
    });
    newApplicant2 = await createTestUser({
      email: `applicant2-${Date.now()}@user.com`,
      name: 'John Applicant',
    });

    // 2. Owner A creates Organization A (Discoverable, REQUEST_APPROVAL)
    const resA = await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: ownerA.authHeader },
      payload: {
        name: 'Alpha Robotics Academy',
        slug: slugA,
        description: 'Premier robotics education center.',
        isDiscoverable: true,
        membershipPolicy: 'REQUEST_APPROVAL',
      },
    });
    expect(resA.statusCode).toBe(201);
    orgAId = JSON.parse(resA.payload).id;

    // Add adminA to Org A
    const inviteRes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/members/invite`,
      headers: { authorization: ownerA.authHeader },
      payload: { email: adminA.user.email, role: 'ADMIN' },
    });
    const { token: adminToken } = JSON.parse(inviteRes.payload);
    await app.inject({
      method: 'POST',
      url: '/api/v1/invitations/accept',
      headers: { authorization: adminA.authHeader },
      payload: { token: adminToken },
    });

    // Add studentUser to Org A
    const studentInviteRes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/members/invite`,
      headers: { authorization: ownerA.authHeader },
      payload: { email: studentUser.user.email, role: 'STUDENT' },
    });
    const { token: studentToken } = JSON.parse(studentInviteRes.payload);
    await app.inject({
      method: 'POST',
      url: '/api/v1/invitations/accept',
      headers: { authorization: studentUser.authHeader },
      payload: { token: studentToken },
    });

    // 3. Owner B creates Organization B (INVITE_ONLY, isDiscoverable = false)
    const resB = await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: ownerB.authHeader },
      payload: {
        name: 'Beta Secret Labs',
        slug: slugB,
        description: 'Private research institute.',
        isDiscoverable: false,
        membershipPolicy: 'INVITE_ONLY',
      },
    });
    expect(resB.statusCode).toBe(201);
    orgBId = JSON.parse(resB.payload).id;

    // 4. Owner C creates Organization C (OPEN_JOIN, isDiscoverable = true)
    const resC = await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: ownerC.authHeader },
      payload: {
        name: 'Gamma Public Institute',
        slug: slugC,
        description: 'Open public learning community.',
        isDiscoverable: true,
        membershipPolicy: 'OPEN_JOIN',
      },
    });
    expect(resC.statusCode).toBe(201);
    orgCId = JSON.parse(resC.payload).id;
  });

  afterAll(async () => {
    await app.close();
  });

  // 1. Initial State: Global User Without Org Membership
  it('1. New user registration: starts with zero organization memberships', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/users/me/organizations',
      headers: { authorization: newApplicant1.authHeader },
    });

    expect(res.statusCode).toBe(200);
    const orgs = JSON.parse(res.payload) as UserOrganizationResponse[];
    expect(orgs).toHaveLength(0);
  });

  // 2. Public Organization Discovery & Search
  it('2. Public organization discovery: lists active discoverable orgs and filters by query', async () => {
    // 1. Search for Org A (Alpha Robotics Academy)
    const searchResA = await app.inject({
      method: 'GET',
      url: '/api/v1/organizations/discover?q=Robotics',
      headers: { authorization: newApplicant1.authHeader },
    });
    expect(searchResA.statusCode).toBe(200);
    const searchDataA = JSON.parse(searchResA.payload) as DiscoverOrganizationsResponse;
    expect(searchDataA.items.some((i) => i.slug === slugA)).toBe(true);

    // 2. Search for Org C (Gamma Public Institute)
    const searchResC = await app.inject({
      method: 'GET',
      url: '/api/v1/organizations/discover?q=Gamma',
      headers: { authorization: newApplicant1.authHeader },
    });
    expect(searchResC.statusCode).toBe(200);
    const searchDataC = JSON.parse(searchResC.payload) as DiscoverOrganizationsResponse;
    expect(searchDataC.items.some((i) => i.slug === slugC)).toBe(true);

    // 3. Search for private Org B (Beta Secret Labs) -> Must NOT appear in discovery
    const searchResB = await app.inject({
      method: 'GET',
      url: '/api/v1/organizations/discover?q=Secret',
      headers: { authorization: newApplicant1.authHeader },
    });
    expect(searchResB.statusCode).toBe(200);
    const searchDataB = JSON.parse(searchResB.payload) as DiscoverOrganizationsResponse;
    expect(searchDataB.items.some((i) => i.slug === slugB)).toBe(false);
  });

  // 3. Private Organization Invisibility
  it('3. Private organization invisibility: non-discoverable organization returns 404 on direct lookup', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/organizations/discover/${slugB}`,
      headers: { authorization: newApplicant1.authHeader },
    });

    // IDOR defense: Returns 404 indistinguishable from nonexistent
    expect(res.statusCode).toBe(404);
  });

  // 4. Join Request Submission
  let createdRequestId: string;
  it('4. Join request submission: applicant can submit a request to REQUEST_APPROVAL organization', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/organizations/${orgAId}/requests`,
      headers: { authorization: newApplicant1.authHeader },
      payload: {
        message: 'Hello! I am a passionate robotics learner.',
      },
    });

    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.payload);
    expect(body.organizationId).toBe(orgAId);
    expect(body.request.status).toBe('PENDING');
    expect(body.request.message).toBe('Hello! I am a passionate robotics learner.');
    createdRequestId = body.request.id;

    // Check relationship status in discovery
    const discRes = await app.inject({
      method: 'GET',
      url: `/api/v1/organizations/discover/${slugA}`,
      headers: { authorization: newApplicant1.authHeader },
    });
    expect(discRes.statusCode).toBe(200);
    const discItem = JSON.parse(discRes.payload);
    expect(discItem.membershipStatus).toBe('REQUEST_PENDING');
  });

  // 5. Duplicate Request Prevention
  it('5. Duplicate prevention: user cannot submit a second request while one is pending', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/organizations/${orgAId}/requests`,
      headers: { authorization: newApplicant1.authHeader },
      payload: { message: 'Second attempt' },
    });

    expect(res.statusCode).toBe(409);
    const body = JSON.parse(res.payload);
    expect(body.code).toBe('REQUEST_ALREADY_PENDING');
  });

  // 6. Active Member Request Prevention
  it('6. Active member prevention: user already holding active membership cannot request again', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/organizations/${orgAId}/requests`,
      headers: { authorization: studentUser.authHeader },
      payload: { message: 'I already belong here' },
    });

    expect(res.statusCode).toBe(409);
    const body = JSON.parse(res.payload);
    expect(body.code).toBe('ALREADY_MEMBER');
  });

  // 7. Invite-Only & Private Organization Policy Rejection
  it('7. Invite-only & private enforcement: rejects join requests appropriately', async () => {
    // Private non-discoverable org hides existence with 404
    const privateRes = await app.inject({
      method: 'POST',
      url: `/api/v1/organizations/${orgBId}/requests`,
      headers: { authorization: newApplicant1.authHeader },
      payload: { message: 'Let me in' },
    });
    expect(privateRes.statusCode).toBe(404);

    // Public discoverable INVITE_ONLY org returns 403 ORGANIZATION_INVITE_ONLY
    const publicInviteSlug = `invite-public-${Date.now()}`;
    const createPubInviteRes = await app.inject({
      method: 'POST',
      url: '/api/v1/organizations',
      headers: { authorization: ownerB.authHeader },
      payload: {
        name: 'Public Invite Institute',
        slug: publicInviteSlug,
        isDiscoverable: true,
        visibility: 'PUBLIC',
        membershipPolicy: 'INVITE_ONLY',
      },
    });
    expect(createPubInviteRes.statusCode).toBe(201);
    const publicInviteOrgId = JSON.parse(createPubInviteRes.payload).id;

    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/organizations/${publicInviteOrgId}/requests`,
      headers: { authorization: newApplicant1.authHeader },
      payload: { message: 'Let me in' },
    });

    expect(res.statusCode).toBe(403);
    const body = JSON.parse(res.payload);
    expect(body.code).toBe('ORGANIZATION_INVITE_ONLY');
  });

  // 8. Applicant Self-Cancellation
  it('8. Applicant cancellation: applicant can cancel their pending request', async () => {
    // Create request for applicant 2
    const submitRes = await app.inject({
      method: 'POST',
      url: `/api/v1/organizations/${orgAId}/requests`,
      headers: { authorization: newApplicant2.authHeader },
      payload: { message: 'Will cancel this' },
    });
    expect(submitRes.statusCode).toBe(201);
    const req2Id = JSON.parse(submitRes.payload).request.id;

    // Cancel it
    const cancelRes = await app.inject({
      method: 'POST',
      url: `/api/v1/users/me/membership-requests/${req2Id}/cancel`,
      headers: { authorization: newApplicant2.authHeader },
    });
    expect(cancelRes.statusCode).toBe(200);
    const cancelBody = JSON.parse(cancelRes.payload);
    expect(cancelBody.status).toBe('CANCELLED');

    // Cancelling already cancelled returns 409
    const cancelAgainRes = await app.inject({
      method: 'POST',
      url: `/api/v1/users/me/membership-requests/${req2Id}/cancel`,
      headers: { authorization: newApplicant2.authHeader },
    });
    expect(cancelAgainRes.statusCode).toBe(409);
  });

  // 9. Admin Queue Inspection & Role Denial
  it('9. Role-based queue access: non-admin (student) cannot access admin queue', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/membership-requests`,
      headers: { authorization: studentUser.authHeader },
    });

    expect(res.statusCode).toBe(403);
  });

  it('10. Admin queue listing: Owner and Admin can list pending requests', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}/membership-requests?status=PENDING`,
      headers: { authorization: adminA.authHeader },
    });

    expect(res.statusCode).toBe(200);
    const requests = JSON.parse(res.payload) as TenantMembershipRequestItem[];
    expect(requests.some((r) => r.id === createdRequestId)).toBe(true);
    const req = requests.find((r) => r.id === createdRequestId);
    expect(req).toBeDefined();
    expect(req?.userName).toBe(newApplicant1.user.name);
    expect(req?.userEmail).toBe(newApplicant1.user.email);
  });

  // 11. Role Escalation Prevention
  it('11. Privilege escalation prevention: Admin cannot grant ADMIN role to an applicant', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/membership-requests/${createdRequestId}/approve`,
      headers: { authorization: adminA.authHeader },
      payload: { role: 'ADMIN' },
    });

    expect(res.statusCode).toBe(403);
    const body = JSON.parse(res.payload);
    expect(body.code).toBe('FORBIDDEN_ROLE_ASSIGNMENT');
  });

  // 12. Cross-Tenant IDOR Defense
  it('12. IDOR Defense: Admin of Tenant B cannot view or approve Tenant A requests', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/membership-requests/${createdRequestId}/approve`,
      headers: { authorization: ownerB.authHeader },
      payload: { role: 'STUDENT' },
    });

    // Must return 404 Not Found to prevent confirming tenant existence or request ID
    expect(res.statusCode).toBe(404);
  });

  // 13. Admin Approval & Zero Course Enrollment Invariant
  it('13. Admin approval: Owner approves applicant as INSTRUCTOR, creates membership, and zero course enrollments', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/membership-requests/${createdRequestId}/approve`,
      headers: { authorization: ownerA.authHeader },
      payload: {
        role: 'INSTRUCTOR',
        reviewNotes: 'Qualified robotics instructor approved.',
      },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.status).toBe('APPROVED');
    expect(body.role).toBe('INSTRUCTOR');

    // Verify active membership exists in database
    const [membership] = await db
      .select()
      .from(tenantMemberships)
      .where(
        and(
          eq(tenantMemberships.organizationId, orgAId),
          eq(tenantMemberships.userId, newApplicant1.user.id),
          eq(tenantMemberships.status, 'ACTIVE'),
        ),
      );
    expect(membership).toBeDefined();
    expect(membership.role).toBe('INSTRUCTOR');

    // ZERO COURSE ENROLLMENT INVARIANT:
    // Verify zero rows in course_enrollments
    const enrollments = await db
      .select()
      .from(courseEnrollments)
      .where(eq(courseEnrollments.learnerMembershipId, membership.id));
    expect(enrollments).toHaveLength(0);

    // Double-approval should fail with 409 Conflict
    const secondApprove = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/membership-requests/${createdRequestId}/approve`,
      headers: { authorization: ownerA.authHeader },
      payload: { role: 'STUDENT' },
    });
    expect(secondApprove.statusCode).toBe(409);
  });

  // 14. Organization Switching & Workspace Access After Approval
  it('14. Workspace access after approval: approved user now accesses /t/:tenantSlug and sees org in switcher', async () => {
    // 1. User sees org in list
    const orgsRes = await app.inject({
      method: 'GET',
      url: '/api/v1/users/me/organizations',
      headers: { authorization: newApplicant1.authHeader },
    });
    expect(orgsRes.statusCode).toBe(200);
    const orgs = JSON.parse(orgsRes.payload) as UserOrganizationResponse[];
    const match = orgs.find((o) => o.organizationSlug === slugA);
    expect(match).toBeDefined();
    expect(match?.role).toBe('INSTRUCTOR');

    // 2. User successfully accesses tenant profile
    const profileRes = await app.inject({
      method: 'GET',
      url: `/api/v1/t/${slugA}`,
      headers: { authorization: newApplicant1.authHeader },
    });
    expect(profileRes.statusCode).toBe(200);
    expect(JSON.parse(profileRes.payload).slug).toBe(slugA);
  });

  // 15. Admin Rejection with Feedback
  it('15. Admin rejection: Admin rejects request with feedback note and user sees feedback', async () => {
    // Submit request from applicant 2
    const submitRes = await app.inject({
      method: 'POST',
      url: `/api/v1/organizations/${orgAId}/requests`,
      headers: { authorization: newApplicant2.authHeader },
      payload: { message: 'Can I join please?' },
    });
    expect(submitRes.statusCode).toBe(201);
    const req2Id = JSON.parse(submitRes.payload).request.id;

    // Reject by adminA
    const rejectRes = await app.inject({
      method: 'POST',
      url: `/api/v1/t/${slugA}/membership-requests/${req2Id}/reject`,
      headers: { authorization: adminA.authHeader },
      payload: { reviewNotes: 'Classroom prerequisites not satisfied.' },
    });
    expect(rejectRes.statusCode).toBe(200);
    expect(JSON.parse(rejectRes.payload).status).toBe('REJECTED');

    // Applicant checks their requests list
    const myRequestsRes = await app.inject({
      method: 'GET',
      url: '/api/v1/users/me/membership-requests',
      headers: { authorization: newApplicant2.authHeader },
    });
    expect(myRequestsRes.statusCode).toBe(200);
    const myRequests = JSON.parse(myRequestsRes.payload) as UserMembershipRequestResponse[];
    const rejectedReq = myRequests.find((r) => r.id === req2Id);
    expect(rejectedReq).toBeDefined();
    expect(rejectedReq?.status).toBe('REJECTED');
    expect(rejectedReq?.reviewNotes).toBe('Classroom prerequisites not satisfied.');
  });

  // 16. OPEN_JOIN Policy
  it('16. OPEN_JOIN policy: submitting request to OPEN_JOIN organization immediately activates membership', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/organizations/${orgCId}/requests`,
      headers: { authorization: newApplicant2.authHeader },
      payload: { message: 'Joining open institute' },
    });

    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.payload);
    expect(body.role).toBe('STUDENT');

    // Verify active membership exists immediately
    const orgsRes = await app.inject({
      method: 'GET',
      url: '/api/v1/users/me/organizations',
      headers: { authorization: newApplicant2.authHeader },
    });
    const orgs = JSON.parse(orgsRes.payload) as UserOrganizationResponse[];
    expect(orgs.some((o) => o.organizationSlug === slugC)).toBe(true);
  });

  // 17. Unauthenticated public profile works while private orgs return 404
  it('17. Public discovery profile allows anonymous inspection while private orgs stay hidden (404)', async () => {
    const publicRes = await app.inject({
      method: 'GET',
      url: `/api/v1/organizations/discover/${slugA}`,
    });
    expect(publicRes.statusCode).toBe(200);
    const pubBody = JSON.parse(publicRes.payload);
    expect(pubBody.slug).toBe(slugA);
    expect(pubBody.membershipStatus).toBe('NONE');

    const privateRes = await app.inject({
      method: 'GET',
      url: `/api/v1/organizations/discover/${slugB}`,
    });
    expect(privateRes.statusCode).toBe(404);
  });
});
