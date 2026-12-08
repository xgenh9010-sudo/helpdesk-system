'use client';

import { useState } from 'react';
import { useAuth } from '@/context/AuthContext';

const DEMO_ACCOUNTS = [
  { label: 'Admin (ผู้ดูแลระบบ)', email: 'admin@university.ac.th' },
  { label: 'Officer (เจ้าหน้าที่)', email: 'officer@university.ac.th' },
  { label: 'Technician (ช่างซ่อม)', email: 'tech@university.ac.th' },
  { label: 'User (ผู้แจ้งซ่อม)', email: 'user@university.ac.th' },
];

export default function LoginPage() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'เข้าสู่ระบบไม่สำเร็จ');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F5F7FB] p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden">
        <div className="bg-white border-b border-slate-200 p-5 sm:p-6 text-center">
          <img src="/logo.png" alt="PSU Learning Resources Center Logo" className="w-56 sm:w-72 max-w-full h-auto object-contain mx-auto mb-3" />
          <h1 className="text-lg sm:text-xl font-bold tracking-wide text-[#142B4A]">ระบบแจ้งซ่อมอุปกรณ์</h1>
          <p className="text-xs text-slate-500 mt-1">Equipment Repair Management System</p>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-3 py-2 rounded-lg">
              {error}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">อีเมล</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@university.ac.th"
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#2865B5]"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">รหัสผ่าน</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#2865B5]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-[#2865B5] hover:bg-[#1f5399] disabled:opacity-60 text-white font-semibold py-2.5 rounded-lg text-sm transition"
          >
            {submitting ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบ'}
          </button>

          {process.env.NODE_ENV !== 'production' && (
            <div className="pt-4 border-t border-slate-200">
              <div className="text-xs text-slate-500 mb-2">บัญชีทดสอบ (รหัสผ่าน: <code className="bg-slate-100 px-1 rounded">password123</code>)</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword('password123');
                    }}
                    className="text-left text-xs px-2.5 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700"
                  >
                    {acc.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
