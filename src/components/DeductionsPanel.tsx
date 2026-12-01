import React, { useEffect, useMemo, useState } from 'react';
import { CalendarX2, Check, Pencil, Plus, Receipt, Trash2 } from 'lucide-react';
import { DeductionItem, PTKPStatus } from '../types/income';
import {
  PTKP_OPTIONS,
  calculateDailyWage,
  calculateDeductionAmount,
  formatIDR,
  formatNumberID,
  getPPh21TERInfo,
  parseCurrencyDigits,
} from '../utils/formatters';
import { ThemedSelect } from './ThemedSelect';

interface DeductionsPanelProps {
  deductions: DeductionItem[];
  baseSalary: number;
  fixedBase: number;
  taxableBruto: number;
  totalDeductions: number;
  onToggle: (id: string) => void;
  onUpdateValue: (id: string, value: number) => void;
  onUpdatePtkp: (id: string, ptkpStatus: PTKPStatus) => void;
  onUpdateAbsence: (
    id: string,
    patch: Partial<Pick<DeductionItem, 'absenceDays' | 'workDaysPerMonth' | 'basis' | 'enabled'>>
  ) => void;
  onAddDeduction: (item: Omit<DeductionItem, 'id'>) => void;
  onDeleteDeduction: (id: string) => void;
}

const MANDATORY_IDS = new Set([
  'ded-bpjs-kes',
  'ded-bpjs-jht',
  'ded-bpjs-jp',
  'ded-pph21',
]);

