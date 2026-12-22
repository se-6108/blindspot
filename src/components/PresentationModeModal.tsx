import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  BookOpen,
  Calendar,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Download,
  FolderPlus,
  Layers,
  Maximize2,
  Pause,
  Play,
  Plus,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { CATEGORY_THEME_MAP } from '../data/kapuasHulu6108Data';
import { CustomIndicatorGroup, StrategicIndicator } from '../types';
import {
  evaluateChangeConnotation,
  formatIndonesianDate,
} from '../utils/dateUtils';

interface PresentationModeModalProps {
  isOpen: boolean;
  indicators: StrategicIndicator[];
  pinnedIds?: string[];
  brandName: string;
  tagline: string;
  onClose: () => void;
  onDownloadPng: (indicator: StrategicIndicator) => void;
}

const CUSTOM_GROUPS_STORAGE_KEY = 'blindspot_custom_presentation_groups_v1';

const DEFAULT_CUSTOM_GROUPS: CustomIndicatorGroup[] = [
  {
    id: 'grp_makro_kemiskinan',
    name: 'Paparan Makro & Kemiskinan',
    description: 'Pertumbuhan Ekonomi, Kemiskinan (P0), TPT, Gini Ratio, dan Inflasi',
    indicatorIds: [
      'kh_6108_pertumbuhan_ekonomi',
      'kh_6108_kemiskinan',
      'kh_6108_tpt',
      'kh_6108_gini_ratio',
      'kh_6108_inflasi_tahunan',
    ],
    createdAt: '2026-12-01',
  },
  {
    id: 'grp_sdm_kesra',
    name: 'Evaluasi IPM & Pelayanan Dasar',
    description: 'IPM, Umur Harapan Hidup, Harapan Lama Sekolah, Pengeluaran, dan Air Bersih',
    indicatorIds: [
      'kh_6108_ipm',
      'kh_6108_uhh',
      'kh_6108_hls_rls',
      'kh_6108_pengeluaran_perkapita',
      'kh_6108_akses_air_minum_layak',
    ],
    createdAt: '2026-12-01',
  },
];

