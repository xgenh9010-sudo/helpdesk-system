export const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export type UserRole = 'admin' | 'officer' | 'technician' | 'user';
export type RepairPriority = 'low' | 'medium' | 'high' | 'urgent';
export type RepairStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'assigned'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export interface Department {
  id: number;
  name: string;
  description?: string | null;
}

export interface UserProfile {
  id: number;
  fullName: string;
  email: string;
  phone?: string | null;
  role: UserRole;
  isActive: boolean;
  departmentId?: number | null;
  department?: { id: number; name: string } | null;
}

export interface Building {
  id: number;
  buildingName: string;
  buildingCode?: string | null;
  floorNumber?: string | null;
  roomNumber?: string | null;
  roomName?: string | null;
  description?: string | null;
}

export interface EquipmentCategory {
  id: number;
  name: string;
  description?: string | null;
  _count?: { equipment: number };
}

export interface Equipment {
  id: number;
  code: string;
  name: string;
  brand?: string | null;
  model?: string | null;
  serialNumber?: string | null;
  status: string;
  categoryId?: number | null;
  buildingId?: number | null;
  category?: EquipmentCategory | null;
  building?: Building | null;
  completedRepairCount?: number;
}

export interface EquipmentLookupResult extends Equipment {
  requests: Array<{
    id: number;
    title: string;
    priority: RepairPriority;
    status: RepairStatus;
    createdAt: string;
    updatedAt: string;
    requester: { id: number; fullName: string };
    assignments: Array<{ technician: { id: number; fullName: string } }>;
  }>;
}

export const EQUIP_STATUS_LABEL: Record<string, { label: string; cls: string }> = {
  available: { label: 'พร้อมใช้งาน', cls: 'bg-emerald-100 text-emerald-700' },
  in_repair: { label: 'กำลังซ่อม', cls: 'bg-amber-100 text-amber-700' },
  retired: { label: 'ปลดระวาง', cls: 'bg-slate-200 text-slate-600' },
};

export function extractEquipmentCode(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      const url = new URL(trimmed);
      const codeParam = url.searchParams.get('code');
      if (codeParam) return codeParam.trim();
    }
  } catch {
    // ignore invalid URL
  }
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as { code?: unknown };
      if (typeof parsed.code === 'string' && parsed.code.trim()) {
        return parsed.code.trim();
      }
    } catch {
      // ignore invalid JSON
    }
  }
  return trimmed;
}

export interface RepairRequestItem {
  id: number;
  title: string;
  description: string;
  priority: RepairPriority;
  status: RepairStatus;
  createdAt: string;
  updatedAt: string;
  requesterId: number;
  requester: { id: number; fullName: string; email: string; phone?: string | null; role: UserRole; department?: { name: string } | null };
  equipment?: Equipment | null;
  building?: Building | null;
  assignments: Array<{
    id: number;
    assignedAt: string;
    note?: string | null;
    technician: { id: number; fullName: string; email: string; phone?: string | null };
    assignedBy?: { id: number; fullName: string };
  }>;
  attachments?: Array<{ id: number; fileName: string; filePath: string; fileType?: string | null; uploadedAt: string }>;
  statusHistory?: Array<{
    id: number;
    oldStatus: RepairStatus | null;
    newStatus: RepairStatus;
    note?: string | null;
    changedAt: string;
    changedBy: { id: number; fullName: string; role: UserRole };
  }>;
  workLogs?: Array<{
    id: number;
    workDescription: string;
    partsUsed?: string | null;
    partsCost?: string | null;
    specUpgradeNote?: string | null;
    startedAt?: string | null;
    completedAt?: string | null;
    createdAt: string;
    technician: { id: number; fullName: string };
  }>;
  feedback?: { id: number; rating: number; comment?: string | null; createdAt: string } | null;
  _count?: { attachments: number };
}

export interface NotificationItem {
  id: number;
  requestId?: number | null;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export const ROLE_LABEL: Record<UserRole, string> = {
  admin: 'ผู้ดูแลระบบ',
  officer: 'เจ้าหน้าที่',
  technician: 'ช่างซ่อม',
  user: 'ผู้แจ้งซ่อม',
};

export const STATUS_META: Record<RepairStatus, { label: string; badge: string }> = {
  pending: { label: 'รอตรวจสอบ', badge: 'bg-amber-100 text-amber-800 border-amber-200' },
  approved: { label: 'อนุมัติแล้ว', badge: 'bg-indigo-100 text-indigo-800 border-indigo-200' },
  rejected: { label: 'ปฏิเสธ', badge: 'bg-red-100 text-red-700 border-red-200' },
  assigned: { label: 'มอบหมายช่างแล้ว', badge: 'bg-purple-100 text-purple-800 border-purple-200' },
  in_progress: { label: 'กำลังซ่อม', badge: 'bg-sky-100 text-sky-800 border-sky-200' },
  completed: { label: 'เสร็จสิ้น', badge: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  cancelled: { label: 'ยกเลิก', badge: 'bg-slate-200 text-slate-700 border-slate-300' },
};

export const PRIORITY_META: Record<RepairPriority, { label: string; badge: string }> = {
  low: { label: 'ต่ำ', badge: 'bg-slate-100 text-slate-700' },
  medium: { label: 'ปานกลาง', badge: 'bg-blue-50 text-blue-700' },
  high: { label: 'สูง', badge: 'bg-orange-100 text-orange-700' },
  urgent: { label: 'เร่งด่วน', badge: 'bg-red-100 text-red-700' },
};

export function formatBuilding(b?: Building | null) {
  if (!b) return '-';
  const parts = [b.buildingName];
  if (b.floorNumber) parts.push(`ชั้น ${b.floorNumber}`);
  if (b.roomNumber) parts.push(`ห้อง ${b.roomNumber}`);
  else if (b.roomName) parts.push(b.roomName);
  return parts.join(' ');
}

export function formatDateTime(iso?: string | null) {
  if (!iso) return '-';
  return new Date(iso).toLocaleString('th-TH', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function getToken() {
  return typeof window !== 'undefined' ? localStorage.getItem('token') : null;
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers = new Headers(init.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (!(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${API_URL}${path}`, { ...init, headers });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && typeof window !== 'undefined' && !path.startsWith('/auth/login')) {
      localStorage.removeItem('token');
      window.location.href = '/login';
    }
    throw new Error(data?.error || 'เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์');
  }
  return data as T;
}
