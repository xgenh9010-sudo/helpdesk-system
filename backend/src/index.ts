import 'dotenv/config';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import multer from 'multer';
import authRoutes from './routes/auth';
import repairRoutes, { UPLOAD_DIR } from './routes/repairs';
import masterRoutes from './routes/master';
import notificationRoutes from './routes/notifications';
import reportRoutes from './routes/reports';
import { HttpError } from './lib/http';

const app = express();
const port = Number(process.env.PORT) || 4000;

const allowedOrigins = process.env.FRONTEND_URL
  ? process.env.FRONTEND_URL.split(',').map((s) => s.trim())
  : ['http://localhost:3000', 'http://localhost:3001', 'http://127.0.0.1:3000', 'http://127.0.0.1:3001'];

app.use(cors({
  origin: (origin, cb) => {
    if (!origin || allowedOrigins.includes(origin)) cb(null, true);
    else cb(null, false);
  },
}));
app.use(express.json());
app.use('/uploads', express.static(UPLOAD_DIR));

app.get('/', (_req: Request, res: Response) => {
  res.json({ name: 'Equipment Repair Management API', status: 'ok' });
});

app.use('/auth', authRoutes);
app.use('/repairs', repairRoutes);
app.use('/notifications', notificationRoutes);
app.use('/reports', reportRoutes);
app.use('/', masterRoutes);

// จัดการ error จาก multer และ error ทั่วไป
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof multer.MulterError) {
    const msg = err.code === 'LIMIT_FILE_SIZE' ? 'ไฟล์ขนาดเกิน 5 MB' : 'อัปโหลดไฟล์ไม่สำเร็จ';
    return res.status(400).json({ error: msg });
  }
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message });
  }
  console.error(err);
  res.status(500).json({ error: 'เกิดข้อผิดพลาดภายในระบบ' });
});

app.listen(port, () => {
  console.log(`✅ Server is running on http://localhost:${port}`);
});
