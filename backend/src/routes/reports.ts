import { Router } from 'express';
import type { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../lib/auth';
import { handleError } from '../lib/http';

const router = Router();
router.use(requireAuth);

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
router.get('/summary', requireRole('admin', 'officer'), async (_req, res) => {
  try {
    const [requests, feedbackAgg, technicians, buildings, categories] = await Promise.all([
      prisma.repairRequest.findMany({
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
      prisma.repairFeedback.aggregate({ _avg: { rating: true }, _count: { _all: true } }),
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

    const buildingMap = new Map(buildings.map((b) => [b.id, b.roomNumber ? `${b.buildingName} (${b.roomNumber})` : b.buildingName]));
    const categoryMap = new Map(categories.map((c) => [c.id, c.name]));

    res.json({
      total: requests.length,
      byStatus,
      byPriority,
      averageRating: feedbackAgg._avg.rating ? Number(feedbackAgg._avg.rating.toFixed(2)) : null,
      feedbackCount: feedbackAgg._count._all,
      byMonth: [...byMonthMap.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([month, count]) => ({ month, count })),
      byBuilding: [...byBuildingMap.entries()]
        .map(([id, count]) => ({ name: buildingMap.get(id) || `#${id}`, count }))
        .sort((a, b) => b.count - a.count),
      byCategory: [...byCategoryMap.entries()]
        .map(([id, count]) => ({ name: categoryMap.get(id) || `#${id}`, count }))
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

export default router;
