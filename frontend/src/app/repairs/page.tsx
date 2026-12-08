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
  { key: 'cancelled', label: 'ยกเลิก' },
];

export default function RepairsListPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<RepairRequestItem[]>([]);
  const [status, setStatus] = useState(() => {
    if (typeof window === 'undefined') return 'all';
    const s = new URLSearchParams(window.location.search).get('status');
    return s && STATUS_TABS.some((t) => t.key === s) ? s : 'all';
  });
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [clearOpen, setClearOpen] = useState(false);
  const [clearScope, setClearScope] = useState<'closed' | 'all'>('closed');
  const [confirmText, setConfirmText] = useState('');
  const [clearing, setClearing] = useState(false);
  const [clearError, setClearError] = useState('');
  const [notice, setNotice] = useState('');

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

  const handleClear = async (e: React.FormEvent) => {
    e.preventDefault();
    if (confirmText.trim() !== 'ยืนยัน') return;
    setClearing(true);
    setClearError('');
    try {
      const res = await apiFetch<{ message: string; deletedCount: number }>('/repairs/clear', {
        method: 'POST',
        body: JSON.stringify({ scope: clearScope }),
      });
      setClearOpen(false);
      setConfirmText('');
      setNotice(res.message);
      load();
    } catch (err) {
      setClearError(err instanceof Error ? err.message : 'ล้างข้อมูลไม่สำเร็จ');
    } finally {
      setClearing(false);
    }
  };

  return (
    <AppShell title={title}>
      {notice && (
        <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm flex items-center justify-between gap-2">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="text-emerald-600 hover:text-emerald-800 text-xs font-bold px-1">
            ✕
          </button>
        </div>
      )}

      {/* ค้นหาและกรองสถานะ */}
      <div className="bg-white rounded-xl border border-slate-200 p-3.5 sm:p-4 mb-5 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3 sm:items-center justify-between">
          <div className="flex-1 min-w-0 flex gap-2">
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="ค้นหาเลขคำร้อง, หัวข้อ, อุปกรณ์, ชื่อผู้แจ้ง..."
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
          </div>
          <div className="flex flex-col sm:flex-row gap-2 shrink-0">
            {user?.role === 'admin' && (
              <button
                type="button"
                onClick={() => {
                  setClearError('');
                  setConfirmText('');
                  setClearScope('closed');
                  setClearOpen(true);
                }}
                className="w-full sm:w-auto text-center px-4 py-2 rounded-lg border border-red-200 bg-red-50 text-red-700 text-sm font-semibold hover:bg-red-100 transition"
              >
                ล้างข้อมูลการซ่อม
              </button>
            )}
            {user?.role !== 'technician' && (
              <Link href="/repairs/new" className="w-full sm:w-auto text-center px-4 py-2 rounded-lg bg-[#2865B5] text-white text-sm font-semibold hover:bg-[#1f5399]">
                + แจ้งซ่อมใหม่
              </Link>
            )}
          </div>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
          {STATUS_TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setStatus(t.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition ${
                status === t.key ? 'bg-[#2865B5] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* มุมมองการ์ดสำหรับสมาร์ทโฟน */}
      <div className="md:hidden space-y-3">
        {loading ? (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-400">กำลังโหลด...</div>
        ) : items.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-400">ไม่พบรายการแจ้งซ่อม</div>
        ) : (
          items.map((r) => {
            const tech = r.assignments[0]?.technician;
            return (
              <Link
                key={r.id}
                href={`/repairs/${r.id}`}
                className="block bg-white rounded-xl border border-slate-200 p-4 shadow-sm hover:bg-slate-50 transition space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <span className="text-xs font-mono font-bold text-[#2865B5] mr-1.5">#{r.id}</span>
                    <span className="font-semibold text-sm text-slate-800 break-words">{r.title}</span>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border shrink-0 ${STATUS_META[r.status as RepairStatus].badge}`}>
                    {STATUS_META[r.status as RepairStatus].label}
                  </span>
                </div>

                <div className="text-xs text-slate-600 space-y-1">
                  <div>
                    {r.equipment ? `${r.equipment.code} · ${r.equipment.name}` : 'แจ้งซ่อมสถานที่'}
                    {(r._count?.attachments ?? 0) > 0 && ` · แนบรูป ${r._count?.attachments}`}
                  </div>
                  <div className="text-slate-500">{formatBuilding(r.building)}</div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                  <div className="text-slate-500">
                    <span>{r.requester.fullName}</span>
                    <span className="mx-1.5">·</span>
                    <span>{tech ? `ช่าง: ${tech.fullName}` : 'ยังไม่มอบหมาย'}</span>
                  </div>
                  <span className={`px-2 py-0.5 rounded text-[11px] font-medium ${PRIORITY_META[r.priority].badge}`}>
                    {PRIORITY_META[r.priority].label}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>{formatDateTime(r.createdAt)}</span>
                  <span className="text-[#2865B5] font-semibold">ดูรายละเอียด →</span>
                </div>
              </Link>
            );
          })
        )}
      </div>

      {/* ตารางรายการสำหรับหน้าจอแท็บเล็ตและคอมพิวเตอร์ */}
      <div className="hidden md:block bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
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

      {/* Modal ล้างข้อมูลการซ่อม (Admin) */}
      {clearOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => !clearing && setClearOpen(false)}>
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-bold text-[#142B4A] text-base">ล้างข้อมูลการซ่อม</h2>
              <button
                type="button"
                disabled={clearing}
                onClick={() => setClearOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-lg leading-none"
                aria-label="ปิดหน้าต่าง"
              >
                ×
              </button>
            </div>
            <form onSubmit={handleClear} className="p-5 space-y-4">
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs leading-relaxed">
                การล้างข้อมูลจะลบคำร้องแจ้งซ่อม ประวัติสถานะ บันทึกการซ่อม การประเมินความพึงพอใจ การแจ้งเตือน และรูปภาพแนบอย่างถาวร ไม่สามารถกู้คืนได้
              </div>

              {clearError && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">{clearError}</div>
              )}

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">เลือกรูปแบบการล้างข้อมูล</label>
                <label
                  className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition ${
                    clearScope === 'closed' ? 'border-[#2865B5] bg-blue-50/40' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="clearScope"
                    checked={clearScope === 'closed'}
                    onChange={() => setClearScope('closed')}
                    className="mt-0.5"
                  />
                  <div className="text-xs">
                    <div className="font-semibold text-slate-800">ล้างเฉพาะรายการที่ปิดงานแล้ว</div>
                    <div className="text-slate-500 mt-0.5">ลบเฉพาะสถานะ เสร็จสิ้น, ปฏิเสธ และ ยกเลิก (งานที่กำลังดำเนินการจะยังอยู่)</div>
                  </div>
                </label>

                <label
                  className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition ${
                    clearScope === 'all' ? 'border-red-500 bg-red-50/40' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="clearScope"
                    checked={clearScope === 'all'}
                    onChange={() => setClearScope('all')}
                    className="mt-0.5"
                  />
                  <div className="text-xs">
                    <div className="font-semibold text-red-700">ล้างข้อมูลการซ่อมทั้งหมด</div>
                    <div className="text-slate-500 mt-0.5">ลบคำร้องทุกสถานะ และรีเซ็ตสถานะอุปกรณ์ที่ "กำลังซ่อม" กลับเป็น "พร้อมใช้งาน"</div>
                  </div>
                </label>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  พิมพ์คำว่า <code className="bg-slate-100 px-1.5 py-0.5 rounded font-bold text-red-600">ยืนยัน</code> เพื่อดำเนินการ
                </label>
                <input
                  type="text"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder="พิมพ์คำว่า ยืนยัน"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={clearing}
                  onClick={() => setClearOpen(false)}
                  className="w-full sm:w-auto px-4 py-2 rounded-lg border border-slate-200 text-slate-600 text-xs font-semibold hover:bg-slate-50"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={clearing || confirmText.trim() !== 'ยืนยัน'}
                  className="w-full sm:w-auto px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-semibold"
                >
                  {clearing ? 'กำลังล้างข้อมูล...' : 'ยืนยันการล้างข้อมูล'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
