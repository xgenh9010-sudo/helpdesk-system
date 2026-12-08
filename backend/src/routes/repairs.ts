import { Router } from 'express';
import { logActivity } from '../lib/activityLog';
import type { Request } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import { Prisma } from '@prisma/client';
import type { RepairPriority, RepairStatus } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../lib/auth';
import { HttpError, handleError, isNonEmptyString, optId, optStr, parseId } from '../lib/http';
import { changeStatus, notify, runTx, userIdsByRole } from '../lib/workflow';
import { sendRepairAssignedEmail, sendRepairCompletedEmail } from '../lib/mailer';

const router = Router();
router.use(requireAuth);

// ---------- อัปโหลดรูปภาพ (ข้อ 3) ----------
export const UPLOAD_DIR = path.resolve(__dirname, '../../uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase().replace(/[^.a-z0-9]/g, '');
      cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 5 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_TYPES.includes(file.mimetype)) cb(null, true);
    else cb(new HttpError(400, 'อนุญาตเฉพาะไฟล์รูปภาพ (JPG, PNG, WEBP, GIF)'));
  },
});

const PRIORITIES: RepairPriority[] = ['low', 'medium', 'high', 'urgent'];
const STATUSES: RepairStatus[] = ['pending', 'approved', 'rejected', 'assigned', 'in_progress', 'completed', 'cancelled'];

const userBrief = { select: { id: true, fullName: true, email: true, phone: true, role: true } } as const;

const listInclude = {
  requester: userBrief,
  equipment: { select: { id: true, code: true, name: true } },
  building: true,
  assignments: { orderBy: { assignedAt: 'desc' }, take: 1, include: { technician: userBrief } },
  feedback: true,
  _count: { select: { attachments: true } },
} satisfies Prisma.RepairRequestInclude;

const detailInclude = {
  requester: { select: { ...userBrief.select, department: { select: { name: true } } } },
  equipment: { include: { category: true } },
  building: true,
  attachments: { orderBy: { uploadedAt: 'asc' } },
  assignments: { orderBy: { assignedAt: 'desc' }, include: { technician: userBrief, assignedBy: userBrief } },
  statusHistory: { orderBy: { changedAt: 'asc' }, include: { changedBy: userBrief } },
  workLogs: { orderBy: { createdAt: 'asc' }, include: { technician: userBrief } },
  feedback: { include: { user: userBrief } },
} satisfies Prisma.RepairRequestInclude;

// เงื่อนไขการมองเห็นตามบทบาท
function visibilityWhere(req: Request): Prisma.RepairRequestWhereInput {
  const u = req.user!;
  if (u.role === 'user') return { requesterId: u.id };
  if (u.role === 'technician') return { assignments: { some: { technicianId: u.id } } };
  return {};
}

async function loadVisible(req: Request, id: number) {
  const request = await prisma.repairRequest.findFirst({ where: { id, ...visibilityWhere(req) } });
  if (!request) throw new HttpError(404, 'ไม่พบคำร้องนี้');
  return request;
}

async function currentTechnicianId(requestId: number) {
  const a = await prisma.repairAssignment.findFirst({ where: { requestId }, orderBy: { assignedAt: 'desc' } });
  return a?.technicianId ?? null;
}

const requireId = (raw: unknown) => {
  const id = parseId(raw);
  if (id === null) throw new HttpError(400, 'รหัสคำร้องไม่ถูกต้อง');
  return id;
};

const ensureStatus = (current: RepairStatus, allowed: RepairStatus[], action: string) => {
  if (!allowed.includes(current)) throw new HttpError(409, `ไม่สามารถ${action}ได้ในสถานะปัจจุบัน`);
};

async function deleteAttachmentFiles(filePaths: string[]) {
  const uploadRoot = UPLOAD_DIR + path.sep;
  await Promise.all(
    filePaths.map((fp) => {
      const fileName = path.basename(fp);
      const fullPath = path.resolve(UPLOAD_DIR, fileName);
      if (!fullPath.startsWith(uploadRoot)) return Promise.resolve();
      return fs.promises.unlink(fullPath).catch(() => {});
    }),
  );
}

