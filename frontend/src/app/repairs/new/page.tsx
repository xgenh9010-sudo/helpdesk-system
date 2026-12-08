'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import AppShell from '@/components/AppShell';
import { apiFetch, formatBuilding, type Building, type Equipment } from '@/lib/api';

export default function NewRepairPage() {
  const router = useRouter();
  const [repairType, setRepairType] = useState<'equipment' | 'location'>('equipment');
  const [equipmentList, setEquipmentList] = useState<Equipment[]>([]);
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [equipmentId, setEquipmentId] = useState('');
  const [equipQuery, setEquipQuery] = useState('');
  const [equipDropdownOpen, setEquipDropdownOpen] = useState(false);
  const equipBoxRef = useRef<HTMLDivElement | null>(null);
  const [buildingId, setBuildingId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('medium');
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    Promise.all([apiFetch<Equipment[]>('/equipment'), apiFetch<Building[]>('/buildings')])
      .then(([eq, bld]) => {
        setEquipmentList(eq);
        setBuildings(bld);
        const paramEqId = new URLSearchParams(window.location.search).get('equipmentId');
        if (paramEqId) {
          const matched = eq.find((x) => String(x.id) === paramEqId);
          if (matched) {
            setRepairType('equipment');
            setEquipmentId(String(matched.id));
            setEquipQuery(`${matched.code} — ${matched.name}`);
            if (matched.buildingId) setBuildingId(String(matched.buildingId));
          }
        }
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'โหลดข้อมูลพื้นฐานไม่สำเร็จ'));
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (equipBoxRef.current && !equipBoxRef.current.contains(e.target as Node)) {
        setEquipDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const onSelectEquipment = (eq: Equipment) => {
    setEquipmentId(String(eq.id));
    setEquipQuery(`${eq.code} — ${eq.name}`);
    setEquipDropdownOpen(false);
    if (eq.buildingId) setBuildingId(String(eq.buildingId));
  };

  const filteredEquipment = equipmentList.filter((eq) => {
    const q = equipQuery.trim().toLowerCase();
    if (!q) return true;
    const selectedLabel = `${eq.code} — ${eq.name}`.toLowerCase();
    if (String(eq.id) === equipmentId && q === selectedLabel) return true;
    return (
      eq.code.toLowerCase().includes(q) ||
      eq.name.toLowerCase().includes(q) ||
      (eq.serialNumber || '').toLowerCase().includes(q) ||
      (eq.brand || '').toLowerCase().includes(q) ||
      (eq.model || '').toLowerCase().includes(q)
    );
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (repairType === 'equipment' && !equipmentId) {
      setError('กรุณาเลือกอุปกรณ์ที่ต้องการแจ้งซ่อม');
      setEquipDropdownOpen(true);
      return;
    }
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('title', title);
      fd.append('description', description);
      fd.append('priority', priority);
      if (repairType === 'equipment' && equipmentId) fd.append('equipmentId', equipmentId);
      if (buildingId) fd.append('buildingId', buildingId);
      files.forEach((f) => fd.append('images', f));

      const created = await apiFetch<{ id: number }>('/repairs', { method: 'POST', body: fd });
      router.push(`/repairs/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ส่งคำร้องไม่สำเร็จ');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell title="แจ้งซ่อมอุปกรณ์ / สถานที่" allowedRoles={['user', 'officer', 'admin']}>
      <div className="max-w-2xl mx-auto bg-white rounded-xl border border-slate-200 shadow-sm p-4 sm:p-6">
        <h2 className="text-base font-bold text-[#142B4A] mb-1">กรอกรายละเอียดคำร้องแจ้งซ่อม</h2>
        <p className="text-xs text-slate-500 mb-5">หลังจากส่งคำร้องแล้วจะไม่สามารถแก้ไขหรือลบได้</p>

        {error && <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* ประเภทการแจ้งซ่อม */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">ประเภทการแจ้งซ่อม</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setRepairType('equipment')}
                className={`py-2 px-3 rounded-lg border text-sm font-medium ${
                  repairType === 'equipment' ? 'bg-[#2865B5] text-white border-[#2865B5]' : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                แจ้งซ่อมอุปกรณ์
              </button>
              <button
                type="button"
                onClick={() => {
                  setRepairType('location');
                  setEquipmentId('');
                  setEquipQuery('');
                  setEquipDropdownOpen(false);
                }}
                className={`py-2 px-3 rounded-lg border text-sm font-medium ${
                  repairType === 'location' ? 'bg-[#2865B5] text-white border-[#2865B5]' : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                แจ้งซ่อมสถานที่ (ไม่ระบุอุปกรณ์)
              </button>
            </div>
          </div>

          {repairType === 'equipment' && (
            <div ref={equipBoxRef} className="relative">
              <label className="block text-sm font-medium text-slate-700 mb-1">อุปกรณ์ *</label>
              <div className="relative">
                <input
                  type="text"
                  value={equipQuery}
                  onFocus={() => setEquipDropdownOpen(true)}
                  onChange={(e) => {
                    setEquipQuery(e.target.value);
                    setEquipmentId('');
                    setEquipDropdownOpen(true);
                  }}
                  placeholder="พิมพ์รหัสครุภัณฑ์ หรือชื่ออุปกรณ์เพื่อค้นหา..."
                  className="w-full border border-slate-300 rounded-lg pl-3 pr-16 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#2865B5]"
                />
                <div className="absolute inset-y-0 right-2 flex items-center gap-1">
                  {(equipQuery || equipmentId) && (
                    <button
                      type="button"
                      onClick={() => {
                        setEquipQuery('');
                        setEquipmentId('');
                        setEquipDropdownOpen(true);
                      }}
                      className="text-slate-400 hover:text-slate-600 px-1 text-xs"
                      title="ล้างค่า"
                    >
                      ✕
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setEquipDropdownOpen((v) => !v)}
                    className="text-slate-400 hover:text-slate-600 p-1"
                    tabIndex={-1}
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>
                </div>
              </div>

              {equipDropdownOpen && (
                <div className="absolute z-20 mt-1 w-full bg-white border border-slate-200 rounded-xl shadow-lg max-h-64 overflow-y-auto divide-y divide-slate-100">
                  {filteredEquipment.length === 0 ? (
                    <div className="px-3 py-3 text-sm text-slate-500 text-center">
                      ไม่พบอุปกรณ์ที่ตรงกับ &ldquo;{equipQuery}&rdquo;
                    </div>
                  ) : (
                    filteredEquipment.map((eq) => {
                      const selected = String(eq.id) === equipmentId;
                      return (
                        <button
                          key={eq.id}
                          type="button"
                          onClick={() => onSelectEquipment(eq)}
                          className={`w-full text-left px-3 py-2.5 text-sm hover:bg-blue-50 transition ${
                            selected ? 'bg-blue-50' : ''
                          }`}
                        >
                          <div className="font-medium text-slate-800">
                            <span className="font-mono font-bold text-[#2865B5] mr-2">{eq.code}</span>
                            {eq.name}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {eq.building ? formatBuilding(eq.building) : 'ไม่ระบุสถานที่'}
                            {eq.serialNumber ? ` · S/N: ${eq.serialNumber}` : ''}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              อาคาร / ห้อง {repairType === 'location' ? '*' : '(เลือกอัตโนมัติจากอุปกรณ์หรือเปลี่ยนได้)'}
            </label>
            <select
              required={repairType === 'location'}
              value={buildingId}
              onChange={(e) => setBuildingId(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
            >
              <option value="">-- เลือกอาคาร / ห้อง --</option>
              {buildings.map((b) => (
                <option key={b.id} value={b.id}>
                  {formatBuilding(b)} {b.roomName ? `(${b.roomName})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700 mb-1">หัวข้อปัญหา *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="เช่น คอมพิวเตอร์เปิดไม่ติด, แอร์ไม่เย็น"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">ความเร่งด่วน</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
              >
                <option value="low">ต่ำ</option>
                <option value="medium">ปานกลาง</option>
                <option value="high">สูง</option>
                <option value="urgent">เร่งด่วน</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">รายละเอียดอาการเสีย *</label>
            <textarea
              required
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="อธิบายอาการที่พบ ช่วงเวลาที่เกิดปัญหา..."
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">แนบรูปภาพประกอบ (สูงสุด 5 รูป, รูปละไม่เกิน 5 MB)</label>
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => setFiles(Array.from(e.target.files ?? []).slice(0, 5))}
              className="block w-full text-sm text-slate-600 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-[#2865B5] hover:file:bg-blue-100"
            />
            {files.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {files.map((f, i) => (
                  <span key={i} className="text-xs bg-slate-100 px-2.5 py-1 rounded-md text-slate-700">
                    {f.name}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="pt-2 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <button
              type="button"
              onClick={() => router.back()}
              className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="w-full sm:w-auto px-5 py-2.5 sm:py-2 rounded-lg bg-[#2865B5] hover:bg-[#1f5399] disabled:opacity-60 text-white text-sm font-semibold"
            >
              {submitting ? 'กำลังบันทึก...' : 'ส่งคำร้องแจ้งซ่อม'}
            </button>
          </div>
        </form>
      </div>
    </AppShell>
  );
}
