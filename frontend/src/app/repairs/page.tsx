'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import { useAuth } from '@/context/AuthContext';
import {
  apiFetch,
  formatBuilding,
  formatDateTime,
  PRIORITY_META,
  STATUS_META,
  type RepairRequestItem,
  type RepairStatus,
} from '@/lib/api';

const STATUS_TABS: Array<{ key: string; label: string }> = [
  { key: 'all', label: 'ทั้งหมด' },
  { key: 'pending', label: 'รอตรวจสอบ' },
  { key: 'approved', label: 'อนุมัติแล้ว' },
  { key: 'assigned', label: 'มอบหมายแล้ว' },
  { key: 'in_progress', label: 'กำลังซ่อม' },
  { key: 'completed', label: 'เสร็จสิ้น' },
  { key: 'rejected', label: 'ปฏิเสธ' },
];

export default function RepairsListPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<RepairRequestItem[]>([]);
  const [status, setStatus] = useState('all');
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    if (!user) return;
    setLoading(true);
    const params = new URLSearchParams();
    if (status !== 'all') params.set('status', status);
    if (q.trim()) params.set('q', q.trim());
    apiFetch<RepairRequestItem[]>(`/repairs?${params.toString()}`)
      .then(setItems)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [user, status, q]);

  useEffect(() => {
    load();
  }, [load]);

  const title =
    user?.role === 'user'
      ? 'รายการแจ้งซ่อมของฉัน'
      : user?.role === 'technician'
        ? 'งานซ่อมที่ได้รับมอบหมาย'
        : 'รายการแจ้งซ่อมทั้งหมด';

  return (
    <AppShell title={title}>
      {/* ค้นหาและกรองสถานะ */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 mb-5 shadow-sm space-y-3">
        <div className="flex flex-wrap gap-3 items-center justify-between">
          <div className="flex-1 min-w-[220px] flex gap-2">
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="ค้นหาเลขคำร้อง, หัวข้อ, อุปกรณ์, ชื่อผู้แจ้ง..."
              className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
          </div>
          {user?.role !== 'technician' && (
            <Link href="/repairs/new" className="px-4 py-2 rounded-lg bg-[#2865B5] text-white text-sm font-semibold hover:bg-[#1f5399]">
              + แจ้งซ่อมใหม่
            </Link>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {STATUS_TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setStatus(t.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                status === t.key ? 'bg-[#2865B5] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* ตารางรายการ */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[720px]">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <th className="p-3.5">รหัส</th>
              <th className="p-3.5">ปัญหา / อุปกรณ์</th>
              <th className="p-3.5">สถานที่</th>
              <th className="p-3.5">ผู้แจ้ง / ช่างผู้รับผิดชอบ</th>
              <th className="p-3.5">ความเร่งด่วน</th>
              <th className="p-3.5">สถานะ</th>
              <th className="p-3.5 text-right">รายละเอียด</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {loading ? (
              <tr><td colSpan={7} className="p-8 text-center text-slate-400">กำลังโหลด...</td></tr>
            ) : items.length === 0 ? (
              <tr><td colSpan={7} className="p-8 text-center text-slate-400">ไม่พบรายการแจ้งซ่อม</td></tr>
            ) : (
              items.map((r) => {
                const tech = r.assignments[0]?.technician;
                return (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="p-3.5 font-mono font-bold text-[#2865B5]">#{r.id}</td>
                    <td className="p-3.5">
                      <div className="font-semibold text-slate-800">{r.title}</div>
                      <div className="text-xs text-slate-500">
                        {r.equipment ? `${r.equipment.code} · ${r.equipment.name}` : 'แจ้งซ่อมสถานที่'}
                        {(r._count?.attachments ?? 0) > 0 && ` · แนบรูป ${r._count?.attachments}`}
                      </div>
                    </td>
                    <td className="p-3.5 text-xs text-slate-600">{formatBuilding(r.building)}</td>
                    <td className="p-3.5 text-xs">
                      <div className="text-slate-700">{r.requester.fullName}</div>
                      <div className="text-slate-400">{tech ? `ช่าง: ${tech.fullName}` : 'ยังไม่มอบหมาย'}</div>
                      <div className="text-[11px] text-slate-400">{formatDateTime(r.createdAt)}</div>
                    </td>
                    <td className="p-3.5">
                      <span className={`px-2 py-0.5 rounded text-xs font-medium ${PRIORITY_META[r.priority].badge}`}>
                        {PRIORITY_META[r.priority].label}
                      </span>
                    </td>
                    <td className="p-3.5">
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${STATUS_META[r.status as RepairStatus].badge}`}>
                        {STATUS_META[r.status as RepairStatus].label}
                      </span>
                    </td>
                    <td className="p-3.5 text-right">
                      <Link href={`/repairs/${r.id}`} className="px-3 py-1.5 rounded-lg bg-blue-50 text-[#2865B5] text-xs font-semibold hover:bg-blue-100">
                        ดูรายละเอียด
                      </Link>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
