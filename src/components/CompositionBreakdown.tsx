import React from 'react';
import { IncomeCategory, IncomeItem } from '../types/income';
import { CATEGORY_COLORS, CATEGORY_LABELS, formatIDR } from '../utils/formatters';

interface CompositionBreakdownProps {
  byCategory: Record<IncomeCategory, number>;
  items: IncomeItem[];
  totalBruto: number;
  totalNetto: number;
  totalDeductions: number;
}

const CATEGORIES: IncomeCategory[] = [
  'gaji',
  'tunjangan',
  'lembur',
  'lainnya',
];

export const CompositionBreakdown: React.FC<CompositionBreakdownProps> = ({
  byCategory,
  items,
  totalBruto,
  totalNetto,
  totalDeductions,
}) => {
  const allowanceItems = items.filter(
    (item) =>
      item.enabled &&
      (item.category === 'tunjangan' || item.category === 'tunjangan_perusahaan')
  );

  return (
    <section className="bg-white border border-sky-200/70 rounded-2xl h-full flex flex-col overflow-hidden">
      <div className="px-6 py-4.5 border-b border-sky-100 bg-sky-50/40">
        <h2 className="font-display text-[15px] font-semibold text-slate-900">
          Komposisi Pendapatan
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Proporsi tiap kategori terhadap pendapatan kotor
        </p>
      </div>

      <div className="p-6 space-y-5 flex-1 flex flex-col justify-between">
        <div className="space-y-5">
          {/* Stacked proportional bar */}
          <div
            className="h-2.5 w-full bg-sky-50 rounded-full overflow-hidden flex"
            role="img"
            aria-label="Diagram proporsi pendapatan per kategori"
          >
            {totalBruto > 0 &&
              CATEGORIES.map((cat) => {
                const amount =
                  cat === 'tunjangan'
                    ? (byCategory.tunjangan || 0) +
                      (byCategory.tunjangan_perusahaan || 0)
                    : byCategory[cat] || 0;
                const pct = (amount / totalBruto) * 100;
                if (pct <= 0) return null;
                return (
                  <div
                    key={cat}
                    style={{
                      width: `${pct}%`,
                      backgroundColor: CATEGORY_COLORS[cat],
                    }}
                    title={`${CATEGORY_LABELS[cat]}: ${formatIDR(amount)} (${pct.toFixed(1)}%)`}
                    className="h-full transition-all duration-200 border-r border-white last:border-r-0"
                  />
                );
              })}
          </div>

          {/* Category breakdown list */}
          <div className="divide-y divide-sky-100">
            {CATEGORIES.map((cat) => {
              const amount =
                cat === 'tunjangan'
                  ? (byCategory.tunjangan || 0) +
                    (byCategory.tunjangan_perusahaan || 0)
                  : byCategory[cat] || 0;
              const pct = totalBruto > 0 ? (amount / totalBruto) * 100 : 0;

              return (
                <div key={cat} className="py-3">
                  <div className="flex items-center justify-between gap-3 text-[13.5px]">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: CATEGORY_COLORS[cat] }}
                        aria-hidden="true"
                      />
                      <span className="font-medium text-slate-800 leading-snug">
                        {CATEGORY_LABELS[cat]}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums whitespace-nowrap">
                      <span className="text-xs text-slate-400 text-right">
                        {pct.toFixed(1).replace('.', ',')}%
                      </span>
                      <span className="text-xs font-semibold text-slate-900 min-w-[108px] text-right">
                        {formatIDR(amount)}
                      </span>
                    </div>
                  </div>

                  {/* Rincian Jenis Tunjangan di dalam Tunjangan */}
                  {cat === 'tunjangan' && allowanceItems.length > 0 && (
                    <div className="mt-2.5 ml-3 pl-3 border-l border-sky-200/80 space-y-2">
                      {allowanceItems.map((allowance) => {
                        const itemPct =
                          totalBruto > 0 ? (allowance.amount / totalBruto) * 100 : 0;
                        return (
                          <div
                            key={allowance.id}
                            className="flex items-start justify-between gap-2.5 text-xs"
                          >
                            <span className="text-xs sm:text-[12.5px] font-medium text-slate-600 leading-snug break-words min-w-0 flex-1">
                              {allowance.name}
                            </span>
                            <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums whitespace-nowrap pt-0.5">
                              <span className="text-[11px] text-slate-400 text-right">
                                {itemPct.toFixed(1).replace('.', ',')}%
                              </span>
                              <span className="text-xs font-medium text-slate-700 min-w-[84px] text-right">
                                {formatIDR(allowance.amount)}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Net vs Bruto Summary */}
        <div className="pt-4 border-t border-sky-100 space-y-2 text-xs">
          <div className="flex items-center justify-between text-slate-500">
            <span>Total Bruto</span>
            <span className="font-mono font-medium text-slate-900 tabular-nums">
              {formatIDR(totalBruto)}
            </span>
          </div>
          <div className="flex items-center justify-between text-slate-500">
            <span>Potongan & Pajak</span>
            <span className="font-mono font-medium text-rose-600 tabular-nums">
              {totalDeductions > 0 ? `-${formatIDR(totalDeductions)}` : formatIDR(0)}
            </span>
          </div>
          <div className="pt-2.5 border-t border-sky-100 flex items-center justify-between text-sm font-semibold text-slate-900">
            <span>Take-Home Pay</span>
            <span className="font-mono text-base font-bold text-sky-700 tabular-nums">
              {formatIDR(totalNetto)}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
};