// ---------- ล้างข้อมูลการซ่อม (Admin เท่านั้น) ----------
router.post('/clear', requireRole('admin'), async (req, res) => {
  try {
    const scope = req.body?.scope;
    if (scope !== 'all' && scope !== 'closed') {
      throw new HttpError(400, 'กรุณาระบุรูปแบบการล้างข้อมูลที่ถูกต้อง (all หรือ closed)');
    }

    const where: Prisma.RepairRequestWhereInput =
      scope === 'closed' ? { status: { in: ['completed', 'rejected', 'cancelled'] } } : {};

    const result = await runTx(async (tx) => {
      const attachments = await tx.repairAttachment.findMany({
        where: { request: where },
        select: { filePath: true },
      });
      const deleted = await tx.repairRequest.deleteMany({ where });
      const resetEquipment =
        scope === 'all'
          ? await tx.equipment.updateMany({ where: { status: 'in_repair' }, data: { status: 'available' } })
          : { count: 0 };

      return {
        deletedCount: deleted.count,
        resetEquipmentCount: resetEquipment.count,
        filePaths: attachments.map((a) => a.filePath),
      };
    });

    await deleteAttachmentFiles(result.filePaths);

    res.json({
      message:
        result.deletedCount > 0
          ? `ล้างข้อมูลการซ่อมเรียบร้อยแล้ว (${result.deletedCount} รายการ)`
          : 'ไม่มีข้อมูลการซ่อมที่ตรงตามเงื่อนไข',
      deletedCount: result.deletedCount,
      resetEquipmentCount: result.resetEquipmentCount,
    });
  } catch (e) {
    handleError(res, e);
  }
});

// ---------- ลบคำร้องแจ้งซ่อมรายรายการ (Admin เท่านั้น) ----------
router.delete('/:id', requireRole('admin'), async (req, res) => {
  try {
    const id = requireId(req.params.id);
    const existing = await prisma.repairRequest.findUnique({
      where: { id },
      include: { attachments: { select: { filePath: true } } },
    });
    if (!existing) throw new HttpError(404, 'ไม่พบคำร้องนี้');

    await runTx(async (tx) => {
      await tx.repairRequest.delete({ where: { id } });

      if (existing.equipmentId && existing.status === 'in_progress') {
        const otherInProgress = await tx.repairRequest.count({
          where: { equipmentId: existing.equipmentId, status: 'in_progress' },
        });
        if (otherInProgress === 0) {
          await tx.equipment.updateMany({
            where: { id: existing.equipmentId, status: 'in_repair' },
            data: { status: 'available' },
          });
        }
      }
    });

    await deleteAttachmentFiles(existing.attachments.map((a) => a.filePath));
    res.json({ message: `ลบคำร้อง #${id} เรียบร้อยแล้ว` });
  } catch (e) {
    handleError(res, e);
  }
});

