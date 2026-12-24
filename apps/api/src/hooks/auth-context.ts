import { db, sessions, users } from '@learnsphere/db';
import { and, eq, gt } from 'drizzle-orm';
import type { FastifyReply, FastifyRequest } from 'fastify';

/**
 * Fastify onRequest hook to authenticate sessions from cookies or Bearer tokens
 */
export async function authenticateSession(
  request: FastifyRequest,
  _reply: FastifyReply,
): Promise<void> {
  let token: string | undefined;

  // 1. Check Bearer Authorization header
  const authHeader = request.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    token = authHeader.substring(7).trim();
  }

  // 2. Fall back to session cookie
  if (!token && request.cookies) {
    const rawToken =
      request.cookies['__Secure-better-auth.session_token'] ||
      request.cookies['better-auth.session_token'] ||
      request.cookies.session_token ||
      request.cookies.session;

    if (rawToken) {
      // Better Auth signs session cookies as `${token}.${signature}`
      token = rawToken.includes('.') ? rawToken.split('.')[0] : rawToken;
    }
  }

  if (!token) {
    return; // Request remains unauthenticated (public routes handle this)
  }

  try {
    // 3. Query active, unexpired session and user
    const [result] = await db
      .select({
        session: sessions,
        user: users,
      })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(and(eq(sessions.token, token), gt(sessions.expiresAt, new Date())))
      .limit(1);

    if (result) {
      request.user = {
        id: result.user.id,
        email: result.user.email,
        name: result.user.name,
        platformRole: result.user.platformRole,
      };
    }
  } catch (err) {
    request.log.error(err, 'Session authentication lookup failed');
  }
}

/**
 * PreHandler requiring an authenticated session
 */
export async function requireAuth(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  if (!request.user) {
    return reply.status(401).send({
      code: 'UNAUTHORIZED',
      message: 'Authentication required',
    });
  }
}
