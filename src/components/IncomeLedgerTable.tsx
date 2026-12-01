import React, { useMemo, useState } from 'react';
import { Check, MapPin, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { IncomeCategory, IncomeItem } from '../types/income';
import {
  CATEGORY_COLORS,
  CATEGORY_LABELS,
  formatIDR,
  formatNumberID,
  parseCurrencyDigits,
} from '../utils/formatters';
import { UMK_DATA_2026, getUmkDatasetForYear } from '../data/umkData';
import { ThemedSelect } from './ThemedSelect';

interface IncomeLedgerTableProps {
  items: IncomeItem[];
  totalBruto: number;
  selectedYear?: number;
  selectedWorkUmkId?: string;
  onChangeWorkUmkId?: (id: string) => void;
  onShowToast?: (message: string) => void;
  onToggleItem: (id: string) => void;
  onUpdateAmount: (id: string, amount: number) => void;
  onUpdateName: (id: string, name: string) => void;
  onDeleteItem: (id: string) => void;
  onAddItem: (item: Omit<IncomeItem, 'id'>) => void;
  onOpenAddModal: () => void;
}

const FILTER_OPTIONS: { id: 'all' | IncomeCategory; label: string }[] = [
  { id: 'all', label: 'Semua' },
  { id: 'gaji', label: 'Gaji Pokok' },
  { id: 'tunjangan', label: 'Tunjangan' },
  { id: 'lainnya', label: 'Lainnya' },
];

const CATEGORY_ADD_OPTIONS: Record<
  'tunjangan' | 'lainnya',
  {
    selectLabel: string;
    buttonLabel: string;
    emptyTitle: string;
    emptySubtitle: string;
    customPlaceholder: string;
    options: { label: string; notes: string }[];
  }
> = {
  tunjangan: {
    selectLabel: 'Pilih Opsi Tunjangan',
    buttonLabel: 'Tambah Tunjangan',
    emptyTitle: 'Belum ada tunjangan yang ditambahkan',
    emptySubtitle:
      'Pilih opsi tunjangan di atas atau pilih "Lainnya" untuk menambah tunjangan baru.',
    customPlaceholder: 'Misal: Tunjangan Lembur Tetap',
    options: [
      { label: 'Tunjangan Makan', notes: 'Tunjangan makan bulanan / harian' },
      { label: 'Tunjangan Transportasi', notes: 'Tunjangan transportasi kerja' },
      { label: 'Tunjangan Shift', notes: 'Tunjangan pergantian shift kerja' },
      { label: 'Tunjangan Komunikasi & Internet', notes: 'Tunjangan kuota & komunikasi' },
    ],
  },
  lainnya: {
    selectLabel: 'Pilih Opsi Pemasukan Lainnya',
    buttonLabel: 'Tambah Lainnya',
    emptyTitle: 'Belum ada pemasukan lainnya yang ditambahkan',
    emptySubtitle:
      'Pilih opsi pemasukan lainnya di atas atau pilih "Lainnya" untuk menambah komponen baru.',
    customPlaceholder: 'Misal: Bonus Proyek / Insentif Khusus',
    options: [
      { label: 'THR / Tunjangan Hari Raya', notes: 'Tunjangan Hari Raya tahunan' },
      { label: 'Bonus PKWT', notes: 'Bonus atau kompensasi kontrak PKWT' },
      { label: 'Bonus Tahunan', notes: 'Bonus kinerja atau pencapaian tahunan' },
    ],
  },
};

export const IncomeLedgerTable: React.FC<IncomeLedgerTableProps> = ({
  items,
  totalBruto,
  selectedYear = new Date().getFullYear(),
  selectedWorkUmkId = '',
  onChangeWorkUmkId,
  onShowToast,
  onToggleItem,
  onUpdateAmount,
  onUpdateName,
  onDeleteItem,
  onAddItem,
  onOpenAddModal,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<'all' | IncomeCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingItemId, setEditingItemId] = useState<string | null>(null);

  const umkDataset = useMemo(
    () => getUmkDatasetForYear(selectedYear),
    [selectedYear]
  );

  const workUmkEntry = useMemo(
    () => umkDataset.find((u) => u.id === selectedWorkUmkId) ?? null,
    [umkDataset, selectedWorkUmkId]
  );

  const umkSelectOptions = useMemo(
    () => [
      { value: '', label: 'Belum ditentukan' },
      ...UMK_DATA_2026.map((u) => ({
        value: u.id,
        label: `${u.region} (${u.province})`,
      })),
    ],
    []
  );

  const [selectedOption, setSelectedOption] = useState<string>(
    CATEGORY_ADD_OPTIONS.tunjangan.options[0].label
  );
  const [customName, setCustomName] = useState('');
  const [quickAmount, setQuickAmount] = useState(0);

  const handleSelectCategoryTab = (nextCategory: 'all' | IncomeCategory) => {
    setCategoryFilter(nextCategory);
    setEditingItemId(null);
    if (nextCategory === 'tunjangan' || nextCategory === 'lainnya') {
      setSelectedOption(CATEGORY_ADD_OPTIONS[nextCategory].options[0].label);
      setCustomName('');
      setQuickAmount(0);
    }
  };

  const activeCategoryConfig =
    categoryFilter === 'tunjangan' || categoryFilter === 'lainnya'
      ? CATEGORY_ADD_OPTIONS[categoryFilter]
      : null;

  const handleQuickAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (categoryFilter !== 'tunjangan' && categoryFilter !== 'lainnya') return;

    const config = CATEGORY_ADD_OPTIONS[categoryFilter];
    const isCustom = selectedOption === '__custom__';
    const finalName = (isCustom ? customName : selectedOption).trim();
    if (!finalName) return;

    const matchedPreset = config.options.find((opt) => opt.label === finalName);

    onAddItem({
      name: finalName,
      category: categoryFilter,
      amount: Math.max(0, quickAmount),
      enabled: true,
      notes: matchedPreset?.notes,
    });

    if (isCustom) {
      setCustomName('');
    }
    setQuickAmount(0);
  };

  const categoryCounts = useMemo(() => {
    const counts: Record<'all' | IncomeCategory, number> = {
      all: items.length,
      gaji: 0,
      tunjangan: 0,
      tunjangan_perusahaan: 0,
      lembur: 0,
      bonus: 0,
      lainnya: 0,
    };
    items.forEach((item) => {
      counts[item.category] = (counts[item.category] ?? 0) + 1;
    });
    return counts;
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      const matchesCategory =
        categoryFilter === 'all' || item.category === categoryFilter;
      const matchesSearch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        (item.notes && item.notes.toLowerCase().includes(q)) ||
        CATEGORY_LABELS[item.category].toLowerCase().includes(q);
      return matchesCategory && matchesSearch;
    });
  }, [items, categoryFilter, searchQuery]);

  const filteredSubtotal = useMemo(() => {
    return filteredItems.reduce(
      (sum, item) => (item.enabled ? sum + item.amount : sum),
      0
    );
  }, [filteredItems]);

  const activeFilteredCount = useMemo(
    () => filteredItems.filter((item) => item.enabled).length,
    [filteredItems]
  );

  const totalNonOvertimeActive = useMemo(
    () => items.reduce((sum, item) => (item.enabled ? sum + item.amount : sum), 0),
    [items]
  );

  return (
    <div className="space-y-5">
      {/* Header & Filter Bar */}
      <section className="bg-white border border-sky-200/70 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-900">
              Rincian Sumber Pendapatan
            </h2>
            <p className="text-xs sm:text-[13px] text-slate-500">
              Total aktif:{' '}
              <span className="font-mono font-bold text-sky-700 tabular-nums">
                {formatIDR(totalNonOvertimeActive)}
              </span>{' '}
              · {items.filter((i) => i.enabled).length} dari {items.length} komponen aktif
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenAddModal}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-[13px] font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Sumber</span>
          </button>
        </div>

        {/* Filter Kategori Menyamping + Pencarian */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
          <div
            role="tablist"
            aria-label="Filter kategori pemasukan"
            className="flex flex-nowrap items-center gap-1.5 p-1.5 bg-sky-50/70 border border-sky-200/70 rounded-xl overflow-x-auto w-full lg:w-auto"
          >
            {FILTER_OPTIONS.map((opt) => {
              const active = categoryFilter === opt.id;
              const count = categoryCounts[opt.id] ?? 0;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleSelectCategoryTab(opt.id)}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 text-[13px] sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-sky-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                  }`}
                >
                  <span>{opt.label}</span>
                  <span
                    className={`text-[11px] font-mono tabular-nums ${
                      active ? 'text-sky-100' : 'text-slate-400'
                    }`}
                  >
                    ({count})
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-72 shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari komponen pendapatan..."
              aria-label="Cari sumber pendapatan"
              className="w-full h-10 pl-10 pr-3.5 text-[13px] bg-sky-50/40 border border-sky-200 rounded-xl text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
            />
          </div>
        </div>
      </section>

      {/* Form Tambah Cepat saat tab Tunjangan atau Lainnya aktif */}
      {activeCategoryConfig && (
        <form
          onSubmit={handleQuickAddSubmit}
          className="bg-white border border-sky-200/70 rounded-2xl p-5 sm:p-6"
        >
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div
              className={
                selectedOption === '__custom__' ? 'md:col-span-3' : 'md:col-span-6'
              }
            >
              <label
                htmlFor="category-option-select"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                {activeCategoryConfig.selectLabel}
              </label>
              <ThemedSelect
                id="category-option-select"
                popupTitle={activeCategoryConfig.selectLabel}
                ariaLabel={activeCategoryConfig.selectLabel}
                value={selectedOption}
                onChange={(val) => setSelectedOption(val)}
                options={[
                  ...activeCategoryConfig.options.map((opt) => ({
                    value: opt.label,
                    label: opt.label,
                  })),
                  { value: '__custom__', label: 'Lainnya' },
                ]}
                className="w-full h-11 px-3.5 text-sm bg-sky-50/40 hover:bg-white border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600 transition-colors"
              />
            </div>

            {selectedOption === '__custom__' && (
              <div className="md:col-span-3">
                <label
                  htmlFor="category-custom-name"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Nama Komponen
                </label>
                <input
                  id="category-custom-name"
                  type="text"
                  required
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder={activeCategoryConfig.customPlaceholder}
                  className="w-full h-11 px-3.5 text-sm bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                />
              </div>
            )}

            <div className="md:col-span-3">
              <label
                htmlFor="category-option-amount"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Nominal (IDR)
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400 pointer-events-none">
                  Rp
                </span>
                <input
                  id="category-option-amount"
                  type="text"
                  inputMode="numeric"
                  value={formatNumberID(quickAmount)}
                  onChange={(e) => setQuickAmount(parseCurrencyDigits(e.target.value))}
                  className="w-full h-11 pl-10 pr-3.5 text-right font-mono text-sm font-semibold tabular-nums bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-sky-500/20 focus:border-sky-600"
                />
              </div>
            </div>

            <div className="md:col-span-3">
              <button
                type="submit"
                className="w-full h-11 inline-flex items-center justify-center gap-2 px-4 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>{activeCategoryConfig.buttonLabel}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Grid Kartu Komponen Pendapatan */}
      {filteredItems.length === 0 ? (
        <section className="bg-white border border-sky-200/70 rounded-2xl px-6 py-12 text-center">
          {activeCategoryConfig && !searchQuery.trim() ? (
            <>
              <p className="text-sm font-semibold text-slate-800">
                {activeCategoryConfig.emptyTitle}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {activeCategoryConfig.emptySubtitle}
              </p>
            </>
          ) : (
            <>
              <p className="text-sm font-semibold text-slate-800">
                {items.length === 0
                  ? 'Belum ada sumber pendapatan yang dicatat'
                  : 'Tidak ada komponen yang cocok dengan filter atau pencarian'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {items.length === 0
                  ? 'Mulai dengan menambahkan gaji pokok, tunjangan, atau pemasukan lainnya.'
                  : 'Coba ubah kata kunci pencarian atau pilih tab kategori "Semua".'}
              </p>
              <div className="mt-4 flex items-center justify-center gap-3">
                {items.length === 0 ? (
                  <button
                    type="button"
                    onClick={onOpenAddModal}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Pemasukan Pertama</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setCategoryFilter('all');
                      setSearchQuery('');
                    }}
                    className="px-4 py-2 text-xs font-semibold text-sky-700 bg-sky-50 hover:bg-sky-100 rounded-xl transition-colors"
                  >
                    Reset Filter
                  </button>
                )}
              </div>
            </>
          )}
        </section>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredItems.map((item) => {
            const share =
              item.enabled && totalBruto > 0
                ? (item.amount / totalBruto) * 100
                : 0;
            const isEditing = editingItemId === item.id && !item.autoRule;
            const isBaseSalaryItem = item.category === 'gaji' && !item.autoRule;

            return (
              <article
                key={item.id}
                className={`bg-white border rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4 transition-colors ${
                  isEditing
                    ? 'border-sky-500 ring-2 ring-sky-500/15'
                    : 'border-sky-200/70 hover:border-sky-300'
                } ${!item.enabled ? 'opacity-60 bg-sky-50/20' : ''}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <input
                      type="checkbox"
                      checked={item.enabled}
                      onChange={() => onToggleItem(item.id)}
                      aria-label={`Aktifkan ${item.name}`}
                      className="mt-1 h-4 w-4 rounded border-sky-300 text-sky-600 focus:ring-sky-600 cursor-pointer shrink-0"
                    />
                    <div className="min-w-0 space-y-1">
                      <span
                        className="inline-block text-[11px] font-semibold tracking-wide"
                        style={{ color: CATEGORY_COLORS[item.category] }}
                      >
                        {CATEGORY_LABELS[item.category]}
                      </span>
                      <h3 className="font-display text-base sm:text-[17px] font-bold text-slate-900 leading-snug break-words">
                        {item.name}
                      </h3>
                      {item.notes && (
                        <p className="text-xs text-slate-500 leading-relaxed">
                          {item.notes}
                        </p>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onDeleteItem(item.id)}
                    aria-label={`Hapus ${item.name}`}
                    className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {!isEditing ? (
                  <div className="pt-3.5 border-t border-sky-100 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-mono text-xl sm:text-[22px] font-bold text-slate-900 tabular-nums leading-tight">
                        {formatIDR(item.amount)}
                      </p>
                      <p className="mt-1 text-xs font-mono text-slate-500 tabular-nums">
                        Porsi {share.toFixed(1).replace('.', ',')}% dari total bruto
                      </p>
                      {isBaseSalaryItem && workUmkEntry && (
                        <p className="mt-1 text-[11px] text-sky-700 font-medium">
                          Acuan UMK {workUmkEntry.region}:{' '}
                          <span className="font-mono font-semibold tabular-nums">
                            {formatIDR(workUmkEntry.amount)}
                          </span>
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {isBaseSalaryItem && (
                        <button
                          type="button"
                          onClick={() => {
                            if (workUmkEntry) {
                              onUpdateAmount(item.id, workUmkEntry.amount);
                              if (!item.enabled) {
                                onToggleItem(item.id);
                              }
                              onShowToast?.(
                                `${item.name} diisi sesuai UMK ${workUmkEntry.region} (${formatIDR(workUmkEntry.amount)})`
                              );
                            } else {
                              setEditingItemId(item.id);
                            }
                          }}
                          title={
                            workUmkEntry
                              ? `Masukan nominal sesuai UMK ${workUmkEntry.region} (${formatIDR(workUmkEntry.amount)})`
                              : 'Pilih lokasi kerja untuk mengisi sesuai UMK'
                          }
                          className="inline-flex items-center gap-1.5 h-10 px-3 text-xs font-semibold text-sky-700 bg-sky-50/80 hover:bg-sky-100 border border-sky-200 rounded-xl transition-colors whitespace-nowrap"
                        >
                          <MapPin className="w-3.5 h-3.5 shrink-0" />
                          <span>{workUmkEntry ? 'Sesuai UMK' : 'Pilih UMK'}</span>
                        </button>
                      )}

                      {!item.autoRule && (
                        <button
                          type="button"
                          onClick={() => setEditingItemId(item.id)}
                          aria-label={`Edit ${item.name}`}
                          className="inline-flex items-center gap-1.5 h-10 px-4 text-[13px] font-semibold text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-200/80 rounded-xl transition-colors whitespace-nowrap shrink-0"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="pt-4 border-t border-sky-100 space-y-3.5">
                    <div>
                      <label
                        htmlFor={`edit-name-${item.id}`}
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        Nama Komponen
                      </label>
                      <input
                        id={`edit-name-${item.id}`}
                        type="text"
                        value={item.name}
                        onChange={(e) => onUpdateName(item.id, e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === 'Escape') {
                            e.preventDefault();
                            setEditingItemId(null);
                          }
                        }}
                        className="w-full h-11 px-3.5 text-sm font-medium text-slate-900 bg-sky-50/40 border border-sky-200 rounded-xl focus:outline-none focus:bg-white focus:border-sky-600 focus:ring-2 focus:ring-sky-500/20"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor={`edit-amount-${item.id}`}
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        Nominal (IDR)
                      </label>
                      <div className="relative">
                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-mono text-sky-600 pointer-events-none">
                          Rp
                        </span>
                        <input
                          id={`edit-amount-${item.id}`}
                          type="text"
                          inputMode="numeric"
                          autoFocus
                          value={formatNumberID(item.amount)}
                          onChange={(e) =>
                            onUpdateAmount(item.id, parseCurrencyDigits(e.target.value))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === 'Escape') {
                              e.preventDefault();
                              setEditingItemId(null);
                            }
                          }}
                          className="w-full h-11 pl-10 pr-3.5 text-right font-mono text-base font-bold tabular-nums bg-white border border-sky-600 ring-2 ring-sky-500/20 rounded-xl text-slate-900 focus:outline-none"
                        />
                      </div>
                    </div>

                    {isBaseSalaryItem && (
                      <div className="p-3.5 rounded-xl bg-sky-50/70 border border-sky-200/80 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-900">
                            <MapPin className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                            <span>
                              UMK Lokasi Kerja ({Math.max(2026, selectedYear)})
                            </span>
                          </span>
                          {workUmkEntry && item.amount === workUmkEntry.amount && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                              <Check className="w-3 h-3" />
                              Sesuai UMK
                            </span>
                          )}
                        </div>

                        {onChangeWorkUmkId && (
                          <ThemedSelect
                            id={`edit-umk-loc-${item.id}`}
                            popupTitle="Pilih Lokasi Kerja (Acuan UMK)"
                            ariaLabel="Lokasi kerja acuan UMK"
                            searchable
                            leadingSearchIcon
                            searchPlaceholder="Cari kota, kabupaten, atau provinsi..."
                            value={selectedWorkUmkId}
                            onChange={(val) => onChangeWorkUmkId(val)}
                            options={umkSelectOptions}
                            className="w-full min-h-9.5 py-1.5 px-3 text-xs font-medium bg-white hover:bg-sky-50/40 border border-sky-200 rounded-xl text-slate-900 focus:outline-none focus:border-sky-600"
                          />
                        )}

                        {workUmkEntry ? (
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                            <div className="min-w-0 text-[11.5px] text-slate-600">
                              <span className="font-medium text-slate-800">
                                {workUmkEntry.region}:
                              </span>{' '}
                              <span className="font-mono font-bold text-sky-800 tabular-nums">
                                {formatIDR(workUmkEntry.amount)}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                onUpdateAmount(item.id, workUmkEntry.amount);
                                onShowToast?.(
                                  `${item.name} diisi sesuai UMK ${workUmkEntry.region} (${formatIDR(workUmkEntry.amount)})`
                                );
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors whitespace-nowrap"
                            >
                              <MapPin className="w-3.5 h-3.5" />
                              <span>Masukan Sesuai UMK</span>
                            </button>
                          </div>
                        ) : (
                          <p className="text-[11px] text-slate-500">
                            Pilih kota atau kabupaten lokasi kerja di atas untuk mengisi gaji pokok otomatis sesuai UMK.
                          </p>
                        )}
                      </div>
                    )}

                    <div className="flex items-center justify-end pt-1">
                      <button
                        type="button"
                        onClick={() => setEditingItemId(null)}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 h-10 px-5 text-[13px] font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors"
                      >
                        <Check className="w-4 h-4" />
                        <span>Simpan Perubahan</span>
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Ringkasan Subtotal Bawah */}
      {filteredItems.length > 0 && (
        <section className="bg-white border border-sky-200/70 rounded-2xl px-5 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs sm:text-[13px] font-medium text-slate-600">
            Subtotal ({activeFilteredCount} komponen aktif ditampilkan)
          </p>
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs font-medium text-slate-500 tabular-nums">
              {totalBruto > 0
                ? `${((filteredSubtotal / totalBruto) * 100).toFixed(1).replace('.', ',')}% dari bruto`
                : '0,0% dari bruto'}
            </span>
            <span className="font-mono text-base sm:text-lg font-bold text-sky-700 tabular-nums whitespace-nowrap">
              {formatIDR(filteredSubtotal)}
            </span>
          </div>
        </section>
      )}
    </div>
  );
};
