import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const existing = await prisma.user.count();
  if (existing > 0) {
    console.log('ข้อมูลเริ่มต้นมีอยู่แล้ว ข้ามการ seed');
    return;
  }

  // 1. หน่วยงาน (departments)
  const [deptIT, deptDean, deptCS] = await Promise.all([
    prisma.department.create({ data: { name: 'ฝ่ายเทคโนโลยีสารสนเทศ', description: 'ดูแลระบบเครือข่ายและอุปกรณ์คอมพิวเตอร์' } }),
    prisma.department.create({ data: { name: 'สำนักงานคณบดี', description: 'งานบริหารทั่วไปและธุรการ' } }),
    prisma.department.create({ data: { name: 'ภาควิชาวิทยาการคอมพิวเตอร์', description: 'ห้องปฏิบัติการคอมพิวเตอร์และห้องเรียน' } }),
  ]);

  // 2. ผู้ใช้งาน 4 บทบาท (users) — รหัสผ่านทดสอบ: password123
  const passwordHash = await bcrypt.hash('password123', 10);
  const [admin, officer, tech1, tech2, user1] = await Promise.all([
    prisma.user.create({
      data: { fullName: 'สมศักดิ์ ผู้ดูแลระบบ', email: 'admin@university.ac.th', password: passwordHash, phone: '081-000-0001', role: 'admin', departmentId: deptIT.id },
    }),
    prisma.user.create({
      data: { fullName: 'วิภา เจ้าหน้าที่รับเรื่อง', email: 'officer@university.ac.th', password: passwordHash, phone: '081-000-0002', role: 'officer', departmentId: deptDean.id },
    }),
    prisma.user.create({
      data: { fullName: 'สมชาย ช่างเทคนิค', email: 'tech@university.ac.th', password: passwordHash, phone: '081-000-0003', role: 'technician', departmentId: deptIT.id },
    }),
    prisma.user.create({
      data: { fullName: 'สมหญิง ช่างเครือข่าย', email: 'tech2@university.ac.th', password: passwordHash, phone: '081-000-0004', role: 'technician', departmentId: deptIT.id },
    }),
    prisma.user.create({
      data: { fullName: 'มาลี อาจารย์ผู้แจ้งซ่อม', email: 'user@university.ac.th', password: passwordHash, phone: '081-000-0005', role: 'user', departmentId: deptCS.id },
    }),
  ]);

  // 3. อาคารและห้อง (buildings)
  const [b1, b2, b3] = await Promise.all([
    prisma.building.create({ data: { buildingName: 'อาคารวิทยาศาสตร์ 1', buildingCode: 'SC1', floorNumber: '2', roomNumber: '201', roomName: 'ห้องปฏิบัติการคอมพิวเตอร์ 1' } }),
    prisma.building.create({ data: { buildingName: 'อาคารวิทยาศาสตร์ 1', buildingCode: 'SC1', floorNumber: '3', roomNumber: '305', roomName: 'ห้องบรรยาย 305' } }),
    prisma.building.create({ data: { buildingName: 'อาคารสำนักงานคณบดี', buildingCode: 'AD1', floorNumber: '1', roomNumber: '101', roomName: 'ห้องธุรการกลาง' } }),
  ]);

  // 4. ประเภทอุปกรณ์ (equipment_categories)
  const [catPC, catProj, catPrint, catNet] = await Promise.all([
    prisma.equipmentCategory.create({ data: { name: 'คอมพิวเตอร์', description: 'PC และโน้ตบุ๊ก' } }),
    prisma.equipmentCategory.create({ data: { name: 'โปรเจคเตอร์', description: 'เครื่องฉายภาพห้องเรียน' } }),
    prisma.equipmentCategory.create({ data: { name: 'เครื่องพิมพ์', description: 'Printer / Scanner' } }),
    prisma.equipmentCategory.create({ data: { name: 'เครือข่าย', description: 'Switch, Router, Wi-Fi AP' } }),
  ]);

  // 5. ทะเบียนอุปกรณ์ (equipment)
  const [eq1, eq2, eq3] = await Promise.all([
    prisma.equipment.create({
      data: { code: 'EQ-0001', name: 'PC Dell OptiPlex 7090', brand: 'Dell', model: 'OptiPlex 7090', serialNumber: 'SN-DL-9001', categoryId: catPC.id, buildingId: b1.id, status: 'available' },
    }),
    prisma.equipment.create({
      data: { code: 'EQ-0002', name: 'Projector Epson EB-X51', brand: 'Epson', model: 'EB-X51', serialNumber: 'SN-EP-5102', categoryId: catProj.id, buildingId: b2.id, status: 'in_repair' },
    }),
    prisma.equipment.create({
      data: { code: 'EQ-0003', name: 'Laser Printer HP M404dn', brand: 'HP', model: 'LaserJet Pro M404dn', serialNumber: 'SN-HP-4043', categoryId: catPrint.id, buildingId: b3.id, status: 'available' },
    }),
  ]);
  await prisma.equipment.create({
    data: { code: 'EQ-0004', name: 'Wi-Fi Access Point Aruba', brand: 'Aruba', model: 'AP-515', serialNumber: 'SN-AR-5154', categoryId: catNet.id, buildingId: b1.id, status: 'available' },
  });

  // 6. คำร้องตัวอย่าง (3 สถานะ)
  const rPending = await prisma.repairRequest.create({
    data: { requesterId: user1.id, equipmentId: eq1.id, buildingId: b1.id, title: 'เครื่องคอมพิวเตอร์เปิดไม่ติด', description: 'กดปุ่มเปิดแล้วไฟไม่เข้า ตรวจสอบปลั๊กไฟแล้วปกติ', priority: 'high', status: 'pending' },
  });
  await prisma.repairStatusHistory.create({
    data: { requestId: rPending.id, changedById: user1.id, oldStatus: null, newStatus: 'pending', note: 'ส่งคำร้องแจ้งซ่อม' },
  });

  const rInProgress = await prisma.repairRequest.create({
    data: { requesterId: user1.id, equipmentId: eq2.id, buildingId: b2.id, title: 'โปรเจคเตอร์ภาพกระพริบ', description: 'เปิดใช้งานประมาณ 10 นาทีแล้วภาพดับสลับติด', priority: 'urgent', status: 'in_progress' },
  });
  await prisma.repairAssignment.create({
    data: { requestId: rInProgress.id, technicianId: tech1.id, assignedById: officer.id, note: 'เร่งด่วน มีสอนช่วงบ่าย' },
  });
  await prisma.repairStatusHistory.createMany({
    data: [
      { requestId: rInProgress.id, changedById: user1.id, oldStatus: null, newStatus: 'pending', note: 'ส่งคำร้องแจ้งซ่อม' },
      { requestId: rInProgress.id, changedById: officer.id, oldStatus: 'pending', newStatus: 'approved', note: 'อนุมัติคำร้อง' },
      { requestId: rInProgress.id, changedById: officer.id, oldStatus: 'approved', newStatus: 'assigned', note: `มอบหมายให้ ${tech1.fullName}` },
      { requestId: rInProgress.id, changedById: tech1.id, oldStatus: 'assigned', newStatus: 'in_progress', note: 'กำลังตรวจเช็กหลอดภาพ' },
    ],
  });
  await prisma.repairWorkLog.create({
    data: { requestId: rInProgress.id, technicianId: tech1.id, workDescription: 'ตรวจสอบสาย HDMI และทำความสะอาดฟิลเตอร์ระบายความร้อน กำลังทดสอบเปิดต่อเนื่อง', startedAt: new Date() },
  });

  const rDone = await prisma.repairRequest.create({
    data: { requesterId: user1.id, equipmentId: eq3.id, buildingId: b3.id, title: 'เครื่องพิมพ์กระดาษติดบ่อย', description: 'พิมพ์เอกสารเกิน 5 แผ่นแล้วกระดาษติดที่ถาดล่าง', priority: 'medium', status: 'completed' },
  });
  await prisma.repairAssignment.create({
    data: { requestId: rDone.id, technicianId: tech2.id, assignedById: officer.id },
  });
  await prisma.repairStatusHistory.createMany({
    data: [
      { requestId: rDone.id, changedById: user1.id, oldStatus: null, newStatus: 'pending', note: 'ส่งคำร้อง' },
      { requestId: rDone.id, changedById: officer.id, oldStatus: 'pending', newStatus: 'approved', note: 'อนุมัติ' },
      { requestId: rDone.id, changedById: officer.id, oldStatus: 'approved', newStatus: 'assigned', note: `มอบหมายให้ ${tech2.fullName}` },
      { requestId: rDone.id, changedById: tech2.id, oldStatus: 'assigned', newStatus: 'in_progress', note: 'เริ่มซ่อม' },
      { requestId: rDone.id, changedById: tech2.id, oldStatus: 'in_progress', newStatus: 'completed', note: 'ซ่อมเสร็จสิ้น' },
    ],
  });
  await prisma.repairWorkLog.create({
    data: { requestId: rDone.id, technicianId: tech2.id, workDescription: 'เปลี่ยนลูกยางดึงกระดาษและทำความสะอาดลูกกลิ้ง ทดสอบพิมพ์ 20 แผ่นผ่านปกติ', laborCost: 350, startedAt: new Date(Date.now() - 3600_000), completedAt: new Date() },
  });
  await prisma.repairFeedback.create({
    data: { requestId: rDone.id, userId: user1.id, rating: 5, comment: 'ช่างมาดูแลรวดเร็วมากครับ' },
  });

  // แจ้งเตือนตัวอย่าง
  await prisma.notification.createMany({
    data: [
      { userId: officer.id, requestId: rPending.id, title: `คำร้องใหม่ #${rPending.id}`, message: `${user1.fullName} แจ้งซ่อม "${rPending.title}"` },
      { userId: tech1.id, requestId: rInProgress.id, title: `งานซ่อม #${rInProgress.id}`, message: `คุณได้รับมอบหมายงาน "${rInProgress.title}"` },
      { userId: admin.id, requestId: rPending.id, title: `คำร้องใหม่ #${rPending.id}`, message: `${user1.fullName} แจ้งซ่อม "${rPending.title}"` },
    ],
  });

  console.log('✅ Seed ข้อมูลตัวอย่างสำเร็จ (รหัสผ่านทุกบัญชี: password123)');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