export const DeductionsPanel: React.FC<DeductionsPanelProps> = ({
  deductions,
  baseSalary,
  fixedBase,
  taxableBruto,
  onToggle,
  onUpdateValue,
  onUpdatePtkp,
  onUpdateAbsence,
  onAddDeduction,
  onDeleteDeduction,
}) => {
  const [editingDedId, setEditingDedId] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<'percentage' | 'fixed'>('fixed');
  const [newBasis, setNewBasis] = useState<'gaji_pokok' | 'gaji_tetap' | 'bruto'>('gaji_tetap');
  const [newValue, setNewValue] = useState('');

  const { mandatoryDeductions, absenceDeduction, otherDeductions } = useMemo(() => {
    const mandatory: DeductionItem[] = [];
    let absence: DeductionItem | null = null;
    const others: DeductionItem[] = [];

    deductions.forEach((d) => {
      if (d.type === 'absence_daily') {
        absence = d;
      } else if (MANDATORY_IDS.has(d.id) || d.type === 'pph21_ptkp') {
        mandatory.push(d);
      } else {
        others.push(d);
      }
    });

    return {
      mandatoryDeductions: mandatory,
      absenceDeduction: absence as DeductionItem | null,
      otherDeductions: others,
    };
  }, [deductions]);

  const [absenceDaysInput, setAbsenceDaysInput] = useState<string>(
    String(absenceDeduction?.absenceDays ?? 0)
  );

  useEffect(() => {
    setAbsenceDaysInput(String(absenceDeduction?.absenceDays ?? 0));
  }, [absenceDeduction?.absenceDays]);

  const mandatoryTotal = useMemo(
    () =>
      mandatoryDeductions.reduce(
        (sum, d) => sum + calculateDeductionAmount(d, baseSalary, fixedBase, taxableBruto),
        0
      ),
    [mandatoryDeductions, baseSalary, fixedBase, taxableBruto]
  );

  const absenceTotal = useMemo(
    () =>
      absenceDeduction
        ? calculateDeductionAmount(absenceDeduction, baseSalary, fixedBase, taxableBruto)
        : 0,
    [absenceDeduction, baseSalary, fixedBase, taxableBruto]
  );

  const otherTotal = useMemo(
    () =>
      otherDeductions.reduce(
        (sum, d) => sum + calculateDeductionAmount(d, baseSalary, fixedBase, taxableBruto),
        0
      ),
    [otherDeductions, baseSalary, fixedBase, taxableBruto]
  );

  const dailyWage = useMemo(
    () =>
      calculateDailyWage(
        baseSalary,
        fixedBase,
        absenceDeduction?.basis ?? 'gaji_pokok',
        absenceDeduction?.workDaysPerMonth ?? 21
      ),
    [baseSalary, fixedBase, absenceDeduction?.basis, absenceDeduction?.workDaysPerMonth]
  );

  const handleSubmitOther = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;

    const numericVal =
      newType === 'percentage'
        ? Math.min(100, Math.max(0, Number(newValue.replace(',', '.')) || 0))
        : parseCurrencyDigits(newValue);

    onAddDeduction({
      name: trimmed,
      type: newType,
      basis: newBasis,
      roleGroup: 'karyawan',
      value: numericVal,
      enabled: true,
      notes: 'Potongan lainnya',
    });

    setNewName('');
    setNewValue('');
    setNewType('fixed');
  };

  const renderDeductionRow = (ded: DeductionItem) => {
    const computedAmount = calculateDeductionAmount(
      ded,
      baseSalary,
      fixedBase,
      taxableBruto
    );
    const pphInfo =
      ded.type === 'pph21_ptkp'
        ? getPPh21TERInfo(ded.ptkpStatus ?? 'TK/0', taxableBruto)
        : null;

    const basisLabel =
      ded.basis === 'gaji_pokok'
        ? 'Gaji Pokok'
        : ded.basis === 'gaji_tetap'
        ? 'Gaji + Tunjangan'
        : 'Total Bruto';

    const isEditing = editingDedId === ded.id;
    const ptkpOption =
      ded.type === 'pph21_ptkp'
        ? PTKP_OPTIONS.find((opt) => opt.code === (ded.ptkpStatus ?? 'TK/0')) ??
          PTKP_OPTIONS[0]
        : null;

    return (
      <div
        key={ded.id}
        className={`px-5 sm:px-6 py-4 space-y-2.5 ${
          !ded.enabled ? 'opacity-55 bg-sky-50/20' : ''
        }`}
      >
        <div className="flex flex-wrap sm:flex-nowrap items-start sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <input
              type="checkbox"
              checked={ded.enabled}
              onChange={() => onToggle(ded.id)}
              aria-label={`Aktifkan ${ded.name}`}
              className="mt-1 h-4 w-4 rounded border-sky-300 text-sky-600 focus:ring-sky-600 cursor-pointer shrink-0"
            />
            <div className="min-w-0">
              <p className="text-[13.5px] font-semibold text-slate-900 leading-snug break-words">
                {ded.name}
              </p>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                {ded.type === 'pph21_ptkp' && pphInfo
                  ? `TER Kategori ${pphInfo.terCategory} · ${String(pphInfo.ratePct).replace('.', ',')}% × Bruto Pajak ${formatIDR(taxableBruto)}`
                  : ded.type === 'percentage'
                  ? `${ded.value}% dari ${basisLabel}${
                      ded.maxWageCap
                        ? ` · Plafon maks. ${formatIDR(ded.maxWageCap)}`
                        : ''
                    }${!MANDATORY_IDS.has(ded.id) ? ' · Potongan manual bulan ini' : ''}`
                  : 'Potongan manual bulan ini'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pl-7 sm:pl-0 shrink-0 ml-auto">
            {ded.type === 'percentage' &&
              (isEditing ? (
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.01}
                    autoFocus
                    value={ded.value}
                    onChange={(e) =>
                      onUpdateValue(
                        ded.id,
                        Math.min(100, Math.max(0, Number(e.target.value) || 0))
                      )
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        setEditingDedId(null);
                      }
                    }}
                    aria-label={`Persentase ${ded.name}`}
                    className="w-16 h-8 px-1.5 text-right font-mono text-xs tabular-nums border border-sky-500 ring-2 ring-sky-500/20 rounded-lg bg-white text-slate-800 focus:outline-none"
                  />
                  <span className="text-xs text-slate-500">%</span>
                </div>
              ) : (
                <span
                  className="inline-flex items-center h-8 px-2.5 bg-sky-50/50 border border-sky-200/80 rounded-lg font-mono text-xs font-medium text-slate-700 tabular-nums select-none"
                  title="Persentase terkunci. Klik Edit untuk mengubah."
                >
                  {ded.value}%
                </span>
              ))}

            {ded.type === 'fixed' &&
              (isEditing ? (
                <input
                  type="text"
                  inputMode="numeric"
                  autoFocus
                  value={formatNumberID(ded.value)}
                  onChange={(e) =>
                    onUpdateValue(ded.id, parseCurrencyDigits(e.target.value))
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      setEditingDedId(null);
                    }
                  }}
                  aria-label={`Nominal ${ded.name}`}
                  className="w-28 h-8 px-2.5 text-right font-mono text-xs tabular-nums border border-sky-500 ring-2 ring-sky-500/20 rounded-lg bg-white text-slate-800 focus:outline-none"
                />
              ) : (
                <span
                  className="inline-flex items-center h-8 px-2.5 bg-sky-50/50 border border-sky-200/80 rounded-lg font-mono text-xs font-medium text-slate-700 tabular-nums select-none"
                  title="Klik Edit untuk mengubah nominal potongan"
                >
                  {formatIDR(ded.value)}
                </span>
              ))}

            <span className="min-w-[104px] text-right font-mono text-xs font-semibold text-rose-600 tabular-nums whitespace-nowrap">
              {ded.enabled && computedAmount > 0
                ? `-${formatIDR(computedAmount)}`
                : formatIDR(0)}
            </span>

            <button
              type="button"
              onClick={() =>
                setEditingDedId((curr) => (curr === ded.id ? null : ded.id))
              }
              aria-label={isEditing ? `Simpan ${ded.name}` : `Edit ${ded.name}`}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                isEditing
                  ? 'bg-sky-600 text-white hover:bg-sky-700'
                  : 'bg-sky-50 text-sky-700 hover:bg-sky-100 border border-sky-200/80'
              }`}
            >
              {isEditing ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Simpan</span>
                </>
              ) : (
                <>
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onDeleteDeduction(ded.id)}
              aria-label={`Hapus ${ded.name}`}
              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {ded.type === 'pph21_ptkp' && ptkpOption && (
          <div className="pl-7 space-y-2 pt-1">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <label
                htmlFor={`ptkp-${ded.id}`}
                className="text-xs text-slate-600 whitespace-nowrap"
              >
                Jenis PTKP (PP 58/2023):
              </label>
              {isEditing ? (
                <ThemedSelect
                  id={`ptkp-${ded.id}`}
                  popupTitle="Pilih Jenis PTKP (PP 58/2023)"
                  ariaLabel="Jenis PTKP (PP 58/2023)"
                  autoFocus
                  value={ded.ptkpStatus ?? 'TK/0'}
                  onChange={(val) => onUpdatePtkp(ded.id, val as PTKPStatus)}
                  options={PTKP_OPTIONS.map((opt) => ({
                    value: opt.code,
                    label: opt.label,
                  }))}
                  className="flex-1 min-w-[230px] max-w-[320px] min-h-8 py-1 px-2.5 text-xs bg-white border border-sky-500 ring-2 ring-sky-500/20 rounded-lg text-slate-800 focus:outline-none"
                />
              ) : (
                <div
                  className="inline-flex items-center min-h-8 py-1 px-2.5 bg-sky-50/50 border border-sky-200/80 rounded-lg text-xs font-medium text-slate-700 select-none"
                  title="Status PTKP terkunci. Klik Edit untuk mengubah."
                >
                  {ptkpOption.label}
                </div>
              )}
            </div>

            {pphInfo && ded.enabled && taxableBruto > 0 && pphInfo.ratePct === 0 && (
              <p className="text-[11px] text-sky-800 bg-sky-50/70 border border-sky-200/70 rounded-lg px-3 py-2 leading-relaxed">
                Sesuai aturan pemerintah (<strong>PP 58/2023 TER Kategori {pphInfo.terCategory}</strong>), tarif pajak adalah{' '}
                <strong>0% (Rp 0)</strong> selama Bruto Pajak ≤{' '}
                <strong className="font-mono">{formatIDR(pphInfo.zeroTaxLimit)}</strong>/bulan. PPh 21 akan otomatis terpotong saat lembur atau bonus membuat Bruto Pajak melewati batas tersebut.
              </p>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* 1. Potongan Wajib & Pajak */}
      <section className="bg-white border border-sky-200/70 rounded-2xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4.5 border-b border-sky-100 bg-sky-50/40">
          <h3 className="font-display text-base sm:text-[17px] font-bold tracking-tight text-slate-900">
            Potongan Wajib &amp; Pajak
          </h3>
          <p className="text-xs sm:text-[13px] text-slate-500 mt-1">
            Sesuaikan persentase BPJS Kesehatan, JHT, JP, dan status PTKP PPh 21 TER
          </p>
        </div>

        <div className="divide-y divide-sky-100">
          {mandatoryDeductions.length === 0 ? (
            <p className="px-6 py-5 text-xs text-slate-500">
              Belum ada komponen potongan wajib aktif.
            </p>
          ) : (
            mandatoryDeductions.map(renderDeductionRow)
          )}
        </div>

        <div className="px-5 sm:px-6 py-3.5 bg-sky-50/40 border-t border-sky-100 flex items-center justify-between gap-3">
          <span className="text-xs font-medium text-slate-600">
            Subtotal Potongan Wajib &amp; Pajak
          </span>
          <span className="font-mono text-sm font-bold text-rose-600 tabular-nums whitespace-nowrap">
            {mandatoryTotal > 0 ? `-${formatIDR(mandatoryTotal)}` : formatIDR(0)}
          </span>
        </div>
      </section>

      {/* 2. Potongan Absensi (Otomatis Potong dari Upah Harian) */}
      {absenceDeduction && (
        <section className="bg-white border border-sky-200/70 rounded-2xl overflow-hidden">
          <div className="px-5 sm:px-6 py-4.5 border-b border-sky-100 bg-sky-50/40 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <CalendarX2 className="w-4.5 h-4.5 text-sky-700 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <h3 className="font-display text-base sm:text-[17px] font-bold tracking-tight text-slate-900">
                  Potongan Absensi
                </h3>
                <p className="text-xs sm:text-[13px] text-slate-500 mt-0.5">
                  Otomatis memotong dari upah harian berdasarkan jumlah hari tidak masuk kerja
                </p>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none shrink-0">
              <input
                type="checkbox"
                checked={absenceDeduction.enabled}
                onChange={() => onToggle(absenceDeduction.id)}
                className="h-4 w-4 rounded border-sky-300 text-sky-600 focus:ring-sky-600"
              />
              <span>Aktifkan</span>
            </label>
          </div>

          <div
            className={`p-5 sm:p-6 space-y-4 ${
              !absenceDeduction.enabled ? 'opacity-55 pointer-events-none' : ''
            }`}
          >
            {/* Strip Info Upah Harian */}
            <div className="px-4 py-3 rounded-xl bg-sky-50/70 border border-sky-200/70 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-slate-600">
                Upah harian otomatis (
                {absenceDeduction.basis === 'gaji_tetap'
                  ? 'Gaji + Tunjangan'
                  : 'Gaji Pokok'}{' '}
                ÷ {absenceDeduction.workDaysPerMonth ?? 21} hari):
              </span>
              <span className="font-mono font-bold text-sky-800 tabular-nums whitespace-nowrap">
                {formatIDR(dailyWage)} / hari
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
              {/* Jumlah Hari Absen */}
              <div>
                <div className="flex items-center justify-between gap-1.5 mb-1.5">
                  <label
                    htmlFor="absence-days"
                    className="text-xs font-semibold text-slate-700"
                  >
                    Hari Tidak Hadir
                  </label>
                  <div className="flex items-center gap-1">
                    {[0, 1, 2, 3].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => {
                          setAbsenceDaysInput(String(d));
                          onUpdateAbsence(absenceDeduction.id, { absenceDays: d });
                        }}
                        className={`px-1.5 py-0.5 text-[10.5px] font-mono font-medium rounded border transition-colors ${
                          (absenceDeduction.absenceDays ?? 0) === d
                            ? 'bg-sky-600 text-white border-sky-600'
                            : 'text-sky-700 bg-sky-50 hover:bg-sky-100 border-sky-200/80'
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="relative flex items-center">
                  <input
                    id="absence-days"
                    type="text"
                    inputMode="decimal"
                    value={absenceDaysInput}
                    onChange={(e) => {
                      const normalized = e.target.value
                        .replace(/,/g, '.')
                        .replace(/[^0-9.]/g, '');
                      if (!normalized) {
                        setAbsenceDaysInput('');
                        onUpdateAbsence(absenceDeduction.id, { absenceDays: 0 });
                        return;
                      }
                      const dotIdx = normalized.indexOf('.');
                      const cleanDecimal =
                        dotIdx === -1
                          ? normalized
                          : `${normalized.slice(0, dotIdx + 1)}${normalized
                              .slice(dotIdx + 1)
                              .replace(/\./g, '')}`;
                      const stripped = cleanDecimal.replace(/^0+(?=\d)/, '');
                      const clamped = Math.min(31, Number(stripped) || 0);
                      const displayVal =
                        Number(stripped) > 31
                          ? '31'
                          : stripped.startsWith('.')
                          ? `0${stripped}`
                          : stripped;
                      setAbsenceDaysInput(displayVal);
                      onUpdateAbsence(absenceDeduction.id, { absenceDays: clamped });
                    }}
                    onBlur={() => {
                      const trimmed = absenceDaysInput.trim();
                      if (!trimmed || Number.isNaN(Number(trimmed))) {
                        setAbsenceDaysInput('0');
                        onUpdateAbsence(absenceDeduction.id, { absenceDays: 0 });
                        return;
                      }
                      const valid = Math.min(31, Math.max(0, Number(trimmed)));
                      setAbsenceDaysInput(String(valid));
                      onUpdateAbsence(absenceDeduction.id, { absenceDays: valid });
                    }}
                    placeholder="0"
                    className="w-full h-9.5 pl-3 pr-11 text-right font-mono text-xs font-semibold tabular-nums bg-white border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                  />
                  <span className="absolute right-3 text-[11px] font-medium text-slate-400 pointer-events-none">
                    hari
                  </span>
                </div>
              </div>

              {/* Basis Upah Harian */}
              <div>
                <label
                  htmlFor="absence-basis"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Basis Upah Harian
                </label>
                <ThemedSelect
                  id="absence-basis"
                  popupTitle="Pilih Basis Upah Harian"
                  ariaLabel="Basis upah harian"
                  value={absenceDeduction.basis}
                  onChange={(val) =>
                    onUpdateAbsence(absenceDeduction.id, {
                      basis: val as 'gaji_pokok' | 'gaji_tetap',
                    })
                  }
                  options={[
                    { value: 'gaji_pokok', label: 'Gaji Pokok' },
                    { value: 'gaji_tetap', label: 'Gaji Pokok + Tunjangan' },
                  ]}
                  className="w-full min-h-9.5 py-1.5 px-3 text-xs font-medium bg-white hover:bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:border-sky-600"
                />
              </div>

              {/* Pembagi Hari Kerja */}
              <div>
                <label
                  htmlFor="absence-divisor"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Pembagi Hari Kerja
                </label>
                <ThemedSelect
                  id="absence-divisor"
                  popupTitle="Pilih Pembagi Hari Kerja per Bulan"
                  ariaLabel="Pembagi hari kerja per bulan"
                  value={String(absenceDeduction.workDaysPerMonth ?? 21)}
                  onChange={(val) =>
                    onUpdateAbsence(absenceDeduction.id, {
                      workDaysPerMonth: Number(val) || 21,
                    })
                  }
                  options={[
                    { value: '21', label: '21 hari (5 hari kerja)' },
                    { value: '25', label: '25 hari (6 hari kerja)' },
                    { value: '30', label: '30 hari kalender' },
                  ]}
                  className="w-full min-h-9.5 py-1.5 px-3 text-xs font-medium bg-white hover:bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:border-sky-600"
                />
              </div>
            </div>
          </div>

          <div className="px-5 sm:px-6 py-3.5 bg-sky-50/40 border-t border-sky-100 flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-slate-600">
              Total Potongan Absensi ({absenceDeduction.absenceDays ?? 0} hari)
            </span>
            <span className="font-mono text-sm font-bold text-rose-600 tabular-nums whitespace-nowrap">
              {absenceTotal > 0 ? `-${formatIDR(absenceTotal)}` : formatIDR(0)}
            </span>
          </div>
        </section>
      )}

      {/* 3. Input Potongan Lainnya */}
      <section className="bg-white border border-sky-200/70 rounded-2xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4.5 border-b border-sky-100 bg-sky-50/40 flex items-start gap-2.5">
          <Receipt className="w-4.5 h-4.5 text-sky-700 shrink-0 mt-0.5" />
          <div>
            <h3 className="font-display text-base sm:text-[17px] font-bold tracking-tight text-slate-900">
              Input Potongan Lainnya
            </h3>
            <p className="text-xs sm:text-[13px] text-slate-500 mt-0.5">
              Tambahkan potongan tambahan seperti kasbon, iuran koperasi, seragam, atau cicilan lainnya
            </p>
          </div>
        </div>

        {/* Form Input Potongan Lainnya */}
        <form
          onSubmit={handleSubmitOther}
          className="p-5 sm:p-6 bg-sky-50/30 border-b border-sky-100 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-5">
              <label
                htmlFor="other-ded-name"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Nama Potongan
              </label>
              <input
                id="other-ded-name"
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Misal: Kasbon / Iuran Koperasi"
                className="w-full h-9.5 px-3 text-xs bg-white border border-sky-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
              />
            </div>

            <div className="sm:col-span-3">
              <label
                htmlFor="other-ded-type"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Tipe
              </label>
              <ThemedSelect
                id="other-ded-type"
                popupTitle="Pilih Tipe Potongan"
                ariaLabel="Tipe potongan lainnya"
                value={newType}
                onChange={(val) => setNewType(val as 'percentage' | 'fixed')}
                options={[
                  { value: 'fixed', label: 'Nominal (Rp)' },
                  { value: 'percentage', label: 'Persen (%)' },
                ]}
                className="w-full min-h-9.5 py-1.5 px-2.5 text-xs bg-white hover:bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:border-sky-600"
              />
            </div>

            <div className="sm:col-span-4">
              <label
                htmlFor="other-ded-val"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                {newType === 'percentage' ? 'Persentase (%)' : 'Nominal (Rp)'}
              </label>
              <input
                id="other-ded-val"
                type="text"
                inputMode={newType === 'percentage' ? 'decimal' : 'numeric'}
                required
                value={
                  newType === 'fixed' && newValue
                    ? formatNumberID(parseCurrencyDigits(newValue))
                    : newValue
                }
                onChange={(e) => setNewValue(e.target.value)}
                placeholder={newType === 'percentage' ? '2.5' : '150.000'}
                className="w-full h-9.5 px-3 text-right font-mono text-xs tabular-nums bg-white border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            {newType === 'percentage' ? (
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-600">Basis persen:</span>
                <ThemedSelect
                  ariaLabel="Basis perhitungan persentase"
                  popupTitle="Pilih Basis Persentase"
                  value={newBasis}
                  onChange={(val) =>
                    setNewBasis(val as 'gaji_pokok' | 'gaji_tetap' | 'bruto')
                  }
                  options={[
                    { value: 'gaji_pokok', label: 'Gaji Pokok' },
                    { value: 'gaji_tetap', label: 'Gaji Pokok + Tunjangan' },
                    { value: 'bruto', label: 'Bruto Pajak' },
                  ]}
                  className="min-h-8.5 py-1 px-2.5 bg-white hover:bg-sky-50/40 border border-sky-200 rounded-lg text-xs text-slate-800"
                />
              </div>
            ) : (
              <span className="text-[11px] text-slate-500">
                Hanya berlaku untuk bulan aktif (bukan potongan tetap bulanan)
              </span>
            )}

            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors whitespace-nowrap ml-auto"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Potongan</span>
            </button>
          </div>
        </form>

        {/* Daftar Potongan Lainnya */}
        <div className="divide-y divide-sky-100">
          {otherDeductions.length === 0 ? (
            <p className="px-6 py-5 text-xs text-slate-400">
              Belum ada potongan lainnya. Gunakan form di atas untuk menambahkan potongan tambahan.
            </p>
          ) : (
            otherDeductions.map(renderDeductionRow)
          )}
        </div>

        <div className="px-5 sm:px-6 py-3.5 bg-sky-50/40 border-t border-sky-100 flex items-center justify-between gap-3">
          <span className="text-xs font-medium text-slate-600">
            Subtotal Potongan Lainnya
          </span>
          <span className="font-mono text-sm font-bold text-rose-600 tabular-nums whitespace-nowrap">
            {otherTotal > 0 ? `-${formatIDR(otherTotal)}` : formatIDR(0)}
          </span>
        </div>
      </section>
    </div>
  );
};
