import mongoose from 'mongoose';
import { sanitizeForLog } from '../config/logger.js';
import { AuditLog } from '../models/AuditLog.js';

export interface AuditLogInput {
  actorId?: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  previousState?: string;
  newState?: string;
  metadata?: Record<string, unknown>;
}

export async function recordAuditLog(input: AuditLogInput): Promise<void> {
  await AuditLog.create({
    actorId:
      input.actorId && mongoose.Types.ObjectId.isValid(input.actorId)
        ? new mongoose.Types.ObjectId(input.actorId)
        : undefined,
    actorRole: input.actorRole,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    previousState: input.previousState,
    newState: input.newState,
    metadata: input.metadata
      ? (sanitizeForLog(input.metadata) as Record<string, unknown>)
      : undefined
  });
}
