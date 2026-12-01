import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calculator,
  Calendar,
  CalendarRange,
  Check,
  ChevronDown,
  Clock,
  Eye,
  EyeOff,
  LayoutDashboard,
  Lock,
  Menu,
  Receipt,
  RotateCcw,
  Settings,
  Settings2,
  SlidersHorizontal,
  TableProperties,
  Wallet,
  X,
} from 'lucide-react';
import {
  AppSettings,
  AppTab,
  DeductionItem,
  IncomeCategory,
  IncomeItem,
  MonthlySnapshot,
  OvertimeConfig,
  OvertimeRow,
  PTKPStatus,
  PayslipProfile,
  ShiftCalendarConfig,
} from './types/income';
import {
  DEFAULT_DEDUCTIONS,
  DEFAULT_OVERTIME_CONFIG,
  DEFAULT_SHIFT_CALENDAR,
  INITIAL_HISTORY_SNAPSHOTS,
  OFFICIAL_HOLIDAYS_2027,
  PRESET_EMPLOYEE_ITEMS,
} from './data/presets';
import {
  MONTH_NAMES,
  calculateCompanyBenefitAmount,
  calculateDeductionAmount,
  calculateOvertimeBreakdown,
  formatIDR,
} from './utils/formatters';
import { getUmkDatasetForYear } from './data/umkData';
import { getMondayStr } from './utils/shiftSchedule';
import { BrandLogo } from './components/BrandLogo';
import { SummaryStrip } from './components/SummaryStrip';
import { DashboardOverview } from './components/DashboardOverview';
import { IncomeLedgerTable } from './components/IncomeLedgerTable';
import { OvertimeCalculatorPanel } from './components/OvertimeCalculatorPanel';
import { DeductionsPanel } from './components/DeductionsPanel';
import { EditorSettingsPanel } from './components/EditorSettingsPanel';
import { HistoryView } from './components/HistoryView';
import { SalarySimulatorPanel } from './components/SalarySimulatorPanel';
import { ShiftHolidayCalendarPanel } from './components/ShiftHolidayCalendarPanel';
import { UmkTablePanel } from './components/UmkTablePanel';
import { useScrollLock } from './hooks/useScrollLock';
import { AddIncomeModal } from './components/AddIncomeModal';
import { ConfirmDeleteModal } from './components/ConfirmDeleteModal';
import { PayslipPreviewModal } from './components/PayslipPreviewModal';
import { PayslipDocument } from './components/PayslipDocument';
import { AppSettingsPanel } from './components/AppSettingsPanel';
import { InitialSetupModal, InitialSetupResult } from './components/InitialSetupModal';
import { PinLockOverlay } from './components/PinLockOverlay';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';

interface DeleteConfirmState {
  title: string;
  message: string;
  itemName?: string;
  confirmLabel?: string;
  tone?: 'danger' | 'primary';
  onConfirm: () => void;
}

const STORAGE_KEY = 'kasgaji_state_v6';
const PREV_STORAGE_KEYS = ['kasgaji_state_v5', 'kasgaji_state_v4', 'kasgaji_state_v3'];

const DEFAULT_PAYSLIP_PROFILE: PayslipProfile = {
  companyName: '',
  employeeName: '',
  employeeId: '',
  jobTitle: '',
  department: '',
};

const DEFAULT_APP_SETTINGS: AppSettings = {
  hideAmountsByDefault: false,
  compactHistoryNumbers: false,
  showTodayShiftBanner: true,
  overtimeDivisor: 173,
  payrollCutoffDay: 1,
  workDaysPerWeek: 5,
  pinLockEnabled: false,
  pinLockHistory: false,
  pinCode: '',
  autoLockMinutes: 0,
  hasCompletedSetup: false,
};

function sanitizeAppSettings(raw?: Partial<AppSettings>): AppSettings {
  if (!raw || typeof raw !== 'object') return DEFAULT_APP_SETTINGS;
  const cleanedPin =
    typeof raw.pinCode === 'string'
      ? raw.pinCode.replace(/\D/g, '').slice(0, 6)
      : '';
  const hasValidPin = cleanedPin.length === 6;
  const rawCutoff =
    typeof raw.payrollCutoffDay === 'number' &&
    Number.isFinite(raw.payrollCutoffDay)
      ? Math.round(raw.payrollCutoffDay)
      : 1;
  const payrollCutoffDay = rawCutoff >= 1 && rawCutoff <= 31 ? rawCutoff : 1;
  const autoLockMinutes: 0 | 3 | 5 | 10 =
    raw.autoLockMinutes === 3 ||
    raw.autoLockMinutes === 5 ||
    raw.autoLockMinutes === 10
      ? raw.autoLockMinutes
      : 0;
  return {
    ...DEFAULT_APP_SETTINGS,
    ...raw,
    payrollCutoffDay,
    pinCode: cleanedPin,
    pinLockEnabled: hasValidPin ? Boolean(raw.pinLockEnabled) : false,
    pinLockHistory: hasValidPin ? Boolean(raw.pinLockHistory) : false,
    autoLockMinutes,
    hasCompletedSetup: Boolean(raw.hasCompletedSetup),
  };
}

interface StoredState {
  selectedMonth: number;
  selectedYear: number;
  items: IncomeItem[];
  overtimeConfig: OvertimeConfig;
  overtimeByMonth?: Record<string, OvertimeConfig>;
  deductions: DeductionItem[];
  snapshots: MonthlySnapshot[];
  payslipProfile?: PayslipProfile;
  shiftCalendar?: ShiftCalendarConfig;
  selectedWorkUmkId?: string;
  appSettings?: AppSettings;
}

function sanitizeOvertimeConfig(rawOvertime?: Partial<OvertimeConfig>): OvertimeConfig {
  if (!rawOvertime) return DEFAULT_OVERTIME_CONFIG;
  return {
    enabled: typeof rawOvertime.enabled === 'boolean' ? rawOvertime.enabled : true,
    useAutoHourlyRate:
      typeof rawOvertime.useAutoHourlyRate === 'boolean'
        ? rawOvertime.useAutoHourlyRate
        : true,
    includeFixedAllowancesInBase: false,
    customHourlyRate:
      typeof rawOvertime.customHourlyRate === 'number'
        ? rawOvertime.customHourlyRate
        : DEFAULT_OVERTIME_CONFIG.customHourlyRate,
    rows: Array.isArray(rawOvertime.rows)
      ? rawOvertime.rows.filter(
          (r) =>
            Boolean(r.date || r.type || r.startTime || r.endTime) ||
            typeof r.manualDuration === 'number'
        )
      : DEFAULT_OVERTIME_CONFIG.rows,
  };
}

function persistState(payload: StoredState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

function loadInitialState(): StoredState {
  let inheritedProfile: PayslipProfile = DEFAULT_PAYSLIP_PROFILE;

  try {
    for (const prevKey of PREV_STORAGE_KEYS) {
      const prevRaw = localStorage.getItem(prevKey);
      if (prevRaw) {
        const prevParsed = JSON.parse(prevRaw) as Partial<StoredState>;
        if (prevParsed.payslipProfile) {
          inheritedProfile = {
            ...DEFAULT_PAYSLIP_PROFILE,
            ...prevParsed.payslipProfile,
          };
          break;
        }
      }
    }

    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredState>;
      if (
        Array.isArray(parsed.items) &&
        (parsed.overtimeConfig || parsed.overtimeByMonth) &&
        Array.isArray(parsed.deductions) &&
        Array.isArray(parsed.snapshots)
      ) {
        const selectedMonth =
          typeof parsed.selectedMonth === 'number' ? parsed.selectedMonth : 10;
        const selectedYear =
          typeof parsed.selectedYear === 'number' ? parsed.selectedYear : 2026;
        const activeMonthKey = `${selectedYear}-${String(selectedMonth + 1).padStart(2, '0')}`;

        const overtimeByMonth: Record<string, OvertimeConfig> = {};
        if (parsed.overtimeByMonth && typeof parsed.overtimeByMonth === 'object') {
          Object.entries(parsed.overtimeByMonth).forEach(([k, v]) => {
            if (v && typeof v === 'object') {
              overtimeByMonth[k] = sanitizeOvertimeConfig(v);
            }
          });
        }

        const migratedOvertimeConfig = sanitizeOvertimeConfig(
          parsed.overtimeConfig ?? overtimeByMonth[activeMonthKey]
        );
        if (!overtimeByMonth[activeMonthKey]) {
          overtimeByMonth[activeMonthKey] = migratedOvertimeConfig;
        }

        const migratedDeductions = parsed.deductions.map((ded) => {
          if (ded.id === 'ded-pph21' && ded.type === 'percentage') {
            return {
              ...ded,
              name: 'Potongan PPh 21 (TER PP 58/2023)',
              type: 'pph21_ptkp' as const,
              basis: 'bruto' as const,
              roleGroup: 'karyawan' as const,
              ptkpStatus: ded.ptkpStatus ?? ('TK/0' as const),
              value: 0,
              notes: 'Tarif Efektif Rata-Rata bulanan sesuai status PTKP pemerintah',
            };
          }
          if (ded.id === 'ded-bpjs-kes' && !ded.maxWageCap) {
            return {
              ...ded,
              maxWageCap: 12000000,
              notes: 'Potongan iuran BPJS Kesehatan 1% (plafon upah maks. Rp 12.000.000)',
            };
          }
          if (
            ded.id === 'ded-bpjs-jp' &&
            (!ded.maxWageCap || ded.maxWageCap < 11086300)
          ) {
            return {
              ...ded,
              maxWageCap: 11086300,
              notes: 'Iuran Jaminan Pensiun 1% (plafon upah maks. Rp 11.086.300 per Maret 2026)',
            };
          }
          return ded;
        });

        const parsedSettings = sanitizeAppSettings(parsed.appSettings);
        const defaultAbsence = DEFAULT_DEDUCTIONS.find(
          (d) => d.type === 'absence_daily'
        );
        if (
          defaultAbsence &&
          !migratedDeductions.some((d) => d.type === 'absence_daily')
        ) {
          migratedDeductions.push({
            ...defaultAbsence,
            workDaysPerMonth: parsedSettings.workDaysPerWeek === 6 ? 25 : 21,
          });
        }

        const migratedShiftCalendar: ShiftCalendarConfig =
          parsed.shiftCalendar &&
          typeof parsed.shiftCalendar === 'object' &&
          Array.isArray(parsed.shiftCalendar.holidays)
            ? (() => {
                const existingHolidays = parsed.shiftCalendar.holidays;
                const has2027Official = existingHolidays.some(
                  (h) => h.date.startsWith('2027-') && h.isNational
                );
                let mergedHolidays = existingHolidays;
                if (!has2027Official) {
                  const existingDates = new Set(existingHolidays.map((h) => h.date));
                  const missing2027 = OFFICIAL_HOLIDAYS_2027.filter(
                    (h) => !existingDates.has(h.date)
                  );
                  if (missing2027.length > 0) {
                    mergedHolidays = [...existingHolidays, ...missing2027];
                  }
                }
                return {
                  shiftByDate:
                    parsed.shiftCalendar.shiftByDate &&
                    typeof parsed.shiftCalendar.shiftByDate === 'object'
                      ? parsed.shiftCalendar.shiftByDate
                      : {},
                  holidays: mergedHolidays,
                  rotation:
                    parsed.shiftCalendar.rotation ?? DEFAULT_SHIFT_CALENDAR.rotation,
                  isShiftLocked: Boolean(parsed.shiftCalendar.isShiftLocked),
                };
              })()
            : DEFAULT_SHIFT_CALENDAR;

        const inferredSetupDone =
          typeof parsed.appSettings?.hasCompletedSetup === 'boolean'
            ? parsed.appSettings.hasCompletedSetup
            : Boolean(
                parsed.payslipProfile?.employeeName?.trim() ||
                  parsed.selectedWorkUmkId ||
                  parsed.items.some(
                    (i) => i.id === 'inc-gaji-pokok' && i.amount > 0
                  )
              );

        return {
          selectedMonth,
          selectedYear,
          items: parsed.items,
          overtimeConfig: migratedOvertimeConfig,
          overtimeByMonth,
          deductions: migratedDeductions,
          snapshots: parsed.snapshots,
          payslipProfile: parsed.payslipProfile
            ? { ...DEFAULT_PAYSLIP_PROFILE, ...parsed.payslipProfile }
            : inheritedProfile,
          shiftCalendar: migratedShiftCalendar,
          selectedWorkUmkId:
            typeof parsed.selectedWorkUmkId === 'string'
              ? parsed.selectedWorkUmkId
              : '',
          appSettings: {
            ...sanitizeAppSettings(parsed.appSettings),
            hasCompletedSetup: inferredSetupDone,
          },
        };
      }
    }
  } catch {
    // Fallback to clean defaults if localStorage is unavailable or malformed
  }

  return {
    selectedMonth: 10, // November
    selectedYear: 2026,
    items: PRESET_EMPLOYEE_ITEMS,
    overtimeConfig: DEFAULT_OVERTIME_CONFIG,
    overtimeByMonth: { '2026-11': DEFAULT_OVERTIME_CONFIG },
    deductions: DEFAULT_DEDUCTIONS,
    snapshots: INITIAL_HISTORY_SNAPSHOTS,
    payslipProfile: inheritedProfile,
    shiftCalendar: DEFAULT_SHIFT_CALENDAR,
    selectedWorkUmkId: '',
    appSettings: DEFAULT_APP_SETTINGS,
  };
}