// ---------- 6. ติดตามสถานะ: รายการ ----------
router.get('/', async (req, res) => {
  try {
    const { status, priority, q } = req.query;
    const where: Prisma.RepairRequestWhereInput = { ...visibilityWhere(req) };
    if (typeof status === 'string' && STATUSES.includes(status as RepairStatus)) where.status = status as RepairStatus;
    if (typeof priority === 'string' && PRIORITIES.includes(priority as RepairPriority)) where.priority = priority as RepairPriority;
    if (typeof q === 'string' && q.trim()) {
      const term = q.trim().replace(/^#/, '');
      const or: Prisma.RepairRequestWhereInput[] = [
        { title: { contains: term, mode: 'insensitive' } },
        { description: { contains: term, mode: 'insensitive' } },
        { requester: { fullName: { contains: term, mode: 'insensitive' } } },
        { equipment: { name: { contains: term, mode: 'insensitive' } } },
        { equipment: { code: { contains: term, mode: 'insensitive' } } },
      ];
      if (/^\d+$/.test(term)) or.push({ id: Number(term) });
      where.AND = [{ OR: or }];
    }
    const requests = await prisma.repairRequest.findMany({ where, include: listInclude, orderBy: { createdAt: 'desc' } });
    res.json(requests);
  } catch (e) {
    handleError(res, e);
  }
});

// ---------- รายละเอียดคำร้อง ----------
router.get('/:id', async (req, res) => {
  try {
    const id = requireId(req.params.id);
    await loadVisible(req, id);
    const request = await prisma.repairRequest.findUnique({ where: { id }, include: detailInclude });
    res.json(request);
  } catch (e) {
    handleError(res, e);
  }
});

// ---------- 2 + 3. แจ้งซ่อม (พร้อมแนบรูป) ----------
router.post('/', requireRole('user', 'officer', 'admin'), upload.array('images', 5), async (req, res) => {
  const files = (req.files as Express.Multer.File[] | undefined) ?? [];
  try {
    const { title, description, priority } = req.body ?? {};
    const equipmentId = optId(req.body?.equipmentId);
    let buildingId = optId(req.body?.buildingId);
    if (!isNonEmptyString(title) || !isNonEmptyString(description)) {
      throw new HttpError(400, 'กรุณาระบุหัวข้อและอาการเสีย');
    }
    if (priority !== undefined && priority !== '' && !PRIORITIES.includes(priority)) {
      throw new HttpError(400, 'ระดับความเร่งด่วนไม่ถูกต้อง');
    }
    if (equipmentId) {
      const eq = await prisma.equipment.findUnique({ where: { id: equipmentId } });
      if (!eq) throw new HttpError(400, 'ไม่พบอุปกรณ์ที่เลือก');
      buildingId = buildingId ?? eq.buildingId;
    }
    if (!equipmentId && !buildingId) throw new HttpError(400, 'กรุณาเลือกอุปกรณ์หรือสถานที่');

    const created = await runTx(async (tx) => {
      const r = await tx.repairRequest.create({
        data: {
          requesterId: req.user!.id,
          equipmentId,
          buildingId,
          title: title.trim(),
          description: description.trim(),
          priority: (priority || 'medium') as RepairPriority,
          attachments: {
            create: files.map((f) => ({
              fileName: Buffer.from(f.originalname, 'latin1').toString('utf8'),
              filePath: `/uploads/${f.filename}`,
              fileType: f.mimetype,
            })),
          },
        },
      });
      await tx.repairStatusHistory.create({
        data: { requestId: r.id, changedById: req.user!.id, oldStatus: null, newStatus: 'pending', note: 'ส่งคำร้องแจ้งซ่อม' },
      });
      const staff = (await userIdsByRole(tx, ['officer', 'admin'])).filter((id) => id !== req.user!.id);
      await notify(tx, staff, {
        requestId: r.id,
        title: `คำร้องใหม่ #${r.id}`,
        message: `${req.user!.fullName} แจ้งซ่อม "${r.title}"`,
      });
      return r;
    });
    const full = await prisma.repairRequest.findUnique({ where: { id: created.id }, include: detailInclude });
    res.status(201).json(full);
  } catch (e) {
    for (const f of files) fs.promises.unlink(f.path).catch(() => {});
    handleError(res, e);
  }
});

// ---------- 4. ตรวจสอบและอนุมัติคำร้อง ----------
router.post('/:id/approve', requireRole('officer', 'admin'), async (req, res) => {
  try {
    const id = requireId(req.params.id);
    const r = await loadVisible(req, id);
    ensureStatus(r.status, ['pending'], 'อนุมัติ');
    await runTx((tx) => changeStatus(tx, id, 'approved', req.user!.id, optStr(req.body?.note) ?? 'อนุมัติคำร้อง'));
    res.json(await prisma.repairRequest.findUnique({ where: { id }, include: detailInclude }));
  } catch (e) {
    handleError(res, e);
  }
});

router.post('/:id/reject', requireRole('officer', 'admin'), async (req, res) => {
  try {
    const id = requireId(req.params.id);
    const note = optStr(req.body?.note);
    if (!note) throw new HttpError(400, 'กรุณาระบุเหตุผลที่ปฏิเสธ');
    const r = await loadVisible(req, id);
    ensureStatus(r.status, ['pending', 'approved'], 'ปฏิเสธ');
    await runTx((tx) => changeStatus(tx, id, 'rejected', req.user!.id, note));
    res.json(await prisma.repairRequest.findUnique({ where: { id }, include: detailInclude }));
  } catch (e) {
    handleError(res, e);
  }
});

router.post('/:id/cancel', async (req, res) => {
  try {
    const id = requireId(req.params.id);
    const r = await loadVisible(req, id);
    const isStaff = req.user!.role === 'officer' || req.user!.role === 'admin';
    const isRequester = r.requesterId === req.user!.id;

    if (!isStaff && !isRequester) {
      throw new HttpError(403, 'คุณไม่มีสิทธิ์ยกเลิกคำร้องนี้');
    }
    if (!isStaff && r.status !== 'pending') {
      throw new HttpError(409, 'ผู้แจ้งสามารถยกเลิกได้เฉพาะคำร้องที่ยังรอตรวจสอบเท่านั้น');
    }
    ensureStatus(r.status, ['pending', 'approved', 'assigned', 'in_progress'], 'ยกเลิก');

    const techId = await currentTechnicianId(id);
    const note = optStr(req.body?.note) ?? (isStaff ? 'ยกเลิกคำร้อง' : 'ผู้แจ้งขอยกเลิกคำร้อง');

    await runTx(async (tx) => {
      const extraNotify = [
        ...(techId ? [techId] : []),
        ...(!isStaff ? await userIdsByRole(tx, ['officer', 'admin']) : []),
      ];
      await changeStatus(tx, id, 'cancelled', req.user!.id, note, extraNotify);

      // คืนสถานะอุปกรณ์เป็นพร้อมใช้งาน หากคำร้องถูกยกเลิกระหว่างกำลังซ่อม
      if (r.equipmentId && r.status === 'in_progress') {
        const otherInProgress = await tx.repairRequest.count({
          where: { equipmentId: r.equipmentId, id: { not: id }, status: 'in_progress' },
        });
        if (otherInProgress === 0) {
          await tx.equipment.updateMany({
            where: { id: r.equipmentId, status: 'in_repair' },
            data: { status: 'available' },
          });
        }
      }
    });
    res.json(await prisma.repairRequest.findUnique({ where: { id }, include: detailInclude }));
  } catch (e) {
    handleError(res, e);
  }
});

const PRIORITY_LABELS: Record<RepairPriority, string> = {
  low: 'ต่ำ',
  medium: 'ปานกลาง',
  high: 'สูง',
  urgent: 'เร่งด่วน',
};

function formatRepairLabels(item: {
  equipment?: { code: string; name: string } | null;
  building?: { buildingName: string; floorNumber?: string | null; roomNumber?: string | null; roomName?: string | null } | null;
}) {
  const equipmentLabel = item.equipment ? `${item.equipment.code} - ${item.equipment.name}` : null;
  const locationLabel = item.building
    ? [
        item.building.buildingName,
        item.building.floorNumber ? `ชั้น ${item.building.floorNumber}` : null,
        item.building.roomNumber ? `ห้อง ${item.building.roomNumber}` : item.building.roomName,
      ]
        .filter(Boolean)
        .join(' ')
    : null;
  return { equipmentLabel, locationLabel };
}

// ---------- 5. มอบหมายงานให้ช่าง ----------
router.post('/:id/assign', requireRole('officer', 'admin'), async (req, res) => {
  try {
    const id = requireId(req.params.id);
    const technicianId = parseId(req.body?.technicianId);
    if (!technicianId) throw new HttpError(400, 'กรุณาเลือกช่างผู้รับผิดชอบ');
    const tech = await prisma.user.findUnique({ where: { id: technicianId } });
    if (!tech || tech.role !== 'technician' || !tech.isActive) throw new HttpError(400, 'ผู้ใช้ที่เลือกไม่ใช่ช่างซ่อม');
    const r = await loadVisible(req, id);
    ensureStatus(r.status, ['pending', 'approved', 'assigned', 'in_progress'], 'มอบหมายงาน');
    const note = optStr(req.body?.note);

    await runTx(async (tx) => {
      // อนุมัติอัตโนมัติถ้ายังรอตรวจสอบ
      if (r.status === 'pending') await changeStatus(tx, id, 'approved', req.user!.id, 'อนุมัติคำร้อง');
      await tx.repairAssignment.create({
        data: { requestId: id, technicianId, assignedById: req.user!.id, note },
      });
      if (r.status !== 'in_progress') {
        await changeStatus(tx, id, 'assigned', req.user!.id, `มอบหมายให้ ${tech.fullName}${note ? ` — ${note}` : ''}`);
      }
      await notify(tx, [technicianId], {
        requestId: id,
        title: `งานซ่อมใหม่ #${id}`,
        message: `คุณได้รับมอบหมายงาน "${r.title}"${note ? ` — ${note}` : ''}`,
      });
    });

    const updated = await prisma.repairRequest.findUnique({ where: { id }, include: detailInclude });
    void logActivity({
      action: 'repair_complete',
      entityType: 'repair_request',
      entityId: id,
      detail: `ปิดงานซ่อมใบแจ้งซ่อม #${id}`,
      req,
    });
    if (updated && tech.email) {
      const { equipmentLabel, locationLabel } = formatRepairLabels(updated);
      void sendRepairAssignedEmail({
        to: tech.email,
        technicianName: tech.fullName,
        assignedByName: req.user!.fullName,
        requestId: updated.id,
        title: updated.title,
        description: updated.description,
        priorityLabel: PRIORITY_LABELS[updated.priority] || updated.priority,
        requesterName: updated.requester.fullName,
        equipmentLabel,
        locationLabel,
        note,
      });
    }
    res.json(updated);
  } catch (e) {
    handleError(res, e);
  }
});

// ---------- 7. ช่าง: รับงาน / บันทึกการซ่อม / ปิดงาน ----------
async function ensureAssignedTech(req: Request, id: number) {
  const r = await loadVisible(req, id);
  if (req.user!.role === 'technician' && (await currentTechnicianId(id)) !== req.user!.id) {
    throw new HttpError(403, 'งานนี้ไม่ได้มอบหมายให้คุณ');
  }
  return r;
}

router.post('/:id/start', requireRole('technician'), async (req, res) => {
  try {
    const id = requireId(req.params.id);
    const r = await ensureAssignedTech(req, id);
    ensureStatus(r.status, ['assigned'], 'เริ่มซ่อม');
    await runTx(async (tx) => {
      await changeStatus(tx, id, 'in_progress', req.user!.id, optStr(req.body?.note) ?? 'ช่างรับงานและเริ่มดำเนินการซ่อม');
      // อุปกรณ์ที่กำลังซ่อม
      if (r.equipmentId) await tx.equipment.update({ where: { id: r.equipmentId }, data: { status: 'in_repair' } });
    });
    res.json(await prisma.repairRequest.findUnique({ where: { id }, include: detailInclude }));
  } catch (e) {
    handleError(res, e);
  }
});

const parseDate = (v: unknown) => {
  if (v === undefined || v === null || v === '') return null;
  const d = new Date(String(v));
  if (Number.isNaN(d.getTime())) throw new HttpError(400, 'รูปแบบวันเวลาไม่ถูกต้อง');
  return d;
};

const parseCost = (v: unknown) => {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) throw new HttpError(400, 'ราคาวัสดุ/อะไหล่ไม่ถูกต้อง');
  return new Prisma.Decimal(n.toFixed(2));
};

