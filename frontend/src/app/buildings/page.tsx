'use client';

import { useCallback, useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import { useAuth } from '@/context/AuthContext';
import { apiFetch, type Building } from '@/lib/api';

export default function BuildingsPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<Building[]>([]);
  const [form, setForm] = useState({ buildingName: '', buildingCode: '', floorNumber: '', roomNumber: '', roomName: '', description: '' });
  const [error, setError] = useState('');

  const load = useCallback(() => {
    if (!user) return;
    apiFetch<Building[]>('/buildings')
      .then(setItems)
      .catch((e) => setError(e instanceof Error ? e.message : 'โหลดข้อมูลไม่สำเร็จ'));
  }, [user]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/buildings', { method: 'POST', body: JSON.stringify(form) });
      setForm({ buildingName: '', buildingCode: '', floorNumber: '', roomNumber: '', roomName: '', description: '' });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ');
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('ต้องการลบข้อมูลอาคาร/ห้องนี้หรือไม่?')) return;
    try {
      await apiFetch(`/buildings/${id}`, { method: 'DELETE' });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ลบไม่สำเร็จ');
    }
  };

  return (
    <AppShell title="ข้อมูลอาคารและห้อง" allowedRoles={['admin']}>
      {error && <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>}

      <form onSubmit={handleAdd} className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-sm mb-6 space-y-3">
        <div className="font-bold text-sm text-[#142B4A]">เพิ่มข้อมูลอาคาร / ห้อง</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <input required placeholder="ชื่ออาคาร *" value={form.buildingName} onChange={(e) => setForm({ ...form, buildingName: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
          <input placeholder="รหัสอาคาร (เช่น SC1)" value={form.buildingCode} onChange={(e) => setForm({ ...form, buildingCode: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
          <input placeholder="ชั้น (เช่น 2)" value={form.floorNumber} onChange={(e) => setForm({ ...form, floorNumber: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
          <input placeholder="หมายเลขห้อง (เช่น 201)" value={form.roomNumber} onChange={(e) => setForm({ ...form, roomNumber: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
          <input placeholder="ชื่อห้อง (เช่น ห้องปฏิบัติการ 1)" value={form.roomName} onChange={(e) => setForm({ ...form, roomName: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
          <button type="submit" className="bg-[#2865B5] hover:bg-[#1f5399] text-white rounded-lg px-4 py-2 text-sm font-semibold">
            + เพิ่มอาคาร/ห้อง
          </button>
        </div>
      </form>

      {/* มุมมองการ์ดสำหรับสมาร์ทโฟน */}
      <div className="md:hidden space-y-3">
        {items.map((b) => (
          <div key={b.id} className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                {b.buildingCode && (
                  <span className="font-mono text-xs bg-blue-50 text-[#2865B5] font-bold px-2 py-0.5 rounded">
                    {b.buildingCode}
                  </span>
                )}
                <span className="font-semibold text-sm text-slate-800">{b.buildingName}</span>
              </div>
              <div className="text-xs text-slate-500">
                ชั้น {b.floorNumber || '-'} · ห้อง {b.roomNumber || '-'} {b.roomName ? `(${b.roomName})` : ''}
              </div>
            </div>
            <button onClick={() => handleDelete(b.id)} className="text-xs text-red-600 hover:underline font-medium shrink-0 py-1 px-2">
              ลบ
            </button>
          </div>
        ))}
      </div>

      <div className="hidden md:block bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[600px]">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <th className="p-3.5">รหัสอาคาร</th>
              <th className="p-3.5">ชื่ออาคาร</th>
              <th className="p-3.5">ชั้น</th>
              <th className="p-3.5">หมายเลขห้อง</th>
              <th className="p-3.5">ชื่อห้อง</th>
              <th className="p-3.5 text-right">จัดการ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {items.map((b) => (
              <tr key={b.id} className="hover:bg-slate-50">
                <td className="p-3.5 font-mono text-xs text-[#2865B5] font-bold">{b.buildingCode || '-'}</td>
                <td className="p-3.5 font-semibold text-slate-800">{b.buildingName}</td>
                <td className="p-3.5 text-slate-600">{b.floorNumber || '-'}</td>
                <td className="p-3.5 text-slate-600">{b.roomNumber || '-'}</td>
                <td className="p-3.5 text-slate-600">{b.roomName || '-'}</td>
                <td className="p-3.5 text-right">
                  <button onClick={() => handleDelete(b.id)} className="text-xs text-red-600 hover:underline font-medium">ลบ</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
