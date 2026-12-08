import { Router } from 'express';
import type { Prisma, RepairPriority, RepairStatus } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../lib/auth';
import { handleError, parseId } from '../lib/http';
import { logActivity } from '../lib/activityLog';

const router = Router();
router.use(requireAuth);

const PRIORITIES: RepairPriority[] = ['low', 'medium', 'high', 'urgent'];
const STATUSES: RepairStatus[] = ['pending', 'approved', 'rejected', 'assigned', 'in_progress', 'completed', 'cancelled'];

function buildRequestDateWhere(fromRaw: unknown, toRaw: unknown): Prisma.RepairRequestWhereInput {
  const createdAtFilter: Prisma.DateTimeFilter = {};
  if (typeof fromRaw === 'string' && fromRaw.trim()) {
    const d = new Date(fromRaw.trim());
    if (!Number.isNaN(d.getTime())) createdAtFilter.gte = d;
  }
  if (typeof toRaw === 'string' && toRaw.trim()) {
    const d = new Date(toRaw.trim());
    if (!Number.isNaN(d.getTime())) {
      d.setHours(23, 59, 59, 999);
      createdAtFilter.lte = d;
    }
  }
  return Object.keys(createdAtFilter).length > 0 ? { createdAt: createdAtFilter } : {};
}

// สถิติหน้า Dashboard (กรองตามสิทธิ์ของผู้ใช้)
router.get('/dashboard', async (req, res) => {
  try {
    const u = req.user!;
    const where: Prisma.RepairRequestWhereInput =
      u.role === 'user'
        ? { requesterId: u.id }
        : u.role === 'technician'
          ? { assignments: { some: { technicianId: u.id } } }
          : {};

    const [grouped, recent] = await Promise.all([
      prisma.repairRequest.groupBy({ by: ['status'], where, _count: { _all: true } }),
      prisma.repairRequest.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: 5,
        include: {
          requester: { select: { id: true, fullName: true } },
          equipment: { select: { id: true, code: true, name: true } },
          building: { select: { id: true, buildingName: true, roomNumber: true } },
        },
      }),
    ]);

    const byStatus: Record<string, number> = {};
    let total = 0;
    for (const row of grouped) {
      byStatus[row.status] = row._count._all;
      total += row._count._all;
    }

    res.json({ total, byStatus, recent });
  } catch (e) {
    handleError(res, e);
  }
});

// 10. รายงานและสถิติฉบับเต็ม (Admin & Officer)
router.get('/summary', requireRole('admin', 'officer'), async (req, res) => {
  try {
    const requestWhere = buildRequestDateWhere(req.query.from, req.query.to);

    const [requests, feedbackAgg, workLogAgg, completedLogs, technicians, buildings, categories] = await Promise.all([
      prisma.repairRequest.findMany({
        where: requestWhere,
        select: {
          id: true,
          status: true,
          priority: true,
          createdAt: true,
          buildingId: true,
          equipment: { select: { categoryId: true } },
          assignments: { orderBy: { assignedAt: 'desc' }, take: 1, select: { technicianId: true } },
        },
      }),
      prisma.repairFeedback.aggregate({
        where: { request: requestWhere },
        _avg: { rating: true },
        _count: { _all: true },
      }),
      prisma.repairWorkLog.aggregate({
        where: { request: requestWhere },
        _sum: { partsCost: true },
      }),
      prisma.repairWorkLog.findMany({
        where: {
          request: requestWhere,
          startedAt: { not: null },
          completedAt: { not: null },
        },
        select: { startedAt: true, completedAt: true },
      }),
      prisma.user.findMany({ where: { role: 'technician' }, select: { id: true, fullName: true } }),
      prisma.building.findMany({ select: { id: true, buildingName: true, roomNumber: true } }),
      prisma.equipmentCategory.findMany({ select: { id: true, name: true } }),
    ]);

    const byStatus: Record<string, number> = {};
    const byPriority: Record<string, number> = {};
    const byMonthMap = new Map<string, number>();
    const byBuildingMap = new Map<number, number>();
    const byCategoryMap = new Map<number, number>();
    const techStats = new Map<number, { total: number; completed: number; active: number }>();

    for (const r of requests) {
      byStatus[r.status] = (byStatus[r.status] || 0) + 1;
      byPriority[r.priority] = (byPriority[r.priority] || 0) + 1;

      const ym = r.createdAt.toISOString().slice(0, 7);
      byMonthMap.set(ym, (byMonthMap.get(ym) || 0) + 1);

      if (r.buildingId) byBuildingMap.set(r.buildingId, (byBuildingMap.get(r.buildingId) || 0) + 1);
      if (r.equipment?.categoryId) {
        const cid = r.equipment.categoryId;
        byCategoryMap.set(cid, (byCategoryMap.get(cid) || 0) + 1);
      }

      const techId = r.assignments[0]?.technicianId;
      if (techId) {
        const s = techStats.get(techId) || { total: 0, completed: 0, active: 0 };
        s.total += 1;
        if (r.status === 'completed') s.completed += 1;
        if (r.status === 'assigned' || r.status === 'in_progress') s.active += 1;
        techStats.set(techId, s);
      }
    }

    let totalHours = 0;
    let validDurations = 0;
    for (const log of completedLogs) {
      if (log.startedAt && log.completedAt && log.completedAt >= log.startedAt) {
        totalHours += (log.completedAt.getTime() - log.startedAt.getTime()) / (1000 * 60 * 60);
        validDurations += 1;
      }
    }
    const avgRepairHours = validDurations > 0 ? Number((totalHours / validDurations).toFixed(1)) : null;
    const totalPartsCost = workLogAgg._sum.partsCost ? Number(workLogAgg._sum.partsCost) : 0;

    const buildingMap = new Map(buildings.map((b) => [b.id, b.roomNumber ? `${b.buildingName} (${b.roomNumber})` : b.buildingName]));
    const categoryMap = new Map(categories.map((c) => [c.id, c.name]));

    res.json({
      total: requests.length,
      byStatus,
      byPriority,
      averageRating: feedbackAgg._avg.rating ? Number(feedbackAgg._avg.rating.toFixed(2)) : null,
      feedbackCount: feedbackAgg._count._all,
      totalPartsCost,
      avgRepairHours,
      byMonth: [...byMonthMap.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([month, count]) => ({ month, count })),
      byBuilding: [...byBuildingMap.entries()]
        .map(([id, count]) => ({ id, name: buildingMap.get(id) || `#${id}`, count }))
        .sort((a, b) => b.count - a.count),
      byCategory: [...byCategoryMap.entries()]
        .map(([id, count]) => ({ id, name: categoryMap.get(id) || `#${id}`, count }))
        .sort((a, b) => b.count - a.count),
      technicians: technicians.map((t) => ({
        id: t.id,
        fullName: t.fullName,
        ...(techStats.get(t.id) || { total: 0, completed: 0, active: 0 }),
      })),
    });
  } catch (e) {
    handleError(res, e);
  }
});

