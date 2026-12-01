import React from 'react';
import { MONTH_NAMES } from '../utils/formatters';
import { ThemedSelect } from './ThemedSelect';

interface EditorSettingsPanelProps {
  selectedMonth: number;
  selectedYear: number;
  onChangeMonth: (month: number) => void;
  onChangeYear: (year: number) => void;
}

export const EditorSettingsPanel: React.FC<EditorSettingsPanelProps> = ({
  selectedMonth,
  selectedYear,
  onChangeMonth,
  onChangeYear,
}) => {
  return (
    <section className="bg-white border border-sky-200/70 rounded-2xl overflow-hidden">
      <div className="px-6 py-5 border-b border-sky-100 bg-sky-50/40">
        <h3 className="font-display text-base sm:text-lg font-bold tracking-tight text-slate-900">
          Periode Perhitungan
        </h3>
        <p className="text-xs sm:text-[13px] text-slate-500 mt-1">
          Tentukan bulan dan tahun aktif untuk seluruh perhitungan dan arsip
        </p>
      </div>

      <div className="p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="editor-month"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Bulan
            </label>
            <ThemedSelect
              id="editor-month"
              popupTitle="Pilih Bulan Perhitungan"
              ariaLabel="Bulan perhitungan"
              value={String(selectedMonth)}
              onChange={(val) => onChangeMonth(Number(val))}
              options={MONTH_NAMES.map((name, index) => ({
                value: String(index),
                label: name,
              }))}
              className="w-full min-h-10 py-2 px-3 text-sm font-medium bg-sky-50/40 hover:bg-white border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600 transition-colors"
            />
          </div>

          <div>
            <label
              htmlFor="editor-year"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Tahun
            </label>
            <ThemedSelect
              id="editor-year"
              popupTitle="Pilih Tahun Perhitungan"
              ariaLabel="Tahun perhitungan"
              value={String(selectedYear)}
              onChange={(val) => onChangeYear(Number(val))}
              options={[2024, 2025, 2026, 2027, 2028].map((yr) => ({
                value: String(yr),
                label: String(yr),
              }))}
              className="w-full min-h-10 py-2 px-3 text-sm font-mono font-medium tabular-nums bg-sky-50/40 hover:bg-white border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600 transition-colors"
            />
          </div>
        </div>

        <p className="text-xs text-slate-500">
          Periode aktif saat ini:{' '}
          <strong className="text-sky-700 font-semibold">
            {MONTH_NAMES[selectedMonth]} {selectedYear}
          </strong>
        </p>
      </div>
    </section>
  );
};
