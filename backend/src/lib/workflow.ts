import type { Prisma, RepairStatus, UserRole } from '@prisma/client';
import { prisma } from './prisma';

type Tx = Prisma.TransactionClient;

export const STATUS_LABEL: Record<RepairStatus, string> = {
  pending: 'รอตรวจสอบ',
  approved: 'อนุมัติแล้ว',
  rejected: 'ปฏิเสธ',
  assigned: 'มอบหมายช่างแล้ว',
  in_progress: 'กำลังซ่อม',
  completed: 'เสร็จสิ้น',
  cancelled: 'ยกเลิก',
};

// สร้างการแจ้งเตือน
export async function notify(
  tx: Tx,
  userIds: number[],
  data: { requestId?: number; title: string; message: string },
) {
  const unique = [...new Set(userIds)];
  if (!unique.length) return;
  await tx.notification.createMany({
    data: unique.map((userId) => ({ userId, requestId: data.requestId ?? null, title: data.title, message: data.message })),
  });
}

export async function userIdsByRole(tx: Tx, roles: UserRole[]) {
  const users = await tx.user.findMany({ where: { role: { in: roles }, isActive: true }, select: { id: true } });
  return users.map((u) => u.id);
}

// เปลี่ยนสถานะ + บันทึกประวัติ + แจ้งเตือนผู้แจ้ง
export async function changeStatus(
  tx: Tx,
  requestId: number,
  newStatus: RepairStatus,
  changedById: number,
  note?: string | null,
  extraNotifyIds: number[] = [],
) {
  const current = await tx.repairRequest.findUniqueOrThrow({ where: { id: requestId } });
  await tx.repairRequest.update({ where: { id: requestId }, data: { status: newStatus } });
  await tx.repairStatusHistory.create({
    data: { requestId, changedById, oldStatus: current.status, newStatus, note: note ?? null },
  });
  const recipients = [current.requesterId, ...extraNotifyIds].filter((id) => id !== changedById);
  await notify(tx, recipients, {
    requestId,
    title: `คำร้อง #${requestId}: ${STATUS_LABEL[newStatus]}`,
    message: `"${current.title}" เปลี่ยนสถานะเป็น "${STATUS_LABEL[newStatus]}"${note ? ` — ${note}` : ''}`,
  });
  return current;
}

export const runTx = <T>(fn: (tx: Tx) => Promise<T>) => prisma.$transaction(fn);
