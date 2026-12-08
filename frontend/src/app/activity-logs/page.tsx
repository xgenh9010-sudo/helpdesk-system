'use client';

import { useEffect, useMemo, useState } from 'react';
import AppShell from '@/components/AppShell';
import { apiFetch, formatDateTime, ROLE_LABEL, UserRole } from '@/lib/api';

interface ActivityLogItem {
  id: number;
  action: string;
  entityType?: string | null;
  entityId?: number | null;
  detail?: string | null;
  ipAddress?: string | null;
  createdAt: string;
  user?: {
    id: number;
    fullName: string;
    email: string;
    role: UserRole;
  } | null;
}

const ACTION_META: Record<string, { label: string; badgeClass: string }> = {
  login: {
    label: 'เข้าสู่ระบบ',
    badgeClass: 'bg-sky-50 text-sky-700 border border-sky-200',
  },
  logout: {
    label: 'ออกจากระบบ',
    badgeClass: 'bg-slate-100 text-slate-700 border border-slate-300',
  },
  site_visit: {
    label: 'เปิดหน้าเว็บ',
    badgeClass: 'bg-purple-50 text-purple-700 border border-purple-200',
  },
  repair_work_log: {
    label: 'บันทึกการซ่อม',
    badgeClass: 'bg-amber-50 text-amber-700 border border-amber-200',
  },
  repair_complete: {
    label: 'ปิดงานซ่อม',
    badgeClass: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  },
  create: {
    label: 'เพิ่มข้อมูล',
    badgeClass: 'bg-teal-50 text-teal-700 border border-teal-200',
  },
  update: {
    label: 'แก้ไขข้อมูล',
    badgeClass: 'bg-indigo-50 text-indigo-700 border border-indigo-200',
  },
  delete: {
    label: 'ลบข้อมูล',
    badgeClass: 'bg-rose-50 text-rose-700 border border-rose-200',
  },
  export: {
    label: 'ส่งออกรายงาน',
    badgeClass: 'bg-cyan-50 text-cyan-700 border border-cyan-200',
  },
};

const QUICK_ACTIONS = [
  { key: 'all', label: 'ทั้งหมด' },
  { key: 'login', label: 'เข้าสู่ระบบ' },
  { key: 'logout', label: 'ออกจากระบบ' },
  { key: 'site_visit', label: 'เปิดหน้าเว็บ' },
  { key: 'repair_work_log', label: 'บันทึกการซ่อม' },
  { key: 'repair_complete', label: 'ปิดงานซ่อม' },
];

type DateRangeKey = 'all' | 'today' | '7d' | '30d';

function getActionMeta(action: string) {
  return (
    ACTION_META[action] ?? {
      label: action,
      badgeClass: 'bg-slate-100 text-slate-700 border border-slate-200',
    }
  );
}

