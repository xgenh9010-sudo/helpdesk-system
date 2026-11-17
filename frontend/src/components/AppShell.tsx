'use client';

import { useCallback, useEffect, useState } from 'react';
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
  const router = useRouter();
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifs, setNotifs] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);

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

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications, pathname]);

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
        className={`fixed lg:static inset-y-0 left-0 z-40 w-64 bg-[#142B4A] text-white flex flex-col shadow-xl transform transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="p-4 border-b border-white/10 space-y-2">
          <img src="/logo-white.png" alt="PSU Learning Resources Center Logo" className="w-full max-w-[210px] h-auto object-contain drop-shadow-md" />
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

        <div className="p-4 border-t border-white/10 text-xs text-blue-200/80">
          <div className="font-semibold text-white truncate">{user.fullName}</div>
          <div className="truncate">{user.department?.name || ROLE_LABEL[user.role]}</div>
        </div>
      </aside>

      {/* Topbar + เนื้อหาตรงกลาง */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="เปิดเมนู"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <h1 className="text-lg font-bold text-[#142B4A] truncate">{title}</h1>
          </div>

          <div className="flex items-center gap-3">
            {/* กระดิ่งแจ้งเตือน */}
            <div className="relative">
              <button
                onClick={() => setNotifOpen((v) => !v)}
                className="relative p-2 rounded-lg text-slate-600 hover:bg-slate-100"
                aria-label="การแจ้งเตือน"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                </svg>
                {unread > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 bg-red-500 text-white text-[10px] font-bold rounded-full min-w-[18px] h-[18px] px-1 flex items-center justify-center">
                    {unread}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl shadow-lg border border-slate-200 z-50 overflow-hidden">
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

            <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-700">
              {ROLE_LABEL[user.role]}
            </span>

            <button
              onClick={logout}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 text-slate-600 hover:bg-slate-100"
            >
              ออกจากระบบ
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-7xl w-full mx-auto">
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
    </div>
  );
}
