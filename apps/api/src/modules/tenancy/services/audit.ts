import { randomUUID } from 'node:crypto';
import { auditEvents, db } from '@learnsphere/db';

export interface LogAuditParams {
  tenantId?: string | null;
  actorUserId: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown>;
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
    // Non-blocking for primary transaction, but logged
    console.error('Failed to write audit event:', err);
  }
}
