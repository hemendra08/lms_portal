import { describe, expect, it } from 'vitest';
import { accounts, sessions, users, verifications } from '../src/index';

describe('Database Schema Foundation', () => {
  it('exports foundation auth tables with required columns', () => {
    expect(users).toBeDefined();
    expect(sessions).toBeDefined();
    expect(accounts).toBeDefined();
    expect(verifications).toBeDefined();

    expect(users.id).toBeDefined();
    expect(users.email).toBeDefined();
    expect(sessions.token).toBeDefined();
    expect(accounts.providerId).toBeDefined();
  });
});
