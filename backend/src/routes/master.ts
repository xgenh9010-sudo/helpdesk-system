import { Router } from 'express';
import bcrypt from 'bcryptjs';
import type { UserRole } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole } from '../lib/auth';
import { HttpError, handleError, isNonEmptyString, isValidEmail, isValidPhone, optId, optStr, parseId } from '../lib/http';
import { publicUser } from './auth';

const router = Router();
router.use(requireAuth);

const ROLES: UserRole[] = ['admin', 'officer', 'technician', 'user'];
const EQUIP_STATUSES = ['available', 'in_repair', 'retired'];

const requireId = (raw: unknown, label = 'ข้อมูล') => {
  const id = parseId(raw);
  if (id === null) throw new HttpError(400, `รหัส${label}ไม่ถูกต้อง`);
  return id;
};

// ================= 1. หน่วยงาน (departments) =================
router.get('/departments', async (_req, res) => {
  try {
    res.json(await prisma.department.findMany({ orderBy: { id: 'asc' } }));
  } catch (e) { handleError(res, e); }
});

router.post('/departments', requireRole('admin'), async (req, res) => {
  try {
    const { name, description } = req.body ?? {};
    if (!isNonEmptyString(name)) throw new HttpError(400, 'กรุณาระบุชื่อหน่วยงาน');
    res.status(201).json(await prisma.department.create({ data: { name: name.trim(), description: optStr(description) } }));
  } catch (e) { handleError(res, e); }
});

router.patch('/departments/:id', requireRole('admin'), async (req, res) => {
  try {
    const id = requireId(req.params.id, 'หน่วยงาน');
    const { name, description } = req.body ?? {};
    if (name !== undefined && !isNonEmptyString(name)) throw new HttpError(400, 'ชื่อหน่วยงานห้ามว่าง');
    res.json(await prisma.department.update({
      where: { id },
      data: {
        ...(name !== undefined ? { name: name.trim() } : {}),
        ...(description !== undefined ? { description: optStr(description) } : {}),
      },
    }));
  } catch (e) { handleError(res, e); }
});

router.delete('/departments/:id', requireRole('admin'), async (req, res) => {
  try {
    await prisma.department.delete({ where: { id: requireId(req.params.id, 'หน่วยงาน') } });
    res.json({ message: 'ลบหน่วยงานสำเร็จ' });
  } catch (e) { handleError(res, e); }
});

// ================= 2. ผู้ใช้งาน (users) =================
router.get('/users', requireRole('admin', 'officer'), async (req, res) => {
  try {
    const role = typeof req.query.role === 'string' && ROLES.includes(req.query.role as UserRole)
      ? (req.query.role as UserRole)
      : undefined;
    // officer ดึงได้เฉพาะรายชื่อช่างเพื่อใช้มอบหมายงาน
    if (req.user!.role === 'officer' && role !== 'technician') {
      throw new HttpError(403, 'คุณไม่มีสิทธิ์ดูรายชื่อผู้ใช้ทั้งหมด');
    }
    res.json(await prisma.user.findMany({
      where: role ? { role, ...(req.user!.role === 'officer' ? { isActive: true } : {}) } : undefined,
      select: publicUser,
      orderBy: { id: 'asc' },
    }));
  } catch (e) { handleError(res, e); }
});

