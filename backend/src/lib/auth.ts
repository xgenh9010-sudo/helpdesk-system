import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import type { UserRole } from '@prisma/client';
import { prisma } from './prisma';

function resolveJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (secret) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET environment variable is required in production');
  }
  console.warn('[Auth] JWT_SECRET is not set — using insecure development fallback');
  return 'dev-secret-change-me';
}

export const JWT_SECRET = resolveJwtSecret();
const JWT_EXPIRES_IN = '8h';

export interface AuthUser {
  id: number;
  role: UserRole;
  fullName: string;
  email: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    // eslint-disable-next-line @typescript-eslint/no-namespace
    namespace Multer {
      interface File {
        fieldname: string;
        originalname: string;
        encoding: string;
        mimetype: string;
        size: number;
        destination: string;
        filename: string;
        path: string;
      }
    }
    interface Request {
      user?: AuthUser;
      files?: Multer.File[];
    }
  }
}

export const signToken = (user: AuthUser) =>
  jwt.sign({ sub: user.id, role: user.role }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });

// ตรวจสอบ JWT และโหลดข้อมูลผู้ใช้ (บัญชีต้องยังเปิดใช้งาน)
export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
  if (!token) return res.status(401).json({ error: 'กรุณาเข้าสู่ระบบ' });
  try {
    const payload = jwt.verify(token, JWT_SECRET) as unknown as { sub: number };
    const user = await prisma.user.findUnique({ where: { id: Number(payload.sub) } });
    if (!user || !user.isActive) return res.status(401).json({ error: 'บัญชีนี้ไม่สามารถใช้งานได้' });
    req.user = { id: user.id, role: user.role, fullName: user.fullName, email: user.email };
    next();
  } catch {
    return res.status(401).json({ error: 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่' });
  }
}

// จำกัดสิทธิ์ตามบทบาท
export const requireRole =
  (...roles: UserRole[]) =>
  (req: Request, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'คุณไม่มีสิทธิ์ใช้งานส่วนนี้' });
    }
    next();
  };
