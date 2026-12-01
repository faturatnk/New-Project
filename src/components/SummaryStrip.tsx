import React, { useEffect, useState } from 'react';
import { BookmarkPlus, Eye, EyeOff, FileText } from 'lucide-react';
import { formatCompactIDR, formatIDR } from '../utils/formatters';

interface SummaryStripProps {
  periodLabel: string;
  totalBruto: number;
  overtimePay: number;
  overtimeHours: number;
  totalDeductions: number;
  totalNetto: number;
  activeCount: number;
  overtimeSharePct: number;
  defaultHideAmounts?: boolean;
  hideAmounts?: boolean;
  onToggleHideAmounts?: () => void;
  onSaveMonth: () => void;
  onOpenPayslipModal: () => void;
}

export const SummaryStrip: React.FC<SummaryStripProps> = ({
  periodLabel,
  totalBruto,
  overtimePay,
  overtimeHours,
  totalDeductions,
  totalNetto,
  activeCount,
  overtimeSharePct,
  defaultHideAmounts = false,
  hideAmounts: controlledHideAmounts,
  onToggleHideAmounts,
  onSaveMonth,
  onOpenPayslipModal,
}) => {
  const [internalHideAmounts, setInternalHideAmounts] = useState(defaultHideAmounts);

  useEffect(() => {
    setInternalHideAmounts(defaultHideAmounts);
  }, [defaultHideAmounts]);

  const hideAmounts =
    typeof controlledHideAmounts === 'boolean'
      ? controlledHideAmounts
      : internalHideAmounts;

  const handleTogglePrivacy = () => {
    if (onToggleHideAmounts) {
      onToggleHideAmounts();
    } else {
      setInternalHideAmounts((prev) => !prev);
    }
  };

  const deductionRatio =
    totalBruto > 0
      ? ((totalDeductions / totalBruto) * 100).toFixed(1).replace('.', ',')
      : '0,0';

  const maskCurrency = (value: string) => (hideAmounts ? 'Rp ••••••••' : value);

  return (
    <section
      aria-label="Ringkasan Pendapatan Bulanan"
      className="bg-white border border-sky-200/70 rounded-2xl overflow-hidden shadow-xs"
    >
      {/* Focal Digital Payroll Card Hero ala m-Banking */}
      <div className="relative overflow-hidden px-5 sm:px-8 py-6 sm:py-7 bg-gradient-to-br from-sky-600 via-sky-700 to-sky-900 text-white">
        {/* Subtle geometric sheen overlays */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -right-16 w-64 h-64 rounded-full bg-white/10 blur-2xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-12 w-56 h-56 rounded-full bg-sky-400/15 blur-2xl"
        />

        <div className="relative flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div className="space-y-2.5 min-w-0 flex-1">
            <div className="flex items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs text-sky-100/90 font-medium">
                <span className="font-semibold text-white">GajiKu Card</span>
                <span className="text-sky-300/75" aria-hidden="true">
                  ·
                </span>
                <span>Periode {periodLabel}</span>
              </div>

              <button
                type="button"
                onClick={handleTogglePrivacy}
                aria-label={
                  hideAmounts ? 'Tampilkan nominal gaji' : 'Sembunyikan nominal gaji'
                }
                title={hideAmounts ? 'Tampilkan nominal' : 'Sembunyikan nominal'}
                className="sm:hidden inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-sky-50 transition-colors shrink-0 no-print"
              >
                {hideAmounts ? (
                  <Eye className="w-4 h-4" />
                ) : (
                  <EyeOff className="w-4 h-4" />
                )}
              </button>
            </div>

            <div>
              <p className="text-xs font-medium text-sky-100/85">
                Pendapatan Bersih (Take-Home Pay)
              </p>
              <div className="mt-1 flex items-center gap-3">
                <p className="font-mono text-[26px] sm:text-[38px] leading-tight font-bold tracking-tight text-white tabular-nums break-words">
                  {maskCurrency(formatIDR(totalNetto))}
                </p>
                <button
                  type="button"
                  onClick={handleTogglePrivacy}
                  aria-label={
                    hideAmounts ? 'Tampilkan nominal gaji' : 'Sembunyikan nominal gaji'
                  }
                  title={hideAmounts ? 'Tampilkan nominal' : 'Sembunyikan nominal'}
                  className="hidden sm:inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-sky-50 transition-colors shrink-0 no-print"
                >
                  {hideAmounts ? (
                    <Eye className="w-4 h-4" />
                  ) : (
                    <EyeOff className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {/* Sub-metrik Bruto & Potongan ringkas ala Kartu m-Banking */}
            <div className="pt-1 flex flex-wrap items-center gap-x-6 gap-y-1.5 text-xs">
              <div>
                <span className="text-sky-200/90">Bruto: </span>
                <strong className="font-mono text-white tabular-nums">
                  {hideAmounts ? 'Rp •••••' : formatCompactIDR(totalBruto)}
                </strong>
              </div>
              <div>
                <span className="text-sky-200/90">Potongan: </span>
                <strong className="font-mono text-rose-100 tabular-nums">
                  {hideAmounts
                    ? 'Rp •••••'
                    : totalDeductions > 0
                    ? `-${formatCompactIDR(totalDeductions)}`
                    : formatIDR(0)}
                </strong>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0 no-print">
            <button
              type="button"
              onClick={onSaveMonth}
              className="flex-1 sm:flex-initial min-w-[165px] inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-xs font-semibold text-white bg-white/15 hover:bg-white/25 border border-white/25 rounded-xl transition-colors text-center leading-tight"
            >
              <BookmarkPlus className="w-4 h-4 text-sky-100 shrink-0" />
              <span>Simpan {periodLabel}</span>
            </button>

            <button
              type="button"
              onClick={onOpenPayslipModal}
              className="flex-1 sm:flex-initial min-w-[148px] inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-xs font-semibold text-sky-900 bg-white hover:bg-sky-50 rounded-xl transition-colors text-center leading-tight shadow-xs"
            >
              <FileText className="w-4 h-4 text-sky-700 shrink-0" />
              <span>Cetak Slip PDF</span>
            </button>
          </div>
        </div>
      </div>

      {/* Supporting 3-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-sky-100 bg-sky-50/40">
        <div className="px-5 sm:px-8 py-4 sm:py-5">
          <p className="text-xs font-medium text-slate-500">
            Pendapatan Kotor (Bruto)
          </p>
          <p className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
            {maskCurrency(formatIDR(totalBruto))}
          </p>
          <p className="mt-0.5 text-[11.5px] text-slate-500 tabular-nums">
            {activeCount} sumber aktif
          </p>
        </div>

        <div className="px-5 sm:px-8 py-4 sm:py-5">
          <p className="text-xs font-medium text-slate-500">Total Upah Lembur</p>
          <p className="mt-1 font-mono text-lg font-bold text-sky-800 tabular-nums">
            {maskCurrency(formatIDR(overtimePay))}
          </p>
          <p className="mt-0.5 text-[11.5px] text-slate-500 tabular-nums">
            {overtimeHours} jam · {overtimeSharePct.toFixed(1).replace('.', ',')}% dari bruto
          </p>
        </div>

        <div className="px-5 sm:px-8 py-4 sm:py-5">
          <p className="text-xs font-medium text-slate-500">
            Total Potongan &amp; Pajak
          </p>
          <p className="mt-1 font-mono text-lg font-bold text-rose-600 tabular-nums">
            {hideAmounts
              ? 'Rp ••••••••'
              : totalDeductions > 0
              ? `-${formatIDR(totalDeductions)}`
              : formatIDR(0)}
          </p>
          <p className="mt-0.5 text-[11.5px] text-slate-500 tabular-nums">
            {deductionRatio}% dari total bruto
          </p>
        </div>
      </div>
    </section>
  );
};
