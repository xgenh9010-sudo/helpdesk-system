import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../lib/prisma';
import { requireAuth, signToken } from '../lib/auth';
import { handleError, isNonEmptyString, isValidEmail } from '../lib/http';
import { createRateLimiter } from '../lib/rateLimit';
import { logActivity } from '../lib/activityLog';

const router = Router();

const loginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'เข้าสู่ระบบผิดพลาดหลายครั้ง กรุณารอสักครู่แล้วลองใหม่',
  skipSuccessfulRequests: true,
  enabled: process.env.NODE_ENV === 'production',
});

const publicUser = {
  id: true, fullName: true, email: true, phone: true, role: true, isActive: true,
  departmentId: true, department: { select: { id: true, name: true } }, createdAt: true,
} as const;

// 1. เข้าสู่ระบบ
router.post('/login', loginLimiter, async (req, res) => {
  const { email, password } = req.body ?? {};
  if (!isValidEmail(email) || !isNonEmptyString(password)) {
    return res.status(400).json({ error: 'กรุณากรอกอีเมลและรหัสผ่าน' });
  }
  try {
    const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ error: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง' });
    }
    if (!user.isActive) return res.status(403).json({ error: 'บัญชีนี้ถูกระงับการใช้งาน' });
    const token = signToken({ id: user.id, role: user.role, fullName: user.fullName, email: user.email });
    const profile = await prisma.user.findUnique({ where: { id: user.id }, select: publicUser });
    void logActivity({
      userId: user.id,
      action: 'login',
      entityType: 'user',
      entityId: user.id,
      detail: `${user.fullName} (${user.role}) เข้าสู่ระบบ`,
      req,
    });
    res.json({ token, user: profile });
  } catch (e) {
    handleError(res, e);
  }
});

// ข้อมูลผู้ใช้ปัจจุบัน
router.get('/me', requireAuth, async (req, res) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user!.id }, select: publicUser });
    res.json(user);
  } catch (e) {
    handleError(res, e);
  }
});

// เปลี่ยนรหัสผ่านตัวเอง
router.post('/change-password', requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = req.body ?? {};
  if (!isNonEmptyString(currentPassword) || typeof newPassword !== 'string' || newPassword.length < 8) {
    return res.status(400).json({ error: 'รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร' });
  }
  try {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
    if (!(await bcrypt.compare(currentPassword, user.password))) {
      return res.status(400).json({ error: 'รหัสผ่านปัจจุบันไม่ถูกต้อง' });
    }
    await prisma.user.update({ where: { id: user.id }, data: { password: await bcrypt.hash(newPassword, 10) } });
    res.json({ message: 'เปลี่ยนรหัสผ่านสำเร็จ' });
  } catch (e) {
    handleError(res, e);
  }
});

export { publicUser };
export default router;
