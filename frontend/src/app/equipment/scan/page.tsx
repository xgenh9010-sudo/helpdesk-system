'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Html5Qrcode } from 'html5-qrcode';
import AppShell from '@/components/AppShell';
import { useAuth } from '@/context/AuthContext';
import {
  apiFetch,
  EQUIP_STATUS_LABEL,
  extractEquipmentCode,
  formatBuilding,
  formatDateTime,
  PRIORITY_META,
  STATUS_META,
  type EquipmentLookupResult,
} from '@/lib/api';

const SCANNER_REGION_ID = 'qr-reader-region';

export default function EquipmentScanPage() {
  const { user } = useAuth();
  const [manualCode, setManualCode] = useState('');
  const [scanning, setScanning] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<EquipmentLookupResult | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = useCallback(async () => {
    const scanner = scannerRef.current;
    if (scanner) {
      try {
        if (scanner.isScanning) {
          await scanner.stop();
        }
        scanner.clear();
      } catch {
        // ignore stop/clear errors
      }
      scannerRef.current = null;
    }
    setScanning(false);
  }, []);

  const lookupEquipment = useCallback(async (rawText: string) => {
    const code = extractEquipmentCode(rawText);
    if (!code) {
      setError('กรุณาระบุรหัสครุภัณฑ์หรือสแกน QR Code');
      return;
    }
    setManualCode(code);
    setError('');
    setLoading(true);
    try {
      const data = await apiFetch<EquipmentLookupResult>(
        `/equipment/lookup?code=${encodeURIComponent(code)}`
      );
      setResult(data);
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : 'ไม่พบข้อมูลอุปกรณ์');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    const paramCode = new URLSearchParams(window.location.search).get('code');
    if (!paramCode) return;
    const code = extractEquipmentCode(paramCode);
    if (!code) return;
    let active = true;
    apiFetch<EquipmentLookupResult>(`/equipment/lookup?code=${encodeURIComponent(code)}`)
      .then((data) => {
        if (!active) return;
        setManualCode(code);
        setError('');
        setResult(data);
      })
      .catch((err) => {
        if (!active) return;
        setManualCode(code);
        setResult(null);
        setError(err instanceof Error ? err.message : 'ไม่พบข้อมูลอุปกรณ์');
      });
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const startCamera = async () => {
    setError('');
    await stopCamera();
    setScanning(true);

    // รอให้ DOM render container ก่อนเริ่มกล้อง
    setTimeout(async () => {
      try {
        const html5QrCode = new Html5Qrcode(SCANNER_REGION_ID);
        scannerRef.current = html5QrCode;
        await html5QrCode.start(
          { facingMode: 'environment' },
          {
            fps: 10,
            qrbox: (viewfinderWidth, viewfinderHeight) => ({
              width: Math.max(120, Math.min(260, Math.floor(viewfinderWidth * 0.78))),
              height: Math.max(100, Math.min(180, Math.floor(viewfinderHeight * 0.6))),
            }),
          },
          async (decodedText) => {
            await stopCamera();
            await lookupEquipment(decodedText);
          },
          () => {
            // ignore per-frame decode misses
          }
        );
      } catch (err) {
        await stopCamera();
        setError(
          err instanceof Error && err.message
            ? `ไม่สามารถเปิดกล้องได้: ${err.message} (สามารถอัปโหลดรูป QR หรือพิมพ์รหัสแทนได้)`
            : 'ไม่สามารถเปิดกล้องได้ กรุณาตรวจสอบสิทธิ์การใช้งานกล้อง หรือใช้วิธีอัปโหลดรูป/กรอกรหัสแทน'
        );
      }
    }, 50);
  };

  const handleFileScan = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError('');
    await stopCamera();
    try {
      const html5QrCode = new Html5Qrcode('qr-file-temp-region');
      const decoded = await html5QrCode.scanFile(file, false);
      html5QrCode.clear();
      await lookupEquipment(decoded);
    } catch {
      setError('ไม่พบ QR Code ในรูปภาพที่เลือก กรุณาลองรูปอื่นหรือกรอกรหัสครุภัณฑ์โดยตรง');
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await stopCamera();
    await lookupEquipment(manualCode);
  };

  const canCreateRepair = user?.role === 'admin' || user?.role === 'officer';
  const eqStatus = result
    ? EQUIP_STATUS_LABEL[result.status] || { label: result.status, cls: 'bg-slate-100 text-slate-700' }
    : null;

  return (
    <AppShell title="สแกน QR / Barcode อุปกรณ์" allowedRoles={['admin', 'officer', 'technician']}>
      <div className="max-w-4xl mx-auto space-y-5">
        {/* แผงสแกนและค้นหา */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-base text-[#142B4A]">ตรวจสอบข้อมูลอุปกรณ์ด้วย QR Code / Barcode</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                สแกนผ่านกล้อง, อัปโหลดรูปภาพ, ใช้เครื่องยิง Barcode หรือกรอกรหัสครุภัณฑ์ / Serial Number เพื่อเช็คสถานะและประวัติการซ่อม
              </p>
            </div>
            <div className="flex flex-col sm:flex-row flex-wrap gap-2 w-full sm:w-auto">
              {!scanning ? (
                <button
                  type="button"
                  onClick={startCamera}
                  className="inline-flex items-center justify-center gap-2 bg-[#2865B5] hover:bg-[#1f5399] text-white px-4 py-2.5 sm:py-2 rounded-lg text-sm font-semibold transition w-full sm:w-auto"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                  เปิดกล้องสแกน QR / Barcode
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="inline-flex items-center justify-center gap-2 bg-red-600 hover:bg-red-700 text-white px-4 py-2.5 sm:py-2 rounded-lg text-sm font-semibold transition w-full sm:w-auto"
                >
                  ปิดกล้อง
                </button>
              )}

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 px-4 py-2.5 sm:py-2 rounded-lg text-sm font-semibold transition w-full sm:w-auto"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                อัปโหลดรูป QR / Barcode
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileScan}
                className="hidden"
              />
            </div>
          </div>

          {scanning && (
            <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-900 max-w-md mx-auto">
              <div id={SCANNER_REGION_ID} className="w-full" />
            </div>
          )}
          <div id="qr-file-temp-region" className="hidden" />

          <form onSubmit={handleManualSubmit} className="flex flex-col sm:flex-row gap-2 pt-1">
            <input
              type="text"
              autoFocus
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="ยิง Barcode หรือกรอกรหัสครุภัณฑ์ / Serial Number (เช่น EQ-0001)"
              className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={loading}
              className="bg-[#142B4A] hover:bg-[#1e3d66] disabled:opacity-50 text-white px-5 py-2 rounded-lg text-sm font-semibold transition"
            >
              {loading ? 'กำลังค้นหา...' : 'ค้นหาอุปกรณ์'}
            </button>
          </form>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
              {error}
            </div>
          )}
        </div>

        {/* ผลการสแกน */}
        {result && eqStatus && (
          <div className="space-y-5">
            <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-mono text-xs font-bold px-2.5 py-1 rounded bg-blue-50 text-[#2865B5] border border-blue-200">
                      {result.code}
                    </span>
                    <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${eqStatus.cls}`}>
                      {eqStatus.label}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-[#142B4A]">{result.name}</h3>
                </div>

                <div className="flex flex-wrap gap-2">
                  {canCreateRepair && (
                    <Link
                      href={`/repairs/new?equipmentId=${result.id}`}
                      className="inline-flex items-center gap-1.5 bg-[#2865B5] hover:bg-[#1f5399] text-white px-4 py-2 rounded-lg text-sm font-semibold transition"
                    >
                      + แจ้งซ่อมด่วน
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setResult(null);
                      setManualCode('');
                      setError('');
                    }}
                    className="px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-600 hover:bg-slate-50 font-medium"
                  >
                    ล้างผลลัพธ์
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4 text-sm">
                <div>
                  <div className="text-xs text-slate-400 mb-0.5">ประเภทอุปกรณ์</div>
                  <div className="font-medium text-slate-800">{result.category?.name || '-'}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-400 mb-0.5">ยี่ห้อ / รุ่น</div>
                  <div className="font-medium text-slate-800">
                    {[result.brand, result.model].filter(Boolean).join(' ') || '-'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400 mb-0.5">Serial Number</div>
                  <div className="font-mono text-slate-800">{result.serialNumber || '-'}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-400 mb-0.5">สถานที่ติดตั้ง</div>
                  <div className="font-medium text-slate-800">{formatBuilding(result.building)}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-400 mb-0.5">จำนวนการซ่อม (เสร็จแล้ว)</div>
                  <div className="font-bold text-[#2865B5]">
                    {result.completedRepairCount ?? 0} ครั้ง
                  </div>
                </div>
              </div>
            </div>

            {/* ประวัติการแจ้งซ่อม */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <h4 className="font-bold text-sm text-[#142B4A]">
                  ประวัติการแจ้งซ่อมล่าสุด ({result.requests.length} รายการ)
                </h4>
              </div>

              {result.requests.length === 0 ? (
                <div className="p-6 text-center text-sm text-slate-500">
                  ยังไม่เคยมีประวัติการแจ้งซ่อมสำหรับอุปกรณ์นี้
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {result.requests.map((req) => {
                    const st = STATUS_META[req.status];
                    const pr = PRIORITY_META[req.priority];
                    const techName = req.assignments?.[0]?.technician?.fullName;
                    return (
                      <Link
                        key={req.id}
                        href={`/repairs/${req.id}`}
                        className="block p-4 hover:bg-slate-50 transition"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                          <div className="font-semibold text-sm text-slate-800">
                            <span className="font-mono text-[#2865B5] mr-2">#{req.id}</span>
                            {req.title}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${pr.badge}`}>
                              {pr.label}
                            </span>
                            <span className={`px-2 py-0.5 rounded-full text-xs font-semibold border ${st.badge}`}>
                              {st.label}
                            </span>
                          </div>
                        </div>
                        <div className="text-xs text-slate-500 flex flex-wrap gap-x-4 gap-y-1">
                          <span>ผู้แจ้ง: {req.requester?.fullName || '-'}</span>
                          <span>ช่างผู้รับผิดชอบ: {techName || 'ยังไม่มอบหมาย'}</span>
                          <span>วันที่แจ้ง: {formatDateTime(req.createdAt)}</span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