const optionalText = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);

router.post('/:id/work-logs', requireRole('technician'), async (req, res) => {
  try {
    const id = requireId(req.params.id);
    const r = await ensureAssignedTech(req, id);
    ensureStatus(r.status, ['in_progress'], 'บันทึกการซ่อม');
    const { workDescription, partsUsed, partsCost, specUpgradeNote } = req.body ?? {};
    if (!isNonEmptyString(workDescription)) throw new HttpError(400, 'กรุณาระบุรายละเอียดการซ่อม');
    await prisma.repairWorkLog.create({
      data: {
        requestId: id,
        technicianId: req.user!.id,
        workDescription: workDescription.trim(),
        partsUsed: optionalText(partsUsed),
        partsCost: parseCost(partsCost),
        specUpgradeNote: optionalText(specUpgradeNote),
        startedAt: parseDate(req.body?.startedAt),
        completedAt: parseDate(req.body?.completedAt),
      },
    });
    void logActivity({
      action: 'repair_work_log',
      entityType: 'repair_request',
      entityId: id,
      detail: `บันทึกการซ่อมใบแจ้งซ่อม #${id}`,
      req,
    });
    res.status(201).json(await prisma.repairRequest.findUnique({ where: { id }, include: detailInclude }));
  } catch (e) {
    handleError(res, e);
  }
});

