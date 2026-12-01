import React, { useEffect, useMemo, useState } from 'react';
import { CalendarPlus, Check, Clock, X } from 'lucide-react';
import {
  HolidayEntry,
  OvertimeConfig,
  OvertimeRow,
  OvertimeShiftType,
  ShiftCode,
  WorkingShiftCode,
} from '../types/income';
import {
  MONTH_NAMES,
  OVERTIME_SHIFT_PRESETS,
  OVERTIME_TYPE_LIST,
  computeAutoDurationHours,
  computeConversionHours,
  formatConversionFormula,
  formatIDR,
  formatShortExcelDate,
  getIndonesianDayName,
  isAutoHolidayShiftType,
  isWeekendDate,
} from '../utils/formatters';
import { SHIFT_META } from '../utils/shiftSchedule';
import { TimeScrollPicker } from './TimeScrollPicker';
import { ThemedSelect } from './ThemedSelect';
import { useScrollLock } from '../hooks/useScrollLock';

interface CalendarOvertimeQuickAddModalProps {
  dateStr: string | null;
  holiday?: HolidayEntry;
  effectiveShift?: Exclude<ShiftCode, ''>;
  weekShift?: WorkingShiftCode | null;
  baseSalary: number;
  overtimeConfigForMonth: OvertimeConfig;
  onClose: () => void;
  onConfirmAdd: (row: OvertimeRow) => void;
}

function resolveDefaultOvertimeType(
  isWeekendOrHoliday: boolean,
  effectiveShift?: Exclude<ShiftCode, ''>,
  weekShift?: WorkingShiftCode | null
): {
  defaultType: Exclude<OvertimeShiftType, ''>;
  scheduledLsType: 'longshift_day' | 'longshift_night' | null;
} {
  if (isWeekendOrHoliday) {
    if (effectiveShift === 'ls_1') {
      return { defaultType: 'longshift_day', scheduledLsType: 'longshift_day' };
    }
    if (effectiveShift === 'ls_2') {
      return { defaultType: 'longshift_night', scheduledLsType: 'longshift_night' };
    }
    const fallbackLs: 'longshift_day' | 'longshift_night' =
      weekShift === 'shift_3' ? 'longshift_night' : 'longshift_day';
    return { defaultType: fallbackLs, scheduledLsType: fallbackLs };
  }

  if (effectiveShift === 'shift_2') {
    return { defaultType: 'overtime_shift_2', scheduledLsType: null };
  }
  if (effectiveShift === 'shift_3') {
    return { defaultType: 'overtime_shift_3', scheduledLsType: null };
  }
  return { defaultType: 'overtime_shift_1', scheduledLsType: null };
}

export const CalendarOvertimeQuickAddModal: React.FC<
  CalendarOvertimeQuickAddModalProps
