import React from 'react';
import { FileDown, Printer, X } from 'lucide-react';
import {
  DeductionItem,
  IncomeCategory,
  IncomeItem,
  OvertimeConfig,
  PayslipProfile,
} from '../types/income';
import { PayslipDocument } from './PayslipDocument';
import { exportPayslipPDF } from '../utils/payslipPdf';
import { useScrollLock } from '../hooks/useScrollLock';

interface PayslipPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDownloaded: () => void;
  periodLabel: string;
  monthKey: string;
  profile: PayslipProfile;
  items: IncomeItem[];
  deductions: DeductionItem[];
  overtimeConfig: OvertimeConfig;
  byCategory: Record<IncomeCategory, number>;
  baseSalary: number;
  fixedAllowances: number;
  fixedBase: number;
  totalBruto: number;
  taxableBruto: number;
  totalDeductions: number;
  totalNetto: number;
  holidayDates?: Set<string>;
}

export const PayslipPreviewModal: React.FC<PayslipPreviewModalProps> = ({
  isOpen,
  onClose,
  onDownloaded,
  periodLabel,
  monthKey,
  profile,
  items,
  deductions,
  overtimeConfig,
  byCategory,
  baseSalary,
  fixedAllowances,
  fixedBase,
  totalBruto,
  taxableBruto,
  totalDeductions,
  totalNetto,
  holidayDates,
}) => {
  useScrollLock(isOpen);

  if (!isOpen) return null;

  const handleDownloadPDF = () => {
    exportPayslipPDF({
      periodLabel,
      monthKey,
      profile,
      items,
      deductions,
      overtimeConfig,
      byCategory,
      baseSalary,
      fixedAllowances,
      fixedBase,
      totalBruto,
      taxableBruto,
      totalDeductions,
      totalNetto,
      holidayDates,
    });
    onDownloaded();
  };

  const hasProfileInfo = Boolean(
    profile.companyName.trim() ||
      profile.employeeName.trim() ||
      profile.employeeId.trim() ||
      profile.jobTitle.trim() ||
      profile.department.trim()
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/50 backdrop-blur-xs no-print overscroll-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payslip-modal-title"
    >
      <div className="w-full max-w-[860px] max-h-[86dvh] sm:max-h-[88dvh] bg-[#F8FAFC] border border-sky-200/80 rounded-2xl shadow-xl flex flex-col overflow-hidden overscroll-contain">
        {/* Top Action Bar */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-white border-b border-sky-100 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="min-w-0">
            <h2
              id="payslip-modal-title"
              className="font-display text-sm sm:text-base font-semibold text-slate-900 leading-snug break-words"
            >
              Pratinjau Slip Gaji PDF · {periodLabel}
            </h2>
            <p className="text-[11.5px] sm:text-xs text-slate-500 mt-0.5">
              Format A4 siap unduh PDF atau cetak langsung
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-sky-50 border border-sky-200 rounded-lg transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5 text-sky-600" />
              <span>Cetak</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadPDF}
              className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Unduh PDF</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pratinjau slip gaji"
              className="p-2 text-slate-400 hover:text-slate-700 hover:bg-sky-50 rounded-lg transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable A4 Preview Area */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-3 sm:p-6 space-y-3">
          <div className="max-w-[780px] mx-auto shadow-sm rounded-xl">
            <PayslipDocument
              periodLabel={periodLabel}
              monthKey={monthKey}
              profile={profile}
              items={items}
              deductions={deductions}
              overtimeConfig={overtimeConfig}
              byCategory={byCategory}
              baseSalary={baseSalary}
              fixedAllowances={fixedAllowances}
              fixedBase={fixedBase}
              totalBruto={totalBruto}
              taxableBruto={taxableBruto}
              totalDeductions={totalDeductions}
              totalNetto={totalNetto}
              holidayDates={holidayDates}
            />
          </div>

          {!hasProfileInfo && (
            <p className="max-w-[780px] mx-auto text-[11.5px] text-slate-500 text-center">
              Tips: Tambahkan Nama Karyawan, Jabatan, NIK, atau Nama Perusahaan melalui{' '}
              <span className="font-medium text-sky-700">Pengaturan → Identitas Slip Gaji PDF</span>{' '}
              agar otomatis tercantum pada slip PDF.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
