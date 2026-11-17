-- อัปเดตฐานข้อมูลให้ตรงกับ schema.prisma ปัจจุบัน
-- (เพิ่ม role/createdAt ของ User, ตาราง Asset, และฟิลด์ใหม่ของ Ticket)

-- AlterTable: User
ALTER TABLE "User" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "role" TEXT NOT NULL DEFAULT 'User';

-- CreateTable: Asset
CREATE TABLE "Asset" (
    "id" SERIAL NOT NULL,
    "assetNo" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "serial" TEXT,
    "category" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Available',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Asset_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Asset_assetNo_key" ON "Asset"("assetNo");

-- DropForeignKey (จะสร้างใหม่ด้านล่างเพราะ userId เปลี่ยนเป็น optional)
ALTER TABLE "Ticket" DROP CONSTRAINT "Ticket_userId_fkey";

-- AlterTable: Ticket
ALTER TABLE "Ticket" ADD COLUMN     "assetId" INTEGER,
ADD COLUMN     "assigneeId" INTEGER,
ADD COLUMN     "imageUrl" TEXT,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ALTER COLUMN "status" SET DEFAULT 'รอดำเนินการ',
ALTER COLUMN "userId" DROP NOT NULL;

-- updatedAt ถูกจัดการโดย Prisma (@updatedAt) จึงไม่ต้องมีค่า default ในฐานข้อมูล
-- (ใส่ default ชั่วคราวด้านบนเพื่อให้แถวเดิมที่มีอยู่ได้ค่าเริ่มต้น)
ALTER TABLE "Ticket" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- แปลงสถานะเดิมจากค่า default เก่า ('PENDING') ให้เป็นค่าที่ระบบใช้
UPDATE "Ticket" SET "status" = 'รอดำเนินการ' WHERE "status" = 'PENDING';

-- AddForeignKey
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE SET NULL ON UPDATE CASCADE;