export const PresentationModeModal: React.FC<PresentationModeModalProps> = ({
  isOpen,
  indicators,
  pinnedIds = [],
  brandName,
  tagline,
  onClose,
  onDownloadPng,
}) => {
  const [customGroups, setCustomGroups] = useState<CustomIndicatorGroup[]>(() => {
    try {
      const saved = window.localStorage.getItem(CUSTOM_GROUPS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return DEFAULT_CUSTOM_GROUPS;
  });

  // Active group ID: 'ALL' | 'PINNED' | custom group id
  const [selectedGroupId, setSelectedGroupId] = useState<string>('ALL');
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [isAutoPlaying, setIsAutoPlaying] = useState<boolean>(false);

  // Group Manager Drawer / Modal inside Presentation Mode
  const [isGroupBuilderOpen, setIsGroupBuilderOpen] = useState<boolean>(false);
  const [newGroupName, setNewGroupName] = useState<string>('');
  const [newGroupDesc, setNewGroupDesc] = useState<string>('');
  const [selectedBuilderIds, setSelectedBuilderIds] = useState<string[]>([]);

  const saveCustomGroups = (next: CustomIndicatorGroup[]) => {
    setCustomGroups(next);
    try {
      window.localStorage.setItem(
        CUSTOM_GROUPS_STORAGE_KEY,
        JSON.stringify(next)
      );
    } catch {
      // ignore
    }
  };

  // Indicators belonging to the currently selected group
  const activeDeckIndicators = useMemo(() => {
    if (selectedGroupId === 'ALL') return indicators;
    if (selectedGroupId === 'PINNED') {
      const pinned = indicators.filter((i) => pinnedIds.includes(i.id));
      return pinned.length > 0 ? pinned : indicators;
    }
    const foundGroup = customGroups.find((g) => g.id === selectedGroupId);
    if (!foundGroup) return indicators;
    const matched = indicators.filter((i) =>
      foundGroup.indicatorIds.includes(i.id)
    );
    return matched.length > 0 ? matched : indicators;
  }, [indicators, pinnedIds, selectedGroupId, customGroups]);

  useEffect(() => {
    if (isOpen) {
      setCurrentIndex(0);
      setIsAutoPlaying(false);
    }
  }, [isOpen, selectedGroupId]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isGroupBuilderOpen) return;
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight') {
        setCurrentIndex((prev) =>
          activeDeckIndicators.length > 0
            ? (prev + 1) % activeDeckIndicators.length
            : 0
        );
      } else if (e.key === 'ArrowLeft') {
        setCurrentIndex((prev) =>
          activeDeckIndicators.length > 0
            ? (prev - 1 + activeDeckIndicators.length) %
              activeDeckIndicators.length
            : 0
        );
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isGroupBuilderOpen, activeDeckIndicators.length, onClose]);

  useEffect(() => {
    if (!isOpen || !isAutoPlaying || activeDeckIndicators.length <= 1) return;
    const timer = window.setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % activeDeckIndicators.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [isOpen, isAutoPlaying, activeDeckIndicators.length]);

  if (!isOpen || activeDeckIndicators.length === 0) return null;

  const safeIdx = Math.min(currentIndex, activeDeckIndicators.length - 1);
  const activeInd = activeDeckIndicators[safeIdx] || activeDeckIndicators[0];
  const catTheme = CATEGORY_THEME_MAP[activeInd.category];

  const usesPointDelta =
    activeInd.changes_unit !== 'persen' &&
    Boolean(activeInd.changes_in_point && activeInd.changes_in_point !== '0');
  const primaryDeltaRaw = usesPointDelta
    ? activeInd.changes_in_point
    : activeInd.changes_in_percent;
  const deltaNum = parseFloat(primaryDeltaRaw);
  const { isUp, isDown, isFavorable, isUnfavorable, isNeutral } =
    evaluateChangeConnotation(deltaNum, activeInd.direction_semantics);

  const formattedDelta =
    (deltaNum > 0 ? `+${primaryDeltaRaw}` : primaryDeltaRaw).replace(
      '.',
      ','
    ) +
    ' ' +
    activeInd.changes_unit;

  const years =
    activeInd.historical_years.length > 0
      ? activeInd.historical_years
      : ['2020', '2021', '2022', '2023', '2024', '2025'];
  const values =
    activeInd.historical_values.length > 0
      ? activeInd.historical_values
      : [0, 0, 0, 0, 0, parseFloat(activeInd.value) || 0];

  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const valRange = maxVal - minVal || 1;

  const svgWidth = 680;
  const svgHeight = 240;
  const padLeft = 56;
  const padRight = 36;
  const padTop = 36;
  const padBottom = 40;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;

  const points = values.map((v, idx) => {
    const x = padLeft + (idx / Math.max(1, values.length - 1)) * plotW;
    const y = padTop + plotH - ((v - minVal) / valRange) * plotH;
    return { x, y, val: v, year: years[idx] };
  });

  const buildSmoothPath = (pts: typeof points) => {
    if (pts.length === 0) return '';
    if (pts.length === 1) return `M ${pts[0].x},${pts[0].y}`;
    let d = `M ${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cpx1 = p0.x + (p1.x - p0.x) * 0.45;
      const cpy1 = p0.y;
      const cpx2 = p0.x + (p1.x - p0.x) * 0.55;
      const cpy2 = p1.y;
      d += ` C ${cpx1.toFixed(1)},${cpy1.toFixed(1)} ${cpx2.toFixed(1)},${cpy2.toFixed(1)} ${p1.x.toFixed(1)},${p1.y.toFixed(1)}`;
    }
    return d;
  };

  const smoothLinePath = buildSmoothPath(points);
  const areaPath =
    points.length > 1
      ? `${smoothLinePath} L ${points[points.length - 1].x.toFixed(1)},${(
          padTop + plotH
        ).toFixed(1)} L ${points[0].x.toFixed(1)},${(
          padTop + plotH
        ).toFixed(1)} Z`
      : '';

  const handleToggleBuilderIndicator = (id: string) => {
    setSelectedBuilderIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleCreateCustomGroup = () => {
    if (!newGroupName.trim() || selectedBuilderIds.length === 0) return;
    const newGroup: CustomIndicatorGroup = {
      id: `grp_custom_${Date.now()}`,
      name: newGroupName.trim(),
      description:
        newGroupDesc.trim() ||
        `${selectedBuilderIds.length} indikator pilihan pengguna`,
      indicatorIds: selectedBuilderIds,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    const next = [...customGroups, newGroup];
    saveCustomGroups(next);
    setSelectedGroupId(newGroup.id);
    setNewGroupName('');
    setNewGroupDesc('');
    setSelectedBuilderIds([]);
    setIsGroupBuilderOpen(false);
  };

  const handleDeleteCustomGroup = (groupId: string) => {
    const next = customGroups.filter((g) => g.id !== groupId);
    saveCustomGroups(next);
    if (selectedGroupId === groupId) {
      setSelectedGroupId('ALL');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F172A] text-white flex flex-col justify-between p-4 sm:p-8 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="presentation-mode-title"
    >
      {/* Top Bar */}
      <div className="max-w-6xl w-full mx-auto space-y-3 pb-4 border-b border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#B80000] flex items-center justify-center shadow-md">
              <Maximize2 className="w-4 h-4 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-black tracking-wider uppercase text-white">
                  {brandName}
                </span>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-sky-500/20 text-sky-300 font-bold border border-sky-400/30">
                  Mode Presentasi Rapat ({safeIdx + 1} /{' '}
                  {activeDeckIndicators.length})
                </span>
              </div>
              <p className="text-xs italic text-slate-400 mt-0.5">{tagline}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Point 7: Button to Open Custom Indicator Grouping Builder */}
            <button
              type="button"
              onClick={() => {
                setIsGroupBuilderOpen((prev) => !prev);
                if (selectedBuilderIds.length === 0) {
                  setSelectedBuilderIds(
                    activeDeckIndicators.slice(0, 4).map((i) => i.id)
                  );
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white transition-colors cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>Buat / Kelola Kelompok Indikator</span>
            </button>

            <button
              type="button"
              onClick={() => setIsAutoPlaying((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                isAutoPlaying
                  ? 'bg-sky-500 text-white'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
              }`}
            >
              {isAutoPlaying ? (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  <span>Jeda Otomatis</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  <span>Putar Slide (6d)</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onDownloadPng(activeInd)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-sky-400" />
              <span>Unduh PNG Slide</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>Tutup (ESC)</span>
            </button>
          </div>
        </div>

        {/* Point 7: Group Selector Strip */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
            <Layers className="w-3.5 h-3.5 text-sky-400" />
            <span>Kelompok Presentasi:</span>
          </span>

          <button
            type="button"
            onClick={() => setSelectedGroupId('ALL')}
            className={`px-3 py-1 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              selectedGroupId === 'ALL'
                ? 'bg-sky-500 text-white'
                : 'bg-slate-800/90 text-slate-300 hover:bg-slate-700'
            }`}
          >
            Semua Indikator ({indicators.length})
          </button>

          {pinnedIds.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedGroupId('PINNED')}
              className={`px-3 py-1 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                selectedGroupId === 'PINNED'
                  ? 'bg-sky-500 text-white'
                  : 'bg-slate-800/90 text-slate-300 hover:bg-slate-700'
              }`}
            >
              Indikator Dipin ({pinnedIds.length})
            </button>
          )}

          {customGroups.map((grp) => {
            const count = indicators.filter((i) =>
              grp.indicatorIds.includes(i.id)
            ).length;
            const isSelected = selectedGroupId === grp.id;
            return (
              <div
                key={grp.id}
                className="inline-flex items-center rounded-xl overflow-hidden border border-slate-700"
              >
                <button
                  type="button"
                  onClick={() => setSelectedGroupId(grp.id)}
                  className={`px-3 py-1 text-xs font-bold transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-sky-500 text-white'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {grp.name} ({count})
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteCustomGroup(grp.id)}
                  title={`Hapus kelompok ${grp.name}`}
                  className="px-2 py-1 bg-slate-900 hover:bg-rose-600 text-slate-400 hover:text-white transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>

        {/* Point 7: Interactive Custom Indicator Group Builder Panel */}
        {isGroupBuilderOpen && (
          <div className="mt-3 p-5 rounded-2xl bg-slate-900 border border-indigo-500/40 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-white">
                  Buat Pengelompokan Indikator Presentasi Baru
                </h3>
                <p className="text-xs text-slate-400">
                  Pilih indikator yang ingin Anda gabungkan ke dalam satu sesi paparan rapat khusus.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsGroupBuilderOpen(false)}
                className="px-3 py-1 rounded-lg bg-slate-800 text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
              >
                Tutup
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Nama Kelompok Presentasi *
                </label>
                <input
                  type="text"
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  placeholder="Contoh: Rapat Evaluasi Kemiskinan & Ekonomi"
                  className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs font-bold text-white placeholder:text-slate-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Catatan / Deskripsi Singkat (Opsional)
                </label>
                <input
                  type="text"
                  value={newGroupDesc}
                  onChange={(e) => setNewGroupDesc(e.target.value)}
                  placeholder="Contoh: Bahan paparan Bappeda Triwulan IV"
                  className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs text-white placeholder:text-slate-500"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs font-bold text-slate-300 mb-2">
                <span>
                  Ceklis Indikator untuk Kelompok Ini ({selectedBuilderIds.length} dipilih):
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedBuilderIds(indicators.map((i) => i.id))
                    }
                    className="text-sky-400 hover:underline cursor-pointer"
                  >
                    Pilih Semua
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedBuilderIds([])}
                    className="text-slate-400 hover:underline cursor-pointer"
                  >
                    Kosongkan
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 max-h-48 overflow-y-auto pr-1">
                {indicators.map((ind) => {
                  const checked = selectedBuilderIds.includes(ind.id);
                  return (
                    <button
                      key={ind.id}
                      type="button"
                      onClick={() => handleToggleBuilderIndicator(ind.id)}
                      className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-left text-xs font-semibold transition-colors cursor-pointer ${
                        checked
                          ? 'bg-indigo-950/70 border-indigo-400 text-white'
                          : 'bg-slate-800/60 border-slate-700 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {checked ? (
                        <CheckSquare className="w-4 h-4 text-indigo-400 shrink-0" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-600 shrink-0" />
                      )}
                      <span className="truncate">{ind.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleCreateCustomGroup}
                disabled={
                  !newGroupName.trim() || selectedBuilderIds.length === 0
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Simpan & Aktifkan Kelompok Presentasi</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Center Slide Canvas */}
      <div className="max-w-6xl w-full mx-auto my-auto py-6">
        <div className="bg-white text-[#141414] rounded-3xl p-6 sm:p-10 shadow-2xl border border-neutral-200">
          {/* Category + Region + Period */}
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
              <span
                className="px-3 py-1 rounded-full text-white"
                style={{ backgroundColor: catTheme.bgHex }}
              >
                {activeInd.category}
              </span>
              <span className="text-neutral-400">·</span>
              <span className="text-neutral-700">{activeInd.region_name}</span>
              <span className="text-neutral-400">·</span>
              <span className="text-neutral-600">
                {activeInd.period} {activeInd.year}
              </span>
            </div>

            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-500">
              <Calendar className="w-3.5 h-3.5 text-neutral-400" />
              <span>
                Diperbarui: {formatIndonesianDate(activeInd.release_date)}
              </span>
            </span>
          </div>

          <h2
            id="presentation-mode-title"
            className="text-2xl sm:text-3xl font-extrabold text-[#141414] tracking-tight leading-snug mb-6"
          >
            {activeInd.name}
          </h2>

          {/* Main Grid: Big Highlighted Figure + Trend Chart */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            {/* Left 5 Cols: Highlighted Value + Connotation-Aware Green/Red Blinking Badge + Hook */}
            <div className="lg:col-span-5 space-y-5 bg-[#F8FAFC] border border-neutral-200/90 rounded-2xl p-6">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-neutral-400 mb-2">
                  CAPAIAN UTAMA ({activeInd.year})
                </div>
                <div className="flex items-baseline gap-2.5 flex-wrap pl-4 border-l-[4px] border-[#0284C7]">
                  <span className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-none font-mono-tabular text-[#141414]">
                    {activeInd.value.replace('.', ',')}
                  </span>
                  <span className="text-base font-bold text-neutral-600">
                    {activeInd.unit}
                  </span>
                </div>
              </div>

              {/* Connotation-Aware Green (Favorable) / Red (Unfavorable) Badge with Blinking Dot */}
              <div>
                <span
                  className={`inline-flex items-center gap-2 text-sm font-extrabold font-mono-tabular px-3.5 py-2 rounded-xl border ${
                    isNeutral
                      ? 'text-slate-700 bg-sky-50 border-sky-200'
                      : isFavorable
                      ? 'text-emerald-800 bg-emerald-50 border-emerald-300'
                      : isUnfavorable
                      ? 'text-rose-800 bg-rose-50 border-rose-300'
                      : 'text-neutral-700 bg-neutral-100 border-neutral-300'
                  }`}
                >
                  {!isNeutral && (
                    <span className="relative flex h-2.5 w-2.5">
                      <span
                        className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                          isFavorable
                            ? 'bg-emerald-500'
                            : isUnfavorable
                            ? 'bg-rose-500'
                            : 'bg-neutral-400'
                        }`}
                      />
                      <span
                        className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                          isFavorable
                            ? 'bg-emerald-600'
                            : isUnfavorable
                            ? 'bg-rose-600'
                            : 'bg-neutral-500'
                        }`}
                      />
                    </span>
                  )}
                  {isUp ? (
                    <ArrowUpRight className="w-4 h-4 stroke-[2.75]" />
                  ) : isDown ? (
                    <ArrowDownRight className="w-4 h-4 stroke-[2.75]" />
                  ) : null}
                  <span>{formattedDelta}</span>
                </span>
              </div>

              <div className="pt-3 border-t border-neutral-200/80 space-y-2">
                <div className="text-xs font-extrabold text-[#141414]">
                  Temuan Kunci:
                </div>
                <p className="text-xs sm:text-sm text-neutral-700 leading-relaxed font-medium">
                  {activeInd.hook_headline}
                </p>
              </div>
            </div>

            {/* Right 7 Cols: Smooth Bright-Blue Trend Chart */}
            <div className="lg:col-span-7 bg-[#F8FAFC] border border-neutral-200/90 rounded-2xl p-5">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-neutral-500">
                  TREN HISTORIS ({years[0]} - {years[years.length - 1]})
                </span>
                <span className="text-xs font-bold text-[#0284C7]">
                  Satuan: {activeInd.unit}
                </span>
              </div>

              <svg
                viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                className="w-full h-56 overflow-visible"
              >
                <defs>
                  <linearGradient
                    id="presTrendAreaGrad"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="0%" stopColor="#0284C7" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#0284C7" stopOpacity="0.0" />
                  </linearGradient>
                </defs>

                {[0, 0.5, 1].map((ratio, idx) => {
                  const yPos = padTop + ratio * plotH;
                  const labelVal = (maxVal - ratio * valRange)
                    .toFixed(2)
                    .replace('.', ',');
                  return (
                    <g key={idx}>
                      <line
                        x1={padLeft}
                        y1={yPos}
                        x2={svgWidth - padRight}
                        y2={yPos}
                        stroke="#E2E8F0"
                        strokeDasharray={idx === 2 ? undefined : '4 4'}
                        strokeWidth="1"
                      />
                      <text
                        x={padLeft - 10}
                        y={yPos + 4}
                        textAnchor="end"
                        className="text-[11px] fill-neutral-400 font-mono-tabular"
                      >
                        {labelVal}
                      </text>
                    </g>
                  );
                })}

                {areaPath && (
                  <path d={areaPath} fill="url(#presTrendAreaGrad)" />
                )}

                <path
                  d={smoothLinePath}
                  fill="none"
                  stroke="#0284C7"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />

                {points.map((pt, idx) => {
                  const isLast = idx === points.length - 1;
                  const showLabel =
                    points.length <= 7 ||
                    idx === 0 ||
                    isLast ||
                    pt.val === minVal ||
                    pt.val === maxVal;

                  return (
                    <g key={pt.year}>
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isLast ? 6.5 : 4.5}
                        fill="#FFFFFF"
                        stroke="#0284C7"
                        strokeWidth={isLast ? '3.5' : '2.5'}
                      />
                      {showLabel && (() => {
                        const valStr = pt.val.toFixed(2).replace('.', ',');
                        const pillW = Math.max(50, valStr.length * 6.5 + 14);
                        return (
                          <>
                            <rect
                              x={pt.x - pillW / 2}
                              y={pt.y - 28}
                              width={pillW}
                              height="18"
                              rx="6"
                              fill={isLast ? '#0284C7' : '#FFFFFF'}
                              stroke={isLast ? '#0284C7' : '#E2E8F0'}
                              strokeWidth="1"
                            />
                            <text
                              x={pt.x}
                              y={pt.y - 16}
                              textAnchor="middle"
                              className={`text-[10px] font-mono-tabular ${
                                isLast
                                  ? 'font-extrabold fill-white'
                                  : 'font-bold fill-neutral-700'
                              }`}
                            >
                              {valStr}
                            </text>
                          </>
                        );
                      })()}
                      <text
                        x={pt.x}
                        y={svgHeight - 10}
                        textAnchor="middle"
                        className={`text-[11px] font-mono-tabular ${
                          isLast
                            ? 'font-extrabold fill-[#0284C7]'
                            : 'fill-neutral-500'
                        }`}
                      >
                        {pt.year}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          {/* Bottom Definition & Mandatory Source Reference */}
          <div className="mt-6 pt-4 border-t border-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-neutral-600">
            <div>
              <strong className="text-[#141414]">Definisi:</strong>{' '}
              {activeInd.description}
            </div>
            <div className="inline-flex items-center gap-1.5 font-semibold text-neutral-700 shrink-0 bg-neutral-100 px-3 py-1.5 rounded-xl">
              <BookOpen className="w-3.5 h-3.5 text-[#0284C7]" />
              <span>Sumber: {activeInd.notes}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Slide Navigation Bar */}
      <div className="max-w-6xl w-full mx-auto flex items-center justify-between gap-4 pt-3 border-t border-slate-800">
        <button
          type="button"
          onClick={() =>
            setCurrentIndex(
              (prev) =>
                (prev - 1 + activeDeckIndicators.length) %
                activeDeckIndicators.length
            )
          }
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white cursor-pointer transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Indikator Sebelumnya</span>
        </button>

        <div className="flex items-center gap-1.5 overflow-x-auto py-1">
          {activeDeckIndicators.map((ind, idx) => (
            <button
              key={ind.id}
              type="button"
              onClick={() => setCurrentIndex(idx)}
              title={ind.name}
              className={`h-2 rounded-full transition-all cursor-pointer ${
                idx === safeIdx
                  ? 'w-8 bg-sky-400'
                  : 'w-2 bg-slate-700 hover:bg-slate-500'
              }`}
            />
          ))}
        </div>

        <button
          type="button"
          onClick={() =>
            setCurrentIndex((prev) => (prev + 1) % activeDeckIndicators.length)
          }
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-600 text-xs font-bold text-white cursor-pointer transition-colors"
        >
          <span>Indikator Berikutnya</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