router.post('/users', requireRole('admin'), async (req, res) => {
  try {
    const { fullName, email, password, phone, role, departmentId, isActive } = req.body ?? {};
    if (!isNonEmptyString(fullName) || !isValidEmail(email)) throw new HttpError(400, 'กรุณาระบุชื่อ-นามสกุลและอีเมลให้ถูกต้อง');
    if (typeof password !== 'string' || password.length < 6) throw new HttpError(400, 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร');
    if (role !== undefined && !ROLES.includes(role)) throw new HttpError(400, 'บทบาทผู้ใช้ไม่ถูกต้อง');
    const cleanPhone = optStr(phone);
    if (cleanPhone !== null && !isValidPhone(cleanPhone)) {
      throw new HttpError(400, 'เบอร์โทรศัพท์ต้องเป็นตัวเลข 10 หลักเท่านั้น');
    }
    const created = await prisma.user.create({
      data: {
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        password: await bcrypt.hash(password, 10),
        phone: cleanPhone,
        role: (role || 'user') as UserRole,
        departmentId: optId(departmentId),
        isActive: typeof isActive === 'boolean' ? isActive : true,
      },
      select: publicUser,
    });
    res.status(201).json(created);
  } catch (e) { handleError(res, e); }
});

router.patch('/users/:id', requireRole('admin'), async (req, res) => {
  try {
    const id = requireId(req.params.id, 'ผู้ใช้');
    const { fullName, email, password, phone, role, departmentId, isActive } = req.body ?? {};
    if (fullName !== undefined && !isNonEmptyString(fullName)) throw new HttpError(400, 'ชื่อ-นามสกุลห้ามว่าง');
    if (email !== undefined && !isValidEmail(email)) throw new HttpError(400, 'อีเมลไม่ถูกต้อง');
    if (role !== undefined && !ROLES.includes(role)) throw new HttpError(400, 'บทบาทผู้ใช้ไม่ถูกต้อง');
    if (password !== undefined && password !== '' && (typeof password !== 'string' || password.length < 6)) {
      throw new HttpError(400, 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร');
    }
    const cleanPhone = phone !== undefined ? optStr(phone) : undefined;
    if (cleanPhone !== undefined && cleanPhone !== null && !isValidPhone(cleanPhone)) {
      throw new HttpError(400, 'เบอร์โทรศัพท์ต้องเป็นตัวเลข 10 หลักเท่านั้น');
    }
    const updated = await prisma.user.update({
      where: { id },
      data: {
        ...(fullName !== undefined ? { fullName: fullName.trim() } : {}),
        ...(email !== undefined ? { email: email.trim().toLowerCase() } : {}),
        ...(password ? { password: await bcrypt.hash(password, 10) } : {}),
        ...(cleanPhone !== undefined ? { phone: cleanPhone } : {}),
        ...(role !== undefined ? { role: role as UserRole } : {}),
        ...(departmentId !== undefined ? { departmentId: optId(departmentId) } : {}),
        ...(typeof isActive === 'boolean' ? { isActive } : {}),
      },
      select: publicUser,
    });
    res.json(updated);
  } catch (e) { handleError(res, e); }
});

router.delete('/users/:id', requireRole('admin'), async (req, res) => {
  try {
    const id = requireId(req.params.id, 'ผู้ใช้');
    if (id === req.user!.id) throw new HttpError(400, 'ไม่สามารถลบบัญชีของตัวเองได้');
    await prisma.user.delete({ where: { id } });
    res.json({ message: 'ลบผู้ใช้งานสำเร็จ' });
  } catch (e) { handleError(res, e); }
});

// ================= 3. อาคารและห้อง (buildings) =================
router.get('/buildings', async (_req, res) => {
  try {
    res.json(await prisma.building.findMany({ orderBy: [{ buildingName: 'asc' }, { floorNumber: 'asc' }, { roomNumber: 'asc' }] }));
  } catch (e) { handleError(res, e); }
});

router.post('/buildings', requireRole('admin'), async (req, res) => {
  try {
    const { buildingName, buildingCode, floorNumber, roomNumber, roomName, description } = req.body ?? {};
    if (!isNonEmptyString(buildingName)) throw new HttpError(400, 'กรุณาระบุชื่ออาคาร');
    res.status(201).json(await prisma.building.create({
      data: {
        buildingName: buildingName.trim(),
        buildingCode: optStr(buildingCode),
        floorNumber: optStr(floorNumber),
        roomNumber: optStr(roomNumber),
        roomName: optStr(roomName),
        description: optStr(description),
      },
    }));
  } catch (e) { handleError(res, e); }
});

router.patch('/buildings/:id', requireRole('admin'), async (req, res) => {
  try {
    const id = requireId(req.params.id, 'อาคาร');
    const { buildingName, buildingCode, floorNumber, roomNumber, roomName, description } = req.body ?? {};
    if (buildingName !== undefined && !isNonEmptyString(buildingName)) throw new HttpError(400, 'ชื่ออาคารห้ามว่าง');
    res.json(await prisma.building.update({
      where: { id },
      data: {
        ...(buildingName !== undefined ? { buildingName: buildingName.trim() } : {}),
        ...(buildingCode !== undefined ? { buildingCode: optStr(buildingCode) } : {}),
        ...(floorNumber !== undefined ? { floorNumber: optStr(floorNumber) } : {}),
        ...(roomNumber !== undefined ? { roomNumber: optStr(roomNumber) } : {}),
        ...(roomName !== undefined ? { roomName: optStr(roomName) } : {}),
        ...(description !== undefined ? { description: optStr(description) } : {}),
      },
    }));
  } catch (e) { handleError(res, e); }
});

router.delete('/buildings/:id', requireRole('admin'), async (req, res) => {
  try {
    await prisma.building.delete({ where: { id: requireId(req.params.id, 'อาคาร') } });
    res.json({ message: 'ลบข้อมูลอาคาร/ห้องสำเร็จ' });
  } catch (e) { handleError(res, e); }
});

// ================= 4. ประเภทอุปกรณ์ (equipment_categories) =================
router.get('/equipment-categories', async (_req, res) => {
  try {
    res.json(await prisma.equipmentCategory.findMany({ orderBy: { id: 'asc' }, include: { _count: { select: { equipment: true } } } }));
  } catch (e) { handleError(res, e); }
});

router.post('/equipment-categories', requireRole('admin'), async (req, res) => {
  try {
    const { name, description } = req.body ?? {};
    if (!isNonEmptyString(name)) throw new HttpError(400, 'กรุณาระบุชื่อประเภทอุปกรณ์');
    res.status(201).json(await prisma.equipmentCategory.create({ data: { name: name.trim(), description: optStr(description) } }));
  } catch (e) { handleError(res, e); }
});

router.patch('/equipment-categories/:id', requireRole('admin'), async (req, res) => {
  try {
    const id = requireId(req.params.id, 'ประเภทอุปกรณ์');
    const { name, description } = req.body ?? {};
    if (name !== undefined && !isNonEmptyString(name)) throw new HttpError(400, 'ชื่อประเภทอุปกรณ์ห้ามว่าง');
    res.json(await prisma.equipmentCategory.update({
      where: { id },
      data: {
        ...(name !== undefined ? { name: name.trim() } : {}),
        ...(description !== undefined ? { description: optStr(description) } : {}),
      },
    }));
  } catch (e) { handleError(res, e); }
});

router.delete('/equipment-categories/:id', requireRole('admin'), async (req, res) => {
  try {
    await prisma.equipmentCategory.delete({ where: { id: requireId(req.params.id, 'ประเภทอุปกรณ์') } });
    res.json({ message: 'ลบประเภทอุปกรณ์สำเร็จ' });
  } catch (e) { handleError(res, e); }
});

// ================= 5. ทะเบียนอุปกรณ์ (equipment) =================
router.get('/equipment', async (_req, res) => {
  try {
    const [items, activeOrDoneCounts, completedCounts] = await Promise.all([
      prisma.equipment.findMany({
        include: {
          category: true,
          building: true,
        },
        orderBy: { id: 'asc' },
      }),
      prisma.repairRequest.groupBy({
        by: ['equipmentId'],
        where: { equipmentId: { not: null }, status: { notIn: ['rejected', 'cancelled'] } },
        _count: { _all: true },
      }),
      prisma.repairRequest.groupBy({
        by: ['equipmentId'],
        where: { equipmentId: { not: null }, status: 'completed' },
        _count: { _all: true },
      }),
    ]);
    const repairMap = new Map(activeOrDoneCounts.map((c) => [c.equipmentId!, c._count._all]));
    const completedMap = new Map(completedCounts.map((c) => [c.equipmentId!, c._count._all]));
    res.json(
      items.map((eq) => ({
        ...eq,
        repairCount: repairMap.get(eq.id) ?? 0,
        completedRepairCount: completedMap.get(eq.id) ?? 0,
      }))
    );
  } catch (e) { handleError(res, e); }
});

router.get('/equipment/lookup', requireRole('admin', 'officer', 'technician'), async (req, res) => {
  try {
    const raw = typeof req.query.code === 'string' ? req.query.code.trim() : '';
    if (!raw) throw new HttpError(400, 'กรุณาระบุรหัสครุภัณฑ์หรือ Serial Number');

    const equipment = await prisma.equipment.findFirst({
      where: {
        OR: [
          { code: { equals: raw, mode: 'insensitive' } },
          { serialNumber: { equals: raw, mode: 'insensitive' } },
        ],
      },
      include: {
        category: true,
        building: true,
        requests: {
          orderBy: { createdAt: 'desc' },
          take: 10,
          include: {
            requester: { select: { id: true, fullName: true } },
            assignments: {
              orderBy: { assignedAt: 'desc' },
              take: 1,
              include: {
                technician: { select: { id: true, fullName: true } },
              },
            },
          },
        },
      },
    });

    if (!equipment) throw new HttpError(404, `ไม่พบอุปกรณ์รหัส "${raw}" ในระบบ`);
    const [repairCount, completedRepairCount] = await Promise.all([
      prisma.repairRequest.count({
        where: { equipmentId: equipment.id, status: { notIn: ['rejected', 'cancelled'] } },
      }),
      prisma.repairRequest.count({
        where: { equipmentId: equipment.id, status: 'completed' },
      }),
    ]);
    res.json({
      ...equipment,
      repairCount,
      completedRepairCount,
    });
  } catch (e) { handleError(res, e); }
});

router.post('/equipment', requireRole('admin'), async (req, res) => {
  try {
    const { code, name, categoryId, buildingId, brand, model, serialNumber, status } = req.body ?? {};
    if (!isNonEmptyString(code) || !isNonEmptyString(name)) throw new HttpError(400, 'กรุณาระบุรหัสครุภัณฑ์และชื่ออุปกรณ์');
    if (status !== undefined && !EQUIP_STATUSES.includes(status)) throw new HttpError(400, 'สถานะอุปกรณ์ไม่ถูกต้อง');
    res.status(201).json(await prisma.equipment.create({
      data: {
        code: code.trim(),
        name: name.trim(),
        categoryId: optId(categoryId),
        buildingId: optId(buildingId),
        brand: optStr(brand),
        model: optStr(model),
        serialNumber: optStr(serialNumber),
        status: status || 'available',
      },
      include: { category: true, building: true },
    }));
  } catch (e) { handleError(res, e); }
});

router.patch('/equipment/:id', requireRole('admin'), async (req, res) => {
  try {
    const id = requireId(req.params.id, 'อุปกรณ์');
    const { code, name, categoryId, buildingId, brand, model, serialNumber, status } = req.body ?? {};
    if (code !== undefined && !isNonEmptyString(code)) throw new HttpError(400, 'รหัสครุภัณฑ์ห้ามว่าง');
    if (name !== undefined && !isNonEmptyString(name)) throw new HttpError(400, 'ชื่ออุปกรณ์ห้ามว่าง');
    if (status !== undefined && !EQUIP_STATUSES.includes(status)) throw new HttpError(400, 'สถานะอุปกรณ์ไม่ถูกต้อง');
    res.json(await prisma.equipment.update({
      where: { id },
      data: {
        ...(code !== undefined ? { code: code.trim() } : {}),
        ...(name !== undefined ? { name: name.trim() } : {}),
        ...(categoryId !== undefined ? { categoryId: optId(categoryId) } : {}),
        ...(buildingId !== undefined ? { buildingId: optId(buildingId) } : {}),
        ...(brand !== undefined ? { brand: optStr(brand) } : {}),
        ...(model !== undefined ? { model: optStr(model) } : {}),
        ...(serialNumber !== undefined ? { serialNumber: optStr(serialNumber) } : {}),
        ...(status !== undefined ? { status } : {}),
      },
      include: { category: true, building: true },
    }));
  } catch (e) { handleError(res, e); }
});

router.delete('/equipment/:id', requireRole('admin'), async (req, res) => {
  try {
    await prisma.equipment.delete({ where: { id: requireId(req.params.id, 'อุปกรณ์') } });
    res.json({ message: 'ลบอุปกรณ์สำเร็จ' });
  } catch (e) { handleError(res, e); }
});

export default router;
