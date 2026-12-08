'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { apiFetch, formatDateTime, ROLE_LABEL, type NotificationItem, type UserRole } from '@/lib/api';

interface MenuItem {
  href: string;
  label: string;
  roles: UserRole[];
  icon: string;
}

const MENU: MenuItem[] = [
  { href: '/', label: 'Dashboard', roles: ['admin', 'officer', 'technician', 'user'], icon: 'M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zm10 0a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zm10 0a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z' },
  { href: '/repairs/new', label: 'แจ้งซ่อม', roles: ['user', 'officer', 'admin'], icon: 'M12 4v16m8-8H4' },
  { href: '/repairs', label: 'รายการแจ้งซ่อม', roles: ['admin', 'officer', 'technician', 'user'], icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2' },
  { href: '/assignments', label: 'ตรวจสอบ & มอบหมายงาน', roles: ['officer', 'admin'], icon: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z' },
  { href: '/equipment/scan', label: 'สแกน QR / Barcode', roles: ['admin', 'officer', 'technician'], icon: 'M3 7V5a2 2 0 012-2h2M17 3h2a2 2 0 012 2v2m0 10v2a2 2 0 01-2 2h-2M7 21H5a2 2 0 01-2-2v-2M7 7h3v3H7V7zm7 0h3v3h-3V7zm-7 7h3v3H7v-3zm7 0h3v3h-3v-3z' },
  { href: '/equipment', label: 'ทะเบียนอุปกรณ์', roles: ['admin', 'officer'], icon: 'M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z' },
  { href: '/buildings', label: 'อาคาร / สถานที่', roles: ['admin'], icon: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4' },
  { href: '/users', label: 'ผู้ใช้ & หน่วยงาน', roles: ['admin'], icon: 'M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z' },
  { href: '/reports', label: 'รายงานและสถิติ', roles: ['admin', 'officer'], icon: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z' },
  { href: '/activity-logs', label: 'ประวัติการใช้งาน (Log)', roles: ['admin'], icon: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
];

export default function AppShell({
  title,
  allowedRoles,
  children,
}: {
  title: string;
  allowedRoles?: UserRole[];
  children: React.ReactNode;
}) {
  const { user, loading, logout } = useAuth();

  const handleLogout = useCallback(() => {
    if (user) {
      apiFetch('/reports/visit', {
        method: 'POST',
        body: JSON.stringify({
          action: 'logout',
          detail: `${user.fullName} ออกจากระบบ`,
        }),
      }).catch(() => {});
    }
    logout();
  }, [user, logout]);
  const router = useRouter();
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [notifs, setNotifs] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const notifRef = useRef<HTMLDivElement | null>(null);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);

  // Modal เปลี่ยนรหัสผ่าน
  const [pwdOpen, setPwdOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwdError, setPwdError] = useState('');
  const [pwdSuccess, setPwdSuccess] = useState('');
  const [pwdBusy, setPwdBusy] = useState(false);

  const loadNotifications = useCallback(() => {
    if (!user) return;
    apiFetch<{ items: NotificationItem[]; unreadCount: number }>('/notifications')
      .then((res) => {
        setNotifs(res.items);
        setUnread(res.unreadCount);
      })
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    if (!loading && !user) router.replace('/login');
  }, [loading, user, router]);

  // บันทึกการเข้าใช้งานแต่ละหน้าเมื่อเปลี่ยนหน้า
  const lastLoggedPathRef = useRef<string | null>(null);
  useEffect(() => {
    if (!user || !pathname) return;
    if (lastLoggedPathRef.current === pathname) return;
    lastLoggedPathRef.current = pathname;
    apiFetch('/reports/visit', {
      method: 'POST',
      body: JSON.stringify({ path: pathname }),
    }).catch(() => {});
  }, [user, pathname]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications, pathname]);

  // อัปเดตการแจ้งเตือนอัตโนมัติทุก 30 วินาที
  useEffect(() => {
    if (!user) return;
    const timer = setInterval(loadNotifications, 30_000);
    return () => clearInterval(timer);
  }, [user, loadNotifications]);

  // ปิด dropdown เมื่อคลิกข้างนอก
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const openChangePasswordModal = () => {
    setPwdError('');
    setPwdSuccess('');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setAccountMenuOpen(false);
    setSidebarOpen(false);
    setPwdOpen(true);
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdError('');
    setPwdSuccess('');
    if (newPassword.length < 8) {
      setPwdError('รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdError('ยืนยันรหัสผ่านใหม่ไม่ตรงกัน');
      return;
    }
    setPwdBusy(true);
    try {
      const res = await apiFetch<{ message: string }>('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setPwdSuccess(res.message || 'เปลี่ยนรหัสผ่านสำเร็จ');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setPwdError(err instanceof Error ? err.message : 'เปลี่ยนรหัสผ่านไม่สำเร็จ');
    } finally {
      setPwdBusy(false);
    }
  };

  const markRead = async (n: NotificationItem) => {
    if (!n.isRead) {
      await apiFetch(`/notifications/${n.id}/read`, { method: 'PATCH' }).catch(() => {});
      loadNotifications();
    }
    setNotifOpen(false);
    if (n.requestId) router.push(`/repairs/${n.requestId}`);
  };

  const markAllRead = async () => {
    await apiFetch('/notifications/read-all', { method: 'POST' }).catch(() => {});
    loadNotifications();
  };

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F7FB]">
        <div className="text-slate-500 text-sm">กำลังโหลดระบบ...</div>
      </div>
    );
  }

  const visibleMenu = MENU.filter((m) => m.roles.includes(user.role));
  const forbidden = allowedRoles && !allowedRoles.includes(user.role);

  return (
    <div className="min-h-screen flex bg-[#F5F7FB]">
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar ด้านซ้าย */}
      <aside
        className={`fixed lg:sticky lg:top-0 lg:h-screen inset-y-0 left-0 z-40 w-64 shrink-0 bg-[#142B4A] text-white flex flex-col shadow-xl transform transition-transform duration-200 print:hidden ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="p-4 border-b border-white/10 space-y-2 relative">
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden absolute top-3 right-3 p-1.5 rounded-lg text-blue-200 hover:text-white hover:bg-white/10"
            aria-label="ปิดเมนู"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
          <img src="/logo-white.png" alt="PSU Learning Resources Center Logo" className="w-full max-w-[190px] sm:max-w-[210px] h-auto object-contain drop-shadow-md" />
          <div>
            <div className="font-bold text-xs tracking-wide text-blue-100">EQUIPMENT REPAIR</div>
            <div className="text-[11px] text-blue-200/80">ระบบแจ้งซ่อมอุปกรณ์</div>
          </div>
        </div>

        <div className="px-4 pt-4 pb-2 text-[11px] font-semibold text-blue-200/60 uppercase tracking-wider">
          เมนูหลัก ({ROLE_LABEL[user.role]})
        </div>

        <nav className="flex-1 px-3 space-y-1 overflow-y-auto">
          {visibleMenu.map((item) => {
            const active =
              item.href === '/'
                ? pathname === '/'
                : item.href === '/repairs'
                  ? pathname === '/repairs' || (pathname.startsWith('/repairs/') && pathname !== '/repairs/new')
                  : item.href === '/equipment'
                    ? pathname === '/equipment'
                    : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition ${
                  active ? 'bg-[#2865B5] text-white shadow-sm' : 'text-blue-100 hover:bg-white/10'
                }`}
              >
                <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={item.icon} />
                </svg>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 text-xs text-blue-200/80 space-y-3">
          <div>
            <div className="font-semibold text-white truncate">{user.fullName}</div>
            <div className="truncate">{user.department?.name || ROLE_LABEL[user.role]}</div>
          </div>
          <div className="grid grid-cols-2 gap-2 md:hidden">
            <button
              type="button"
              onClick={openChangePasswordModal}
              className="px-2.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-medium text-center"
            >
              เปลี่ยนรหัสผ่าน
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="px-2.5 py-2 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-100 text-[11px] font-medium text-center"
            >
              ออกจากระบบ
            </button>
          </div>
        </div>
      </aside>

      {/* Topbar + เนื้อหาตรงกลาง */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 sm:h-16 bg-white border-b border-slate-200 px-3 sm:px-4 lg:px-6 flex items-center justify-between gap-2 sticky top-0 z-20 print:hidden">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 -ml-1 rounded-lg text-slate-600 hover:bg-slate-100 shrink-0"
              aria-label="เปิดเมนู"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <h1 className="text-base sm:text-lg font-bold text-[#142B4A] truncate">{title}</h1>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {/* กระดิ่งแจ้งเตือน */}
            <div ref={notifRef} className="relative">
              <button
                onClick={() => {
                  setAccountMenuOpen(false);
                  setNotifOpen((v) => !v);
                }}
                className="relative p-2 rounded-lg text-slate-600 hover:bg-slate-100"
                aria-label="การแจ้งเตือน"
              >
                <svg className="w-5 h-5 sm:w-6 sm:h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                </svg>
                {unread > 0 && (
                  <span className="absolute top-0.5 right-0.5 bg-red-500 text-white text-[10px] font-bold rounded-full min-w-[16px] h-[16px] px-1 flex items-center justify-center">
                    {unread}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 top-16 sm:top-auto sm:mt-2 sm:w-80 bg-white rounded-xl shadow-lg border border-slate-200 z-50 overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between">
                    <span className="font-semibold text-sm text-[#142B4A]">การแจ้งเตือน</span>
                    {unread > 0 && (
                      <button onClick={markAllRead} className="text-xs text-[#2865B5] hover:underline">
                        อ่านทั้งหมด
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {notifs.length === 0 ? (
                      <div className="p-6 text-center text-sm text-slate-400">ไม่มีการแจ้งเตือน</div>
                    ) : (
                      notifs.map((n) => (
                        <button
                          key={n.id}
                          onClick={() => markRead(n)}
                          className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition ${n.isRead ? 'opacity-65' : 'bg-blue-50/40'}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[#142B4A]">{n.title}</span>
                            {!n.isRead && <span className="w-2 h-2 rounded-full bg-[#2865B5] shrink-0" />}
                          </div>
                          <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">{n.message}</p>
                          <p className="text-[11px] text-slate-400 mt-1">{formatDateTime(n.createdAt)}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <span className="hidden md:inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-700">
              {ROLE_LABEL[user.role]}
            </span>

            <button
              type="button"
              onClick={openChangePasswordModal}
              className="hidden md:inline-flex px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 text-slate-600 hover:bg-slate-100"
            >
              เปลี่ยนรหัสผ่าน
            </button>

            <button
              onClick={handleLogout}
              className="hidden md:inline-flex px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 text-slate-600 hover:bg-slate-100"
            >
              ออกจากระบบ
            </button>

            {/* เมนูบัญชีบนมือถือ */}
            <div ref={accountMenuRef} className="relative md:hidden">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen(false);
                  setAccountMenuOpen((v) => !v);
                }}
                className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 flex items-center gap-1"
                aria-label="เมนูบัญชีผู้ใช้"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.121 17.804A13.937 13.937 0 0112 16c2.5 0 4.847.655 6.879 1.804M15 10a3 3 0 11-6 0 3 3 0 016 0zm6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </button>

              {accountMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-lg border border-slate-200 z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/70">
                    <div className="text-xs font-bold text-[#142B4A] truncate">{user.fullName}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{ROLE_LABEL[user.role]}</div>
                  </div>
                  <div className="p-1.5 space-y-1">
                    <button
                      type="button"
                      onClick={openChangePasswordModal}
                      className="w-full text-left px-3 py-2 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      เปลี่ยนรหัสผ่าน
                    </button>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full text-left px-3 py-2 rounded-lg text-xs font-medium text-red-600 hover:bg-red-50"
                    >
                      ออกจากระบบ
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-3.5 sm:p-4 lg:p-6 max-w-7xl w-full mx-auto min-w-0">
          {forbidden ? (
            <div className="bg-white rounded-xl border border-red-200 p-8 text-center">
              <div className="text-red-600 font-bold text-lg">ไม่มีสิทธิ์เข้าถึงหน้านี้</div>
              <p className="text-slate-500 text-sm mt-1">บัญชีของคุณ ({ROLE_LABEL[user.role]}) ไม่ได้รับอนุญาตให้ใช้งานส่วนนี้</p>
              <Link href="/" className="inline-block mt-4 px-4 py-2 bg-[#2865B5] text-white rounded-lg text-sm font-medium">
                กลับหน้าหลัก
              </Link>
            </div>
          ) : (
            children
          )}
        </main>
      </div>

      {/* Modal เปลี่ยนรหัสผ่าน */}
      {pwdOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:hidden">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-bold text-[#142B4A] text-sm">เปลี่ยนรหัสผ่าน</h2>
              <button
                type="button"
                onClick={() => setPwdOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-lg leading-none"
                aria-label="ปิดหน้าต่าง"
              >
                ×
              </button>
            </div>
            <form onSubmit={handleChangePassword} className="p-5 space-y-3.5">
              {pwdError && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">{pwdError}</div>
              )}
              {pwdSuccess && (
                <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs">{pwdSuccess}</div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">รหัสผ่านปัจจุบัน</label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">รหัสผ่านใหม่ (อย่างน้อย 8 ตัวอักษร)</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">ยืนยันรหัสผ่านใหม่</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPwdOpen(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 text-slate-600 text-xs font-semibold hover:bg-slate-50"
                >
                  ปิด
                </button>
                <button
                  type="submit"
                  disabled={pwdBusy}
                  className="px-4 py-2 rounded-lg bg-[#2865B5] hover:bg-[#1f5399] disabled:opacity-50 text-white text-xs font-semibold"
                >
                  {pwdBusy ? 'กำลังบันทึก...' : 'บันทึกรหัสผ่าน'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
