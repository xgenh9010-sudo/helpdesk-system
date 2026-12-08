'use client';

export interface BarDatum {
  key: string;
  label: string;
  value: number;
  barClass?: string;
  badgeClass?: string;
  subLabel?: string;
}

export function HorizontalBarList({
  items,
  total,
  emptyText = 'ยังไม่มีข้อมูล',
  defaultBarClass = 'bg-[#2865B5]',
  scaleByMax = true,
  onSelect,
}: {
  items: BarDatum[];
  total?: number;
  emptyText?: string;
  defaultBarClass?: string;
  scaleByMax?: boolean;
  onSelect?: (item: BarDatum) => void;
}) {
  if (items.length === 0) {
    return <p className="text-xs text-slate-400 py-6 text-center">{emptyText}</p>;
  }

  const maxVal = Math.max(...items.map((i) => i.value), 1);

  return (
    <div className="space-y-1.5">
      {items.map((item) => {
        const base = scaleByMax ? maxVal : Math.max(total ?? maxVal, 1);
        const widthPct = item.value > 0 ? Math.max(4, Math.round((item.value / base) * 100)) : 0;
        const sharePct = total && total > 0 ? Math.round((item.value / total) * 100) : null;
        const clickable = Boolean(onSelect);

        const content = (
          <>
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                {item.badgeClass && (
                  <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${item.badgeClass} [print-color-adjust:exact]`} />
                )}
                <span className="font-medium text-slate-700 truncate">{item.label}</span>
                {item.subLabel && <span className="text-[11px] text-slate-400 shrink-0">{item.subLabel}</span>}
              </div>
              <span className="font-bold text-slate-800 shrink-0 tabular-nums">
                {item.value.toLocaleString()} รายการ
                {sharePct !== null && <span className="font-normal text-slate-500 ml-1">({sharePct}%)</span>}
                {clickable && <span className="text-[#2865B5] ml-1.5 print:hidden">›</span>}
              </span>
            </div>
            <div className="h-3.5 w-full bg-slate-100 rounded-md overflow-hidden [print-color-adjust:exact]">
              <div
                className={`h-full rounded-md transition-all duration-300 ${item.barClass || defaultBarClass} [print-color-adjust:exact]`}
                style={{ width: `${widthPct}%` }}
                title={`${item.label}: ${item.value} รายการ`}
              />
            </div>
          </>
        );

        if (clickable) {
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onSelect?.(item)}
              className="w-full text-left space-y-1 p-1.5 -mx-1.5 rounded-lg hover:bg-slate-50 active:bg-slate-100 transition cursor-pointer"
              title={`คลิกเพื่อดูรายการ: ${item.label}`}
            >
              {content}
            </button>
          );
        }

        return (
          <div key={item.key} className="space-y-1 py-1">
            {content}
          </div>
        );
      })}
    </div>
  );
}

export function formatMonthTh(ym: string) {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return ym;
  const d = new Date(y, m - 1, 1);
  return d.toLocaleDateString('th-TH', { month: 'short', year: '2-digit' });
}

export function MonthlyBarChart({
  data,
  onSelect,
}: {
  data: Array<{ month: string; count: number }>;
  onSelect?: (month: string, count: number) => void;
}) {
  if (data.length === 0) {
    return <p className="text-xs text-slate-400 py-8 text-center">ยังไม่มีข้อมูลการแจ้งซ่อมในช่วงเวลานี้</p>;
  }

  const maxCount = Math.max(...data.map((d) => d.count), 1);
  const midLabel = Math.ceil(maxCount / 2);

  return (
    <div className="w-full overflow-x-auto pb-1">
      <div className="min-w-[320px]">
        <div className="flex gap-2 sm:gap-3">
          {/* แกน Y */}
          <div className="flex flex-col justify-between text-[11px] text-slate-400 tabular-nums pb-7 pt-5 pr-1 text-right shrink-0 select-none">
            <span>{maxCount}</span>
            <span>{midLabel}</span>
            <span>0</span>
          </div>

          {/* พื้นที่แท่งกราฟ */}
          <div className="flex-1 relative">
            {/* เส้นตารางแนวนอน */}
            <div className="absolute inset-x-0 top-5 bottom-7 flex flex-col justify-between pointer-events-none">
              <div className="border-t border-dashed border-slate-200" />
              <div className="border-t border-dashed border-slate-200" />
              <div className="border-t border-slate-200" />
            </div>

            <div className="relative z-10 flex items-end justify-around gap-2 sm:gap-4 h-48 sm:h-56 pt-5 pb-7 px-2">
              {data.map((d) => {
                const heightPct = d.count > 0 ? Math.max(6, Math.round((d.count / maxCount) * 100)) : 0;
                return (
                  <button
                    key={d.month}
                    type="button"
                    onClick={() => onSelect?.(d.month, d.count)}
                    className={`flex-1 max-w-[68px] min-w-[38px] h-full flex flex-col items-center justify-end group rounded-lg px-1 transition ${
                      onSelect ? 'cursor-pointer hover:bg-blue-50/40' : ''
                    }`}
                    title={`คลิกเพื่อดูรายการเดือน ${formatMonthTh(d.month)} (${d.count} รายการ)`}
                  >
                    <div className="w-full flex-1 flex flex-col items-center justify-end">
                      <span className="text-xs font-bold text-[#142B4A] mb-1 tabular-nums">{d.count}</span>
                      <div
                        className="w-full max-w-[44px] rounded-t-lg bg-gradient-to-t from-[#2865B5] to-sky-400 group-hover:from-[#1f5399] group-hover:to-sky-500 transition-all duration-300 shadow-sm [print-color-adjust:exact]"
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span className="mt-2 text-[11px] font-medium text-slate-600 whitespace-nowrap">
                      {formatMonthTh(d.month)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function TechnicianBarChart({
  technicians,
  onSelect,
}: {
  technicians: Array<{ id: number; fullName: string; total: number; completed: number; active: number }>;
  onSelect?: (tech: { id: number; fullName: string; total: number; completed: number; active: number }) => void;
}) {
  if (technicians.length === 0) {
    return <p className="text-xs text-slate-400 py-8 text-center">ยังไม่มีข้อมูลช่างซ่อม</p>;
  }

  const maxTotal = Math.max(...technicians.map((t) => t.total), 1);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600">
        <span className="flex items-center gap-1.5">
          <i className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block [print-color-adjust:exact]" />
          ซ่อมเสร็จสิ้น
        </span>
        <span className="flex items-center gap-1.5">
          <i className="w-2.5 h-2.5 rounded-sm bg-sky-500 inline-block [print-color-adjust:exact]" />
          กำลังดำเนินการ
        </span>
        <span className="flex items-center gap-1.5">
          <i className="w-2.5 h-2.5 rounded-sm bg-slate-300 inline-block [print-color-adjust:exact]" />
          สถานะอื่น
        </span>
      </div>

      <div className="space-y-1.5">
        {technicians.map((t) => {
          const other = Math.max(0, t.total - t.completed - t.active);
          const completedW = t.total > 0 ? Math.round((t.completed / maxTotal) * 100) : 0;
          const activeW = t.total > 0 ? Math.round((t.active / maxTotal) * 100) : 0;
          const otherW = t.total > 0 ? Math.round((other / maxTotal) * 100) : 0;
          const clickable = Boolean(onSelect);

          const content = (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-700">{t.fullName}</span>
                <span className="text-slate-600 tabular-nums">
                  รวม <strong className="text-[#142B4A]">{t.total}</strong> งาน
                  <span className="text-emerald-600 ml-2">เสร็จ {t.completed}</span>
                  <span className="text-sky-600 ml-2">กำลังทำ {t.active}</span>
                  {clickable && <span className="text-[#2865B5] font-bold ml-1.5 print:hidden">›</span>}
                </span>
              </div>
              <div className="h-4 w-full bg-slate-100 rounded-md overflow-hidden flex [print-color-adjust:exact]">
                {t.completed > 0 && (
                  <div
                    className="h-full bg-emerald-500 [print-color-adjust:exact]"
                    style={{ width: `${completedW}%`, minWidth: '6px' }}
                    title={`ซ่อมเสร็จสิ้น: ${t.completed} งาน`}
                  />
                )}
                {t.active > 0 && (
                  <div
                    className="h-full bg-sky-500 [print-color-adjust:exact]"
                    style={{ width: `${activeW}%`, minWidth: '6px' }}
                    title={`กำลังดำเนินการ: ${t.active} งาน`}
                  />
                )}
                {other > 0 && (
                  <div
                    className="h-full bg-slate-300 [print-color-adjust:exact]"
                    style={{ width: `${otherW}%`, minWidth: '6px' }}
                    title={`สถานะอื่น: ${other} งาน`}
                  />
                )}
              </div>
            </>
          );

          if (clickable) {
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onSelect?.(t)}
                className="w-full text-left space-y-1 p-1.5 -mx-1.5 rounded-lg hover:bg-slate-50 active:bg-slate-100 transition cursor-pointer"
                title={`คลิกเพื่อดูรายการงานของ ${t.fullName}`}
              >
                {content}
              </button>
            );
          }

          return (
            <div key={t.id} className="space-y-1 py-1">
              {content}
            </div>
          );
        })}
      </div>
    </div>
  );
}
