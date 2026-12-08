'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';
import AppShell from '@/components/AppShell';
import { useAuth } from '@/context/AuthContext';
import { apiFetch, EQUIP_STATUS_LABEL, formatBuilding, type Building, type Equipment, type EquipmentCategory } from '@/lib/api';

export default function EquipmentPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [tab, setTab] = useState<'equipment' | 'categories'>('equipment');
  const [items, setItems] = useState<Equipment[]>([]);
  const [categories, setCategories] = useState<EquipmentCategory[]>([]);
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [q, setQ] = useState('');
  const [error, setError] = useState('');
  const [codeModal, setCodeModal] = useState<{
    eq: Equipment;
    qrDataUrl: string;
    barcodeDataUrl: string;
    mode: 'qr' | 'barcode';
  } | null>(null);

  // ฟอร์มเพิ่มอุปกรณ์
  const [eqForm, setEqForm] = useState({ code: '', name: '', brand: '', model: '', serialNumber: '', categoryId: '', buildingId: '', status: 'available' });
  const [catForm, setCatForm] = useState({ name: '', description: '' });

  const load = useCallback(() => {
    if (!user) return;
    Promise.all([
      apiFetch<Equipment[]>('/equipment'),
      apiFetch<EquipmentCategory[]>('/equipment-categories'),
      apiFetch<Building[]>('/buildings'),
    ])
      .then(([eq, cats, blds]) => {
        setItems(eq);
        setCategories(cats);
        setBuildings(blds);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'โหลดข้อมูลไม่สำเร็จ'));
  }, [user]);

  useEffect(() => {
    load();
  }, [load]);

  const addEquipment = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/equipment', { method: 'POST', body: JSON.stringify(eqForm) });
      setEqForm({ code: '', name: '', brand: '', model: '', serialNumber: '', categoryId: '', buildingId: '', status: 'available' });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ');
    }
  };

  const deleteEquipment = async (id: number) => {
    if (!confirm('ต้องการลบอุปกรณ์นี้หรือไม่?')) return;
    try {
      await apiFetch(`/equipment/${id}`, { method: 'DELETE' });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ลบไม่สำเร็จ');
    }
  };

  const addCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/equipment-categories', { method: 'POST', body: JSON.stringify(catForm) });
      setCatForm({ name: '', description: '' });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ');
    }
  };

  const deleteCategory = async (id: number) => {
    if (!confirm('ต้องการลบประเภทอุปกรณ์นี้หรือไม่?')) return;
    try {
      await apiFetch(`/equipment-categories/${id}`, { method: 'DELETE' });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ลบไม่สำเร็จ');
    }
  };

  const openCodeModal = async (eq: Equipment) => {
    try {
      const scanUrl = `${window.location.origin}/equipment/scan?code=${encodeURIComponent(eq.code)}`;
      const qrDataUrl = await QRCode.toDataURL(scanUrl, { width: 300, margin: 2 });

      const canvas = document.createElement('canvas');
      JsBarcode(canvas, eq.code, {
        format: 'CODE128',
        width: 2,
        height: 80,
        displayValue: true,
        fontSize: 16,
        margin: 12,
        background: '#ffffff',
        lineColor: '#142B4A',
      });
      const barcodeDataUrl = canvas.toDataURL('image/png');

      setCodeModal({ eq, qrDataUrl, barcodeDataUrl, mode: 'qr' });
    } catch {
      setError('สร้าง QR Code / Barcode ไม่สำเร็จ');
    }
  };

  const printCodeLabel = () => {
    if (!codeModal) return;
    const win = window.open('', '_blank', 'width=440,height=520');
    if (!win) return;
    const { eq, qrDataUrl, barcodeDataUrl, mode } = codeModal;
    const isQr = mode === 'qr';
    const imgSrc = isQr ? qrDataUrl : barcodeDataUrl;
    const logoUrl = `${window.location.origin}/logo.png`;
    const locationText = formatBuilding(eq.building);
    win.document.write(`<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="utf-8" />
  <title>${isQr ? 'QR Code' : 'Barcode'} - ${eq.code}</title>
  <style>
    body { font-family: sans-serif; display: flex; justify-content: center; align-items: center; min-height: 100vh; margin: 0; }
    .label { border: 2px dashed #94a3b8; border-radius: 12px; padding: 18px 20px; text-align: center; width: ${isQr ? '280px' : '320px'}; }
    .header { text-align: center; margin-bottom: 12px; }
    .logo { width: 190px; height: auto; object-fit: contain; display: block; margin: 0 auto; }
    .code { font-family: monospace; font-size: 18px; font-weight: bold; color: #142B4A; margin-top: 8px; }
    .name { font-size: 14px; font-weight: 600; color: #1e293b; margin-top: 4px; }
    .loc { font-size: 12px; color: #64748b; margin-top: 4px; }
    .code-img { ${isQr ? 'width: 210px; height: 210px;' : 'max-width: 100%; height: auto;'} display: block; margin: 0 auto; }
    @media print { .label { border: 1px solid #cbd5e1; } }
  </style>
</head>
<body>
  <div class="label">
    <div class="header">
      <img class="logo" src="${logoUrl}" alt="PSU Learning Resources Center Logo" />
    </div>
    <img class="code-img" src="${imgSrc}" alt="${mode} ${eq.code}" />
    ${isQr ? `<div class="code">${eq.code}</div>` : ''}
    <div class="name">${eq.name}</div>
    <div class="loc">${locationText}</div>
  </div>
  <script>window.onload = () => { window.print(); };</script>
</body>
</html>`);
    win.document.close();
  };

  const filtered = items.filter((x) => {
    if (!q.trim()) return true;
    const s = q.toLowerCase();
    return x.code.toLowerCase().includes(s) || x.name.toLowerCase().includes(s) || (x.serialNumber || '').toLowerCase().includes(s);
  });

  return (
    <AppShell title="ทะเบียนอุปกรณ์และประเภท" allowedRoles={['admin', 'officer']}>
      {error && <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-5">
        <div className="flex gap-2 overflow-x-auto pb-1 sm:pb-0">
          <button
            onClick={() => setTab('equipment')}
            className={`px-3.5 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 ${tab === 'equipment' ? 'bg-[#2865B5] text-white' : 'bg-white border border-slate-200 text-slate-600'}`}
          >
            ทะเบียนอุปกรณ์ ({items.length})
          </button>
          <button
            onClick={() => setTab('categories')}
            className={`px-3.5 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 ${tab === 'categories' ? 'bg-[#2865B5] text-white' : 'bg-white border border-slate-200 text-slate-600'}`}
          >
            ประเภทอุปกรณ์ ({categories.length})
          </button>
        </div>
        <Link
          href="/equipment/scan"
          className="inline-flex items-center justify-center gap-2 bg-[#142B4A] hover:bg-[#1e3d66] text-white px-4 py-2 rounded-lg text-sm font-semibold transition w-full sm:w-auto"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7V5a2 2 0 012-2h2M17 3h2a2 2 0 012 2v2m0 10v2a2 2 0 01-2 2h-2M7 21H5a2 2 0 01-2-2v-2M7 7h3v3H7V7zm7 0h3v3h-3V7zm-7 7h3v3H7v-3zm7 0h3v3h-3v-3z" />
          </svg>
          สแกน QR / Barcode
        </Link>
      </div>

      {tab === 'equipment' ? (
        <div className="space-y-5">
          {isAdmin && (
            <form onSubmit={addEquipment} className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-3">
              <div className="font-bold text-sm text-[#142B4A]">เพิ่มอุปกรณ์ใหม่</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input required placeholder="รหัสครุภัณฑ์ (เช่น EQ-0005) *" value={eqForm.code} onChange={(e) => setEqForm({ ...eqForm, code: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
                <input required placeholder="ชื่ออุปกรณ์ *" value={eqForm.name} onChange={(e) => setEqForm({ ...eqForm, name: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
                <select value={eqForm.categoryId} onChange={(e) => setEqForm({ ...eqForm, categoryId: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white">
                  <option value="">-- ประเภท --</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <select value={eqForm.buildingId} onChange={(e) => setEqForm({ ...eqForm, buildingId: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white">
                  <option value="">-- อาคาร / ห้อง --</option>
                  {buildings.map((b) => <option key={b.id} value={b.id}>{formatBuilding(b)}</option>)}
                </select>
                <input placeholder="ยี่ห้อ" value={eqForm.brand} onChange={(e) => setEqForm({ ...eqForm, brand: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
                <input placeholder="รุ่น" value={eqForm.model} onChange={(e) => setEqForm({ ...eqForm, model: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
                <input placeholder="Serial Number" value={eqForm.serialNumber} onChange={(e) => setEqForm({ ...eqForm, serialNumber: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
                <button type="submit" className="bg-[#2865B5] hover:bg-[#1f5399] text-white rounded-lg px-4 py-2 text-sm font-semibold">
                  + เพิ่มอุปกรณ์
                </button>
              </div>
            </form>
          )}

          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-3.5 sm:p-4 border-b border-slate-200">
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="ค้นหารหัสครุภัณฑ์, ชื่อ, Serial Number..."
                className="w-full sm:w-80 border border-slate-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>

            {/* มุมมองการ์ดสำหรับสมาร์ทโฟน */}
            <div className="md:hidden divide-y divide-slate-100">
              {filtered.map((eq) => {
                const st = EQUIP_STATUS_LABEL[eq.status] || { label: eq.status, cls: 'bg-slate-100 text-slate-700' };
                return (
                  <div key={eq.id} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-mono text-xs font-bold text-[#2865B5] mr-2">{eq.code}</span>
                        <span className="font-semibold text-sm text-slate-800">{eq.name}</span>
                        <div className="text-xs text-slate-400 mt-0.5">{[eq.brand, eq.model].filter(Boolean).join(' ') || '-'}</div>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${st.cls}`}>{st.label}</span>
                    </div>
                    <div className="text-xs text-slate-600 space-y-0.5">
                      <div>ประเภท: {eq.category?.name || '-'} · ซ่อมแล้ว {eq.completedRepairCount ?? 0} ครั้ง</div>
                      <div>สถานที่: {formatBuilding(eq.building)}</div>
                      {eq.serialNumber && <div className="font-mono text-slate-500">S/N: {eq.serialNumber}</div>}
                    </div>
                    <div className="flex items-center justify-end gap-3 pt-1">
                      {isAdmin && (
                        <button onClick={() => deleteEquipment(eq.id)} className="px-2 py-1.5 text-xs text-red-600 font-medium">
                          ลบ
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* ตารางสำหรับแท็บเล็ตและคอมพิวเตอร์ */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[700px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="p-3.5">รหัส</th>
                  <th className="p-3.5">ชื่ออุปกรณ์ / ยี่ห้อ-รุ่น</th>
                  <th className="p-3.5">ประเภท</th>
                  <th className="p-3.5">สถานที่</th>
                  <th className="p-3.5">Serial</th>
                  <th className="p-3.5 text-center">จำนวนซ่อม</th>
                  <th className="p-3.5">สถานะ</th>
                  <th className="p-3.5 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((eq) => {
                  const st = EQUIP_STATUS_LABEL[eq.status] || { label: eq.status, cls: 'bg-slate-100 text-slate-700' };
                  return (
                    <tr key={eq.id} className="hover:bg-slate-50">
                      <td className="p-3.5 font-mono font-bold text-[#2865B5]">{eq.code}</td>
                      <td className="p-3.5">
                        <div className="font-semibold text-slate-800">{eq.name}</div>
                        <div className="text-xs text-slate-400">{[eq.brand, eq.model].filter(Boolean).join(' ') || '-'}</div>
                      </td>
                      <td className="p-3.5 text-xs text-slate-600">{eq.category?.name || '-'}</td>
                      <td className="p-3.5 text-xs text-slate-600">{formatBuilding(eq.building)}</td>
                      <td className="p-3.5 font-mono text-xs text-slate-500">{eq.serialNumber || '-'}</td>
                      <td className="p-3.5 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold ${
                            (eq.completedRepairCount ?? 0) >= 3
                              ? 'bg-red-100 text-red-700'
                              : (eq.completedRepairCount ?? 0) > 0
                                ? 'bg-blue-50 text-[#2865B5]'
                                : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {eq.completedRepairCount ?? 0} ครั้ง
                        </span>
                      </td>
                      <td className="p-3.5">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${st.cls}`}>{st.label}</span>
                      </td>
                      <td className="p-3.5 text-right space-x-3 whitespace-nowrap">
                        {isAdmin && (
                          <button onClick={() => deleteEquipment(eq.id)} className="text-xs text-red-600 hover:underline font-medium">
                            ลบ
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {isAdmin && (
            <form onSubmit={addCategory} className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row sm:flex-wrap gap-3">
              <input required placeholder="ชื่อประเภทอุปกรณ์ *" value={catForm.name} onChange={(e) => setCatForm({ ...catForm, name: e.target.value })} className="w-full sm:flex-1 sm:min-w-[200px] border border-slate-300 rounded-lg px-3 py-2 text-sm" />
              <input placeholder="รายละเอียด" value={catForm.description} onChange={(e) => setCatForm({ ...catForm, description: e.target.value })} className="w-full sm:flex-1 sm:min-w-[200px] border border-slate-300 rounded-lg px-3 py-2 text-sm" />
              <button type="submit" className="w-full sm:w-auto bg-[#2865B5] hover:bg-[#1f5399] text-white rounded-lg px-4 py-2 text-sm font-semibold">
                + เพิ่มประเภท
              </button>
            </form>
          )}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm divide-y divide-slate-100">
            {categories.map((c) => (
              <div key={c.id} className="p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-semibold text-sm text-slate-800">{c.name}</div>
                  <div className="text-xs text-slate-400">{c.description || 'ไม่มีคำอธิบาย'} · {c._count?.equipment ?? 0} รายการ</div>
                </div>
                {isAdmin && (
                  <button onClick={() => deleteCategory(c.id)} className="text-xs text-red-600 hover:underline font-medium shrink-0">
                    ลบ
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modal แสดง/พิมพ์ QR Code & Barcode */}
      {codeModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setCodeModal(null)}>
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 sm:p-6 shadow-xl space-y-4 text-center max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base text-[#142B4A]">QR Code / Barcode อุปกรณ์</h3>
              <button type="button" onClick={() => setCodeModal(null)} className="text-slate-400 hover:text-slate-600 text-lg leading-none">
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-lg text-xs font-semibold">
              <button
                type="button"
                onClick={() => setCodeModal({ ...codeModal, mode: 'qr' })}
                className={`py-1.5 rounded-md transition ${codeModal.mode === 'qr' ? 'bg-white text-[#2865B5] shadow-sm' : 'text-slate-600'}`}
              >
                QR Code
              </button>
              <button
                type="button"
                onClick={() => setCodeModal({ ...codeModal, mode: 'barcode' })}
                className={`py-1.5 rounded-md transition ${codeModal.mode === 'barcode' ? 'bg-white text-[#2865B5] shadow-sm' : 'text-slate-600'}`}
              >
                Barcode (Code 128)
              </button>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
              <div className="flex justify-center mb-3">
                <img src="/logo.png" alt="PSU Learning Resources Center Logo" className="w-48 h-auto object-contain" />
              </div>
              {codeModal.mode === 'qr' ? (
                <img src={codeModal.qrDataUrl} alt={`QR ${codeModal.eq.code}`} className="w-52 h-52 mx-auto rounded-lg bg-white p-2 border border-slate-100" />
              ) : (
                <img src={codeModal.barcodeDataUrl} alt={`Barcode ${codeModal.eq.code}`} className="max-w-full h-auto mx-auto rounded-lg bg-white p-2 border border-slate-100" />
              )}
              <div className="mt-3 font-mono font-bold text-base text-[#2865B5]">{codeModal.eq.code}</div>
              <div className="font-semibold text-sm text-slate-800">{codeModal.eq.name}</div>
              <div className="text-xs text-slate-500 mt-0.5">{formatBuilding(codeModal.eq.building)}</div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <a
                href={codeModal.mode === 'qr' ? codeModal.qrDataUrl : codeModal.barcodeDataUrl}
                download={`${codeModal.eq.code}-${codeModal.mode}.png`}
                className="flex-1 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg px-3 py-2 text-sm font-semibold transition"
              >
                ดาวน์โหลด PNG
              </a>
              <button
                type="button"
                onClick={printCodeLabel}
                className="flex-1 bg-[#2865B5] hover:bg-[#1f5399] text-white rounded-lg px-3 py-2 text-sm font-semibold transition"
              >
                พิมพ์สติกเกอร์
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
