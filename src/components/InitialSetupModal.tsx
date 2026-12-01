import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Check,
  Clock,
  Lock,
  MapPin,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Wallet,
  X,
} from 'lucide-react';
import {
  AppSettings,
  DeductionItem,
  IncomeItem,
  PTKPStatus,
  PayslipProfile,
  ShiftCalendarConfig,
  WorkingShiftCode,
} from '../types/income';
import { UMK_DATA_2026, getUmkDatasetForYear } from '../data/umkData';
import {
  PTKP_OPTIONS,
  formatIDR,
  formatNumberID,
  parseCurrencyDigits,
} from '../utils/formatters';
import { SHIFT_META, getMondayStr } from '../utils/shiftSchedule';
import { useScrollLock } from '../hooks/useScrollLock';
import { ThemedSelect } from './ThemedSelect';

export interface InitialSetupResult {
  profile: PayslipProfile;
  selectedWorkUmkId: string;
  baseSalary: number;
  currentShift: WorkingShiftCode;
  workDaysPerWeek: 5 | 6;
  payrollCutoffDay: number;
  overtimeDivisor: number;
  ptkpStatus: PTKPStatus;
  mealAllowance: number;
  transportAllowance: number;
  shiftAllowance: number;
  includeBpjsKes: boolean;
  includeBpjsJht: boolean;
  includeBpjsJp: boolean;
  includePph21: boolean;
  hideAmountsByDefault: boolean;
  showTodayShiftBanner: boolean;
  pinCode: string;
}

interface InitialSetupModalProps {
  isOpen: boolean;
  selectedYear: number;
  initialProfile: PayslipProfile;
  initialWorkUmkId: string;
  initialBaseSalary: number;
  initialItems: IncomeItem[];
  initialDeductions: DeductionItem[];
  initialShiftCalendar: ShiftCalendarConfig;
  initialSettings: AppSettings;
  onSkip: () => void;
  onComplete: (result: InitialSetupResult) => void;
}

const CUTOFF_OPTIONS = [
  { value: '1', label: 'Tanggal 1 – Akhir Bulan' },
  { value: '16', label: 'Tanggal 16 – 15 Bulan Berikutnya' },
  { value: 'custom', label: 'Lainnya (Input Tanggal)' },
];

const DIVISOR_OPTIONS = [173, 160, 184, 200];

const SHIFT_CARDS: {
  code: WorkingShiftCode;
  title: string;
  hours: string;
  badgeClass: string;
  activeClass: string;
}[] = [
  {
    code: 'shift_1',
    title: 'Shift 1 (Pagi)',
    hours: '06.00 – 14.00',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
    activeClass: 'border-amber-500 bg-amber-50/75 ring-2 ring-amber-400/30',
  },
  {
    code: 'shift_2',
    title: 'Shift 2 (Siang)',
    hours: '14.00 – 22.00',
    badgeClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    activeClass: 'border-emerald-500 bg-emerald-50/75 ring-2 ring-emerald-500/25',
  },
  {
    code: 'shift_3',
    title: 'Shift 3 (Malam)',
    hours: '22.00 – 06.00',
    badgeClass: 'bg-sky-100 text-sky-900 border-sky-300',
    activeClass: 'border-sky-600 bg-sky-50/85 ring-2 ring-sky-500/25',
  },
];

function findExistingAllowanceAmount(items: IncomeItem[], keyword: string): number {
  const found = items.find(
    (item) =>
      item.category === 'tunjangan' &&
      item.name.toLowerCase().includes(keyword.toLowerCase())
  );
  return found ? found.amount : 0;
}