> = ({
  dateStr,
  holiday,
  effectiveShift,
  weekShift,
  baseSalary,
  overtimeConfigForMonth,
  onClose,
  onConfirmAdd,
}) => {
  const isWeekend = dateStr ? isWeekendDate(dateStr) : false;
  const isHoliday = Boolean(holiday);
  const isWeekendOrHoliday = isWeekend || isHoliday;

  useScrollLock(Boolean(dateStr));

  const { defaultType, scheduledLsType } = useMemo(
    () => resolveDefaultOvertimeType(isWeekendOrHoliday, effectiveShift, weekShift),
    [isWeekendOrHoliday, effectiveShift, weekShift]
  );

  const [selectedType, setSelectedType] =
    useState<Exclude<OvertimeShiftType, ''>>(defaultType);
  const [startTime, setStartTime] = useState<string>(
    OVERTIME_SHIFT_PRESETS[defaultType].defaultStart || '08:00'
  );
  const [endTime, setEndTime] = useState<string>(
    OVERTIME_SHIFT_PRESETS[defaultType].defaultEnd || '16:00'
  );
  const [backupPersonName, setBackupPersonName] = useState<string>('');

  useEffect(() => {
    if (!dateStr) return;
    setSelectedType(defaultType);
    const preset = OVERTIME_SHIFT_PRESETS[defaultType];
    setStartTime(preset.defaultStart || '08:00');
    setEndTime(preset.defaultEnd || '16:00');
    setBackupPersonName('');
  }, [dateStr, defaultType]);

  const hourlyRate = useMemo(() => {
    if (overtimeConfigForMonth.useAutoHourlyRate) {
      return baseSalary > 0 ? Math.round(baseSalary / 173) : 0;
    }
    return Math.max(0, overtimeConfigForMonth.customHourlyRate);
  }, [overtimeConfigForMonth, baseSalary]);

  const preview = useMemo(() => {
    if (!dateStr) {
      return { duration: 0, conversion: 0, pay: 0, formula: '-' };
    }
    const useHolidayRate =
      isAutoHolidayShiftType(selectedType) || isWeekendOrHoliday;
    const tempRow: OvertimeRow = {
      id: 'preview',
      date: dateStr,
      type: selectedType,
      startTime,
      endTime,
      isHolidayOverride: useHolidayRate,
    };
    const duration = computeAutoDurationHours(tempRow);
    const conversion = computeConversionHours(duration, useHolidayRate);
    const pay = Math.round(conversion * hourlyRate);
    return {
      duration,
      conversion,
      pay,
      formula: formatConversionFormula(duration, useHolidayRate),
    };
  }, [dateStr, selectedType, startTime, endTime, isWeekendOrHoliday, hourlyRate]);

  if (!dateStr) return null;

  const yearNum = Number(dateStr.slice(0, 4));
  const monthIdx = Number(dateStr.slice(5, 7)) - 1;
  const monthLabel = MONTH_NAMES[monthIdx]
    ? `${MONTH_NAMES[monthIdx]} ${yearNum}`
    : dateStr.slice(0, 7);
  const dayName = getIndonesianDayName(dateStr);
  const existingRowsOnDate = (overtimeConfigForMonth.rows ?? []).filter(
    (r) => r.date === dateStr
  );

  const shiftMeta = effectiveShift ? SHIFT_META[effectiveShift] : null;

  const handleSelectType = (nextType: Exclude<OvertimeShiftType, ''>) => {
    setSelectedType(nextType);
    const preset = OVERTIME_SHIFT_PRESETS[nextType];
    setStartTime(preset.defaultStart || '08:00');
    setEndTime(preset.defaultEnd || '16:00');
    if (nextType !== 'backup_man_power') {
      setBackupPersonName('');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const useHolidayRate =
      isAutoHolidayShiftType(selectedType) || isWeekendOrHoliday;

    const newRow: OvertimeRow = {
      id: `ot-cal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: dateStr,
      type: selectedType,
      startTime,
      endTime,
      isHolidayOverride: useHolidayRate,
      backupPersonName:
        selectedType === 'backup_man_power' && backupPersonName.trim()
          ? backupPersonName.trim()
          : undefined,
      manualDuration: null,
    };

    onConfirmAdd(newRow);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/50 backdrop-blur-xs overscroll-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cal-quick-ot-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md max-h-[88dvh] bg-white border border-sky-200 rounded-t-3xl sm:rounded-2xl shadow-xl flex flex-col overflow-hidden overscroll-contain animate-sheet-up"
      >
        {/* Compact Header */}
        <div className="px-4 py-3.5 bg-sky-600 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <CalendarPlus className="w-4.5 h-4.5 text-sky-100 shrink-0" />
            <div className="min-w-0">
              <h2
                id="cal-quick-ot-title"
                className="font-display text-sm font-semibold leading-snug break-words"
              >
                Tambahkan Lembur di Bulan Ini?
              </h2>
              <p className="text-[11px] text-sky-100 leading-snug break-words mt-0.5">
                {dayName}, {formatShortExcelDate(dateStr)} · {monthLabel}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup popup tambah lembur"
            className="p-1.5 text-sky-100 hover:text-white hover:bg-sky-700 rounded-lg transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Compact Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 space-y-3">
          {/* 1-Line Schedule Status */}
          <div className="px-3 py-2 rounded-xl bg-sky-50/70 border border-sky-200/70 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 min-w-0">
              <Clock className="w-3.5 h-3.5 text-sky-600 shrink-0" />
              <span className="font-semibold text-slate-900 leading-snug break-words">
                {holiday
                  ? holiday.name
                  : shiftMeta
                  ? `${shiftMeta.short}${shiftMeta.hours ? ` (${shiftMeta.hours})` : ''}`
                  : isWeekend
                  ? 'Akhir Pekan'
                  : 'Hari Kerja'}
              </span>
            </div>
            <span className="text-[11px] font-medium text-sky-800 whitespace-nowrap shrink-0">
              {holiday
                ? 'Tanggal Merah'
                : isWeekend
                ? 'Akhir Pekan'
                : 'Hari Kerja'}
            </span>
          </div>

          {existingRowsOnDate.length > 0 && (
            <p className="text-[11px] font-medium text-emerald-700 px-1">
              Sudah ada {existingRowsOnDate.length} catatan lembur pada tanggal ini.
            </p>
          )}

          {/* Jenis Lembur */}
          {isWeekendOrHoliday ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">
                  Pilih Overtime (LS1 / LS2)
                </span>
                <span className="text-[11px] text-slate-500">
                  Bisa diganti manual
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {(['longshift_day', 'longshift_night'] as const).map((lsType) => {
                  const preset = OVERTIME_SHIFT_PRESETS[lsType];
                  const isActive = selectedType === lsType;
                  const isScheduledDefault = scheduledLsType === lsType;
                  const shortName = lsType === 'longshift_day' ? 'LS1' : 'LS2';

                  return (
                    <button
                      key={lsType}
                      type="button"
                      onClick={() => handleSelectType(lsType)}
                      className={`px-3 py-2.5 rounded-xl border text-left transition-all ${
                        isActive
                          ? lsType === 'longshift_day'
                            ? 'bg-orange-50 border-orange-500 ring-2 ring-orange-500/15 text-orange-950'
                            : 'bg-purple-50 border-purple-600 ring-2 ring-purple-600/15 text-purple-950'
                          : 'bg-white border-sky-200 hover:bg-sky-50/50 text-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold">{shortName}</span>
                        {isScheduledDefault && (
                          <span className="text-[10px] font-semibold text-sky-700">
                            Jadwal
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-600 tabular-nums">
                        {preset.defaultStart}–{preset.defaultEnd}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <label
                htmlFor="cal-quick-ot-type"
                className="block text-xs font-semibold text-slate-800"
              >
                Jenis Lemburan
              </label>
              <ThemedSelect
                id="cal-quick-ot-type"
                popupTitle="Pilih Jenis Lemburan"
                ariaLabel="Jenis Lemburan"
                value={selectedType}
                onChange={(val) =>
                  handleSelectType(val as Exclude<OvertimeShiftType, ''>)
                }
                options={OVERTIME_TYPE_LIST.map((key) => {
                  const preset = OVERTIME_SHIFT_PRESETS[key];
                  return {
                    value: key,
                    label: `${preset.shortCode} — ${preset.label}${
                      preset.defaultStart
                        ? ` (${preset.defaultStart}–${preset.defaultEnd})`
                        : ''
                    }`,
                  };
                })}
                className="w-full min-h-9 py-1.5 px-3 text-xs font-medium bg-white hover:bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
              />
            </div>
          )}

          {selectedType === 'backup_man_power' && (
            <div>
              <label
                htmlFor="cal-quick-ot-backup"
                className="block text-[11px] font-medium text-slate-600 mb-1"
              >
                Nama Man Power yang Dibackup
              </label>
              <input
                id="cal-quick-ot-backup"
                type="text"
                value={backupPersonName}
                onChange={(e) => setBackupPersonName(e.target.value)}
                placeholder="Masukkan nama..."
                className="w-full h-9 px-3 text-xs bg-white border border-sky-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-sky-600"
              />
            </div>
          )}

          {/* Jam Mulai & Selesai */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="cal-quick-ot-start"
                className="block text-[11px] font-medium text-slate-600 mb-1"
              >
                Jam Mulai
              </label>
              <TimeScrollPicker
                id="cal-quick-ot-start"
                ariaLabel="Jam mulai lembur"
                value={startTime}
                defaultValue={OVERTIME_SHIFT_PRESETS[selectedType].defaultStart || '08:00'}
                onChange={setStartTime}
              />
            </div>
            <div>
              <label
                htmlFor="cal-quick-ot-end"
                className="block text-[11px] font-medium text-slate-600 mb-1"
              >
                Jam Selesai
              </label>
              <TimeScrollPicker
                id="cal-quick-ot-end"
                ariaLabel="Jam selesai lembur"
                value={endTime}
                defaultValue={OVERTIME_SHIFT_PRESETS[selectedType].defaultEnd || '16:00'}
                onChange={setEndTime}
              />
            </div>
          </div>

          {/* 1-Line Estimation Strip */}
          <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80 text-xs flex flex-wrap items-center justify-between gap-2 tabular-nums">
            <span className="text-slate-600 leading-snug break-words">
              <strong className="font-mono text-slate-900">{preview.duration} jam</strong>
              {' · '}
              {Number.isInteger(preview.conversion)
                ? preview.conversion
                : preview.conversion.toFixed(1)}{' '}
              konversi
            </span>
            <strong className="font-mono text-sky-700 whitespace-nowrap shrink-0">
              {formatIDR(preview.pay)}
            </strong>
          </div>
        </div>

        {/* Sticky Compact Footer */}
        <div className="px-4 py-3 bg-sky-50/50 border-t border-sky-100 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-lg transition-colors"
          >
            Batal
          </button>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors whitespace-nowrap"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Tambah ({monthLabel})</span>
          </button>
        </div>
      </form>
    </div>
  );
};
