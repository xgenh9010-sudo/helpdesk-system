'use client';

import { useCallback, useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import { useAuth } from '@/context/AuthContext';
import { apiFetch, ROLE_LABEL, type Department, type UserProfile, type UserRole } from '@/lib/api';

export default function UsersPage() {
  const { user: me } = useAuth();
  const [tab, setTab] = useState<'users' | 'departments'>('users');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [error, setError] = useState('');

  const [uForm, setUForm] = useState({ fullName: '', email: '', password: '', phone: '', role: 'user' as UserRole, departmentId: '' });
  const [dForm, setDForm] = useState({ name: '', description: '' });

  const load = useCallback(() => {
    if (!me) return;
    Promise.all([apiFetch<UserProfile[]>('/users'), apiFetch<Department[]>('/departments')])
      .then(([u, d]) => {
        setUsers(u);
        setDepartments(d);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'โหลดข้อมูลไม่สำเร็จ'));
  }, [me]);

  useEffect(() => {
    load();
  }, [load]);

  const addUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (uForm.phone && !/^\d{10}$/.test(uForm.phone)) {
      setError('เบอร์โทรศัพท์ต้องเป็นตัวเลข 10 หลักเท่านั้น');
      return;
    }
    try {
      await apiFetch('/users', { method: 'POST', body: JSON.stringify(uForm) });
      setUForm({ fullName: '', email: '', password: '', phone: '', role: 'user', departmentId: '' });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'เพิ่มผู้ใช้ไม่สำเร็จ');
    }
  };

  const toggleActive = async (u: UserProfile) => {
    try {
      await apiFetch(`/users/${u.id}`, { method: 'PATCH', body: JSON.stringify({ isActive: !u.isActive }) });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'อัปเดตไม่สำเร็จ');
    }
  };

  const addDept = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/departments', { method: 'POST', body: JSON.stringify(dForm) });
      setDForm({ name: '', description: '' });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'เพิ่มหน่วยงานไม่สำเร็จ');
    }
  };

  const deleteDept = async (id: number) => {
    if (!confirm('ต้องการลบหน่วยงานนี้หรือไม่?')) return;
    try {
      await apiFetch(`/departments/${id}`, { method: 'DELETE' });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ลบไม่สำเร็จ');
    }
  };

  return (
    <AppShell title="จัดการผู้ใช้งานและหน่วยงาน" allowedRoles={['admin']}>
      {error && <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>}

      <div className="flex gap-2 mb-5">
        <button
          onClick={() => setTab('users')}
          className={`px-4 py-2 rounded-lg text-sm font-semibold ${tab === 'users' ? 'bg-[#2865B5] text-white' : 'bg-white border border-slate-200 text-slate-600'}`}
        >
          ผู้ใช้งาน ({users.length})
        </button>
        <button
          onClick={() => setTab('departments')}
          className={`px-4 py-2 rounded-lg text-sm font-semibold ${tab === 'departments' ? 'bg-[#2865B5] text-white' : 'bg-white border border-slate-200 text-slate-600'}`}
        >
          หน่วยงาน ({departments.length})
        </button>
      </div>

      {tab === 'users' ? (
        <div className="space-y-5">
          <form onSubmit={addUser} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3">
            <div className="font-bold text-sm text-[#142B4A]">เพิ่มผู้ใช้งานใหม่</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <input required placeholder="ชื่อ-นามสกุล *" value={uForm.fullName} onChange={(e) => setUForm({ ...uForm, fullName: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
              <input required type="email" placeholder="อีเมล *" value={uForm.email} onChange={(e) => setUForm({ ...uForm, email: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
              <input required type="password" minLength={6} placeholder="รหัสผ่าน (อย่างน้อย 6 ตัว) *" value={uForm.password} onChange={(e) => setUForm({ ...uForm, password: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                pattern="\d{10}"
                title="กรุณากรอกเบอร์โทรศัพท์เป็นตัวเลข 10 หลัก"
                placeholder="เบอร์โทรศัพท์ (10 หลัก)"
                value={uForm.phone}
                onChange={(e) => setUForm({ ...uForm, phone: e.target.value.replace(/\D/g, '').slice(0, 10) })}
                className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
              />
              <select value={uForm.role} onChange={(e) => setUForm({ ...uForm, role: e.target.value as UserRole })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white">
                <option value="user">User (ผู้แจ้งซ่อม)</option>
                <option value="technician">Technician (ช่างซ่อม)</option>
                <option value="officer">Officer (เจ้าหน้าที่)</option>
                <option value="admin">Admin (ผู้ดูแลระบบ)</option>
              </select>
              <select value={uForm.departmentId} onChange={(e) => setUForm({ ...uForm, departmentId: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white">
                <option value="">-- หน่วยงาน --</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <button type="submit" className="bg-[#2865B5] hover:bg-[#1f5399] text-white rounded-lg px-4 py-2 text-sm font-semibold">
              + เพิ่มผู้ใช้งาน
            </button>
          </form>

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[680px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="p-3.5">ชื่อ-นามสกุล</th>
                  <th className="p-3.5">อีเมล / โทร</th>
                  <th className="p-3.5">หน่วยงาน</th>
                  <th className="p-3.5">บทบาท</th>
                  <th className="p-3.5">สถานะ</th>
                  <th className="p-3.5 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="p-3.5 font-semibold text-slate-800">{u.fullName}</td>
                    <td className="p-3.5 text-xs text-slate-600">
                      <div>{u.email}</div>
                      <div className="text-slate-400">{u.phone || '-'}</div>
                    </td>
                    <td className="p-3.5 text-xs text-slate-600">{u.department?.name || '-'}</td>
                    <td className="p-3.5">
                      <span className="px-2 py-0.5 rounded bg-blue-50 text-[#2865B5] text-xs font-semibold">{ROLE_LABEL[u.role]}</span>
                    </td>
                    <td className="p-3.5">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${u.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                        {u.isActive ? 'เปิดใช้งาน' : 'ระงับ'}
                      </span>
                    </td>
                    <td className="p-3.5 text-right">
                      {u.id !== me?.id && (
                        <button onClick={() => toggleActive(u)} className="text-xs text-[#2865B5] hover:underline font-medium">
                          {u.isActive ? 'ระงับบัญชี' : 'เปิดใช้งาน'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <form onSubmit={addDept} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-wrap gap-3">
            <input required placeholder="ชื่อหน่วยงาน *" value={dForm.name} onChange={(e) => setDForm({ ...dForm, name: e.target.value })} className="flex-1 min-w-[200px] border border-slate-300 rounded-lg px-3 py-2 text-sm" />
            <input placeholder="รายละเอียด" value={dForm.description} onChange={(e) => setDForm({ ...dForm, description: e.target.value })} className="flex-1 min-w-[200px] border border-slate-300 rounded-lg px-3 py-2 text-sm" />
            <button type="submit" className="bg-[#2865B5] hover:bg-[#1f5399] text-white rounded-lg px-4 py-2 text-sm font-semibold">
              + เพิ่มหน่วยงาน
            </button>
          </form>
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm divide-y divide-slate-100">
            {departments.map((d) => (
              <div key={d.id} className="p-4 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-sm text-slate-800">{d.name}</div>
                  <div className="text-xs text-slate-400">{d.description || 'ไม่มีคำอธิบาย'}</div>
                </div>
                <button onClick={() => deleteDept(d.id)} className="text-xs text-red-600 hover:underline font-medium">ลบ</button>
              </div>
            ))}
          </div>
        </div>
      )}
    </AppShell>
  );
}
