import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../lib/auth';
import { HttpError, handleError, parseId } from '../lib/http';

const router = Router();
router.use(requireAuth);

// 9. ดึงรายการแจ้งเตือนของผู้ใช้ปัจจุบัน
router.get('/', async (req, res) => {
  try {
    const userId = req.user!.id;
    const [items, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
      prisma.notification.count({ where: { userId, isRead: false } }),
    ]);
    res.json({ items, unreadCount });
  } catch (e) {
    handleError(res, e);
  }
});

router.patch('/:id/read', async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) throw new HttpError(400, 'รหัสแจ้งเตือนไม่ถูกต้อง');
    const result = await prisma.notification.updateMany({
      where: { id, userId: req.user!.id },
      data: { isRead: true },
    });
    if (result.count === 0) throw new HttpError(404, 'ไม่พบการแจ้งเตือนนี้');
    res.json({ ok: true });
  } catch (e) {
    handleError(res, e);
  }
});

router.post('/read-all', async (req, res) => {
  try {
    await prisma.notification.updateMany({
      where: { userId: req.user!.id, isRead: false },
      data: { isRead: true },
    });
    res.json({ ok: true });
  } catch (e) {
    handleError(res, e);
  }
});

export default router;
