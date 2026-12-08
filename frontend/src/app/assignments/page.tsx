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
  type UserProfile,
} from '@/lib/api';

export default function AssignmentsPage() {
  const { user } = useAuth();
  const [requests, setRequests] = useState<RepairRequestItem[]>([]);
  const [techs, setTechs] = useState<UserProfile[]>([]);
  const [selectedTech, setSelectedTech] = useState<Record<number, string>>({});
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(() => {
    if (!user) return;
    Promise.all([
      apiFetch<RepairRequestItem[]>('/repairs'),
      apiFetch<UserProfile[]>('/users?role=technician'),
    ])
      .then(([reqs, t]) => {
        setRequests(reqs.filter((r) => ['pending', 'approved', 'assigned', 'in_progress'].includes(r.status)));
        setTechs(t);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'โหลดข้อมูลไม่สำเร็จ'));
  }, [user]);

  useEffect(() => {
    load();
  }, [load]);

  const assign = async (id: number) => {
    const techId = selectedTech[id];
    if (!techId) return;
    setBusyId(id);
    setError('');
    try {
      await apiFetch(`/repairs/${id}/assign`, {
        method: 'POST',
        body: JSON.stringify({ technicianId: Number(techId), note: notes[id] || '' }),
      });
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'มอบหมายงานไม่สำเร็จ');
    } finally {
      setBusyId(null);
    }
  };

  const reject = async (id: number) => {
    const reason = window.prompt('กรุณาระบุเหตุผลที่ปฏิเสธคำร้อง:');
    if (!reason || !reason.trim()) return;
    setBusyId(id);
    setError('');
    try {
      await apiFetch(`/repairs/${id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ note: reason.trim() }),
      });
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'ปฏิเสธคำร้องไม่สำเร็จ');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AppShell title="ตรวจสอบคำร้อง & มอบหมายงานซ่อม" allowedRoles={['officer', 'admin']}>
      {error && <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>}

      <div className="space-y-4">
        {requests.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-slate-400 text-sm">
            ไม่มีคำร้องที่รอมอบหมายงานในขณะนี้
          </div>
        ) : (
          requests.map((r) => {
            const currentTech = r.assignments[0]?.technician;
            return (
              <div key={r.id} className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/repairs/${r.id}`} className="font-mono font-bold text-sm text-[#2865B5] hover:underline">
                      #{r.id}
                    </Link>
                    <span className="font-bold text-slate-800 break-words">{r.title}</span>
                    <span className={`px-2 py-0.5 rounded text-xs font-medium ${PRIORITY_META[r.priority].badge}`}>
                      {PRIORITY_META[r.priority].label}
                    </span>
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${STATUS_META[r.status].badge}`}>
                      {STATUS_META[r.status].label}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">{r.description}</p>
                  <div className="text-xs text-slate-400">
                    {r.equipment ? `${r.equipment.code} ${r.equipment.name}` : 'แจ้งซ่อมสถานที่'} · {formatBuilding(r.building)} · ผู้แจ้ง: {r.requester.fullName} · {formatDateTime(r.createdAt)}
                  </div>
                  {currentTech && (
                    <div className="text-xs text-purple-700 font-medium">ช่างปัจจุบัน: {currentTech.fullName}</div>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full lg:w-auto lg:min-w-[420px]">
                  <select
                    value={selectedTech[r.id] || ''}
                    onChange={(e) => setSelectedTech((p) => ({ ...p, [r.id]: e.target.value }))}
                    className="w-full sm:flex-1 sm:min-w-[160px] border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    <option value="">-- เลือกช่าง --</option>
                    {techs.map((t) => (
                      <option key={t.id} value={t.id}>{t.fullName}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={notes[r.id] || ''}
                    onChange={(e) => setNotes((p) => ({ ...p, [r.id]: e.target.value }))}
                    placeholder="หมายเหตุ"
                    className="w-full sm:w-36 border border-slate-300 rounded-lg px-2.5 py-2 text-sm"
                  />
                  <div className="flex gap-2">
                    <button
                      disabled={busyId === r.id || !selectedTech[r.id]}
                      onClick={() => assign(r.id)}
                      className="flex-1 sm:flex-none px-4 py-2 rounded-lg bg-[#2865B5] hover:bg-[#1f5399] disabled:opacity-50 text-white text-xs font-semibold"
                    >
                      มอบหมาย
                    </button>
                    {(r.status === 'pending' || r.status === 'approved') && (
                      <button
                        disabled={busyId === r.id}
                        onClick={() => reject(r.id)}
                        className="flex-1 sm:flex-none px-3 py-2 rounded-lg bg-red-50 text-red-600 border border-red-200 hover:bg-red-100 text-xs font-semibold"
                      >
                        ปฏิเสธ
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </AppShell>
  );
}
