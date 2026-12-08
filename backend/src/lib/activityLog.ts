import { Request } from 'express';
import { prisma } from './prisma';

interface LogActivityInput {
  userId?: number | null;
  action: string;
  entityType?: string;
  entityId?: number;
  detail?: string;
  req?: Request;
}

/** Record user login and system actions for auditability without breaking the main request. */
export async function logActivity({
  userId,
  action,
  entityType,
  entityId,
  detail,
  req,
}: LogActivityInput): Promise<void> {
  try {
    const ipAddress =
      (req?.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ||
      req?.ip ||
      null;
    await prisma.activityLog.create({
      data: {
        userId: userId ?? req?.user?.id ?? null,
        action,
        entityType: entityType ?? null,
        entityId: entityId ?? null,
        detail: detail ?? null,
        ipAddress,
      },
    });
  } catch (err) {
    console.error('ActivityLog error:', err);
  }
}