export const InitialSetupModal: React.FC<InitialSetupModalProps> = ({
  isOpen,
  selectedYear,
  initialProfile,
  initialWorkUmkId,
  initialBaseSalary,
  initialItems,
  initialDeductions,
  initialShiftCalendar,
  initialSettings,
  onSkip,
  onComplete,
}) => {
  useScrollLock(isOpen);

  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: Identitas & Lokasi Kerja -> Gaji Pokok Otomatis
  const [employeeName, setEmployeeName] = useState(initialProfile.employeeName);
  const [employeeId, setEmployeeId] = useState(initialProfile.employeeId);
  const [companyName, setCompanyName] = useState(initialProfile.companyName);
  const [jobTitle, setJobTitle] = useState(initialProfile.jobTitle);
  const [department, setDepartment] = useState(initialProfile.department);
  const [workUmkId, setWorkUmkId] = useState(initialWorkUmkId);
  const [baseSalary, setBaseSalary] = useState<number>(initialBaseSalary);

  // Step 2: Shift Sekarang & Aturan Kerja
  const [currentShift, setCurrentShift] = useState<WorkingShiftCode>(
    initialShiftCalendar.rotation?.anchorShift ?? 'shift_1'
  );
  const [workDaysPerWeek, setWorkDaysPerWeek] = useState<5 | 6>(
    initialSettings.workDaysPerWeek
  );
  const [payrollCutoffDay, setPayrollCutoffDay] = useState<number>(
    initialSettings.payrollCutoffDay || 1
  );
  const [isCustomCutoff, setIsCustomCutoff] = useState<boolean>(
    initialSettings.payrollCutoffDay !== 1 && initialSettings.payrollCutoffDay !== 16
  );
  const [customCutoffDraft, setCustomCutoffDraft] = useState<string>(
    String(
      initialSettings.payrollCutoffDay !== 1 && initialSettings.payrollCutoffDay !== 16
        ? initialSettings.payrollCutoffDay
        : 25
    )
  );
  const [overtimeDivisor, setOvertimeDivisor] = useState<number>(
    initialSettings.overtimeDivisor || 173
  );
  const [ptkpStatus, setPtkpStatus] = useState<PTKPStatus>(
    initialDeductions.find((d) => d.type === 'pph21_ptkp')?.ptkpStatus ?? 'TK/0'
  );

  // Step 3: Rekomendasi Tunjangan, Potongan Wajib & Privasi
  const [mealAllowance, setMealAllowance] = useState<number>(() =>
    findExistingAllowanceAmount(initialItems, 'makan')
  );
  const [transportAllowance, setTransportAllowance] = useState<number>(() =>
    findExistingAllowanceAmount(initialItems, 'transport')
  );
  const [shiftAllowance, setShiftAllowance] = useState<number>(() =>
    findExistingAllowanceAmount(initialItems, 'shift')
  );
  const [includeBpjsKes, setIncludeBpjsKes] = useState<boolean>(
    initialDeductions.find((d) => d.id === 'ded-bpjs-kes')?.enabled ?? true
  );
  const [includeBpjsJht, setIncludeBpjsJht] = useState<boolean>(
    initialDeductions.find((d) => d.id === 'ded-bpjs-jht')?.enabled ?? true
  );
  const [includeBpjsJp, setIncludeBpjsJp] = useState<boolean>(
    initialDeductions.find((d) => d.id === 'ded-bpjs-jp')?.enabled ?? true
  );
  const [includePph21, setIncludePph21] = useState<boolean>(
    initialDeductions.find((d) => d.type === 'pph21_ptkp')?.enabled ?? true
  );
  const [hideAmountsByDefault, setHideAmountsByDefault] = useState<boolean>(
    initialSettings.hideAmountsByDefault
  );
  const [showTodayShiftBanner, setShowTodayShiftBanner] = useState<boolean>(
    initialSettings.showTodayShiftBanner
  );
  const [pinCode, setPinCode] = useState<string>(initialSettings.pinCode || '');

  const umkDataset = useMemo(
    () => getUmkDatasetForYear(selectedYear),
    [selectedYear]
  );

  const selectedUmkEntry = useMemo(
    () => umkDataset.find((u) => u.id === workUmkId) ?? null,
    [umkDataset, workUmkId]
  );

  const umkSelectOptions = useMemo(
    () => [
      { value: '', label: 'Pilih kota / kabupaten lokasi kerja...' },
      ...UMK_DATA_2026.map((u) => ({
        value: u.id,
        label: `${u.region} (${u.province})`,
      })),
    ],
    []
  );

  if (!isOpen) return null;

  const handleSelectWorkLocation = (nextId: string) => {
    setWorkUmkId(nextId);
    const matched = umkDataset.find((u) => u.id === nextId);
    if (matched) {
      setBaseSalary(matched.amount);
    }
  };

  const handleCutoffChange = (val: string) => {
    if (val === 'custom') {
      setIsCustomCutoff(true);
      const next = Math.max(1, Math.min(31, parseInt(customCutoffDraft, 10) || 25));
      setPayrollCutoffDay(next);
    } else {
      setIsCustomCutoff(false);
      setPayrollCutoffDay(Number(val));
    }
  };

  const totalAllowances = mealAllowance + transportAllowance + shiftAllowance;
  const totalFixedSalaryPreview = baseSalary + totalAllowances;
  const activeWeekMonday = getMondayStr(new Date());

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedPin = pinCode.replace(/\D/g, '').slice(0, 6);
    onComplete({
      profile: {
        employeeName: employeeName.trim(),
        employeeId: employeeId.trim(),
        companyName: companyName.trim(),
        jobTitle: jobTitle.trim(),
        department: department.trim(),
      },
      selectedWorkUmkId: workUmkId,
      baseSalary: Math.max(0, baseSalary),
      currentShift,
      workDaysPerWeek,
      payrollCutoffDay: Math.max(1, Math.min(31, payrollCutoffDay || 1)),
      overtimeDivisor: Math.max(1, Math.min(400, overtimeDivisor || 173)),
      ptkpStatus,
      mealAllowance: Math.max(0, mealAllowance),
      transportAllowance: Math.max(0, transportAllowance),
      shiftAllowance: Math.max(0, shiftAllowance),
      includeBpjsKes,
      includeBpjsJht,
      includeBpjsJp,
      includePph21,
      hideAmountsByDefault,
      showTodayShiftBanner,
      pinCode: cleanedPin.length === 6 ? cleanedPin : '',
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/55 backdrop-blur-xs no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="initial-setup-title"
    >
      <div className="w-full sm:max-w-2xl max-h-[92dvh] flex flex-col bg-white border border-sky-200 rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden animate-sheet-up">
        {/* Header Hero m-Banking */}
        <div className="px-5 sm:px-6 pt-5 pb-4 bg-gradient-to-br from-sky-600 via-sky-700 to-sky-900 text-white shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <span className="w-10 h-10 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5 text-sky-50" />
              </span>
              <div className="min-w-0">
                <h2
                  id="initial-setup-title"
                  className="font-display text-base sm:text-lg font-bold text-white leading-snug"
                >
                  Setup Awal Profil &amp; Gaji Karyawan
                </h2>
                <p className="text-xs text-sky-100/90 mt-0.5 leading-relaxed">
                  Data yang diisi otomatis masuk ke rincian gaji, jadwal shift, lembur, dan slip gaji PDF.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onSkip}
              aria-label="Lewati setup awal"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-sky-100 hover:text-white bg-white/10 hover:bg-white/20 rounded-lg transition-colors shrink-0"
            >
              <span>Lewati</span>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Stepper 3 Langkah */}
          <div className="mt-4 grid grid-cols-3 gap-2">
            {[
              { id: 1 as const, label: '1. Identitas & Lokasi' },
              { id: 2 as const, label: '2. Shift & Aturan' },
              { id: 3 as const, label: '3. Tunjangan & Privasi' },
            ].map((item) => {
              const isCurrent = step === item.id;
              const isDone = step > item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setStep(item.id)}
                  className={`px-2.5 py-2 rounded-xl text-[11px] font-semibold text-center leading-tight transition-colors border ${
                    isCurrent
                      ? 'bg-white text-sky-900 border-white shadow-xs'
                      : isDone
                      ? 'bg-sky-500/40 text-white border-white/30'
                      : 'bg-white/10 text-sky-100/80 border-white/15 hover:bg-white/15'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Form Content Scrollable */}
        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-5">
            {step === 1 && (
              <div className="space-y-5">
                {/* Identitas Karyawan */}
                <div className="space-y-3.5">
                  <div className="flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-sky-600 shrink-0" />
                    <h3 className="font-display text-sm font-bold text-slate-900">
                      Identitas Karyawan
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="setup-emp-name"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        Nama Lengkap Karyawan
                      </label>
                      <input
                        id="setup-emp-name"
                        type="text"
                        value={employeeName}
                        onChange={(e) => setEmployeeName(e.target.value)}
                        placeholder="Misal: Budi Santoso"
                        className="w-full h-10 px-3 text-xs sm:text-sm bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="setup-emp-id"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        NIK / ID Karyawan (Opsional)
                      </label>
                      <input
                        id="setup-emp-id"
                        type="text"
                        value={employeeId}
                        onChange={(e) => setEmployeeId(e.target.value)}
                        placeholder="Misal: EMP-2026042"
                        className="w-full h-10 px-3 text-xs sm:text-sm font-mono bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="setup-company"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        Nama Perusahaan / Instansi
                      </label>
                      <input
                        id="setup-company"
                        type="text"
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        placeholder="Misal: PT Maju Bersama"
                        className="w-full h-10 px-3 text-xs sm:text-sm bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label
                          htmlFor="setup-job"
                          className="block text-xs font-semibold text-slate-700 mb-1.5"
                        >
                          Jabatan
                        </label>
                        <input
                          id="setup-job"
                          type="text"
                          value={jobTitle}
                          onChange={(e) => setJobTitle(e.target.value)}
                          placeholder="Operator"
                          className="w-full h-10 px-3 text-xs sm:text-sm bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="setup-dept"
                          className="block text-xs font-semibold text-slate-700 mb-1.5"
                        >
                          Departemen
                        </label>
                        <input
                          id="setup-dept"
                          type="text"
                          value={department}
                          onChange={(e) => setDepartment(e.target.value)}
                          placeholder="Produksi"
                          className="w-full h-10 px-3 text-xs sm:text-sm bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Lokasi Kerja -> Gaji Pokok Otomatis */}
                <div className="p-4 rounded-2xl bg-sky-50/70 border border-sky-200/80 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-sky-700 shrink-0" />
                      <div>
                        <h3 className="font-display text-sm font-bold text-slate-900">
                          Lokasi Kerja &amp; Gaji Pokok Otomatis
                        </h3>
                        <p className="text-[11.5px] text-slate-500">
                          Memilih kota/kabupaten otomatis mengisi Gaji Pokok sesuai UMK/UMP {Math.max(2026, selectedYear)}.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="setup-umk"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Pilih Kota / Kabupaten Lokasi Kerja
                    </label>
                    <ThemedSelect
                      id="setup-umk"
                      popupTitle="Pilih Lokasi Kerja (Acuan UMK)"
                      ariaLabel="Lokasi kerja acuan UMK"
                      searchable
                      leadingSearchIcon
                      searchPlaceholder="Ketik nama kota, kabupaten, atau provinsi..."
                      emptySearchText="Lokasi tidak ditemukan."
                      value={workUmkId}
                      onChange={handleSelectWorkLocation}
                      options={umkSelectOptions}
                      className="w-full min-h-10 py-2 px-3 text-xs sm:text-sm font-medium bg-white hover:bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:border-sky-600"
                    />
                  </div>

                  {selectedUmkEntry && (
                    <div className="px-3.5 py-2.5 rounded-xl bg-white border border-sky-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-sky-900">
                          {selectedUmkEntry.type} {selectedUmkEntry.region} ({selectedUmkEntry.year})
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {selectedUmkEntry.regulation}
                        </p>
                      </div>
                      <span className="font-mono font-bold text-sky-700 tabular-nums">
                        {formatIDR(selectedUmkEntry.amount)}
                      </span>
                    </div>
                  )}

                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                      <label
                        htmlFor="setup-base-salary"
                        className="text-xs font-semibold text-slate-700"
                      >
                        Gaji Pokok Bulanan (IDR)
                      </label>
                      {selectedUmkEntry && baseSalary !== selectedUmkEntry.amount && (
                        <button
                          type="button"
                          onClick={() => setBaseSalary(selectedUmkEntry.amount)}
                          className="text-[11px] font-semibold text-sky-700 hover:underline"
                        >
                          Sesuaikan lagi ke UMK ({formatIDR(selectedUmkEntry.amount)})
                        </button>
                      )}
                    </div>
                    <div className="relative flex items-center">
                      <span className="absolute left-3.5 text-xs font-mono text-slate-400 pointer-events-none">
                        Rp
                      </span>
                      <input
                        id="setup-base-salary"
                        type="text"
                        inputMode="numeric"
                        value={formatNumberID(baseSalary)}
                        onChange={(e) => setBaseSalary(parseCurrencyDigits(e.target.value))}
                        className="w-full h-10 pl-10 pr-3.5 text-right font-mono text-sm font-bold tabular-nums bg-white border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                      />
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Otomatis terisi saat lokasi dipilih; tetap bisa disesuaikan jika gaji perusahaan Anda di atas UMK.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-5">
                {/* Shift Saat Ini */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-sky-600 shrink-0" />
                    <div>
                      <h3 className="font-display text-sm font-bold text-slate-900">
                        Sekarang Sedang Shift Berapa?
                      </h3>
                      <p className="text-[11.5px] text-slate-500">
                        Menentukan jadwal shift minggu ini (mulai {activeWeekMonday}) &amp; rotasi otomatis (Shift 1 → Shift 3 → Shift 2).
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {SHIFT_CARDS.map((card) => {
                      const active = currentShift === card.code;
                      return (
                        <button
                          key={card.code}
                          type="button"
                          onClick={() => setCurrentShift(card.code)}
                          className={`p-3.5 rounded-xl border text-left transition-all ${
                            active
                              ? card.activeClass
                              : 'bg-white border-sky-200/75 hover:bg-sky-50/50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`inline-block px-2 py-0.5 text-[11px] font-semibold rounded border ${card.badgeClass}`}
                            >
                              {SHIFT_META[card.code].short}
                            </span>
                            {active && (
                              <span className="w-5 h-5 rounded-full bg-sky-600 text-white flex items-center justify-center">
                                <Check className="w-3 h-3" />
                              </span>
                            )}
                          </div>
                          <p className="mt-2 text-xs font-bold text-slate-900">
                            {card.title}
                          </p>
                          <p className="mt-0.5 font-mono text-[11.5px] text-slate-600">
                            {card.hours}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Rekomendasi Aturan Kerja & Pajak */}
                <div className="p-4 rounded-2xl bg-sky-50/60 border border-sky-200/75 space-y-4">
                  <div className="flex items-center gap-2">
                    <Briefcase className="w-4 h-4 text-sky-700 shrink-0" />
                    <h3 className="font-display text-sm font-bold text-slate-900">
                      Rekomendasi Aturan Kerja &amp; Pajak
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Pola Hari Kerja Mingguan
                      </span>
                      <div className="grid grid-cols-2 gap-1.5 p-1 bg-white border border-sky-200 rounded-xl">
                        {([5, 6] as const).map((days) => (
                          <button
                            key={days}
                            type="button"
                            onClick={() => setWorkDaysPerWeek(days)}
                            className={`py-2 px-2 text-xs font-semibold rounded-lg transition-colors ${
                              workDaysPerWeek === days
                                ? 'bg-sky-600 text-white shadow-xs'
                                : 'text-slate-600 hover:text-sky-900'
                            }`}
                          >
                            {days} Hari Kerja
                          </button>
                        ))}
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500">
                        Dipakai untuk pembagi upah harian absensi ({workDaysPerWeek === 6 ? '25' : '21'} hari/bln).
                      </p>
                    </div>

                    <div>
                      <label
                        htmlFor="setup-ptkp"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        Status Pajak PTKP (PPh 21)
                      </label>
                      <ThemedSelect
                        id="setup-ptkp"
                        popupTitle="Pilih Status PTKP"
                        ariaLabel="Status pajak PTKP"
                        value={ptkpStatus}
                        onChange={(val) => setPtkpStatus(val as PTKPStatus)}
                        options={PTKP_OPTIONS.map((opt) => ({
                          value: opt.code,
                          label: opt.label,
                        }))}
                        className="w-full min-h-10 py-1.5 px-3 text-xs font-medium bg-white hover:bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:border-sky-600"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="setup-cutoff"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        Tanggal Cut-Off Penggajian
                      </label>
                      <ThemedSelect
                        id="setup-cutoff"
                        popupTitle="Pilih Tanggal Cut-Off"
                        ariaLabel="Tanggal cut-off penggajian"
                        value={
                          isCustomCutoff
                            ? 'custom'
                            : payrollCutoffDay === 16
                            ? '16'
                            : '1'
                        }
                        onChange={handleCutoffChange}
                        options={CUTOFF_OPTIONS}
                        className="w-full min-h-10 py-1.5 px-3 text-xs font-medium bg-white hover:bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:border-sky-600"
                      />
                      {isCustomCutoff && (
                        <div className="mt-2 flex items-center gap-2">
                          <label
                            htmlFor="setup-cutoff-day"
                            className="text-xs text-slate-600 shrink-0"
                          >
                            Mulai tanggal:
                          </label>
                          <input
                            id="setup-cutoff-day"
                            type="number"
                            min={1}
                            max={31}
                            value={customCutoffDraft}
                            onChange={(e) => {
                              setCustomCutoffDraft(e.target.value);
                              const p = parseInt(e.target.value, 10);
                              if (!Number.isNaN(p) && p >= 1 && p <= 31) {
                                setPayrollCutoffDay(p);
                              }
                            }}
                            className="w-20 h-9 px-2 text-center font-mono text-xs font-semibold bg-white border border-sky-200 rounded-lg text-slate-900"
                          />
                        </div>
                      )}
                    </div>

                    <div>
                      <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Pembagi Upah Lembur per Jam
                      </span>
                      <div className="grid grid-cols-4 gap-1.5">
                        {DIVISOR_OPTIONS.map((div) => (
                          <button
                            key={div}
                            type="button"
                            onClick={() => setOvertimeDivisor(div)}
                            className={`h-10 text-xs font-mono font-semibold rounded-xl border transition-colors ${
                              overtimeDivisor === div
                                ? 'bg-sky-600 text-white border-sky-600'
                                : 'bg-white text-slate-700 hover:bg-sky-50 border-sky-200'
                            }`}
                          >
                            1/{div}
                          </button>
                        ))}
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500">
                        Standar Kepmenaker RI: 1/173 × Gaji Pokok.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-5">
                {/* Rekomendasi Tunjangan Rutin */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Wallet className="w-4 h-4 text-sky-600 shrink-0" />
                    <div>
                      <h3 className="font-display text-sm font-bold text-slate-900">
                        Rekomendasi Tunjangan Rutin (Opsional)
                      </h3>
                      <p className="text-[11.5px] text-slate-500">
                        Isi jika Anda menerima tunjangan tetap bulanan (nilai Rp 0 tidak akan ditambahkan).
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label
                        htmlFor="setup-meal"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        Tunjangan Makan
                      </label>
                      <div className="relative flex items-center">
                        <span className="absolute left-3 text-xs font-mono text-slate-400 pointer-events-none">
                          Rp
                        </span>
                        <input
                          id="setup-meal"
                          type="text"
                          inputMode="numeric"
                          value={formatNumberID(mealAllowance)}
                          onChange={(e) =>
                            setMealAllowance(parseCurrencyDigits(e.target.value))
                          }
                          className="w-full h-10 pl-9 pr-3 text-right font-mono text-xs font-semibold tabular-nums bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:bg-white focus:border-sky-600"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="setup-transport"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        Tunjangan Transport
                      </label>
                      <div className="relative flex items-center">
                        <span className="absolute left-3 text-xs font-mono text-slate-400 pointer-events-none">
                          Rp
                        </span>
                        <input
                          id="setup-transport"
                          type="text"
                          inputMode="numeric"
                          value={formatNumberID(transportAllowance)}
                          onChange={(e) =>
                            setTransportAllowance(parseCurrencyDigits(e.target.value))
                          }
                          className="w-full h-10 pl-9 pr-3 text-right font-mono text-xs font-semibold tabular-nums bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:bg-white focus:border-sky-600"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="setup-shift-allow"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        Tunjangan Shift
                      </label>
                      <div className="relative flex items-center">
                        <span className="absolute left-3 text-xs font-mono text-slate-400 pointer-events-none">
                          Rp
                        </span>
                        <input
                          id="setup-shift-allow"
                          type="text"
                          inputMode="numeric"
                          value={formatNumberID(shiftAllowance)}
                          onChange={(e) =>
                            setShiftAllowance(parseCurrencyDigits(e.target.value))
                          }
                          className="w-full h-10 pl-9 pr-3 text-right font-mono text-xs font-semibold tabular-nums bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:bg-white focus:border-sky-600"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Potongan Wajib & Privasi */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-3.5 rounded-xl bg-sky-50/55 border border-sky-200/70 space-y-2.5">
                    <p className="text-xs font-bold text-slate-800">
                      Potongan Wajib Karyawan Aktif
                    </p>
                    <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeBpjsKes}
                        onChange={(e) => setIncludeBpjsKes(e.target.checked)}
                        className="h-4 w-4 rounded border-sky-300 text-sky-600 focus:ring-sky-600"
                      />
                      <span>BPJS Kesehatan (1%)</span>
                    </label>
                    <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeBpjsJht}
                        onChange={(e) => setIncludeBpjsJht(e.target.checked)}
                        className="h-4 w-4 rounded border-sky-300 text-sky-600 focus:ring-sky-600"
                      />
                      <span>BPJS Ketenagakerjaan JHT (2%)</span>
                    </label>
                    <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeBpjsJp}
                        onChange={(e) => setIncludeBpjsJp(e.target.checked)}
                        className="h-4 w-4 rounded border-sky-300 text-sky-600 focus:ring-sky-600"
                      />
                      <span>BPJS Jaminan Pensiun (1%)</span>
                    </label>
                    <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includePph21}
                        onChange={(e) => setIncludePph21(e.target.checked)}
                        className="h-4 w-4 rounded border-sky-300 text-sky-600 focus:ring-sky-600"
                      />
                      <span>PPh 21 TER ({ptkpStatus})</span>
                    </label>
                  </div>

                  <div className="p-3.5 rounded-xl bg-sky-50/55 border border-sky-200/70 space-y-2.5">
                    <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-sky-600" />
                      <span>Privasi &amp; PIN Cepat (Opsional)</span>
                    </p>
                    <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={hideAmountsByDefault}
                        onChange={(e) => setHideAmountsByDefault(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-sky-300 text-sky-600 focus:ring-sky-600"
                      />
                      <span>Sensor nominal gaji saat aplikasi dibuka (Mode Privasi)</span>
                    </label>
                    <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showTodayShiftBanner}
                        onChange={(e) => setShowTodayShiftBanner(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-sky-300 text-sky-600 focus:ring-sky-600"
                      />
                      <span>Tampilkan pengingat jadwal shift hari ini di beranda</span>
                    </label>
                    <div className="pt-1">
                      <label
                        htmlFor="setup-pin"
                        className="flex items-center gap-1.5 text-[11.5px] font-semibold text-slate-700 mb-1"
                      >
                        <Lock className="w-3 h-3 text-slate-500" />
                        <span>Kunci PIN 6 Digit (Opsional)</span>
                      </label>
                      <input
                        id="setup-pin"
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        value={pinCode}
                        onChange={(e) =>
                          setPinCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                        }
                        placeholder="Kosongkan jika tanpa PIN"
                        className="w-full h-9 px-3 font-mono text-xs bg-white border border-sky-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-sky-600"
                      />
                    </div>
                  </div>
                </div>

                {/* Ringkasan Otomatis Sebelum Simpan */}
                <div className="p-4 rounded-2xl bg-sky-900 text-white space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">
                    Siap Diinput Otomatis ke Aplikasi
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <span className="block text-sky-300/80 text-[11px]">Karyawan</span>
                      <strong className="font-semibold text-white">
                        {employeeName.trim() || 'Belum diisi'}
                      </strong>
                    </div>
                    <div>
                      <span className="block text-sky-300/80 text-[11px]">Lokasi &amp; Shift</span>
                      <strong className="font-semibold text-white">
                        {selectedUmkEntry ? selectedUmkEntry.region : 'Manual'} ·{' '}
                        {SHIFT_META[currentShift].short}
                      </strong>
                    </div>
                    <div className="col-span-2 sm:col-span-1">
                      <span className="block text-sky-300/80 text-[11px]">Gaji + Tunjangan</span>
                      <strong className="font-mono font-bold text-sky-100 tabular-nums">
                        {formatIDR(totalFixedSalaryPreview)}
                      </strong>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Footer Action Buttons */}
          <div className="px-5 sm:px-6 py-4 border-t border-sky-100 bg-sky-50/40 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
                className="inline-flex items-center gap-1.5 px-4 min-h-[42px] text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Kembali</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onSkip}
                className="px-3.5 min-h-[42px] text-xs font-medium text-slate-500 hover:text-slate-800 rounded-xl transition-colors"
              >
                Isi nanti di Pengaturan
              </button>
            )}

            {step < 3 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
                className="inline-flex items-center gap-1.5 px-5 min-h-[42px] text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors shadow-xs"
              >
                <span>Lanjutkan</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-5 min-h-[42px] text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors shadow-xs"
              >
                <Check className="w-4 h-4" />
                <span>Simpan &amp; Terapkan Data</span>
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
