import { describe, expect, it } from 'vitest';
import {
  accounts,
  auditEvents,
  organizations,
  quizAttemptAnswers,
  quizAttempts,
  quizzes,
  sessions,
  tenantInvitations,
  tenantMemberships,
  users,
  verifications,
} from '../src/index';

describe('Database Schema Foundation & Tenancy Models', () => {
  it('exports foundation auth tables with required columns', () => {
    expect(users).toBeDefined();
    expect(sessions).toBeDefined();
    expect(accounts).toBeDefined();
    expect(verifications).toBeDefined();
  });

  it('exports multi-tenancy tables with required columns', () => {
    expect(organizations).toBeDefined();
    expect(tenantMemberships).toBeDefined();
    expect(tenantInvitations).toBeDefined();
    expect(auditEvents).toBeDefined();

    expect(organizations.slug).toBeDefined();
    expect(tenantMemberships.organizationId).toBeDefined();
    expect(tenantMemberships.role).toBeDefined();
    expect(tenantInvitations.tokenHash).toBeDefined();
    expect(auditEvents.action).toBeDefined();
    expect(quizzes.slug).toBeDefined();
    expect(quizAttempts.status).toBeDefined();
    expect(quizAttemptAnswers.selectedOptionIds).toBeDefined();
  });
});
