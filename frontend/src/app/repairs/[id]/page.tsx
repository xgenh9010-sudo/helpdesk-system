'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import { useAuth } from '@/context/AuthContext';
import {
  API_URL,
  apiFetch,
  formatBuilding,
  formatDateTime,
  PRIORITY_META,
  STATUS_META,
  type RepairRequestItem,
  type UserProfile,
} from '@/lib/api';

export default function RepairDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [item, setItem] = useState<RepairRequestItem | null>(null);
  const [techs, setTechs] = useState<UserProfile[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // ฟอร์มการทำงานตามสิทธิ์
  const [assignTechId, setAssignTechId] = useState('');
  const [assignNote, setAssignNote] = useState('');
  const [rejectNote, setRejectNote] = useState('');
  const [cancelNote, setCancelNote] = useState('');
  const [workDesc, setWorkDesc] = useState('');
  const [laborCost, setLaborCost] = useState('');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  const load = useCallback(() => {
    if (!user || !id) return;
    apiFetch<RepairRequestItem>(`/repairs/${id}`)
      .then(setItem)
      .catch((e) => setError(e instanceof Error ? e.message : 'ไม่พบข้อมูลคำร้อง'));
  }, [user, id]);

  useEffect(() => {
    load();
    if (user && (user.role === 'officer' || user.role === 'admin')) {
      apiFetch<UserProfile[]>('/users?role=technician').then(setTechs).catch(() => {});
    }
  }, [load, user]);

  const act = async (path: string, body: object = {}) => {
    setBusy(true);
    setError('');
    try {
      const updated = await apiFetch<RepairRequestItem>(path, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      setItem(updated);
      setWorkDesc('');
      setLaborCost('');
      setAssignNote('');
      setRejectNote('');
      setCancelNote('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'ดำเนินการไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!item || user?.role !== 'admin') return;
    if (!window.confirm(`ต้องการลบคำร้อง #${item.id} ถาวรหรือไม่?\nประวัติการซ่อมและรูปภาพแนบทั้งหมดของคำร้องนี้จะถูกลบด้วย`)) return;
    setBusy(true);
    setError('');
    try {
      await apiFetch(`/repairs/${item.id}`, { method: 'DELETE' });
      router.replace('/repairs');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'ลบคำร้องไม่สำเร็จ');
      setBusy(false);
    }
  };

  if (!item) {
    return (
      <AppShell title={`รายละเอียดคำร้อง #${id}`}>
        {error ? (
          <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-xl text-sm">{error}</div>
        ) : (
          <div className="p-8 text-center text-slate-400 text-sm">กำลังโหลด...</div>
        )}
      </AppShell>
    );
  }

  const isStaff = user?.role === 'officer' || user?.role === 'admin';
  const isTech = user?.role === 'technician';
  const isRequester = user?.id === item.requesterId;
  const currentTech = item.assignments[0]?.technician;

  return (
    <AppShell title={`คำร้องแจ้งซ่อม #${item.id}`}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link href="/repairs" className="text-xs text-[#2865B5] hover:underline font-medium">
          ← กลับหน้ารายการแจ้งซ่อม
        </Link>
        <div className="flex items-center gap-2">
          {user?.role === 'admin' && (
            <button
              type="button"
              disabled={busy}
              onClick={handleDelete}
              className="px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 disabled:opacity-50 text-red-700 text-xs font-semibold"
            >
              ลบคำร้องนี้
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold"
          >
            พิมพ์ใบแจ้งซ่อม
          </button>
        </div>
      </div>

      {/* หัวเอกสารสำหรับตอนพิมพ์ */}
      <div className="hidden print:block mb-4 border-b border-slate-300 pb-3">
        <div className="text-lg font-bold text-[#142B4A]">ใบแจ้งซ่อมอุปกรณ์ #{item.id}</div>
        <div className="text-xs text-slate-600 mt-0.5">ระบบแจ้งซ่อมอุปกรณ์ (Equipment Repair Management System)</div>
      </div>

      {error && <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
        {/* คอลัมน์ซ้าย: รายละเอียด + รูป + บันทึกการซ่อม */}
        <div className="lg:col-span-2 space-y-4 sm:space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-bold text-[#142B4A] break-words">{item.title}</h2>
                <p className="text-xs text-slate-500 mt-1">
                  แจ้งโดย {item.requester.fullName}
                  {item.requester.department?.name ? ` (${item.requester.department.name})` : ''} · {formatDateTime(item.createdAt)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`px-2.5 py-1 rounded text-xs font-medium ${PRIORITY_META[item.priority].badge}`}>
                  ความเร่งด่วน: {PRIORITY_META[item.priority].label}
                </span>
                <span className={`px-3 py-1 rounded-full text-xs font-semibold border ${STATUS_META[item.status].badge}`}>
                  {STATUS_META[item.status].label}
                </span>
              </div>
            </div>

            <div className="bg-slate-50 rounded-lg p-4 text-sm text-slate-700 whitespace-pre-wrap mb-4">
              {item.description}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-lg border border-slate-200">
                <div className="text-slate-400">อุปกรณ์</div>
                <div className="font-semibold text-slate-800 mt-0.5">
                  {item.equipment ? `${item.equipment.code} — ${item.equipment.name}` : 'แจ้งซ่อมสถานที่ (ไม่ระบุอุปกรณ์)'}
                </div>
              </div>
              <div className="p-3 rounded-lg border border-slate-200">
                <div className="text-slate-400">สถานที่</div>
                <div className="font-semibold text-slate-800 mt-0.5">{formatBuilding(item.building)}</div>
              </div>
              <div className="p-3 rounded-lg border border-slate-200">
                <div className="text-slate-400">ช่างผู้รับผิดชอบ</div>
                <div className="font-semibold text-slate-800 mt-0.5">{currentTech ? currentTech.fullName : 'ยังไม่มอบหมาย'}</div>
              </div>
              <div className="p-3 rounded-lg border border-slate-200">
                <div className="text-slate-400">อัปเดตล่าสุด</div>
                <div className="font-semibold text-slate-800 mt-0.5">{formatDateTime(item.updatedAt)}</div>
              </div>
            </div>

            {/* รูปภาพแนบ */}
            {item.attachments && item.attachments.length > 0 && (
              <div className="mt-5">
                <div className="text-sm font-semibold text-[#142B4A] mb-2">รูปภาพประกอบ</div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {item.attachments.map((att) => (
                    <a
                      key={att.id}
                      href={`${API_URL}${att.filePath}`}
                      target="_blank"
                      rel="noreferrer"
                      className="block border border-slate-200 rounded-lg overflow-hidden hover:opacity-90"
                    >
                      <img src={`${API_URL}${att.filePath}`} alt={att.fileName} className="w-full h-32 object-cover" />
                      <div className="px-2 py-1 text-[11px] text-slate-500 truncate">{att.fileName}</div>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* บันทึกการทำงานซ่อม */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6 shadow-sm">
            <h3 className="font-bold text-[#142B4A] mb-3">บันทึกการทำงานซ่อม</h3>
            {!item.workLogs || item.workLogs.length === 0 ? (
              <p className="text-sm text-slate-400">ยังไม่มีบันทึกการซ่อม</p>
            ) : (
              <div className="space-y-3">
                {item.workLogs.map((log) => (
                  <div key={log.id} className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-sm">
                    <div className="flex flex-wrap justify-between gap-1 text-xs text-slate-500 mb-1">
                      <span className="font-semibold text-slate-700">{log.technician.fullName}</span>
                      <span>{formatDateTime(log.createdAt)}</span>
                    </div>
                    <p className="text-slate-700">{log.workDescription}</p>
                    {(log.partsUsed || log.partsCost) && (
                      <div className="text-xs text-slate-600 mt-1">
                        วัสดุ/อะไหล่: {log.partsUsed || '-'}
                        {log.partsCost ? ` (${Number(log.partsCost).toLocaleString()} บาท)` : ''}
                      </div>
                    )}
                    {log.specUpgradeNote && (
                      <div className="text-xs text-slate-600 mt-1">
                        หมายเหตุเปลี่ยนอุปกรณ์/เพิ่มสเปก: {log.specUpgradeNote}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ประเมินความพึงพอใจ */}
          {(item.feedback || (isRequester && item.status === 'completed')) && (
            <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6 shadow-sm">
              <h3 className="font-bold text-[#142B4A] mb-3">การประเมินความพึงพอใจหลังซ่อม</h3>
              {item.feedback ? (
                <div className="space-y-1 text-sm">
                  <div className="text-amber-500 text-lg">{'★'.repeat(item.feedback.rating)}{'☆'.repeat(5 - item.feedback.rating)}</div>
                  <p className="text-slate-700">{item.feedback.comment || 'ไม่มีความคิดเห็นเพิ่มเติม'}</p>
                  <div className="text-xs text-slate-400">ประเมินเมื่อ {formatDateTime(item.feedback.createdAt)}</div>
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    act(`/repairs/${item.id}/feedback`, { rating, comment });
                  }}
                  className="space-y-3"
                >
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">คะแนนความพึงพอใจ (1–5 ดาว)</label>
                    <div className="grid grid-cols-5 sm:flex gap-1.5 sm:gap-2">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setRating(n)}
                          className={`px-2 sm:px-3 py-1.5 rounded-lg border text-xs sm:text-sm font-bold text-center ${
                            rating >= n ? 'bg-amber-400 text-white border-amber-400' : 'bg-white text-slate-400 border-slate-300'
                          }`}
                        >
                          ★ {n}
                        </button>
                      ))}
                    </div>
                  </div>
                  <textarea
                    rows={2}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="ความคิดเห็นเพิ่มเติม (ถ้ามี)"
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 rounded-lg bg-[#2865B5] text-white text-sm font-semibold hover:bg-[#1f5399]"
                  >
                    ส่งแบบประเมิน
                  </button>
                </form>
              )}
            </div>
          )}
        </div>

        {/* คอลัมน์ขวา: การดำเนินการ + Timeline */}
        <div className="space-y-6">
          {/* กล่องคำสั่ง Officer / Admin */}
          {isStaff && !['completed', 'rejected', 'cancelled'].includes(item.status) && (
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4 print:hidden">
              <h3 className="font-bold text-[#142B4A] text-sm">การตรวจสอบและมอบหมายงาน</h3>

              {item.status === 'pending' && (
                <button
                  disabled={busy}
                  onClick={() => act(`/repairs/${item.id}/approve`)}
                  className="w-full py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold"
                >
                  อนุมัติคำร้อง
                </button>
              )}

              <div className="space-y-2 pt-2 border-t border-slate-100">
                <label className="block text-xs font-medium text-slate-600">มอบหมายช่างซ่อม</label>
                <select
                  value={assignTechId}
                  onChange={(e) => setAssignTechId(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
                >
                  <option value="">-- เลือกช่าง --</option>
                  {techs.map((t) => (
                    <option key={t.id} value={t.id}>{t.fullName}</option>
                  ))}
                </select>
                <input
                  type="text"
                  value={assignNote}
                  onChange={(e) => setAssignNote(e.target.value)}
                  placeholder="หมายเหตุถึงช่าง (ถ้ามี)"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
                <button
                  disabled={busy || !assignTechId}
                  onClick={() => act(`/repairs/${item.id}/assign`, { technicianId: Number(assignTechId), note: assignNote })}
                  className="w-full py-2 rounded-lg bg-[#2865B5] hover:bg-[#1f5399] disabled:opacity-50 text-white text-sm font-semibold"
                >
                  มอบหมายงาน
                </button>
              </div>

              {(item.status === 'pending' || item.status === 'approved') && (
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <input
                    type="text"
                    value={rejectNote}
                    onChange={(e) => setRejectNote(e.target.value)}
                    placeholder="เหตุผลที่ปฏิเสธ..."
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  />
                  <button
                    disabled={busy || !rejectNote.trim()}
                    onClick={() => act(`/repairs/${item.id}/reject`, { note: rejectNote })}
                    className="w-full py-2 rounded-lg bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 disabled:opacity-50 text-sm font-semibold"
                  >
                    ปฏิเสธคำร้อง
                  </button>
                </div>
              )}

              <div className="space-y-2 pt-2 border-t border-slate-100">
                <input
                  type="text"
                  value={cancelNote}
                  onChange={(e) => setCancelNote(e.target.value)}
                  placeholder="เหตุผลที่ยกเลิก (ถ้ามี)..."
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
                <button
                  disabled={busy}
                  onClick={() => act(`/repairs/${item.id}/cancel`, { note: cancelNote })}
                  className="w-full py-2 rounded-lg bg-slate-100 text-slate-700 border border-slate-300 hover:bg-slate-200 disabled:opacity-50 text-sm font-semibold"
                >
                  ยกเลิกคำร้อง
                </button>
              </div>
            </div>
          )}

          {/* กล่องคำสั่ง ผู้แจ้งซ่อมยกเลิกคำร้องเอง (เฉพาะสถานะ pending) */}
          {!isStaff && isRequester && item.status === 'pending' && (
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3 print:hidden">
              <h3 className="font-bold text-[#142B4A] text-sm">จัดการคำร้อง</h3>
              <input
                type="text"
                value={cancelNote}
                onChange={(e) => setCancelNote(e.target.value)}
                placeholder="เหตุผลที่ยกเลิก (ถ้ามี)..."
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              />
              <button
                disabled={busy}
                onClick={() => act(`/repairs/${item.id}/cancel`, { note: cancelNote })}
                className="w-full py-2 rounded-lg bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 disabled:opacity-50 text-sm font-semibold"
              >
                ยกเลิกคำร้องแจ้งซ่อม
              </button>
            </div>
          )}

          {/* กล่องคำสั่ง Technician */}
          {isTech && item.status === 'assigned' && (
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3 print:hidden">
              <h3 className="font-bold text-[#142B4A] text-sm">รับงานซ่อม</h3>
              <button
                disabled={busy}
                onClick={() => act(`/repairs/${item.id}/start`)}
                className="w-full py-2.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold"
              >
                รับงานและเริ่มดำเนินการซ่อม
              </button>
            </div>
          )}

          {isTech && item.status === 'in_progress' && (
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3 print:hidden">
              <h3 className="font-bold text-[#142B4A] text-sm">บันทึกการทำงาน / ปิดงานซ่อม</h3>
              <textarea
                rows={3}
                value={workDesc}
                onChange={(e) => setWorkDesc(e.target.value)}
                placeholder="รายละเอียดการซ่อม / อะไหล่ที่เปลี่ยน..."
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              />
              <input
                type="number"
                min="0"
                step="0.01"
                value={laborCost}
                onChange={(e) => setLaborCost(e.target.value)}
                placeholder="ค่าแรง/ค่าใช้จ่าย (บาท, ถ้ามี)"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  disabled={busy || !workDesc.trim()}
                  onClick={() => act(`/repairs/${item.id}/work-logs`, { workDescription: workDesc, laborCost })}
                  className="py-2.5 sm:py-2 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 disabled:opacity-50"
                >
                  บันทึกระหว่างซ่อม
                </button>
                <button
                  disabled={busy || !workDesc.trim()}
                  onClick={() => act(`/repairs/${item.id}/complete`, { workDescription: workDesc, laborCost })}
                  className="py-2.5 sm:py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
                >
                  ซ่อมเสร็จสิ้น (ปิดงาน)
                </button>
              </div>
            </div>
          )}

          {/* Timeline ประวัติสถานะ */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <h3 className="font-bold text-[#142B4A] text-sm mb-4">ประวัติสถานะ (Timeline)</h3>
            <div className="space-y-4">
              {item.statusHistory?.map((h) => (
                <div key={h.id} className="relative pl-5 border-l-2 border-slate-200">
                  <span className="absolute -left-[5px] top-1.5 w-2 h-2 rounded-full bg-[#2865B5]" />
                  <div className="text-xs font-bold text-[#142B4A]">{STATUS_META[h.newStatus].label}</div>
                  {h.note && <div className="text-xs text-slate-600 mt-0.5">{h.note}</div>}
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    โดย {h.changedBy.fullName} · {formatDateTime(h.changedAt)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
