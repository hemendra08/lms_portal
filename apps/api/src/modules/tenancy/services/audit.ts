import { randomUUID } from 'node:crypto';
import { auditEvents, db } from '@learnsphere/db';
import type { FastifyBaseLogger } from 'fastify';

export interface LogAuditParams {
  tenantId?: string | null;
  actorUserId: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown>;
  logger?: FastifyBaseLogger;
}

/**
 * Append-only audit logger for sensitive platform and organization events
 */
export async function logAuditEvent(params: LogAuditParams): Promise<void> {
  try {
    await db.insert(auditEvents).values({
      id: randomUUID(),
      tenantId: params.tenantId || null,
      actorUserId: params.actorUserId,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      metadata: params.metadata || {},
    });
  } catch (err) {
    // Non-blocking for primary transaction, but logged as structured error
    if (params.logger) {
      params.logger.error({ err, auditParams: params }, 'Failed to write audit event');
    } else {
      process.stderr.write(
        `${JSON.stringify({
          level: 'error',
          time: Date.now(),
          msg: 'Failed to write audit event',
          err: err instanceof Error ? { message: err.message, stack: err.stack } : err,
          auditParams: {
            tenantId: params.tenantId,
            actorUserId: params.actorUserId,
            action: params.action,
            entityType: params.entityType,
            entityId: params.entityId,
          },
        })}\n`,
      );
    }
  }
}
