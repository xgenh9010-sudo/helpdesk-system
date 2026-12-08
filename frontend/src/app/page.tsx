'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import { useAuth } from '@/context/AuthContext';
import {
  apiFetch,
  formatBuilding,
  formatDateTime,
  PRIORITY_META,
  STATUS_META,
  type RepairPriority,
  type RepairStatus,
} from '@/lib/api';

interface DashboardData {
  total: number;
  byStatus: Record<string, number>;
  recent: Array<{
    id: number;
    title: string;
    status: RepairStatus;
    priority: RepairPriority;
    createdAt: string;
    requester: { id: number; fullName: string };
    equipment?: { id: number; code: string; name: string } | null;
    building?: { id: number; buildingName: string; roomNumber?: string | null } | null;
  }>;
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return;
    apiFetch<DashboardData>('/reports/dashboard')
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : 'โหลดข้อมูลไม่สำเร็จ'));
  }, [user]);

  const total = data?.total ?? 0;
  const pending = (data?.byStatus.pending ?? 0) + (data?.byStatus.approved ?? 0);
  const inProgress = (data?.byStatus.assigned ?? 0) + (data?.byStatus.in_progress ?? 0);
  const completed = data?.byStatus.completed ?? 0;
  const closedOther = (data?.byStatus.rejected ?? 0) + (data?.byStatus.cancelled ?? 0);

  const pct = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0);

  return (
    <AppShell title="Dashboard ภาพรวมระบบแจ้งซ่อม">
      {error && <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>}

      {/* 4 การ์ดสรุป */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-5 sm:mb-6">
        <StatCard href="/repairs" label="รายการแจ้งซ่อมทั้งหมด" value={total} color="text-[#142B4A]" border="border-l-[#2865B5]" />
        <StatCard href="/repairs?status=pending" label="รอตรวจสอบ / อนุมัติ" value={pending} color="text-amber-600" border="border-l-amber-500" />
        <StatCard href="/repairs?status=in_progress" label="มอบหมาย / กำลังซ่อม" value={inProgress} color="text-sky-600" border="border-l-sky-500" />
        <StatCard href="/repairs?status=completed" label="ซ่อมเสร็จสิ้น" value={completed} color="text-emerald-600" border="border-l-emerald-500" />
      </div>

      {/* แถบสถานะการแจ้งซ่อม */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 mb-5 sm:mb-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="font-bold text-[#142B4A] text-sm sm:text-base">สถานะการแจ้งซ่อม</h2>
          <span className="text-xs text-slate-500">ทั้งหมด {total} รายการ</span>
        </div>
        <div className="h-3.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
          {total > 0 && (
            <>
              <div style={{ width: `${pct(completed)}%` }} className="bg-emerald-500" title="เสร็จสิ้น" />
              <div style={{ width: `${pct(inProgress)}%` }} className="bg-sky-500" title="กำลังซ่อม" />
              <div style={{ width: `${pct(pending)}%` }} className="bg-amber-400" title="รอตรวจสอบ" />
              <div style={{ width: `${pct(closedOther)}%` }} className="bg-slate-300" title="ปฏิเสธ / ยกเลิก" />
            </>
          )}
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-2 mt-3 text-xs text-slate-600">
          <span className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> เสร็จสิ้น {completed}</span>
          <span className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-full bg-sky-500 inline-block" /> กำลังซ่อม {inProgress}</span>
          <span className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block" /> รอตรวจสอบ {pending}</span>
          {closedOther > 0 && (
            <span className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-full bg-slate-300 inline-block" /> ปฏิเสธ / ยกเลิก {closedOther}</span>
          )}
        </div>
      </div>

      {/* รายการล่าสุด + ปุ่มลัด */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold text-[#142B4A] text-sm sm:text-base">รายการแจ้งซ่อมล่าสุด</h2>
          <div className="flex items-center gap-2">
            {user?.role !== 'technician' && (
              <Link href="/repairs/new" className="px-3 py-1.5 rounded-lg bg-[#2865B5] text-white text-xs font-semibold hover:bg-[#1f5399]">
                + แจ้งซ่อมใหม่
              </Link>
            )}
            <Link href="/repairs" className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50">
              ดูทั้งหมด
            </Link>
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {!data ? (
            <div className="p-8 text-center text-sm text-slate-400">กำลังโหลด...</div>
          ) : data.recent.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">ยังไม่มีรายการแจ้งซ่อม</div>
          ) : (
            data.recent.map((r) => (
              <Link key={r.id} href={`/repairs/${r.id}`} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 px-4 sm:px-5 py-3.5 hover:bg-slate-50 transition">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-bold text-[#2865B5] shrink-0">#{r.id}</span>
                    <span className="font-semibold text-sm text-slate-800 truncate">{r.title}</span>
                  </div>
                  <div className="text-xs text-slate-500 mt-1 leading-relaxed">
                    {r.equipment ? `${r.equipment.code} ${r.equipment.name}` : 'แจ้งซ่อมสถานที่'} · {formatBuilding(r.building)} · โดย {r.requester.fullName} · {formatDateTime(r.createdAt)}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className={`px-2 py-0.5 rounded text-xs font-medium ${PRIORITY_META[r.priority].badge}`}>
                    {PRIORITY_META[r.priority].label}
                  </span>
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${STATUS_META[r.status].badge}`}>
                    {STATUS_META[r.status].label}
                  </span>
                </div>
              </Link>
            ))
          )}
        </div>
      </div>
    </AppShell>
  );
}

function StatCard({
  href,
  label,
  value,
  color,
  border,
}: {
  href: string;
  label: string;
  value: number;
  color: string;
  border: string;
}) {
  return (
    <Link
      href={href}
      className={`block bg-white rounded-xl border border-slate-200 border-l-4 ${border} p-3.5 sm:p-5 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition`}
    >
      <div className="text-[11px] sm:text-xs font-medium text-slate-500 leading-snug">{label}</div>
      <div className={`text-2xl sm:text-3xl font-bold mt-1.5 sm:mt-2 ${color}`}>{value}</div>
    </Link>
  );
}
