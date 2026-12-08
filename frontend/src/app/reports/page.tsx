'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import { formatMonthTh, HorizontalBarList, MonthlyBarChart, TechnicianBarChart } from '@/components/ReportCharts';
import { useAuth } from '@/context/AuthContext';
import {
  apiFetch,
  formatBuilding,
  formatDateTime,
  PRIORITY_META,
  STATUS_META,
  type RepairPriority,
  type RepairRequestItem,
  type RepairStatus,
} from '@/lib/api';

const STATUS_BAR_COLOR: Record<RepairStatus, { bar: string; dot: string }> = {
  pending: { bar: 'bg-amber-400', dot: 'bg-amber-400' },
  approved: { bar: 'bg-indigo-500', dot: 'bg-indigo-500' },
  assigned: { bar: 'bg-purple-500', dot: 'bg-purple-500' },
  in_progress: { bar: 'bg-sky-500', dot: 'bg-sky-500' },
  completed: { bar: 'bg-emerald-500', dot: 'bg-emerald-500' },
  rejected: { bar: 'bg-red-500', dot: 'bg-red-500' },
  cancelled: { bar: 'bg-slate-400', dot: 'bg-slate-400' },
};

const PRIORITY_ORDER: Array<{ key: RepairPriority; bar: string; dot: string }> = [
  { key: 'urgent', bar: 'bg-red-500', dot: 'bg-red-500' },
  { key: 'high', bar: 'bg-orange-500', dot: 'bg-orange-500' },
  { key: 'medium', bar: 'bg-[#2865B5]', dot: 'bg-[#2865B5]' },
  { key: 'low', bar: 'bg-slate-400', dot: 'bg-slate-400' },
];

interface SummaryReport {
  total: number;
  byStatus: Record<string, number>;
  byPriority: Record<string, number>;
  averageRating: number | null;
  feedbackCount: number;
  totalPartsCost: number;
  avgRepairHours: number | null;
  byMonth: Array<{ month: string; count: number }>;
  byBuilding: Array<{ id: number; name: string; count: number }>;
  byCategory: Array<{ id: number; name: string; count: number }>;
  technicians: Array<{ id: number; fullName: string; total: number; completed: number; active: number }>;
}

interface DrilldownState {
  title: string;
  subtitle?: string;
  items: RepairRequestItem[];
  loading: boolean;
  error: string;
}

