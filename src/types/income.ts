export type IncomeCategory =
  | 'gaji'
  | 'tunjangan'
  | 'tunjangan_perusahaan'
  | 'lembur'
  | 'bonus'
  | 'lainnya';

export type AppTab =
  | 'ringkasan'
  | 'pemasukan'
  | 'lembur'
  | 'potongan'
  | 'pengaturan'
  | 'riwayat'
  | 'simulasi'
  | 'kalender'
  | 'umk'
  | 'app_settings';

export type ShiftCode = '' | 'shift_1' | 'shift_2' | 'shift_3' | 'ls_1' | 'ls_2' | 'off';

export type WorkingShiftCode = 'shift_1' | 'shift_2' | 'shift_3';

export interface ShiftRotationConfig {
  enabled: boolean;
  anchorMonday: string; // YYYY-MM-DD (Senin minggu acuan)
  anchorShift: WorkingShiftCode;
}

export interface HolidayEntry {
  date: string; // YYYY-MM-DD
  name: string;
  isNational?: boolean;
}

export interface ShiftCalendarConfig {
  shiftByDate: Record<string, Exclude<ShiftCode, ''>>;
  holidays: HolidayEntry[];
  rotation?: ShiftRotationConfig;
  isShiftLocked?: boolean;
}

export type OvertimeShiftType =
  | ''
  | 'longshift_day'
  | 'longshift_night'
  | 'overtime_shift_1'
  | 'overtime_shift_2'
  | 'overtime_shift_3'
  | 'backup_man_power'
  | 'overtime_holiday';

export type CompanyBenefitRule =
  | 'bpjs_jht_company'
  | 'bpjs_jkk_company'
  | 'bpjs_jkm_company'
  | 'bpjs_jp_company'
  | 'bpjs_kes_company';

export interface OvertimeRow {
  id: string;
  date: string; // YYYY-MM-DD or ''
  isHolidayOverride?: boolean;
  type: OvertimeShiftType;
  backupPersonName?: string;
  startTime: string; // HH:mm or ''
  endTime: string; // HH:mm or ''
  manualDuration?: number | null;
}

export interface IncomeItem {
  id: string;
  name: string;
  category: IncomeCategory;
  amount: number;
  enabled: boolean;
  isAutoOvertime?: boolean;
  autoRule?: CompanyBenefitRule;
  notes?: string;
}

export type PTKPStatus =
  | 'TK/0'
  | 'TK/1'
  | 'TK/2'
  | 'TK/3'
  | 'K/0'
  | 'K/1'
  | 'K/2'
  | 'K/3';

export interface DeductionItem {
  id: string;
  name: string;
  type: 'percentage' | 'fixed' | 'pph21_ptkp' | 'absence_daily';
  value: number;
  basis: 'gaji_pokok' | 'gaji_tetap' | 'bruto';
  roleGroup?: 'perusahaan' | 'karyawan';
  maxWageCap?: number;
  ptkpStatus?: PTKPStatus;
  absenceDays?: number;
  workDaysPerMonth?: number;
  enabled: boolean;
  notes?: string;
}

export interface OvertimeConfig {
  enabled: boolean;
  useAutoHourlyRate: boolean;
  includeFixedAllowancesInBase: boolean;
  customHourlyRate: number;
  rows: OvertimeRow[];
}

export interface MonthlySnapshot {
  id: string;
  monthKey: string; // YYYY-MM
  label: string;
  bruto: number;
  taxableBruto?: number;
  deductions: number;
  netto: number;
  overtimeTotal: number;
  bonusTotal: number;
  byCategory: Record<IncomeCategory, number>;
  itemCount: number;
  savedAt: string;
  items?: IncomeItem[];
  deductionItems?: DeductionItem[];
  overtimeConfig?: OvertimeConfig;
}

export interface AllocationRule {
  needsPct: number;
  savingsPct: number;
  lifestylePct: number;
}

export interface PayslipProfile {
  companyName: string;
  employeeName: string;
  employeeId: string;
  jobTitle: string;
  department: string;
}

export interface AppSettings {
  hideAmountsByDefault: boolean;
  compactHistoryNumbers: boolean;
  showTodayShiftBanner: boolean;
  overtimeDivisor: number;
  payrollCutoffDay: number;
  workDaysPerWeek: 5 | 6;
  pinLockEnabled: boolean;
  pinLockHistory: boolean;
  pinCode: string;
  autoLockMinutes?: 0 | 3 | 5 | 10;
  hasCompletedSetup?: boolean;
}
