import type { Response } from 'express';
import { Prisma } from '@prisma/client';

export const isNonEmptyString = (v: unknown): v is string =>
  typeof v === 'string' && v.trim().length > 0;

export const isValidEmail = (v: unknown): v is string =>
  typeof v === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

export const isValidPhone = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{10}$/.test(v.trim());

export const parseId = (raw: unknown): number | null => {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
};

// แปลงค่า optional (ว่าง/undefined → null)
export const optStr = (v: unknown): string | null =>
  typeof v === 'string' && v.trim() ? v.trim() : null;

export const optId = (v: unknown): number | null =>
  v === undefined || v === null || v === '' ? null : parseId(v);

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// จัดการ error ส่วนกลาง
export function handleError(res: Response, error: unknown) {
  if (error instanceof HttpError) return res.status(error.status).json({ error: error.message });
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2025') return res.status(404).json({ error: 'ไม่พบข้อมูล' });
    if (error.code === 'P2002') return res.status(409).json({ error: 'ข้อมูลซ้ำกับที่มีอยู่แล้ว' });
    if (error.code === 'P2003') return res.status(409).json({ error: 'ข้อมูลนี้ถูกใช้งานอยู่ ไม่สามารถลบได้' });
  }
  console.error(error);
  return res.status(500).json({ error: 'เกิดข้อผิดพลาดภายในระบบ' });
}
