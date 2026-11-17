'use client';

import { useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import { useAuth } from '@/context/AuthContext';
import { apiFetch, STATUS_META, type RepairStatus } from '@/lib/api';

interface SummaryReport {
  total: number;
  byStatus: Record<string, number>;
  byPriority: Record<string, number>;
  averageRating: number | null;
  feedbackCount: number;
  byMonth: Array<{ month: string; count: number }>;
  byBuilding: Array<{ name: string; count: number }>;
  byCategory: Array<{ name: string; count: number }>;
  technicians: Array<{ id: number; fullName: string; total: number; completed: number; active: number }>;
}

export default function ReportsPage() {
  const { user } = useAuth();
  const [data, setData] = useState<SummaryReport | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return;
    apiFetch<SummaryReport>('/reports/summary')
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : 'โหลดรายงานไม่สำเร็จ'));
  }, [user]);

  return (
    <AppShell title="รายงานและสถิติการแจ้งซ่อม" allowedRoles={['admin', 'officer']}>
      {error && <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>}

      {!data ? (
        <div className="p-8 text-center text-slate-400 text-sm">กำลังโหลด...</div>
      ) : (
        <div className="space-y-6">
          {/* สรุปภาพรวม */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
              <div className="text-xs text-slate-500">คำร้องทั้งหมด</div>
              <div className="text-3xl font-bold text-[#142B4A] mt-1">{data.total}</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
              <div className="text-xs text-slate-500">ซ่อมเสร็จสิ้น</div>
              <div className="text-3xl font-bold text-emerald-600 mt-1">{data.byStatus.completed ?? 0}</div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
              <div className="text-xs text-slate-500">คะแนนความพึงพอใจเฉลี่ย ({data.feedbackCount} ประเมิน)</div>
              <div className="text-3xl font-bold text-amber-500 mt-1">
                {data.averageRating !== null ? `${data.averageRating} / 5 ★` : '-'}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* แยกตามสถานะ */}
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
              <h2 className="font-bold text-[#142B4A] text-sm mb-3">จำนวนคำร้องแยกตามสถานะ</h2>
              <div className="space-y-2.5">
                {(Object.keys(STATUS_META) as RepairStatus[]).map((st) => {
                  const count = data.byStatus[st] ?? 0;
                  const pct = data.total > 0 ? Math.round((count / data.total) * 100) : 0;
                  return (
                    <div key={st} className="text-xs">
                      <div className="flex justify-between mb-1">
                        <span className="font-medium text-slate-700">{STATUS_META[st].label}</span>
                        <span className="font-bold text-slate-800">{count} ({pct}%)</span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div className="h-full bg-[#2865B5]" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* ภาระงานช่าง */}
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
              <h2 className="font-bold text-[#142B4A] text-sm mb-3">สรุปงานของช่างซ่อม</h2>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2">ชื่อช่าง</th>
                    <th className="py-2 text-right">ทั้งหมด</th>
                    <th className="py-2 text-right">กำลังทำ</th>
                    <th className="py-2 text-right">เสร็จสิ้น</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.technicians.map((t) => (
                    <tr key={t.id}>
                      <td className="py-2 font-medium text-slate-700">{t.fullName}</td>
                      <td className="py-2 text-right font-bold">{t.total}</td>
                      <td className="py-2 text-right text-sky-600">{t.active}</td>
                      <td className="py-2 text-right text-emerald-600">{t.completed}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* แยกตามประเภทอุปกรณ์ */}
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
              <h2 className="font-bold text-[#142B4A] text-sm mb-3">สถิติตามประเภทอุปกรณ์</h2>
              {data.byCategory.length === 0 ? (
                <p className="text-xs text-slate-400">ยังไม่มีข้อมูล</p>
              ) : (
                <ul className="divide-y divide-slate-100 text-xs">
                  {data.byCategory.map((c) => (
                    <li key={c.name} className="py-2 flex justify-between">
                      <span className="text-slate-700">{c.name}</span>
                      <span className="font-bold text-[#2865B5]">{c.count} รายการ</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* แยกตามอาคาร / สถานที่ */}
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
              <h2 className="font-bold text-[#142B4A] text-sm mb-3">สถิติตามอาคาร / สถานที่</h2>
              {data.byBuilding.length === 0 ? (
                <p className="text-xs text-slate-400">ยังไม่มีข้อมูล</p>
              ) : (
                <ul className="divide-y divide-slate-100 text-xs">
                  {data.byBuilding.map((b) => (
                    <li key={b.name} className="py-2 flex justify-between">
                      <span className="text-slate-700">{b.name}</span>
                      <span className="font-bold text-[#2865B5]">{b.count} รายการ</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