export default function ActivityLogsPage() {
  const [logs, setLogs] = useState<ActivityLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');
  const [dateRange, setDateRange] = useState<DateRangeKey>('all');
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [selectedLog, setSelectedLog] = useState<ActivityLogItem | null>(null);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiFetch<ActivityLogItem[]>('/reports/activity-logs?limit=300');
      setLogs(Array.isArray(data) ? data : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'โหลดข้อมูลประวัติการใช้งานไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const summary = useMemo(() => {
    let logins = 0;
    let visits = 0;
    let workLogs = 0;
    let completes = 0;
    for (const log of logs) {
      if (log.action === 'login') logins += 1;
      else if (log.action === 'site_visit') visits += 1;
      else if (log.action === 'repair_work_log') workLogs += 1;
      else if (log.action === 'repair_complete') completes += 1;
    }
    return {
      total: logs.length,
      logins,
      visits,
      workLogs,
      completes,
    };
  }, [logs]);

  const selectedUserName = useMemo(() => {
    if (!selectedUserId) return null;
    return logs.find((l) => l.user?.id === selectedUserId)?.user?.fullName ?? `ผู้ใช้ #${selectedUserId}`;
  }, [logs, selectedUserId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const sevenDaysAgo = now.getTime() - 7 * 24 * 60 * 60 * 1000;
    const thirtyDaysAgo = now.getTime() - 30 * 24 * 60 * 60 * 1000;

    return logs.filter((log) => {
      if (actionFilter !== 'all' && log.action !== actionFilter) return false;
      if (roleFilter !== 'all' && log.user?.role !== roleFilter) return false;
      if (selectedUserId !== null && log.user?.id !== selectedUserId) return false;

      if (dateRange !== 'all') {
        const ts = new Date(log.createdAt).getTime();
        if (dateRange === 'today' && ts < startOfToday) return false;
        if (dateRange === '7d' && ts < sevenDaysAgo) return false;
        if (dateRange === '30d' && ts < thirtyDaysAgo) return false;
      }

      if (!q) return true;
      return (
        (log.user?.fullName ?? '').toLowerCase().includes(q) ||
        (log.user?.email ?? '').toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        getActionMeta(log.action).label.toLowerCase().includes(q) ||
        (log.detail ?? '').toLowerCase().includes(q) ||
        (log.ipAddress ?? '').toLowerCase().includes(q)
      );
    });
  }, [logs, search, actionFilter, roleFilter, dateRange, selectedUserId]);

  const hasActiveFilter =
    search.trim() !== '' ||
    actionFilter !== 'all' ||
    roleFilter !== 'all' ||
    dateRange !== 'all' ||
    selectedUserId !== null;

  const clearFilters = () => {
    setSearch('');
    setActionFilter('all');
    setRoleFilter('all');
    setDateRange('all');
    setSelectedUserId(null);
  };

  return (
    <AppShell title="ประวัติการใช้งานระบบ (Log)">
      <div className="space-y-4">
        {/* Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <div className="text-xs text-slate-500">รายการทั้งหมด</div>
            <div className="mt-1 text-2xl font-bold text-[#142B4A]">{summary.total}</div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <div className="text-xs text-slate-500">เข้าสู่ระบบ</div>
            <div className="mt-1 text-2xl font-bold text-sky-700">{summary.logins}</div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <div className="text-xs text-slate-500">เปิดหน้าเว็บ</div>
            <div className="mt-1 text-2xl font-bold text-purple-700">{summary.visits}</div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <div className="text-xs text-slate-500">บันทึกการซ่อม</div>
            <div className="mt-1 text-2xl font-bold text-amber-700">{summary.workLogs}</div>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <div className="text-xs text-slate-500">ปิดงานซ่อม</div>
            <div className="mt-1 text-2xl font-bold text-emerald-700">{summary.completes}</div>
          </div>
        </div>

        {/* Header & Easy Filters */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-[#142B4A]">บันทึกการเข้าสู่ระบบและการทำรายการ</h2>
              <p className="text-xs text-slate-500">
                ติดตามการเข้าใช้งานและกิจกรรมของผู้ใช้ทั้งหมด (คลิกชื่อผู้ใช้ในตารางเพื่อดูเฉพาะคนนั้นได้)
              </p>
            </div>
            <div className="flex items-center gap-2">
              {hasActiveFilter && (
                <button
                  onClick={clearFilters}
                  className="px-3 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer transition-colors"
                >
                  ล้างตัวกรอง
                </button>
              )}
              <button
                onClick={() => void load()}
                disabled={loading}
                className="px-3.5 py-1.5 text-sm font-medium bg-[#142B4A] text-white rounded-lg hover:bg-[#1e3f6e] disabled:opacity-60 cursor-pointer transition-colors"
              >
                {loading ? 'กำลังโหลด...' : 'รีเฟรช'}
              </button>
            </div>
          </div>

          {/* Quick Action Chips */}
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
            <span className="text-xs text-slate-500 mr-1">กรองด่วน:</span>
            {QUICK_ACTIONS.map((item) => {
              const active = actionFilter === item.key;
              return (
                <button
                  key={item.key}
                  onClick={() => setActionFilter(item.key)}
                  className={`px-3 py-1 rounded-full text-xs font-medium cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#142B4A] text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {/* Search + Date + Role */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาชื่อผู้ใช้, อีเมล, หน้าที่เปิด, รายละเอียด..."
              className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#142B4A]/20"
            />
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as DateRangeKey)}
              className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#142B4A]/20"
            >
              <option value="all">ช่วงเวลา: ทั้งหมด</option>
              <option value="today">วันนี้</option>
              <option value="7d">7 วันล่าสุด</option>
              <option value="30d">30 วันล่าสุด</option>
            </select>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#142B4A]/20"
            >
              <option value="all">บทบาท: ทั้งหมด</option>
              {Object.entries(ROLE_LABEL).map(([role, label]) => (
                <option key={role} value={role}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          {/* Active user filter chip + count */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <div>
              แสดง <span className="font-semibold text-slate-700">{filtered.length}</span> จาก{' '}
              <span className="font-semibold text-slate-700">{logs.length}</span> รายการ
            </div>
            {selectedUserName && (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                <span>กำลังดูเฉพาะ: {selectedUserName}</span>
                <button
                  onClick={() => setSelectedUserId(null)}
                  className="hover:text-blue-900 font-bold cursor-pointer"
                  aria-label="ล้างตัวกรองผู้ใช้"
                >
                  ×
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Error Banner */}
        {error && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 flex flex-wrap items-center justify-between gap-2">
            <span>{error}</span>
            <button
              onClick={() => void load()}
              className="px-3 py-1 text-xs font-medium bg-red-600 text-white rounded-lg hover:bg-red-700 cursor-pointer"
            >
              ลองใหม่
            </button>
          </div>
        )}

        {/* Table */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          {loading ? (
            <div className="p-10 text-center text-sm text-slate-500">กำลังโหลดข้อมูลประวัติการใช้งาน...</div>
          ) : filtered.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              {logs.length === 0 ? 'ยังไม่มีข้อมูลประวัติการใช้งาน' : 'ไม่พบข้อมูลที่ตรงกับเงื่อนไขการค้นหา'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-slate-600 text-xs uppercase border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3">วันเวลา</th>
                    <th className="px-4 py-3">ผู้ใช้งาน</th>
                    <th className="px-4 py-3">บทบาท</th>
                    <th className="px-4 py-3">กิจกรรม</th>
                    <th className="px-4 py-3">รายละเอียด</th>
                    <th className="px-4 py-3 text-right">เพิ่มเติม</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((log) => {
                    const meta = getActionMeta(log.action);
                    return (
                      <tr key={log.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-600">
                          {formatDateTime(log.createdAt)}
                        </td>
                        <td className="px-4 py-3">
                          {log.user ? (
                            <button
                              type="button"
                              onClick={() => setSelectedUserId(log.user!.id)}
                              className="text-left group cursor-pointer"
                              title="คลิกเพื่อดูเฉพาะผู้ใช้นี้"
                            >
                              <div className="font-medium text-slate-800 group-hover:text-[#142B4A] group-hover:underline">
                                {log.user.fullName}
                              </div>
                              <div className="text-xs text-slate-500">{log.user.email}</div>
                            </button>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                          {log.user?.role ? ROLE_LABEL[log.user.role] : '-'}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          <div>{log.detail || '-'}</div>
                          {log.entityType && log.entityId && (
                            <div className="text-xs text-slate-400 mt-0.5">
                              {log.entityType} #{log.entityId}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedLog(log)}
                            className="px-2.5 py-1 text-xs font-medium text-[#142B4A] bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer transition-colors"
                          >
                            ดูรายละเอียด
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Activity Detail Modal */}
      {selectedLog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setSelectedLog(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-lg text-[#142B4A]">รายละเอียดกิจกรรม</h3>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="text-slate-400 hover:text-slate-600 text-xl leading-none cursor-pointer"
                aria-label="ปิด"
              >
                ×
              </button>
            </div>
            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">วันเวลา:</span>
                <span className="font-medium text-slate-800">{formatDateTime(selectedLog.createdAt)}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">ผู้ใช้งาน:</span>
                <span className="font-medium text-slate-800">{selectedLog.user?.fullName || '-'}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">อีเมล:</span>
                <span className="text-slate-700">{selectedLog.user?.email || '-'}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">บทบาท:</span>
                <span className="text-slate-700">
                  {selectedLog.user?.role ? ROLE_LABEL[selectedLog.user.role] : '-'}
                </span>
              </div>
              <div className="flex justify-between gap-4 items-center">
                <span className="text-slate-500">กิจกรรม:</span>
                <span
                  className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${getActionMeta(selectedLog.action).badgeClass}`}
                >
                  {getActionMeta(selectedLog.action).label}
                </span>
              </div>
              <div className="pt-2 border-t border-slate-100">
                <div className="text-slate-500 mb-1">รายละเอียด:</div>
                <div className="p-3 rounded-lg bg-slate-50 text-slate-800">
                  {selectedLog.detail || '-'}
                </div>
              </div>
            </div>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="px-4 py-1.5 text-sm font-medium bg-[#142B4A] text-white rounded-lg hover:bg-[#1e3f6e] cursor-pointer"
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
