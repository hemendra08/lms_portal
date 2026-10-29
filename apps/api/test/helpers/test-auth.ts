import { randomBytes, randomUUID } from 'node:crypto';
import { db, sessions, users } from '@learnsphere/db';
import { trackTestUser } from './test-cleanup';

export interface TestUserSession {
  user: {
    id: string;
    email: string;
    name: string;
    platformRole: string;
  };
  token: string;
  authHeader: string;
}

/**
 * Creates a verified user and active session in the test database
 */
export async function createTestUser(params: {
  email: string;
  name: string;
  platformRole?: string;
}): Promise<TestUserSession> {
  const userId = randomUUID();
  const token = randomBytes(32).toString('hex');
  const sessionId = randomUUID();

  const [createdUser] = await db
    .insert(users)
    .values({
      id: userId,
      email: params.email.toLowerCase(),
      name: params.name,
      emailVerified: true,
      platformRole: params.platformRole || 'USER',
    })
    .returning();

  await db.insert(sessions).values({
    id: sessionId,
    userId: createdUser.id,
    token,
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours
  });

  trackTestUser(createdUser.id);

  return {
    user: {
      id: createdUser.id,
      email: createdUser.email,
      name: createdUser.name,
      platformRole: createdUser.platformRole,
    },
    token,
    authHeader: `Bearer ${token}`,
  };
}