function toInputDate(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function escapeCsv(v: string | number) {
  const s = String(v);
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export default function ReportsPage() {
  const { user } = useAuth();
  const [data, setData] = useState<SummaryReport | null>(null);
  const [error, setError] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [drilldown, setDrilldown] = useState<DrilldownState | null>(null);

  const openDrilldown = async (
    title: string,
    filters: { status?: string; priority?: string; month?: string; categoryId?: number; buildingId?: number; technicianId?: number } = {},
    subtitle?: string,
  ) => {
    setDrilldown({ title, subtitle, items: [], loading: true, error: '' });
    const params = new URLSearchParams();
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    if (filters.status) params.set('status', filters.status);
    if (filters.priority) params.set('priority', filters.priority);
    if (filters.month) params.set('month', filters.month);
    if (filters.categoryId !== undefined) params.set('categoryId', String(filters.categoryId));
    if (filters.buildingId !== undefined) params.set('buildingId', String(filters.buildingId));
    if (filters.technicianId !== undefined) params.set('technicianId', String(filters.technicianId));

    try {
      const items = await apiFetch<RepairRequestItem[]>(`/reports/requests?${params.toString()}`);
      setDrilldown((prev) => (prev ? { ...prev, items, loading: false } : null));
    } catch (e) {
      setDrilldown((prev) =>
        prev ? { ...prev, loading: false, error: e instanceof Error ? e.message : 'โหลดรายการไม่สำเร็จ' } : null,
      );
    }
  };

  useEffect(() => {
    if (!user) return;
    let active = true;
    const params = new URLSearchParams();
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    const qs = params.toString();
    apiFetch<SummaryReport>(`/reports/summary${qs ? `?${qs}` : ''}`)
      .then((res) => {
        if (!active) return;
        setError('');
        setData(res);
      })
      .catch((e) => {
        if (!active) return;
        setError(e instanceof Error ? e.message : 'โหลดรายงานไม่สำเร็จ');
      });
    return () => {
      active = false;
    };
  }, [user, from, to]);

  const setPreset = (preset: 'all' | 'month' | 'year') => {
    const now = new Date();
    if (preset === 'all') {
      setFrom('');
      setTo('');
    } else if (preset === 'month') {
      setFrom(toInputDate(new Date(now.getFullYear(), now.getMonth(), 1)));
      setTo(toInputDate(now));
    } else if (preset === 'year') {
      setFrom(toInputDate(new Date(now.getFullYear(), 0, 1)));
      setTo(toInputDate(now));
    }
  };

  const exportCsv = () => {
    if (!data) return;
    const rows: Array<Array<string | number>> = [
      ['รายงานและสถิติการแจ้งซ่อมอุปกรณ์'],
      ['ช่วงเวลา', from || 'ทั้งหมด', to ? `ถึง ${to}` : ''],
      [],
      ['สรุปภาพรวม', 'ค่า'],
      ['คำร้องทั้งหมด', data.total],
      ['ซ่อมเสร็จสิ้น', data.byStatus.completed ?? 0],
      ['คะแนนความพึงพอใจเฉลี่ย', data.averageRating ?? '-'],
      ['จำนวนผู้ประเมิน', data.feedbackCount],
      ['ค่าวัสดุ/อะไหล่รวม (บาท)', data.totalPartsCost],
      ['ระยะเวลาซ่อมเฉลี่ย (ชั่วโมง)', data.avgRepairHours ?? '-'],
      [],
      ['สถานะ', 'จำนวน'],
      ...(Object.keys(STATUS_META) as RepairStatus[]).map((st) => [STATUS_META[st].label, data.byStatus[st] ?? 0]),
      [],
      ['ชื่อช่างซ่อม', 'ทั้งหมด', 'กำลังทำ', 'เสร็จสิ้น'],
      ...data.technicians.map((t) => [t.fullName, t.total, t.active, t.completed]),
      [],
      ['ประเภทอุปกรณ์', 'จำนวนรายการ'],
      ...data.byCategory.map((c) => [c.name, c.count]),
      [],
      ['อาคาร / สถานที่', 'จำนวนรายการ'],
      ...data.byBuilding.map((b) => [b.name, b.count]),
    ];

    const csv = '\uFEFF' + rows.map((r) => r.map(escapeCsv).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `repair-report${from || to ? `_${from || 'start'}_${to || 'now'}` : ''}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell title="รายงานและสถิติการแจ้งซ่อม" allowedRoles={['admin', 'officer']}>
      {error && <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>}

      {/* ตัวกรองช่วงเวลาและปุ่มส่งออก */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 mb-5 sm:mb-6 shadow-sm flex flex-col lg:flex-row lg:items-end justify-between gap-4 print:hidden">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-end gap-3">
          <div className="grid grid-cols-2 sm:flex gap-2 sm:gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">ตั้งแต่วันที่</label>
              <input
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-2.5 sm:px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">ถึงวันที่</label>
              <input
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-2.5 sm:px-3 py-1.5 text-sm"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPreset('month')}
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              เดือนนี้
            </button>
            <button
              type="button"
              onClick={() => setPreset('year')}
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              ปีนี้
            </button>
            {(from || to) && (
              <button
                type="button"
                onClick={() => setPreset('all')}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-500 hover:bg-slate-50"
              >
                ล้างตัวกรอง
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2">
          <button
            type="button"
            disabled={!data}
            onClick={exportCsv}
            className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold text-center"
          >
            Export CSV
          </button>
          <button
            type="button"
            disabled={!data}
            onClick={() => window.print()}
            className="px-3.5 py-2 rounded-lg bg-[#2865B5] hover:bg-[#1f5399] disabled:opacity-50 text-white text-xs font-semibold text-center"
          >
            พิมพ์รายงาน / PDF
          </button>
        </div>
      </div>

      {/* หัวรายงานสำหรับตอนพิมพ์ */}
      <div className="hidden print:block mb-4 border-b border-slate-300 pb-3">
        <h1 className="text-xl font-bold text-[#142B4A]">รายงานและสถิติการแจ้งซ่อมอุปกรณ์</h1>
        <p className="text-xs text-slate-600 mt-1">
          ช่วงเวลา: {from || to ? `${from || 'เริ่มต้น'} ถึง ${to || 'ปัจจุบัน'}` : 'ทั้งหมด'}
        </p>
      </div>

      {!data ? (
        <div className="p-8 text-center text-slate-400 text-sm">กำลังโหลด...</div>
      ) : (
        <div className="space-y-6">
          {/* สรุปภาพรวม */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
            <button
              type="button"
              onClick={() => openDrilldown('คำร้องแจ้งซ่อมทั้งหมด', {}, 'คลิกที่รายการเพื่อดูรายละเอียด')}
              className="text-left bg-white rounded-xl border border-slate-200 border-l-4 border-l-[#2865B5] p-4 sm:p-5 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition cursor-pointer"
            >
              <div className="flex items-center justify-between gap-1 text-xs text-slate-500">
                <span>คำร้องทั้งหมด</span>
                <span className="text-[#2865B5] font-semibold print:hidden">ดู ›</span>
              </div>
              <div className="text-2xl sm:text-3xl font-bold text-[#142B4A] mt-1">{data.total}</div>
            </button>
            <button
              type="button"
              onClick={() => openDrilldown('คำร้องที่ซ่อมเสร็จสิ้น', { status: 'completed' }, 'รายการสถานะเสร็จสิ้นในช่วงเวลาที่เลือก')}
              className="text-left bg-white rounded-xl border border-slate-200 border-l-4 border-l-emerald-500 p-4 sm:p-5 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition cursor-pointer"
            >
              <div className="flex items-center justify-between gap-1 text-xs text-slate-500">
                <span>ซ่อมเสร็จสิ้น</span>
                <span className="text-emerald-600 font-semibold print:hidden">ดู ›</span>
              </div>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl sm:text-3xl font-bold text-emerald-600">{data.byStatus.completed ?? 0}</span>
                {data.total > 0 && (
                  <span className="text-xs font-semibold text-emerald-600/80">
                    ({Math.round(((data.byStatus.completed ?? 0) / data.total) * 100)}%)
                  </span>
                )}
              </div>
            </button>
            <div className="bg-white rounded-xl border border-slate-200 border-l-4 border-l-amber-400 p-4 sm:p-5 shadow-sm">
              <div className="text-xs text-slate-500">คะแนนความพึงพอใจ ({data.feedbackCount})</div>
              <div className="text-xl sm:text-2xl font-bold text-amber-500 mt-1">
                {data.averageRating !== null ? `${data.averageRating} / 5 ★` : '-'}
              </div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 border-l-4 border-l-indigo-500 p-4 sm:p-5 shadow-sm">
              <div className="text-xs text-slate-500">ค่าใช้จ่ายซ่อมรวม</div>
              <div className="text-xl sm:text-2xl font-bold text-[#2865B5] mt-1">
                {data.totalPartsCost.toLocaleString()} <span className="text-xs font-normal text-slate-500">บาท</span>
              </div>
            </div>
            <div className="col-span-2 lg:col-span-1 bg-white rounded-xl border border-slate-200 border-l-4 border-l-sky-500 p-4 sm:p-5 shadow-sm">
              <div className="text-xs text-slate-500">ระยะเวลาซ่อมเฉลี่ย</div>
              <div className="text-xl sm:text-2xl font-bold text-sky-600 mt-1">
                {data.avgRepairHours !== null ? (
                  <>
                    {data.avgRepairHours} <span className="text-xs font-normal text-slate-500">ชม.</span>
                  </>
                ) : (
                  '-'
                )}
              </div>
            </div>
          </div>

          {/* กราฟแท่งรายเดือน */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div>
                <h2 className="font-bold text-[#142B4A] text-sm sm:text-base">แนวโน้มการแจ้งซ่อมรายเดือน</h2>
                <p className="text-xs text-slate-500">กดที่แท่งกราฟเพื่อดูรายการแจ้งซ่อมของเดือนนั้น</p>
              </div>
              <span className="text-xs text-slate-500">รวม {data.total} รายการ</span>
            </div>
            <MonthlyBarChart
              data={data.byMonth}
              onSelect={(month, count) =>
                openDrilldown(`รายการแจ้งซ่อมเดือน ${formatMonthTh(month)}`, { month }, `ทั้งหมด ${count} รายการ`)
              }
            />
          </div>

          {/* กราฟแท่งเปรียบเทียบข้อมูล */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
            {/* แยกตามสถานะ */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-sm">
              <div className="mb-4">
                <h2 className="font-bold text-[#142B4A] text-sm sm:text-base">จำนวนคำร้องแยกตามสถานะ</h2>
                <p className="text-xs text-slate-500">กดที่แต่ละแถวเพื่อเช็ครายการในสถานะนั้น</p>
              </div>
              <HorizontalBarList
                total={data.total}
                scaleByMax={false}
                onSelect={(item) =>
                  openDrilldown(`สถานะ: ${item.label}`, { status: item.key }, `ทั้งหมด ${item.value} รายการ`)
                }
                items={(Object.keys(STATUS_META) as RepairStatus[]).map((st) => ({
                  key: st,
                  label: STATUS_META[st].label,
                  value: data.byStatus[st] ?? 0,
                  barClass: STATUS_BAR_COLOR[st].bar,
                  badgeClass: STATUS_BAR_COLOR[st].dot,
                }))}
              />
            </div>

            {/* แยกตามระดับความเร่งด่วน */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-sm">
              <div className="mb-4">
                <h2 className="font-bold text-[#142B4A] text-sm sm:text-base">จำนวนคำร้องแยกตามความเร่งด่วน</h2>
                <p className="text-xs text-slate-500">กดที่แต่ละแถวเพื่อเช็ครายการตามระดับความเร่งด่วน</p>
              </div>
              <HorizontalBarList
                total={data.total}
                scaleByMax={false}
                onSelect={(item) =>
                  openDrilldown(`ความเร่งด่วน: ${item.label}`, { priority: item.key }, `ทั้งหมด ${item.value} รายการ`)
                }
                items={PRIORITY_ORDER.map((p) => ({
                  key: p.key,
                  label: PRIORITY_META[p.key].label,
                  value: data.byPriority[p.key] ?? 0,
                  barClass: p.bar,
                  badgeClass: p.dot,
                }))}
              />
            </div>

            {/* แยกตามประเภทอุปกรณ์ */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-sm">
              <div className="mb-4">
                <h2 className="font-bold text-[#142B4A] text-sm sm:text-base">สถิติตามประเภทอุปกรณ์</h2>
                <p className="text-xs text-slate-500">กดที่แต่ละแถวเพื่อดูรายการอุปกรณ์ในประเภทนั้น</p>
              </div>
              <HorizontalBarList
                total={data.total}
                defaultBarClass="bg-[#2865B5]"
                onSelect={(item) =>
                  openDrilldown(`ประเภทอุปกรณ์: ${item.label}`, { categoryId: Number(item.key) }, `ทั้งหมด ${item.value} รายการ`)
                }
                items={data.byCategory.map((c) => ({
                  key: String(c.id),
                  label: c.name,
                  value: c.count,
                }))}
              />
            </div>

            {/* แยกตามอาคาร / สถานที่ */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-sm">
              <div className="mb-4">
                <h2 className="font-bold text-[#142B4A] text-sm sm:text-base">สถิติตามอาคาร / สถานที่</h2>
                <p className="text-xs text-slate-500">กดที่แต่ละแถวเพื่อดูรายการแจ้งซ่อมของสถานที่นั้น</p>
              </div>
              <HorizontalBarList
                total={data.total}
                defaultBarClass="bg-indigo-500"
                onSelect={(item) =>
                  openDrilldown(`สถานที่: ${item.label}`, { buildingId: Number(item.key) }, `ทั้งหมด ${item.value} รายการ`)
                }
                items={data.byBuilding.map((b) => ({
                  key: String(b.id),
                  label: b.name,
                  value: b.count,
                }))}
              />
            </div>
          </div>

          {/* ภาระงานช่างซ่อม */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-sm">
            <div className="mb-4">
              <h2 className="font-bold text-[#142B4A] text-sm sm:text-base">สรุปภาระงานของช่างซ่อม</h2>
              <p className="text-xs text-slate-500">กดที่รายชื่อช่างเพื่อดูรายการงานที่ได้รับมอบหมายทั้งหมด</p>
            </div>
            <TechnicianBarChart
              technicians={data.technicians}
              onSelect={(t) =>
                openDrilldown(
                  `งานของช่าง: ${t.fullName}`,
                  { technicianId: t.id },
                  `ทั้งหมด ${t.total} งาน (เสร็จสิ้น ${t.completed}, กำลังดำเนินการ ${t.active})`,
                )
              }
            />
          </div>
        </div>
      )}

      {/* Modal แสดงรายการของสถิติที่คลิก */}
      {drilldown && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4 print:hidden" onClick={() => setDrilldown(null)}>
          <div
            className="bg-white rounded-t-2xl sm:rounded-2xl shadow-xl border border-slate-200 w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-bold text-[#142B4A] text-sm sm:text-base truncate">{drilldown.title}</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {drilldown.loading
                    ? 'กำลังโหลดรายการ...'
                    : drilldown.subtitle || `พบทั้งหมด ${drilldown.items.length} รายการ`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrilldown(null)}
                className="text-slate-400 hover:text-slate-600 text-lg leading-none p-1 shrink-0"
                aria-label="ปิดหน้าต่าง"
              >
                ×
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {drilldown.loading ? (
                <div className="p-8 text-center text-sm text-slate-400">กำลังโหลดข้อมูล...</div>
              ) : drilldown.error ? (
                <div className="p-6 text-center text-sm text-red-600">{drilldown.error}</div>
              ) : drilldown.items.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-400">ไม่มีรายการแจ้งซ่อมในหมวดนี้</div>
              ) : (
                drilldown.items.map((r) => {
                  const tech = r.assignments?.[0]?.technician;
                  return (
                    <Link
                      key={r.id}
                      href={`/repairs/${r.id}`}
                      onClick={() => setDrilldown(null)}
                      className="block px-4 sm:px-5 py-3.5 hover:bg-slate-50 transition"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-[#2865B5] shrink-0">#{r.id}</span>
                            <span className="font-semibold text-sm text-slate-800 break-words">{r.title}</span>
                          </div>
                          <div className="text-xs text-slate-500 mt-1">
                            {r.equipment ? `${r.equipment.code} · ${r.equipment.name}` : 'แจ้งซ่อมสถานที่'} · {formatBuilding(r.building)}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
                            <span>ผู้แจ้ง: {r.requester.fullName}</span>
                            <span>ช่าง: {tech ? tech.fullName : 'ยังไม่มอบหมาย'}</span>
                            <span>{formatDateTime(r.createdAt)}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className={`px-2 py-0.5 rounded text-[11px] font-medium ${PRIORITY_META[r.priority].badge}`}>
                            {PRIORITY_META[r.priority].label}
                          </span>
                          <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${STATUS_META[r.status].badge}`}>
                            {STATUS_META[r.status].label}
                          </span>
                        </div>
                      </div>
                    </Link>
                  );
                })
              )}
            </div>

            <div className="px-4 sm:px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-500">
              <span>{!drilldown.loading && !drilldown.error ? `แสดง ${drilldown.items.length} รายการ` : ''}</span>
              <button
                type="button"
                onClick={() => setDrilldown(null)}
                className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 font-semibold hover:bg-slate-100"
              >
                ปิด
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