// ดึงรายการคำร้องของแต่ละหมวดสถิติ (Drill-down สำหรับ Admin & Officer)
router.get('/requests', requireRole('admin', 'officer'), async (req, res) => {
  try {
    const where: Prisma.RepairRequestWhereInput = buildRequestDateWhere(req.query.from, req.query.to);

    if (typeof req.query.status === 'string' && STATUSES.includes(req.query.status as RepairStatus)) {
      where.status = req.query.status as RepairStatus;
    }
    if (typeof req.query.priority === 'string' && PRIORITIES.includes(req.query.priority as RepairPriority)) {
      where.priority = req.query.priority as RepairPriority;
    }

    const buildingId = parseId(req.query.buildingId);
    if (buildingId !== null) where.buildingId = buildingId;

    const categoryId = parseId(req.query.categoryId);
    if (categoryId !== null) where.equipment = { categoryId };

    const technicianId = parseId(req.query.technicianId);
    const month = typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month.trim())
      ? req.query.month.trim()
      : null;

    const rows = await prisma.repairRequest.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        requester: { select: { id: true, fullName: true } },
        equipment: { select: { id: true, code: true, name: true } },
        building: true,
        assignments: {
          orderBy: { assignedAt: 'desc' },
          take: 1,
          include: { technician: { select: { id: true, fullName: true } } },
        },
      },
    });

    const filtered = rows.filter((r) => {
      if (month && r.createdAt.toISOString().slice(0, 7) !== month) return false;
      if (technicianId !== null && r.assignments[0]?.technicianId !== technicianId) return false;
      return true;
    });

    res.json(filtered);
  } catch (e) {
    handleError(res, e);
  }
});

const PAGE_LABELS: Record<string, string> = {
  '/': 'หน้าหลัก (Dashboard)',
  '/repairs/new': 'แจ้งซ่อม',
  '/repairs': 'รายการแจ้งซ่อม',
  '/review': 'ตรวจสอบ & มอบหมายงาน',
  '/scan': 'สแกน QR / Barcode',
  '/equipment': 'ทะเบียนอุปกรณ์',
  '/locations': 'อาคาร / สถานที่',
  '/users': 'ผู้ใช้ & หน่วยงาน',
  '/reports': 'รายงานและสถิติ',
  '/activity-logs': 'ประวัติการใช้งานระบบ (Log)',
};

// บันทึกการเข้าใช้งานเว็บไซต์ / ออกจากระบบ / ส่งออกรายงาน (สำหรับผู้ใช้ที่ล็อกอินอยู่)
router.post('/visit', async (req, res) => {
  try {
    const allowedActions = ['site_visit', 'logout', 'export'] as const;
    const rawAction = req.body?.action;
    const action = allowedActions.includes(rawAction) ? rawAction : 'site_visit';
    const path = typeof req.body?.path === 'string' && req.body.path.trim() ? req.body.path.trim() : '/';
    const pageName = PAGE_LABELS[path] ?? path;
    const defaultDetail =
      action === 'logout'
        ? `${req.user?.fullName ?? 'ผู้ใช้งาน'} ออกจากระบบ`
        : `${req.user?.fullName ?? 'ผู้ใช้งาน'} เปิดหน้า ${pageName}`;
    const detail =
      typeof req.body?.detail === 'string' && req.body.detail.trim()
        ? req.body.detail.trim()
        : defaultDetail;

    await logActivity({
      userId: req.user?.id ?? null,
      action,
      entityType: action === 'logout' ? 'user' : 'page',
      detail,
      req,
    });
    res.json({ ok: true });
  } catch (e) {
    handleError(res, e);
  }
});

// ประวัติการใช้งานระบบ (Log) — เฉพาะ admin
router.get('/activity-logs', requireRole('admin'), async (req, res) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 100, 500);
    const logs = await prisma.activityLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: {
        user: { select: { id: true, fullName: true, email: true, role: true } },
      },
    });
    res.json(logs);
  } catch (e) {
    handleError(res, e);
  }
});

export default router;