router.post('/:id/complete', requireRole('technician'), async (req, res) => {
  try {
    const id = requireId(req.params.id);
    const r = await ensureAssignedTech(req, id);
    ensureStatus(r.status, ['in_progress'], 'ปิดงาน');
    const { workDescription, partsUsed, partsCost, specUpgradeNote } = req.body ?? {};
    if (!isNonEmptyString(workDescription)) throw new HttpError(400, 'กรุณาสรุปผลการซ่อม');
    await runTx(async (tx) => {
      const started = await tx.repairStatusHistory.findFirst({
        where: { requestId: id, newStatus: 'in_progress' },
        orderBy: { changedAt: 'desc' },
      });
      await tx.repairWorkLog.create({
        data: {
          requestId: id,
          technicianId: req.user!.id,
          workDescription: workDescription.trim(),
          partsUsed: optionalText(partsUsed),
          partsCost: parseCost(partsCost),
          specUpgradeNote: optionalText(specUpgradeNote),
          startedAt: parseDate(req.body?.startedAt) ?? started?.changedAt ?? null,
          completedAt: new Date(),
        },
      });
      const staff = await userIdsByRole(tx, ['officer']);
      await changeStatus(tx, id, 'completed', req.user!.id, 'ซ่อมเสร็จสิ้น กรุณาประเมินความพึงพอใจ', staff);
      if (r.equipmentId) {
        await tx.equipment.update({ where: { id: r.equipmentId }, data: { status: 'available' } });
      }
    });
    const updated = await prisma.repairRequest.findUnique({ where: { id }, include: detailInclude });
    void logActivity({
      action: 'repair_complete',
      entityType: 'repair_request',
      entityId: id,
      detail: `ปิดงานซ่อมใบแจ้งซ่อม #${id}`,
      req,
    });
    if (updated?.requester?.email) {
      const { equipmentLabel, locationLabel } = formatRepairLabels(updated);
      void sendRepairCompletedEmail({
        to: updated.requester.email,
        requesterName: updated.requester.fullName,
        requestId: updated.id,
        title: updated.title,
        equipmentLabel,
        locationLabel,
        workDescription: workDescription.trim(),
        technicianName: req.user!.fullName,
      });
    }
    res.json(updated);
  } catch (e) {
    handleError(res, e);
  }
});

// ---------- 8. ประเมินความพึงพอใจ ----------
router.post('/:id/feedback', async (req, res) => {
  try {
    const id = requireId(req.params.id);
    const r = await loadVisible(req, id);
    if (r.requesterId !== req.user!.id) throw new HttpError(403, 'เฉพาะผู้แจ้งซ่อมเท่านั้นที่ประเมินได้');
    ensureStatus(r.status, ['completed'], 'ประเมิน');
    const rating = Number(req.body?.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new HttpError(400, 'คะแนนต้องอยู่ระหว่าง 1–5');
    await runTx(async (tx) => {
      await tx.repairFeedback.create({
        data: { requestId: id, userId: req.user!.id, rating, comment: optStr(req.body?.comment) },
      });
      const techId = await currentTechnicianId(id);
      await notify(tx, [...(techId ? [techId] : []), ...(await userIdsByRole(tx, ['officer']))], {
        requestId: id,
        title: `ผลประเมินคำร้อง #${id}`,
        message: `ได้รับคะแนน ${rating}/5 ดาว`,
      });
    });
    res.status(201).json(await prisma.repairRequest.findUnique({ where: { id }, include: detailInclude }));
  } catch (e) {
    handleError(res, e);
  }
});

export default router;