export default function App() {
  const [initial] = useState<StoredState>(() => loadInitialState());

  const [activeTab, setActiveTab] = useState<AppTab>('ringkasan');
  const [selectedMonth, setSelectedMonth] = useState<number>(initial.selectedMonth);
  const [selectedYear, setSelectedYear] = useState<number>(initial.selectedYear);
  const [items, setItems] = useState<IncomeItem[]>(initial.items);
  const [overtimeByMonth, setOvertimeByMonth] = useState<Record<string, OvertimeConfig>>(
    () =>
      initial.overtimeByMonth ?? {
        [`${initial.selectedYear}-${String(initial.selectedMonth + 1).padStart(2, '0')}`]:
          initial.overtimeConfig,
      }
  );
  const [deductions, setDeductions] = useState<DeductionItem[]>(initial.deductions);
  const [snapshots, setSnapshots] = useState<MonthlySnapshot[]>(initial.snapshots);
  const [payslipProfile, setPayslipProfile] = useState<PayslipProfile>(
    initial.payslipProfile ?? DEFAULT_PAYSLIP_PROFILE
  );
  const [shiftCalendar, setShiftCalendar] = useState<ShiftCalendarConfig>(
    initial.shiftCalendar ?? DEFAULT_SHIFT_CALENDAR
  );
  const [selectedWorkUmkId, setSelectedWorkUmkId] = useState<string>(
    initial.selectedWorkUmkId ?? ''
  );
  const [appSettings, setAppSettings] = useState<AppSettings>(
    initial.appSettings ?? DEFAULT_APP_SETTINGS
  );
  const [isAppLocked, setIsAppLocked] = useState<boolean>(
    Boolean(
      initial.appSettings?.pinLockEnabled &&
        initial.appSettings?.pinCode?.length === 6
    )
  );
  const [isHistoryUnlocked, setIsHistoryUnlocked] = useState<boolean>(false);
  const [isHistoryUnlockPromptOpen, setIsHistoryUnlockPromptOpen] =
    useState<boolean>(false);
  const pendingHistoryUnlockRef = useRef<(() => void) | null>(null);

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isOtherMenuOpen, setIsOtherMenuOpen] = useState(false);
  const otherMenuRef = useRef<HTMLDivElement | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isPayslipModalOpen, setIsPayslipModalOpen] = useState(false);
  const [isSetupModalOpen, setIsSetupModalOpen] = useState<boolean>(
    !initial.appSettings?.hasCompletedSetup
  );
  const [deleteConfirm, setDeleteConfirm] = useState<DeleteConfirmState | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [isAmountsHidden, setIsAmountsHidden] = useState<boolean>(
    Boolean(initial.appSettings?.hideAmountsByDefault)
  );

  useScrollLock(isMobileMenuOpen);

  useEffect(() => {
    setIsAmountsHidden(Boolean(appSettings.hideAmountsByDefault));
  }, [appSettings.hideAmountsByDefault]);

  useEffect(() => {
    const minutes = appSettings.autoLockMinutes ?? 0;
    if (minutes <= 0 || appSettings.pinCode.length !== 6 || isAppLocked) {
      return;
    }
    const timeoutMs = minutes * 60 * 1000;
    let timerId: number | null = null;

    const lockIdleApp = () => {
      setIsHistoryUnlocked(false);
      setIsHistoryUnlockPromptOpen(false);
      pendingHistoryUnlockRef.current = null;
      if (appSettings.pinLockEnabled) {
        setIsAppLocked(true);
      }
    };

    const resetIdleTimer = () => {
      if (timerId !== null) window.clearTimeout(timerId);
      timerId = window.setTimeout(lockIdleApp, timeoutMs);
    };

    const events: (keyof WindowEventMap)[] = [
      'pointerdown',
      'keydown',
      'touchstart',
      'scroll',
    ];
    events.forEach((evt) =>
      window.addEventListener(evt, resetIdleTimer, { passive: true })
    );
    resetIdleTimer();

    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
      events.forEach((evt) => window.removeEventListener(evt, resetIdleTimer));
    };
  }, [
    appSettings.autoLockMinutes,
    appSettings.pinCode,
    appSettings.pinLockEnabled,
    isAppLocked,
  ]);

  const periodLabel = `${MONTH_NAMES[selectedMonth]} ${selectedYear}`;
  const monthKey = `${selectedYear}-${String(selectedMonth + 1).padStart(2, '0')}`;
  const overtimeConfig = useMemo(
    () => overtimeByMonth[monthKey] ?? DEFAULT_OVERTIME_CONFIG,
    [overtimeByMonth, monthKey]
  );

  const holidayMap = useMemo(() => {
    const map = new Map<string, string>();
    shiftCalendar.holidays.forEach((h) => map.set(h.date, h.name));
    return map;
  }, [shiftCalendar.holidays]);

  const holidayDateSet = useMemo(
    () => new Set(holidayMap.keys()),
    [holidayMap]
  );

  const handleUpdateOvertimeConfig = (next: OvertimeConfig) => {
    setOvertimeByMonth((prev) => ({
      ...prev,
      [monthKey]: next,
    }));
  };

  const statePayload: StoredState = useMemo(
    () => ({
      selectedMonth,
      selectedYear,
      items,
      overtimeConfig,
      overtimeByMonth,
      deductions,
      snapshots,
      payslipProfile,
      shiftCalendar,
      selectedWorkUmkId,
      appSettings,
    }),
    [
      selectedMonth,
      selectedYear,
      items,
      overtimeConfig,
      overtimeByMonth,
      deductions,
      snapshots,
      payslipProfile,
      shiftCalendar,
      selectedWorkUmkId,
      appSettings,
    ]
  );

  const latestPayloadRef = useRef<StoredState>(statePayload);
  latestPayloadRef.current = statePayload;

  useEffect(() => {
    persistState(statePayload);
  }, [statePayload]);

  useEffect(() => {
    if (activeTab !== 'riwayat') {
      if (isHistoryUnlocked) setIsHistoryUnlocked(false);
      if (isHistoryUnlockPromptOpen) setIsHistoryUnlockPromptOpen(false);
      pendingHistoryUnlockRef.current = null;
    }
  }, [activeTab, isHistoryUnlocked, isHistoryUnlockPromptOpen]);

  useEffect(() => {
    const handleFlush = () => {
      persistState(latestPayloadRef.current);
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        handleFlush();
      }
    };
    window.addEventListener('pagehide', handleFlush);
    window.addEventListener('beforeunload', handleFlush);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', handleFlush);
      window.removeEventListener('beforeunload', handleFlush);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  const showToast = (msg: string) => {
    setFeedbackMessage(msg);
    window.setTimeout(() => {
      setFeedbackMessage((curr) => (curr === msg ? null : curr));
    }, 2600);
  };

  const handleNavigateTab = (tab: AppTab, targetElementId?: string) => {
    setActiveTab(tab);
    setIsMobileMenuOpen(false);
    setIsOtherMenuOpen(false);
    if (targetElementId) {
      window.setTimeout(() => {
        const el = document.getElementById(targetElementId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 80);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleQuickLock = () => {
    setIsHistoryUnlocked(false);
    setIsHistoryUnlockPromptOpen(false);
    pendingHistoryUnlockRef.current = null;
    if (appSettings.pinLockEnabled && appSettings.pinCode.length === 6) {
      setIsAppLocked(true);
    } else if (appSettings.pinLockHistory && appSettings.pinCode.length === 6) {
      setActiveTab('riwayat');
      showToast('Detail riwayat gaji bulanan dikunci dengan PIN');
    } else {
      setActiveTab('app_settings');
      showToast('Aktifkan Kunci Pembukaan Aplikasi di menu Keamanan PIN');
    }
  };

  const { baseSalary, fixedAllowances } = useMemo(() => {
    let gaji = 0;
    let tunjangan = 0;
    items.forEach((item) => {
      if (!item.enabled || item.isAutoOvertime || item.autoRule) return;
      if (item.category === 'gaji') gaji += item.amount;
      if (item.category === 'tunjangan') tunjangan += item.amount;
    });
    return { baseSalary: gaji, fixedAllowances: tunjangan };
  }, [items]);

  const overtimeResult = useMemo(() => {
    return calculateOvertimeBreakdown(
      baseSalary,
      fixedAllowances,
      overtimeConfig,
      holidayDateSet,
      appSettings.overtimeDivisor
    );
  }, [baseSalary, fixedAllowances, overtimeConfig, holidayDateSet, appSettings.overtimeDivisor]);

  const resolvedItems = useMemo(() => {
    const hasAutoRow = items.some((item) => item.isAutoOvertime);
    const mapped = items.map((item) => {
      if (item.isAutoOvertime) {
        return {
          ...item,
          amount: overtimeResult.totalPay,
          enabled: overtimeConfig.enabled,
        };
      }
      if (item.autoRule) {
        return {
          ...item,
          amount: calculateCompanyBenefitAmount(item.autoRule, baseSalary),
        };
      }
      return item;
    });

    if (!hasAutoRow && overtimeResult.totalPay > 0) {
      mapped.push({
        id: 'inc-lembur-auto',
        name: 'Upah Lembur Terhitung Otomatis',
        category: 'lembur',
        amount: overtimeResult.totalPay,
        enabled: overtimeConfig.enabled,
        isAutoOvertime: true,
        notes: 'Dihitung otomatis dari tarif 1/173 × Gaji Pokok',
      });
    }

    return mapped;
  }, [items, overtimeResult.totalPay, overtimeConfig.enabled, baseSalary]);

  const nonOvertimeItems = useMemo(
    () =>
      resolvedItems.filter(
        (item) => !item.isAutoOvertime && item.category !== 'lembur'
      ),
    [resolvedItems]
  );

  const manualOvertimeItems = useMemo(
    () =>
      resolvedItems.filter(
        (item) => item.category === 'lembur' && !item.isAutoOvertime
      ),
    [resolvedItems]
  );

  const financials = useMemo(() => {
    const byCategory: Record<IncomeCategory, number> = {
      gaji: 0,
      tunjangan: 0,
      tunjangan_perusahaan: 0,
      lembur: 0,
      bonus: 0,
      lainnya: 0,
    };

    let totalBruto = 0;
    let nonTaxableEmployerBenefits = 0;
    let activeCount = 0;

    resolvedItems.forEach((item) => {
      if (!item.enabled) return;
      activeCount += 1;
      byCategory[item.category] += item.amount;
      totalBruto += item.amount;

      // Sesuai PP 58/2023 & PMK 168/2023, JHT & JP Perusahaan tidak menambah Bruto Pajak TER
      if (
        item.autoRule === 'bpjs_jht_company' ||
        item.autoRule === 'bpjs_jp_company'
      ) {
        nonTaxableEmployerBenefits += item.amount;
      }
    });

    const taxableBruto = Math.max(0, totalBruto - nonTaxableEmployerBenefits);
    const fixedBase = byCategory.gaji + byCategory.tunjangan;
    const totalDeductions = deductions.reduce(
      (sum, ded) =>
        sum + calculateDeductionAmount(ded, baseSalary, fixedBase, taxableBruto),
      0
    );

    const totalNetto = Math.max(0, totalBruto - totalDeductions);
    const overtimePay = byCategory.lembur;
    const overtimeSharePct =
      totalBruto > 0 ? (overtimePay / totalBruto) * 100 : 0;

    return {
      byCategory,
      fixedBase,
      totalBruto,
      taxableBruto,
      totalDeductions,
      totalNetto,
      overtimePay,
      overtimeSharePct,
      activeCount,
    };
  }, [resolvedItems, deductions, baseSalary]);

  const isEditorView =
    activeTab === 'pemasukan' ||
    activeTab === 'potongan' ||
    activeTab === 'pengaturan';

  const handleSelectWorkLocation = (umkId: string) => {
    setSelectedWorkUmkId(umkId);
    if (!umkId) return;
    const dataset = getUmkDatasetForYear(selectedYear);
    const matched = dataset.find((entry) => entry.id === umkId);
    if (matched) {
      setItems((prev) => {
        const hasBase = prev.some(
          (item) => item.id === 'inc-gaji-pokok' || item.category === 'gaji'
        );
        if (hasBase) {
          let updated = false;
          return prev.map((item) => {
            if (
              !updated &&
              (item.id === 'inc-gaji-pokok' || item.category === 'gaji')
            ) {
              updated = true;
              return { ...item, amount: matched.amount, enabled: true };
            }
            return item;
          });
        }
        return [
          {
            id: 'inc-gaji-pokok',
            name: 'Gaji Pokok',
            category: 'gaji',
            amount: matched.amount,
            enabled: true,
            notes: `Diisi otomatis sesuai UMK ${matched.region}`,
          },
          ...prev,
        ];
      });
      showToast(
        `Lokasi kerja ${matched.region} · Gaji Pokok otomatis ${formatIDR(matched.amount)}`
      );
    }
  };

  const handleCompleteInitialSetup = (result: InitialSetupResult) => {
    setPayslipProfile(result.profile);
    setSelectedWorkUmkId(result.selectedWorkUmkId);

    // Update Gaji Pokok & Tunjangan Rutin secara otomatis
    setItems((prev) => {
      let next = [...prev];
      const baseIdx = next.findIndex(
        (item) => item.id === 'inc-gaji-pokok' || item.category === 'gaji'
      );
      if (baseIdx >= 0) {
        next[baseIdx] = {
          ...next[baseIdx],
          amount: result.baseSalary,
          enabled: true,
        };
      } else {
        next.unshift({
          id: 'inc-gaji-pokok',
          name: 'Gaji Pokok',
          category: 'gaji',
          amount: result.baseSalary,
          enabled: true,
          notes: 'Gaji pokok bulanan tetap',
        });
      }

      const upsertAllowance = (
        keyword: string,
        defaultName: string,
        amount: number,
        notes: string
      ) => {
        const existingIdx = next.findIndex(
          (item) =>
            item.category === 'tunjangan' &&
            item.name.toLowerCase().includes(keyword)
        );
        if (existingIdx >= 0) {
          next[existingIdx] = {
            ...next[existingIdx],
            amount,
            enabled: amount > 0,
          };
        } else if (amount > 0) {
          next.push({
            id: `inc-setup-${keyword}-${Date.now()}`,
            name: defaultName,
            category: 'tunjangan',
            amount,
            enabled: true,
            notes,
          });
        }
      };

      upsertAllowance(
        'makan',
        'Tunjangan Makan',
        result.mealAllowance,
        'Tunjangan makan bulanan'
      );
      upsertAllowance(
        'transport',
        'Tunjangan Transportasi',
        result.transportAllowance,
        'Tunjangan transportasi kerja'
      );
      upsertAllowance(
        'shift',
        'Tunjangan Shift',
        result.shiftAllowance,
        'Tunjangan pergantian shift kerja'
      );

      return next;
    });

    // Terapkan jadwal shift saat ini & rotasi mingguan otomatis
    const currentMondayStr = getMondayStr(new Date());
    setShiftCalendar((prev) => ({
      ...prev,
      isShiftLocked: true,
      rotation: {
        enabled: true,
        anchorMonday: currentMondayStr,
        anchorShift: result.currentShift,
      },
    }));

    // Terapkan PTKP, pola hari kerja untuk absensi, & potongan wajib
    setDeductions((prev) =>
      prev.map((d) => {
        if (d.id === 'ded-bpjs-kes') return { ...d, enabled: result.includeBpjsKes };
        if (d.id === 'ded-bpjs-jht') return { ...d, enabled: result.includeBpjsJht };
        if (d.id === 'ded-bpjs-jp') return { ...d, enabled: result.includeBpjsJp };
        if (d.type === 'pph21_ptkp') {
          return {
            ...d,
            enabled: result.includePph21,
            ptkpStatus: result.ptkpStatus,
          };
        }
        if (d.type === 'absence_daily') {
          return {
            ...d,
            workDaysPerMonth: result.workDaysPerWeek === 6 ? 25 : 21,
          };
        }
        return d;
      })
    );

    // Terapkan pengaturan kerja, privasi & PIN
    setAppSettings((prev) => ({
      ...prev,
      workDaysPerWeek: result.workDaysPerWeek,
      payrollCutoffDay: result.payrollCutoffDay,
      overtimeDivisor: result.overtimeDivisor,
      hideAmountsByDefault: result.hideAmountsByDefault,
      showTodayShiftBanner: result.showTodayShiftBanner,
      pinCode: result.pinCode || prev.pinCode,
      pinLockEnabled: result.pinCode.length === 6 ? true : prev.pinLockEnabled,
      hasCompletedSetup: true,
    }));
    setIsAmountsHidden(result.hideAmountsByDefault);
    setIsSetupModalOpen(false);
    showToast('Profil karyawan, gaji pokok & shift berhasil diterapkan otomatis!');
  };

  // Handlers
  const handleToggleIncome = (id: string) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        if (item.isAutoOvertime) {
          const nextEnabled = !overtimeConfig.enabled;
          handleUpdateOvertimeConfig({ ...overtimeConfig, enabled: nextEnabled });
          return { ...item, enabled: nextEnabled };
        }
        return { ...item, enabled: !item.enabled };
      })
    );
  };

  const handleUpdateIncomeAmount = (id: string, amount: number) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, amount } : item))
    );
  };

  const handleUpdateIncomeName = (id: string, name: string) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, name } : item))
    );
  };

  const handleDeleteIncome = (id: string) => {
    const target = items.find((item) => item.id === id);
    if (!target) return;
    setDeleteConfirm({
      title: 'Hapus Komponen Pendapatan?',
      message:
        'Apakah Anda yakin ingin menghapus komponen pendapatan ini? Perubahan akan langsung memperbarui perhitungan gaji.',
      itemName: target.name,
      onConfirm: () => {
        setItems((prev) => prev.filter((item) => item.id !== id));
        showToast(`"${target.name}" berhasil dihapus`);
      },
    });
  };

  const handleAddIncome = (newItem: Omit<IncomeItem, 'id'>) => {
    const id = `inc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setItems((prev) => [...prev, { ...newItem, id }]);
    showToast(`"${newItem.name}" ditambahkan ke daftar pendapatan`);
  };

  const handleToggleDeduction = (id: string) => {
    setDeductions((prev) =>
      prev.map((d) => (d.id === id ? { ...d, enabled: !d.enabled } : d))
    );
  };

  const handleUpdateDeductionValue = (id: string, value: number) => {
    setDeductions((prev) =>
      prev.map((d) => (d.id === id ? { ...d, value } : d))
    );
  };

  const handleUpdateDeductionPtkp = (id: string, ptkpStatus: PTKPStatus) => {
    setDeductions((prev) =>
      prev.map((d) => (d.id === id ? { ...d, ptkpStatus } : d))
    );
  };

  const handleUpdateAbsence = (
    id: string,
    patch: Partial<
      Pick<DeductionItem, 'absenceDays' | 'workDaysPerMonth' | 'basis' | 'enabled'>
    >
  ) => {
    setDeductions((prev) =>
      prev.map((d) => (d.id === id ? { ...d, ...patch } : d))
    );
  };

  const handleAddDeduction = (newDed: Omit<DeductionItem, 'id'>) => {
    const id = `ded-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setDeductions((prev) => [...prev, { ...newDed, id }]);
    showToast(`Potongan "${newDed.name}" ditambahkan`);
  };

  const handleDeleteDeduction = (id: string) => {
    const target = deductions.find((d) => d.id === id);
    if (!target) return;
    setDeleteConfirm({
      title: 'Hapus Potongan / Pajak?',
      message:
        'Apakah Anda yakin ingin menghapus komponen potongan ini dari perhitungan?',
      itemName: target.name,
      onConfirm: () => {
        setDeductions((prev) => prev.filter((d) => d.id !== id));
        showToast(`"${target.name}" berhasil dihapus`);
      },
    });
  };

  const handleResetInputData = () => {
    setDeleteConfirm({
      title: 'Reset Semua Data yang Sudah Diinput?',
      message:
        'Apakah Anda yakin ingin menghapus dan mengembalikan seluruh inputan gaji, tunjangan, lembur bulan ini, potongan absensi, dan potongan lainnya ke kondisi awal? Arsip Riwayat Gaji Bulanan & Pengaturan aplikasi tetap aman.',
      confirmLabel: 'Ya, Hapus & Reset',
      tone: 'danger',
      onConfirm: () => {
        setItems(PRESET_EMPLOYEE_ITEMS);
        handleUpdateOvertimeConfig({
          ...DEFAULT_OVERTIME_CONFIG,
          rows: [],
        });
        setDeductions(
          DEFAULT_DEDUCTIONS.map((d) =>
            d.type === 'absence_daily'
              ? {
                  ...d,
                  workDaysPerMonth: appSettings.workDaysPerWeek === 6 ? 25 : 21,
                }
              : d
          )
        );
        showToast('Semua data yang sudah diinput berhasil direset');
      },
    });
  };

  const currentSnapshot: MonthlySnapshot = useMemo(
    () => ({
      id: `snap-${monthKey}`,
      monthKey,
      label: periodLabel,
      bruto: financials.totalBruto,
      taxableBruto: financials.taxableBruto,
      deductions: financials.totalDeductions,
      netto: financials.totalNetto,
      overtimeTotal: financials.byCategory.lembur,
      bonusTotal: financials.byCategory.bonus,
      byCategory: financials.byCategory,
      itemCount: financials.activeCount,
      savedAt: new Date().toISOString(),
      items: resolvedItems,
      deductionItems: deductions,
      overtimeConfig,
    }),
    [
      monthKey,
      periodLabel,
      financials,
      resolvedItems,
      deductions,
      overtimeConfig,
    ]
  );

  const createClonedSnapshot = (): MonthlySnapshot => ({
    ...currentSnapshot,
    byCategory: { ...currentSnapshot.byCategory },
    items: resolvedItems.map((item) => ({ ...item })),
    deductionItems: deductions.map((d) => ({ ...d })),
    overtimeConfig: {
      ...overtimeConfig,
      rows: overtimeConfig.rows.map((r) => ({ ...r })),
    },
    savedAt: new Date().toISOString(),
  });

  const handleSaveSnapshot = () => {
    const snapshot = createClonedSnapshot();

    setSnapshots((prev) => {
      const filtered = prev.filter((s) => s.monthKey !== monthKey);
      return [...filtered, snapshot];
    });
    showToast(`Data ${periodLabel} berhasil disimpan ke Riwayat Gaji Bulanan`);
  };

  const handleSaveAndResetMonth = () => {
    const snapshot = createClonedSnapshot();

    setSnapshots((prev) => {
      const filtered = prev.filter((s) => s.monthKey !== monthKey);
      return [...filtered, snapshot];
    });

    // Reset semua hitungan menjadi 0 kecuali Gaji Pokok dan Tunjangan Transportasi
    setItems((prev) =>
      prev.map((item) => {
        const lowerName = item.name.toLowerCase();
        const isBaseSalary =
          item.id === 'inc-gaji-pokok' ||
          item.category === 'gaji' ||
          lowerName.includes('gaji pokok');
        const isTransportAllowance = lowerName.includes('transport');

        if (isBaseSalary || isTransportAllowance) {
          return item;
        }
        return {
          ...item,
          amount: 0,
        };
      })
    );

    setOvertimeByMonth((prev) => ({
      ...prev,
      [monthKey]: {
        ...(prev[monthKey] ?? DEFAULT_OVERTIME_CONFIG),
        customHourlyRate: 0,
        rows: [],
      },
    }));

    setDeductions((prev) =>
      prev
        .filter(
          (d) =>
            [
              'ded-bpjs-kes',
              'ded-bpjs-jht',
              'ded-bpjs-jp',
              'ded-pph21',
              'ded-absensi',
            ].includes(d.id) ||
            d.type === 'pph21_ptkp' ||
            d.type === 'absence_daily'
        )
        .map((d) => {
          if (d.type === 'absence_daily') {
            return { ...d, absenceDays: 0, enabled: false };
          }
          return d;
        })
    );

    showToast(
      `Data ${periodLabel} disimpan ke Riwayat Gaji Bulanan. Hitungan direset ke Rp 0 kecuali Gaji Pokok & Tunjangan Transportasi.`
    );
  };

  const handleDeleteSnapshot = (id: string) => {
    const target = snapshots.find((s) => s.id === id);
    if (!target) return;
    setDeleteConfirm({
      title: 'Hapus Data Bulan?',
      message:
        'Apakah Anda yakin ingin menghapus arsip data bulan ini dari Riwayat Gaji Bulanan?',
      itemName: target.label,
      onConfirm: () => {
        setSnapshots((prev) => prev.filter((s) => s.id !== id));
        showToast(`Data ${target.label} dihapus dari Riwayat Gaji Bulanan`);
      },
    });
  };

  const handleExportBackup = () => {
    const backupPayload = {
      app: 'Kalkulator GajiKu',
      version: 6,
      exportedAt: new Date().toISOString(),
      ...statePayload,
    };
    const blob = new Blob([JSON.stringify(backupPayload, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `kalkulator-gajiku-backup-${new Date()
      .toISOString()
      .slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('File backup (.json) berhasil diunduh');
  };

  const handleRequestRestoreBackup = (rawData: unknown, fileName: string) => {
    if (!rawData || typeof rawData !== 'object') {
      showToast('Format file backup tidak dikenali');
      return;
    }

    const parsed = rawData as Partial<StoredState>;
    if (
      !Array.isArray(parsed.items) ||
      !Array.isArray(parsed.deductions) ||
      !Array.isArray(parsed.snapshots) ||
      (!parsed.overtimeConfig && !parsed.overtimeByMonth)
    ) {
      showToast('Isi file backup tidak lengkap atau tidak sesuai format');
      return;
    }

    const restoredMonth =
      typeof parsed.selectedMonth === 'number' &&
      parsed.selectedMonth >= 0 &&
      parsed.selectedMonth <= 11
        ? parsed.selectedMonth
        : selectedMonth;
    const restoredYear =
      typeof parsed.selectedYear === 'number' && parsed.selectedYear >= 2000
        ? parsed.selectedYear
        : selectedYear;
    const restoredMonthKey = `${restoredYear}-${String(restoredMonth + 1).padStart(
      2,
      '0'
    )}`;

    const restoredOvertimeByMonth: Record<string, OvertimeConfig> = {};
    if (parsed.overtimeByMonth && typeof parsed.overtimeByMonth === 'object') {
      Object.entries(parsed.overtimeByMonth).forEach(([k, v]) => {
        if (v && typeof v === 'object') {
          restoredOvertimeByMonth[k] = sanitizeOvertimeConfig(v);
        }
      });
    }
    if (!restoredOvertimeByMonth[restoredMonthKey]) {
      restoredOvertimeByMonth[restoredMonthKey] = sanitizeOvertimeConfig(
        parsed.overtimeConfig
      );
    }

    const restoredAppSettings: AppSettings =
      parsed.appSettings && typeof parsed.appSettings === 'object'
        ? sanitizeAppSettings(parsed.appSettings)
        : appSettings;

    const restoredItems = parsed.items;
    const restoredDeductions = [...parsed.deductions];
    const defaultAbsence = DEFAULT_DEDUCTIONS.find(
      (d) => d.type === 'absence_daily'
    );
    if (
      defaultAbsence &&
      !restoredDeductions.some((d) => d.type === 'absence_daily')
    ) {
      restoredDeductions.push({
        ...defaultAbsence,
        workDaysPerMonth: restoredAppSettings.workDaysPerWeek === 6 ? 25 : 21,
      });
    }
    const restoredSnapshots = parsed.snapshots;
    const restoredProfile: PayslipProfile = parsed.payslipProfile
      ? { ...DEFAULT_PAYSLIP_PROFILE, ...parsed.payslipProfile }
      : payslipProfile;
    const restoredShiftCalendar: ShiftCalendarConfig =
      parsed.shiftCalendar &&
      typeof parsed.shiftCalendar === 'object' &&
      Array.isArray(parsed.shiftCalendar.holidays)
        ? {
            shiftByDate: parsed.shiftCalendar.shiftByDate ?? {},
            holidays: parsed.shiftCalendar.holidays,
            rotation:
              parsed.shiftCalendar.rotation ?? DEFAULT_SHIFT_CALENDAR.rotation,
            isShiftLocked: Boolean(parsed.shiftCalendar.isShiftLocked),
          }
        : shiftCalendar;
    const restoredWorkUmkId =
      typeof parsed.selectedWorkUmkId === 'string'
        ? parsed.selectedWorkUmkId
        : selectedWorkUmkId;

    setDeleteConfirm({
      title: 'Pulihkan Data dari Backup?',
      message:
        'Seluruh data gaji, lembur, potongan, dan arsip bulanan saat ini akan diganti dengan isi file backup berikut:',
      itemName: fileName,
      confirmLabel: 'Ya, Pulihkan Data',
      tone: 'primary',
      onConfirm: () => {
        setSelectedMonth(restoredMonth);
        setSelectedYear(restoredYear);
        setItems(restoredItems);
        setOvertimeByMonth(restoredOvertimeByMonth);
        setDeductions(restoredDeductions);
        setSnapshots(restoredSnapshots);
        setPayslipProfile(restoredProfile);
        setShiftCalendar(restoredShiftCalendar);
        setSelectedWorkUmkId(restoredWorkUmkId);
        setAppSettings(restoredAppSettings);
        persistState({
          selectedMonth: restoredMonth,
          selectedYear: restoredYear,
          items: restoredItems,
          overtimeConfig:
            restoredOvertimeByMonth[restoredMonthKey] ?? DEFAULT_OVERTIME_CONFIG,
          overtimeByMonth: restoredOvertimeByMonth,
          deductions: restoredDeductions,
          snapshots: restoredSnapshots,
          payslipProfile: restoredProfile,
          shiftCalendar: restoredShiftCalendar,
          selectedWorkUmkId: restoredWorkUmkId,
          appSettings: restoredAppSettings,
        });
        showToast(`Data berhasil dipulihkan dari "${fileName}"`);
      },
    });
  };

  useEffect(() => {
    if (!isMobileMenuOpen && !isOtherMenuOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMobileMenuOpen(false);
        setIsOtherMenuOpen(false);
      }
    };
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        isOtherMenuOpen &&
        otherMenuRef.current &&
        !otherMenuRef.current.contains(e.target as Node)
      ) {
        setIsOtherMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleOutsideClick);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [isMobileMenuOpen, isOtherMenuOpen]);

  const topNavItems: {
    label: string;
    subtitle: string;
    isActive: boolean;
    target: AppTab;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      label: 'Ringkasan',
      subtitle: `Ringkasan pendapatan bulanan periode ${periodLabel}`,
      isActive: activeTab === 'ringkasan',
      target: 'ringkasan',
      icon: LayoutDashboard,
    },
    {
      label: 'Kelola Data',
      subtitle: `Atur gaji, pemasukan, potongan, absensi, pajak, dan periode · ${periodLabel}`,
      isActive: isEditorView,
      target: 'pemasukan',
      icon: SlidersHorizontal,
    },
    {
      label: 'Input Data Lemburan',
      subtitle: `Input dan kelola catatan lembur periode ${periodLabel}`,
      isActive: activeTab === 'lembur',
      target: 'lembur',
      icon: Clock,
    },
    {
      label: 'Riwayat Gaji Bulanan',
      subtitle: 'Rekap mutasi pendapatan bersih bulanan dan detail rinciannya',
      isActive: activeTab === 'riwayat',
      target: 'riwayat',
      icon: CalendarRange,
    },
  ];

  const otherNavItems: {
    label: string;
    subtitle: string;
    shortDesc: string;
    isActive: boolean;
    target: AppTab;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      label: 'Simulasi',
      subtitle: 'Simulasikan gaji, tunjangan, lembur, potongan, THR, dan bonus PKWT tanpa mengubah data utama',
      shortDesc: 'Simulasi gaji, tunjangan, lembur, potongan, THR & PKWT',
      isActive: activeTab === 'simulasi',
      target: 'simulasi',
      icon: Calculator,
    },
    {
      label: 'Kalender Shift & Tanggal Merah',
      subtitle: 'Atur jadwal shift & libur nasional agar lembur otomatis mendeteksi tanggal merah',
      shortDesc: 'Jadwal shift & libur nasional SKB 3 Menteri',
      isActive: activeTab === 'kalender',
      target: 'kalender',
      icon: Calendar,
    },
    {
      label: 'Tabel UMK',
      subtitle: 'Daftar acuan resmi UMK & UMP Indonesia serta lokasi kerja saat ini',
      shortDesc: 'Acuan UMK/UMP kota & kabupaten Indonesia',
      isActive: activeTab === 'umk',
      target: 'umk',
      icon: TableProperties,
    },
    {
      label: 'Pengaturan',
      subtitle: 'Atur privasi nominal, rumus lembur, PTKP, slip gaji, PIN, dan cadangan data',
      shortDesc: 'Privasi, tarif lembur, PIN & cadangan data',
      isActive: activeTab === 'app_settings',
      target: 'app_settings',
      icon: Settings,
    },
  ];

  const isOtherFeatureActive = otherNavItems.some((item) => item.isActive);
  const activeNav =
    [...topNavItems, ...otherNavItems].find((item) => item.isActive) ??
    topNavItems[0];
  const ActiveNavIcon = activeNav.icon;
  const activePTKP =
    deductions.find((d) => d.type === 'pph21_ptkp')?.ptkpStatus ?? 'TK/0';

  const bottomNavItems: {
    label: string;
    target: AppTab;
    isActive: boolean;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      label: 'Beranda',
      target: 'ringkasan',
      isActive: activeTab === 'ringkasan',
      icon: LayoutDashboard,
    },
    {
      label: 'Kelola',
      target: 'pemasukan',
      isActive: isEditorView,
      icon: SlidersHorizontal,
    },
    {
      label: 'Lembur',
      target: 'lembur',
      isActive: activeTab === 'lembur',
      icon: Clock,
    },
    {
      label: 'Riwayat Gaji',
      target: 'riwayat',
      isActive: activeTab === 'riwayat',
      icon: CalendarRange,
    },
  ];

  const canQuickLock =
    appSettings.pinCode.length === 6 &&
    (appSettings.pinLockEnabled || appSettings.pinLockHistory);

  return (
    <div className="min-h-screen flex print:block bg-[#F5FAFF] text-slate-900">
      {/* Desktop Internet Banking Left Sidebar (lg+) */}
      <aside
        aria-label="Sidebar Internet Banking"
        className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-white border-r border-sky-100 no-print"
      >
        <div className="h-16 px-5 border-b border-sky-100 flex items-center shrink-0">
          <button
            type="button"
            onClick={() => handleNavigateTab('ringkasan')}
            className="text-left focus:outline-none whitespace-nowrap shrink-0"
          >
            <BrandLogo />
          </button>
        </div>

        <nav
          aria-label="Navigasi Sidebar Desktop"
          className="flex-1 px-3 py-4 space-y-5 overflow-y-auto"
        >
          <div className="space-y-1">
            <p className="px-3 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
              Menu Utama
            </p>
            {topNavItems.map((nav) => {
              const Icon = nav.icon;
              return (
                <button
                  key={nav.target}
                  type="button"
                  onClick={() => handleNavigateTab(nav.target)}
                  aria-current={nav.isActive ? 'page' : undefined}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-[13px] transition-colors text-left ${
                    nav.isActive
                      ? 'bg-sky-50 text-sky-800 font-semibold border border-sky-200/80'
                      : 'text-slate-600 hover:bg-sky-50/60 hover:text-slate-900 font-medium border border-transparent'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      nav.isActive ? 'text-sky-600' : 'text-slate-400'
                    }`}
                  />
                  <span className="leading-snug">{nav.label}</span>
                </button>
              );
            })}
          </div>

          <div className="space-y-1">
            <p className="px-3 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
              Fitur Lainnya
            </p>
            {otherNavItems.map((nav) => {
              const Icon = nav.icon;
              return (
                <button
                  key={nav.target}
                  type="button"
                  onClick={() => handleNavigateTab(nav.target)}
                  aria-current={nav.isActive ? 'page' : undefined}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-[13px] transition-colors text-left ${
                    nav.isActive
                      ? 'bg-sky-50 text-sky-800 font-semibold border border-sky-200/80'
                      : 'text-slate-600 hover:bg-sky-50/60 hover:text-slate-900 font-medium border border-transparent'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      nav.isActive ? 'text-sky-600' : 'text-slate-400'
                    }`}
                  />
                  <span className="leading-snug">{nav.label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Bottom Active Period Readout */}
        <div className="m-3 p-3.5 rounded-2xl bg-gradient-to-br from-sky-800 via-sky-900 to-sky-950 text-white border border-sky-700/60 space-y-2 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-sky-200 leading-snug">
              Periode · {periodLabel}
            </p>
            <button
              type="button"
              onClick={() => setIsAmountsHidden((prev) => !prev)}
              aria-label={isAmountsHidden ? 'Tampilkan nominal' : 'Sembunyikan nominal'}
              title={isAmountsHidden ? 'Tampilkan nominal' : 'Sembunyikan nominal'}
              className="p-1.5 text-sky-200 hover:text-white bg-white/10 hover:bg-white/15 rounded-lg transition-colors shrink-0"
            >
              {isAmountsHidden ? (
                <EyeOff className="w-3.5 h-3.5" />
              ) : (
                <Eye className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          <p className="font-display text-base font-bold text-white tabular-nums break-words">
            {isAmountsHidden ? 'Rp ••••••••' : formatIDR(financials.totalNetto)}
          </p>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="text-[11px] text-sky-300/85">Take-Home Pay</span>
            {canQuickLock && (
              <button
                type="button"
                onClick={handleQuickLock}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-sky-100 bg-white/10 hover:bg-white/15 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <Lock className="w-3 h-3" />
                <span>Kunci PIN</span>
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Minimalist Top Bar */}
        <header className="sticky top-0 z-30 h-14 md:h-16 bg-white/95 backdrop-blur-xs border-b border-sky-100 no-print">
          <div className="max-w-[1180px] mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3 lg:gap-6">
            {/* Zone 1: Brand Logo on < lg, concise workspace header on lg+ */}
            <button
              type="button"
              onClick={() => handleNavigateTab('ringkasan')}
              className="lg:hidden text-left focus:outline-none whitespace-nowrap shrink-0"
            >
              <BrandLogo size="sm" />
            </button>

            <div className="hidden lg:flex items-center gap-2.5 min-w-0">
              <span className="font-display text-sm font-bold text-slate-900">
                {activeNav.label}
              </span>
              <span className="text-slate-300 select-none">·</span>
              <span className="text-xs font-medium text-sky-700 bg-sky-50 border border-sky-200/80 rounded-lg px-2.5 py-0.5 whitespace-nowrap shrink-0">
                {periodLabel}
              </span>
            </div>

            {/* Zone 2: Clean Text Navigation Links (Tablet md-to-lg) */}
            <nav
              aria-label="Navigasi Utama"
              className="hidden md:flex lg:hidden md:ml-auto items-center gap-4 h-full"
            >
              {topNavItems.map((nav) => (
                <button
                  key={nav.label}
                  type="button"
                  onClick={() => handleNavigateTab(nav.target)}
                  className={`relative h-full inline-flex items-center text-[13.5px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    nav.isActive
                      ? 'text-sky-700'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <span>{nav.label}</span>
                  {nav.isActive && (
                    <span
                      className="absolute bottom-0 left-0 right-0 h-0.5 bg-sky-600 rounded-full"
                      aria-hidden="true"
                    />
                  )}
                </button>
              ))}

              {/* Fitur Lainnya Dropdown (Tablet) */}
              <div ref={otherMenuRef} className="relative h-full flex items-center">
                <button
                  type="button"
                  aria-expanded={isOtherMenuOpen}
                  aria-haspopup="menu"
                  onClick={() => setIsOtherMenuOpen((prev) => !prev)}
                  className={`relative h-full inline-flex items-center gap-1 text-[13.5px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isOtherFeatureActive
                      ? 'text-sky-700'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <span>Fitur Lainnya</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${
                      isOtherMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                  {isOtherFeatureActive && (
                    <span
                      className="absolute bottom-0 left-0 right-0 h-0.5 bg-sky-600 rounded-full"
                      aria-hidden="true"
                    />
                  )}
                </button>

                {isOtherMenuOpen && (
                  <div
                    role="menu"
                    aria-label="Menu Fitur Lainnya"
                    className="absolute right-0 top-[calc(100%+6px)] w-72 bg-white border border-sky-200 rounded-xl shadow-xl p-1.5 z-50"
                  >
                    <p className="px-3 py-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                      Fitur Lainnya
                    </p>
                    {otherNavItems.map((nav) => {
                      const Icon = nav.icon;
                      return (
                        <button
                          key={nav.target}
                          type="button"
                          role="menuitem"
                          onClick={() => handleNavigateTab(nav.target)}
                          className={`w-full flex items-start gap-2.5 px-3 py-2.5 rounded-lg text-left transition-colors ${
                            nav.isActive
                              ? 'bg-sky-50 text-sky-900'
                              : 'text-slate-700 hover:bg-sky-50/60'
                          }`}
                        >
                          <Icon
                            className={`w-4 h-4 mt-0.5 shrink-0 ${
                              nav.isActive ? 'text-sky-600' : 'text-slate-400'
                            }`}
                          />
                          <div className="min-w-0">
                            <p
                              className={`text-xs font-semibold ${
                                nav.isActive ? 'text-sky-800' : 'text-slate-800'
                              }`}
                            >
                              {nav.label}
                            </p>
                            <p className="text-[11px] text-slate-500 leading-snug mt-0.5">
                              {nav.shortDesc}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </nav>

            {/* Zone 3: Quick Actions (Lock, Install PWA, Settings, Mobile Drawer) */}
            <div className="flex items-center gap-2 shrink-0">
              {canQuickLock && (
                <button
                  type="button"
                  onClick={handleQuickLock}
                  aria-label="Kunci aplikasi dengan PIN"
                  title="Kunci PIN sekarang"
                  className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-sky-900 hover:bg-sky-50 border border-sky-200/70 rounded-lg transition-colors"
                >
                  <Lock className="w-4 h-4" />
                </button>
              )}

              <PWAInstallButton compact />

              <button
                type="button"
                onClick={() => handleNavigateTab('app_settings')}
                aria-label="Pengaturan aplikasi"
                aria-current={activeTab === 'app_settings' ? 'page' : undefined}
                title="Pengaturan"
                className={`lg:hidden min-w-[40px] min-h-[40px] inline-flex items-center justify-center border rounded-lg transition-colors ${
                  activeTab === 'app_settings'
                    ? 'bg-sky-50 text-sky-700 border-sky-300'
                    : 'text-sky-900 hover:bg-sky-50 border-sky-200/70'
                }`}
              >
                <Settings className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => setIsMobileMenuOpen((prev) => !prev)}
                aria-label="Buka menu navigasi"
                aria-expanded={isMobileMenuOpen}
                className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-sky-900 hover:bg-sky-50 border border-sky-200/70 rounded-lg transition-colors md:hidden"
              >
                <Menu className="w-5 h-5" />
              </button>
            </div>
          </div>
        </header>

        {/* Full-Height Themed Side Drawer Popup (Mobile) */}
        {isMobileMenuOpen && (
          <div
            className="fixed inset-0 z-50 md:hidden no-print overscroll-none"
            role="dialog"
            aria-modal="true"
            aria-label="Menu Navigasi"
          >
            {/* Dimmed Backdrop */}
            <div
              className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs touch-none overscroll-none"
              onClick={() => setIsMobileMenuOpen(false)}
              aria-hidden="true"
            />

            {/* Side Panel stretching top-to-bottom */}
            <aside className="fixed inset-y-0 right-0 w-72 max-w-[82vw] bg-gradient-to-b from-sky-800 via-sky-900 to-sky-950 text-white border-l border-sky-700/70 shadow-2xl flex flex-col animate-slide-in-right overscroll-contain">
              {/* Drawer Header */}
              <div className="h-16 px-5 border-b border-sky-700/60 flex items-center justify-between gap-3 shrink-0 touch-none select-none">
                <BrandLogo size="sm" variant="light" />
                <button
                  type="button"
                  onClick={() => setIsMobileMenuOpen(false)}
                  aria-label="Tutup menu navigasi"
                  className="p-2 text-sky-200 hover:text-white hover:bg-sky-800/80 rounded-lg transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Drawer Navigation List */}
              <nav
                aria-label="Navigasi Menu Samping"
                className="flex-1 px-3.5 py-5 space-y-1.5 overflow-y-auto overscroll-contain touch-pan-y"
              >
                <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-sky-300/80">
                  Menu Utama
                </p>
                {topNavItems.map((nav) => {
                  const Icon = nav.icon;
                  return (
                    <button
                      key={nav.label}
                      type="button"
                      onClick={() => handleNavigateTab(nav.target)}
                      className={`w-full flex items-center gap-3 px-3.5 py-3 text-sm rounded-xl transition-colors text-left ${
                        nav.isActive
                          ? 'bg-sky-600 text-white font-semibold shadow-xs'
                          : 'text-sky-100/90 hover:bg-sky-800/70 hover:text-white font-medium'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          nav.isActive ? 'text-white' : 'text-sky-300'
                        }`}
                      />
                      <span>{nav.label}</span>
                    </button>
                  );
                })}

                <div className="pt-4">
                  <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-sky-300/80">
                    Fitur Lainnya
                  </p>
                  <div className="space-y-1.5">
                    {otherNavItems.map((nav) => {
                      const Icon = nav.icon;
                      return (
                        <button
                          key={nav.target}
                          type="button"
                          onClick={() => handleNavigateTab(nav.target)}
                          className={`w-full flex items-center gap-3 px-3.5 py-3 text-sm rounded-xl transition-colors text-left ${
                            nav.isActive
                              ? 'bg-sky-600 text-white font-semibold shadow-xs'
                              : 'text-sky-100/90 hover:bg-sky-800/70 hover:text-white font-medium'
                          }`}
                        >
                          <Icon
                            className={`w-4 h-4 shrink-0 ${
                              nav.isActive ? 'text-white' : 'text-sky-300'
                            }`}
                          />
                          <span>{nav.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </nav>

              {/* Drawer Bottom Active Period Readout */}
              <div className="p-4 m-3.5 rounded-xl bg-sky-950/70 border border-sky-700/50 space-y-1 shrink-0">
                <p className="text-[11px] text-sky-300">Periode Aktif · {periodLabel}</p>
                <p className="text-base font-bold text-white tabular-nums">
                  {isAmountsHidden ? 'Rp ••••••••' : formatIDR(financials.totalNetto)}
                </p>
                <p className="text-[11px] text-sky-300/80">Take-Home Pay</p>
              </div>
            </aside>
          </div>
        )}

        {/* Main Centered Content Viewport */}
        <main className="flex-1 w-full min-w-0 max-w-[1180px] mx-auto px-4 sm:px-6 lg:px-8 py-3.5 sm:py-6 pb-28 md:pb-8 space-y-4 sm:space-y-5 no-print">

          {/* Active Menu Title Header (Compact & Simpel) */}
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-sky-200/50">
            <div className="flex items-center gap-2 min-w-0">
              <ActiveNavIcon className="w-4 h-4 text-sky-600 shrink-0" />
              <h1 className="font-display text-sm sm:text-base font-bold text-slate-900 leading-tight">
                {activeNav.label}
              </h1>
            </div>
            <span className="lg:hidden text-[11px] font-medium text-sky-700 bg-sky-50 border border-sky-200/70 rounded-md px-2 py-0.5 whitespace-nowrap shrink-0">
              {periodLabel}
            </span>
          </div>

          {/* Inline Notification Banner */}
          {feedbackMessage && (
            <div
              role="status"
              className="flex items-center gap-2 px-4 py-2.5 bg-sky-50 border border-sky-200 text-sky-900 text-xs font-medium rounded-xl no-print"
            >
              <Check className="w-4 h-4 text-sky-600 shrink-0" />
              <span>{feedbackMessage}</span>
            </div>
          )}

          {/* Tampilan Utama: Beranda Digital Payroll Card & Menu Cepat */}
          {activeTab === 'ringkasan' && (
            <div className="space-y-6">
              <SummaryStrip
                periodLabel={periodLabel}
                totalBruto={financials.totalBruto}
                overtimePay={financials.overtimePay}
                overtimeHours={overtimeResult.totalDurationHours}
                totalDeductions={financials.totalDeductions}
                totalNetto={financials.totalNetto}
                activeCount={financials.activeCount}
                overtimeSharePct={financials.overtimeSharePct}
                defaultHideAmounts={appSettings.hideAmountsByDefault}
                hideAmounts={isAmountsHidden}
                onToggleHideAmounts={() => setIsAmountsHidden((prev) => !prev)}
                onSaveMonth={handleSaveAndResetMonth}
                onOpenPayslipModal={() => setIsPayslipModalOpen(true)}
              />

              <DashboardOverview
                monthName={MONTH_NAMES[selectedMonth]}
                selectedMonth={selectedMonth}
                selectedYear={selectedYear}
                snapshots={snapshots}
                currentSnapshot={currentSnapshot}
                byCategory={financials.byCategory}
                items={resolvedItems}
                deductions={deductions}
                overtimeConfig={overtimeConfig}
                overtimeByMonth={overtimeByMonth}
                shiftCalendar={shiftCalendar}
                baseSalary={baseSalary}
                fixedAllowances={fixedAllowances}
                totalBruto={financials.totalBruto}
                taxableBruto={financials.taxableBruto}
                totalDeductions={financials.totalDeductions}
                totalNetto={financials.totalNetto}
                holidayDates={holidayDateSet}
                showTodayShiftBanner={appSettings.showTodayShiftBanner}
                hourlyDivisor={appSettings.overtimeDivisor}
                onNavigateTab={handleNavigateTab}
              />
            </div>
          )}

        {/* Kelola Data Terpadu (Urut ke Bawah dengan Pemisah Bagian yang Jelas) */}
        {isEditorView && (
          <div className="space-y-8">
            {/* Bagian 1: Gaji & Pemasukan */}
            <section aria-labelledby="kelola-sec-pemasukan" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-xl bg-sky-100 border border-sky-200 flex items-center justify-center text-sky-700 shrink-0">
                    <Wallet className="w-4 h-4" />
                  </span>
                  <div>
                    <h2
                      id="kelola-sec-pemasukan"
                      className="font-display text-base font-bold text-slate-900"
                    >
                      1. Gaji &amp; Pemasukan
                    </h2>
                    <p className="text-xs text-slate-500">
                      Kelola komponen gaji pokok, tunjangan, tunjangan pajak/BPJS, dan bonus
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 px-3.5 py-2 bg-white border border-sky-200/80 rounded-xl shrink-0">
                  <span className="text-xs font-medium text-slate-600">Netto Aktif</span>
                  <span className="font-mono text-sm font-bold text-sky-800 tabular-nums whitespace-nowrap">
                    {formatIDR(financials.totalNetto)}
                  </span>
                </div>
              </div>

              <IncomeLedgerTable
                items={nonOvertimeItems}
                totalBruto={financials.totalBruto}
                selectedYear={selectedYear}
                selectedWorkUmkId={selectedWorkUmkId}
                onChangeWorkUmkId={handleSelectWorkLocation}
                onShowToast={showToast}
                onToggleItem={handleToggleIncome}
                onUpdateAmount={handleUpdateIncomeAmount}
                onUpdateName={handleUpdateIncomeName}
                onDeleteItem={handleDeleteIncome}
                onAddItem={handleAddIncome}
                onOpenAddModal={() => setIsAddModalOpen(true)}
              />
            </section>

            {/* Bagian 2: Potongan & Pajak */}
            <section
              aria-labelledby="kelola-sec-potongan"
              className="pt-7 border-t-2 border-sky-200/80 space-y-4"
            >
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-sky-100 border border-sky-200 flex items-center justify-center text-sky-700 shrink-0">
                  <Receipt className="w-4 h-4" />
                </span>
                <div>
                  <h2
                    id="kelola-sec-potongan"
                    className="font-display text-base font-bold text-slate-900"
                  >
                    2. Potongan, Absensi &amp; Pajak
                  </h2>
                  <p className="text-xs text-slate-500">
                    Atur potongan wajib &amp; pajak, potongan absensi otomatis dari upah harian, serta potongan lainnya
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-7">
                  <DeductionsPanel
                    deductions={deductions}
                    baseSalary={baseSalary}
                    fixedBase={financials.fixedBase}
                    taxableBruto={financials.taxableBruto}
                    totalDeductions={financials.totalDeductions}
                    onToggle={handleToggleDeduction}
                    onUpdateValue={handleUpdateDeductionValue}
                    onUpdatePtkp={handleUpdateDeductionPtkp}
                    onUpdateAbsence={handleUpdateAbsence}
                    onAddDeduction={handleAddDeduction}
                    onDeleteDeduction={handleDeleteDeduction}
                  />
                </div>

                <section className="lg:col-span-5 lg:sticky lg:top-20 bg-white border border-sky-200/70 rounded-2xl p-6 space-y-4">
                  <div>
                    <h3 className="font-display text-base sm:text-[17px] font-bold tracking-tight text-slate-900">
                      Dampak ke Take-Home Pay
                    </h3>
                    <p className="text-xs sm:text-[13px] text-slate-500 mt-1">
                      Perhitungan otomatis pendapatan bersih periode {periodLabel}
                    </p>
                  </div>

                  <div className="divide-y divide-sky-100 text-[13.5px]">
                    <div className="py-3 flex items-center justify-between gap-4">
                      <span className="text-slate-600">Total Pendapatan Bruto</span>
                      <span className="font-mono font-medium text-slate-900 tabular-nums whitespace-nowrap shrink-0">
                        {formatIDR(financials.totalBruto)}
                      </span>
                    </div>
                    <div className="py-3 flex items-center justify-between gap-4">
                      <span className="text-slate-600">Total Potongan &amp; Pajak</span>
                      <span className="font-mono font-medium text-rose-700 tabular-nums whitespace-nowrap shrink-0">
                        {financials.totalDeductions > 0
                          ? `-${formatIDR(financials.totalDeductions)}`
                          : formatIDR(0)}
                      </span>
                    </div>
                    <div className="py-3.5 flex items-center justify-between gap-4 font-semibold text-sky-900">
                      <span>Pendapatan Bersih (Netto)</span>
                      <span className="font-display text-lg font-bold text-sky-700 tabular-nums whitespace-nowrap shrink-0">
                        {formatIDR(financials.totalNetto)}
                      </span>
                    </div>
                  </div>
                </section>
              </div>
            </section>

            {/* Bagian 3: Periode Perhitungan */}
            <section
              aria-labelledby="kelola-sec-periode"
              className="pt-7 border-t-2 border-sky-200/80 space-y-4"
            >
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-sky-100 border border-sky-200 flex items-center justify-center text-sky-700 shrink-0">
                  <Settings2 className="w-4 h-4" />
                </span>
                <div>
                  <h2
                    id="kelola-sec-periode"
                    className="font-display text-base font-bold text-slate-900"
                  >
                    3. Periode Perhitungan
                  </h2>
                  <p className="text-xs text-slate-500">
                    Pilih bulan dan tahun perhitungan gaji yang sedang aktif
                  </p>
                </div>
              </div>

              <EditorSettingsPanel
                selectedMonth={selectedMonth}
                selectedYear={selectedYear}
                onChangeMonth={setSelectedMonth}
                onChangeYear={setSelectedYear}
              />
            </section>

            {/* Bagian Paling Bawah: Reset Semua Data yang Sudah Diinput */}
            <section
              aria-labelledby="kelola-sec-reset"
              className="pt-7 border-t-2 border-sky-200/80"
            >
              <div className="bg-white border border-rose-200/80 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="space-y-1">
                  <h2
                    id="kelola-sec-reset"
                    className="font-display text-sm sm:text-[15px] font-bold text-slate-900"
                  >
                    Reset Data Inputan
                  </h2>
                  <p className="text-xs text-slate-500 leading-relaxed max-w-2xl">
                    Hapus dan kembalikan seluruh inputan gaji, tunjangan, lembur bulan aktif, potongan absensi, dan potongan lainnya ke kondisi awal (arsip Riwayat Gaji Bulanan tetap aman).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleResetInputData}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-[13px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Reset Semua Data yang Sudah Diinput</span>
                </button>
              </div>
            </section>
          </div>
        )}

        {/* Halaman Khusus: Data Lembur per Bulan */}
        {activeTab === 'lembur' && (
          <OvertimeCalculatorPanel
            selectedMonth={selectedMonth}
            selectedYear={selectedYear}
            onChangeMonth={setSelectedMonth}
            onChangeYear={setSelectedYear}
            config={overtimeConfig}
            onChange={handleUpdateOvertimeConfig}
            overtimeByMonth={overtimeByMonth}
            baseSalary={baseSalary}
            fixedAllowances={fixedAllowances}
            monthName={MONTH_NAMES[selectedMonth]}
            manualOvertimeItems={manualOvertimeItems}
            onAddManualOvertime={(name, amount, notes) =>
              handleAddIncome({
                name,
                category: 'lembur',
                amount,
                enabled: true,
                notes,
              })
            }
            onToggleManualOvertime={handleToggleIncome}
            onUpdateManualOvertimeAmount={handleUpdateIncomeAmount}
            onDeleteManualOvertime={handleDeleteIncome}
            onAddOvertimeFromCalendar={(row) => {
              const targetKey =
                row.date && /^\d{4}-\d{2}-\d{2}$/.test(row.date)
                  ? row.date.slice(0, 7)
                  : monthKey;
              const yr = Number(targetKey.slice(0, 4));
              const moIdx = Number(targetKey.slice(5, 7)) - 1;
              const targetMonthLabel = MONTH_NAMES[moIdx]
                ? `${MONTH_NAMES[moIdx]} ${yr}`
                : targetKey;

              setOvertimeByMonth((prev) => {
                const existing = prev[targetKey] ?? DEFAULT_OVERTIME_CONFIG;
                return {
                  ...prev,
                  [targetKey]: {
                    ...existing,
                    enabled: true,
                    rows: [...existing.rows, row].sort((a, b) =>
                      (a.date || '').localeCompare(b.date || '')
                    ),
                  },
                };
              });

              showToast(`Lembur ditambahkan otomatis ke rekap ${targetMonthLabel}`);
            }}
            holidayMap={holidayMap}
            shiftCalendar={shiftCalendar}
            hourlyDivisor={appSettings.overtimeDivisor}
            onRequestConfirm={setDeleteConfirm}
          />
        )}

        {/* Riwayat Gaji Bulanan */}
        {activeTab === 'riwayat' && (
          <HistoryView
            snapshots={snapshots}
            currentSnapshot={currentSnapshot}
            payslipProfile={payslipProfile}
            compactNumbers={appSettings.compactHistoryNumbers}
            isDetailLockActive={
              appSettings.pinLockHistory && appSettings.pinCode.length === 6
            }
            isDetailLocked={
              appSettings.pinLockHistory &&
              appSettings.pinCode.length === 6 &&
              !isHistoryUnlocked
            }
            onRequestUnlockDetail={(onSuccess) => {
              pendingHistoryUnlockRef.current = onSuccess ?? null;
              setIsHistoryUnlockPromptOpen(true);
            }}
            onLockDetail={() => setIsHistoryUnlocked(false)}
            onSaveCurrentSnapshot={handleSaveSnapshot}
            onDeleteSnapshot={handleDeleteSnapshot}
            onExportBackup={handleExportBackup}
            onRequestRestoreBackup={handleRequestRestoreBackup}
            onDownloadedPDF={(label) =>
              showToast(`Slip gaji PDF ${label} berhasil diunduh`)
            }
          />
        )}

        {/* Fitur Lainnya: Simulasi Gaji, THR & Bonus PKWT */}
        {activeTab === 'simulasi' && (
          <SalarySimulatorPanel
            currentBaseSalary={baseSalary}
            currentFixedAllowances={fixedAllowances}
            currentCompanyBenefits={financials.byCategory.tunjangan_perusahaan}
            currentOvertimePay={financials.overtimePay}
            currentOvertimeConversionHours={overtimeResult.totalConversionHours}
            currentNetto={financials.totalNetto}
            activePTKP={activePTKP}
            hourlyDivisor={appSettings.overtimeDivisor}
            workDaysPerMonth={appSettings.workDaysPerWeek === 6 ? 25 : 21}
            holidayMap={holidayMap}
          />
        )}

        {/* Fitur Lainnya: Kalender Shift & Tanggal Merah */}
        {activeTab === 'kalender' && (
          <ShiftHolidayCalendarPanel
            config={shiftCalendar}
            onChange={setShiftCalendar}
            selectedMonth={selectedMonth}
            selectedYear={selectedYear}
            overtimeByMonth={overtimeByMonth}
            onRequestConfirm={setDeleteConfirm}
          />
        )}

        {/* Fitur Lainnya: Tabel UMK Realtime */}
        {activeTab === 'umk' && (
          <UmkTablePanel
            selectedWorkUmkId={selectedWorkUmkId}
            onChangeWorkUmkId={handleSelectWorkLocation}
            baseSalary={baseSalary}
          />
        )}

        {/* Fitur Lainnya: Pengaturan Aplikasi */}
        {activeTab === 'app_settings' && (
          <AppSettingsPanel
            settings={appSettings}
            onChangeSettings={setAppSettings}
            payslipProfile={payslipProfile}
            onChangePayslipProfile={setPayslipProfile}
            activePTKP={activePTKP}
            onChangePTKP={(nextPtkp) => {
              setDeductions((prev) =>
                prev.map((d) =>
                  d.type === 'pph21_ptkp' ? { ...d, ptkpStatus: nextPtkp } : d
                )
              );
              showToast(`Status PTKP diubah menjadi ${nextPtkp}`);
            }}
            selectedWorkUmkId={selectedWorkUmkId}
            onChangeWorkUmkId={handleSelectWorkLocation}
            baseSalary={baseSalary}
            onLockNow={() => {
              setIsHistoryUnlocked(false);
              setIsHistoryUnlockPromptOpen(false);
              pendingHistoryUnlockRef.current = null;
              if (appSettings.pinLockEnabled && appSettings.pinCode.length === 6) {
                setIsAppLocked(true);
              } else if (
                appSettings.pinLockHistory &&
                appSettings.pinCode.length === 6
              ) {
                setActiveTab('riwayat');
                showToast('Detail riwayat gaji bulanan dikunci dengan PIN');
              }
            }}
            onRequestDeletePin={() =>
              setDeleteConfirm({
                title: 'Hapus PIN Keamanan?',
                message:
                  'PIN 6 digit akan dihapus dan seluruh kunci PIN (pembukaan aplikasi & detail data per bulan) akan dinonaktifkan.',
                confirmLabel: 'Ya, Hapus PIN',
                tone: 'danger',
                onConfirm: () => {
                  setAppSettings((prev) => ({
                    ...prev,
                    pinCode: '',
                    pinLockEnabled: false,
                    pinLockHistory: false,
                  }));
                  setIsAppLocked(false);
                  setIsHistoryUnlocked(false);
                  setIsHistoryUnlockPromptOpen(false);
                  pendingHistoryUnlockRef.current = null;
                  showToast('PIN berhasil dihapus dan kunci dinonaktifkan');
                },
              })
            }
            onExportBackup={handleExportBackup}
            onRequestRestoreBackup={handleRequestRestoreBackup}
            onRequestFactoryReset={() =>
              setDeleteConfirm({
                title: 'Reset Semua Pengaturan & Data?',
                message:
                  'Seluruh data gaji, lembur, riwayat bulanan, jadwal shift, dan pengaturan akan dikembalikan ke setelan awal.',
                confirmLabel: 'Ya, Reset Semua',
                tone: 'danger',
                onConfirm: () => {
                  try {
                    localStorage.removeItem(STORAGE_KEY);
                  } catch {
                    // Ignore storage errors
                  }
                  setSelectedMonth(10);
                  setSelectedYear(2026);
                  setItems(PRESET_EMPLOYEE_ITEMS);
                  setOvertimeByMonth({ '2026-11': DEFAULT_OVERTIME_CONFIG });
                  setDeductions(DEFAULT_DEDUCTIONS);
                  setSnapshots(INITIAL_HISTORY_SNAPSHOTS);
                  setPayslipProfile(DEFAULT_PAYSLIP_PROFILE);
                  setShiftCalendar(DEFAULT_SHIFT_CALENDAR);
                  setSelectedWorkUmkId('');
                  setAppSettings(DEFAULT_APP_SETTINGS);
                  setIsAmountsHidden(false);
                  setIsAppLocked(false);
                  setIsHistoryUnlocked(false);
                  setIsHistoryUnlockPromptOpen(false);
                  pendingHistoryUnlockRef.current = null;
                  showToast('Aplikasi berhasil dikembalikan ke setelan awal');
                },
              })
            }
            onOpenSetupWizard={() => setIsSetupModalOpen(true)}
            onShowToast={showToast}
          />
        )}
        </main>
      </div>

      {/* Floating m-Banking Mobile Bottom Dock Navigation */}
      <nav
        aria-label="Navigasi Cepat Bawah"
        className="fixed bottom-0 left-0 right-0 z-40 md:hidden px-3 pb-[max(0.625rem,env(safe-area-inset-bottom))] pointer-events-none no-print"
      >
        <div className="pointer-events-auto mx-auto max-w-md bg-white/95 backdrop-blur-md border border-sky-200/90 rounded-2xl shadow-[0_10px_30px_-8px_rgba(2,132,199,0.28)] px-1.5 py-1.5">
          <div className="grid grid-cols-4 gap-1">
            {bottomNavItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.target}
                  type="button"
                  onClick={() => handleNavigateTab(item.target)}
                  aria-current={item.isActive ? 'page' : undefined}
                  className={`group flex flex-col items-center justify-center gap-1 min-h-[52px] py-1.5 px-1 rounded-xl transition-all duration-200 ${
                    item.isActive
                      ? 'bg-sky-50/85 text-sky-800'
                      : 'text-slate-500 hover:bg-sky-50/50 hover:text-sky-700'
                  }`}
                >
                  <span
                    className={`w-10 h-7 rounded-xl flex items-center justify-center transition-all duration-200 shrink-0 ${
                      item.isActive
                        ? 'bg-gradient-to-br from-sky-500 to-sky-700 text-white shadow-sm shadow-sky-600/30'
                        : 'text-slate-400 group-hover:text-sky-600'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <span
                    className={`text-[10.5px] leading-tight text-center ${
                      item.isActive ? 'font-bold text-sky-900' : 'font-medium'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </nav>

      {/* Dedicated A4 Payslip Layout for Browser Print / Save as PDF */}
      <div className="hidden print:block">
        <PayslipDocument
          periodLabel={periodLabel}
          monthKey={monthKey}
          profile={payslipProfile}
          items={resolvedItems}
          deductions={deductions}
          overtimeConfig={overtimeConfig}
          byCategory={financials.byCategory}
          baseSalary={baseSalary}
          fixedAllowances={fixedAllowances}
          fixedBase={financials.fixedBase}
          totalBruto={financials.totalBruto}
          taxableBruto={financials.taxableBruto}
          totalDeductions={financials.totalDeductions}
          totalNetto={financials.totalNetto}
          holidayDates={holidayDateSet}
        />
      </div>

      <PayslipPreviewModal
        isOpen={isPayslipModalOpen}
        onClose={() => setIsPayslipModalOpen(false)}
        onDownloaded={() =>
          showToast(`Slip gaji PDF ${periodLabel} berhasil diunduh`)
        }
        periodLabel={periodLabel}
        monthKey={monthKey}
        profile={payslipProfile}
        items={resolvedItems}
        deductions={deductions}
        overtimeConfig={overtimeConfig}
        byCategory={financials.byCategory}
        baseSalary={baseSalary}
        fixedAllowances={fixedAllowances}
        fixedBase={financials.fixedBase}
        totalBruto={financials.totalBruto}
        taxableBruto={financials.taxableBruto}
        totalDeductions={financials.totalDeductions}
        totalNetto={financials.totalNetto}
        holidayDates={holidayDateSet}
      />

      <AddIncomeModal
        isOpen={isAddModalOpen}
        selectedYear={selectedYear}
        selectedWorkUmkId={selectedWorkUmkId}
        onChangeWorkUmkId={handleSelectWorkLocation}
        onClose={() => setIsAddModalOpen(false)}
        onAdd={handleAddIncome}
      />

      {isSetupModalOpen && (
        <InitialSetupModal
          isOpen={isSetupModalOpen}
          selectedYear={selectedYear}
          initialProfile={payslipProfile}
          initialWorkUmkId={selectedWorkUmkId}
          initialBaseSalary={baseSalary}
          initialItems={items}
          initialDeductions={deductions}
          initialShiftCalendar={shiftCalendar}
          initialSettings={appSettings}
          onSkip={() => {
            setAppSettings((prev) => ({ ...prev, hasCompletedSetup: true }));
            setIsSetupModalOpen(false);
          }}
          onComplete={handleCompleteInitialSetup}
        />
      )}

      <ConfirmDeleteModal
        isOpen={Boolean(deleteConfirm)}
        title={deleteConfirm?.title ?? ''}
        message={deleteConfirm?.message ?? ''}
        itemName={deleteConfirm?.itemName}
        confirmLabel={deleteConfirm?.confirmLabel}
        tone={deleteConfirm?.tone}
        onCancel={() => setDeleteConfirm(null)}
        onConfirm={() => deleteConfirm?.onConfirm()}
      />

      {(() => {
        const showAppLock =
          isAppLocked &&
          appSettings.pinLockEnabled &&
          appSettings.pinCode.length === 6;
        const showHistoryDetailPrompt =
          !showAppLock &&
          isHistoryUnlockPromptOpen &&
          activeTab === 'riwayat' &&
          appSettings.pinLockHistory &&
          appSettings.pinCode.length === 6 &&
          !isHistoryUnlocked;

        return (
          <PinLockOverlay
            key={showHistoryDetailPrompt ? 'history-detail-pin' : 'app-pin-lock'}
            isLocked={showAppLock || showHistoryDetailPrompt}
            expectedPin={appSettings.pinCode}
            title={
              showHistoryDetailPrompt
                ? 'Detail Riwayat Gaji Bulanan'
                : 'Masukkan Kode Sandi'
            }
            subtitle={
              showHistoryDetailPrompt
                ? 'Masukkan 6 digit PIN untuk melihat rincian mutasi bulan ini'
                : 'Masukkan 6 digit PIN untuk membuka Kalkulator GajiKu'
            }
            onUnlock={() => {
              if (showHistoryDetailPrompt) {
                setIsHistoryUnlocked(true);
                setIsHistoryUnlockPromptOpen(false);
                const cb = pendingHistoryUnlockRef.current;
                pendingHistoryUnlockRef.current = null;
                cb?.();
              } else {
                setIsAppLocked(false);
              }
            }}
            onCancel={
              showHistoryDetailPrompt
                ? () => {
                    pendingHistoryUnlockRef.current = null;
                    setIsHistoryUnlockPromptOpen(false);
                  }
                : undefined
            }
            onForgotResetPin={() => {
              setAppSettings((prev) => ({
                ...prev,
                pinLockEnabled: false,
                pinLockHistory: false,
                pinCode: '',
              }));
              setIsAppLocked(false);
              setIsHistoryUnlocked(false);
              setIsHistoryUnlockPromptOpen(false);
              pendingHistoryUnlockRef.current = null;
              showToast('Kunci PIN telah dinonaktifkan');
            }}
          />
        );
      })()}

      <OfflineIndicator />
    </div>
  );
}
