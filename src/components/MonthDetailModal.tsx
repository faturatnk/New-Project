import React from 'react';
import { CheckCircle2, Download, FileDown, Trash2, X } from 'lucide-react';
import { MonthlySnapshot, PayslipProfile } from '../types/income';
import { exportMonthlyCSV } from '../utils/formatters';
import { exportPayslipPDF } from '../utils/payslipPdf';
import { useScrollLock } from '../hooks/useScrollLock';
import { MonthMutationReceipt } from './MonthMutationReceipt';

interface MonthDetailModalProps {
  snapshot: MonthlySnapshot | null;
  isUnsavedActive?: boolean;
  payslipProfile: PayslipProfile;
  onClose: () => void;
  onDelete?: (id: string) => void;
  onDownloadedPDF: (label: string) => void;
}

export const MonthDetailModal: React.FC<MonthDetailModalProps> = ({
  snapshot,
  isUnsavedActive = false,
  payslipProfile,
  onClose,
  onDelete,
  onDownloadedPDF,
}) => {
  useScrollLock(Boolean(snapshot));

  if (!snapshot) return null;

  const hasItemizedData =
    Array.isArray(snapshot.items) &&
    Array.isArray(snapshot.deductionItems) &&
    Boolean(snapshot.overtimeConfig);

  const baseSalary = (snapshot.items ?? [])
    .filter(
      (i) => i.enabled && !i.isAutoOvertime && !i.autoRule && i.category === 'gaji'
    )
    .reduce((sum, i) => sum + i.amount, 0);

  const fixedAllowances = (snapshot.items ?? [])
    .filter(
      (i) =>
        i.enabled &&
        !i.isAutoOvertime &&
        !i.autoRule &&
        i.category === 'tunjangan'
    )
    .reduce((sum, i) => sum + i.amount, 0);

  const fixedBase = snapshot.byCategory.gaji + snapshot.byCategory.tunjangan;
  const taxableBruto = snapshot.taxableBruto ?? snapshot.bruto;

  const handleDownloadPDF = () => {
    if (!snapshot.items || !snapshot.deductionItems || !snapshot.overtimeConfig)
      return;
    exportPayslipPDF({
      periodLabel: snapshot.label,
      monthKey: snapshot.monthKey,
      profile: payslipProfile,
      items: snapshot.items,
      deductions: snapshot.deductionItems,
      overtimeConfig: snapshot.overtimeConfig,
      byCategory: snapshot.byCategory,
      baseSalary,
      fixedAllowances,
      fixedBase,
      totalBruto: snapshot.bruto,
      taxableBruto,
      totalDeductions: snapshot.deductions,
      totalNetto: snapshot.netto,
    });
    onDownloadedPDF(snapshot.label);
  };

  const handleDownloadCSV = () => {
    if (!snapshot.items || !snapshot.deductionItems) return;
    exportMonthlyCSV(
      snapshot.label,
      snapshot.items,
      snapshot.deductionItems,
      baseSalary,
      fixedBase,
      snapshot.bruto,
      taxableBruto,
      snapshot.deductions,
      snapshot.netto
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-5 bg-slate-900/50 backdrop-blur-xs no-print overscroll-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="month-detail-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[760px] max-h-[88dvh] bg-white border border-sky-200/80 rounded-t-3xl sm:rounded-2xl shadow-xl flex flex-col overflow-hidden overscroll-contain animate-sheet-up">
        {/* Mobile Drag Handle */}
        <div
          aria-hidden="true"
          className="sm:hidden w-10 h-1.5 bg-slate-300 rounded-full mx-auto mt-2.5 shrink-0"
        />

        {/* Header Resi ala m-Banking */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-white sm:bg-sky-50/40 border-b border-dashed border-sky-200 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="w-9 h-9 rounded-full bg-emerald-50 border border-emerald-200/80 flex items-center justify-center text-emerald-600 shrink-0"
              aria-hidden="true"
            >
              <CheckCircle2 className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2
                id="month-detail-title"
                className="font-display text-sm sm:text-base font-semibold text-slate-900 leading-snug break-words"
              >
                Rincian Mutasi · {snapshot.label}
              </h2>
              <p className="text-[11.5px] sm:text-xs text-slate-500 mt-0.5 leading-snug break-words">
                {isUnsavedActive
                  ? 'Periode aktif saat ini (belum diarsipkan)'
                  : `Tersimpan pada ${new Intl.DateTimeFormat('id-ID', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    }).format(new Date(snapshot.savedAt))}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail bulan"
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-sky-100 rounded-xl transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 sm:p-6">
          <MonthMutationReceipt
            snapshot={snapshot}
            isUnsavedActive={isUnsavedActive}
            payslipProfile={payslipProfile}
            onDownloadedPDF={onDownloadedPDF}
            showInlineActions={false}
          />
        </div>

        {/* Footer Actions */}
        <div className="px-4 sm:px-6 py-3 sm:py-3.5 bg-sky-50/40 border-t border-sky-100 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div>
            {!isUnsavedActive && onDelete && (
              <button
                type="button"
                onClick={() => {
                  onDelete(snapshot.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-700 bg-rose-50/80 hover:bg-rose-100 border border-rose-200/80 rounded-lg transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus Arsip</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            {hasItemizedData && (
              <>
                <button
                  type="button"
                  onClick={handleDownloadCSV}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-sky-700 bg-white hover:bg-sky-50 border border-sky-200 rounded-lg transition-colors"
                >
                  <Download className="w-3.5 h-3.5 text-sky-600" />
                  <span>Unduh CSV</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPDF}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-sky-700 bg-white hover:bg-sky-50 border border-sky-200 rounded-lg transition-colors"
                >
                  <FileDown className="w-3.5 h-3.5 text-sky-600" />
                  <span>Unduh Slip PDF</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
