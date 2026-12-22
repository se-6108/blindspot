import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownNarrowWide,
  ArrowDownRight,
  ArrowUpNarrowWide,
  ArrowUpRight,
  BarChart2,
  BarChart3,
  CalendarRange,
  CheckSquare,
  Download,
  GitCommitHorizontal,
  Info,
  LineChart,
  ListOrdered,
  ShieldCheck,
  Square,
} from 'lucide-react';
import {
  INITIAL_REGIONS,
  MultiRegionMetricDataset,
  REGION_COLOR_PALETTE,
} from '../data/kapuasHulu6108Data';
import { AiChartAnalysisResult, StrategicIndicator } from '../types';
import {
  evaluateChangeConnotation,
  formatIndonesianDate,
} from '../utils/dateUtils';
import { downloadRegionalBenchmarkCardPng } from '../utils/exportUtils';
import { AiChartAnalyzerPanel } from './AiChartAnalyzerPanel';
import { CustomDropdown } from './CustomDropdown';

interface RegionalBenchmarkSectionProps {
  indicators: StrategicIndicator[];
  benchmarkMetrics: MultiRegionMetricDataset[];
  brandName?: string;
  subBrand?: string;
  isDarkMode?: boolean;
  isAdmin: boolean;
  onShowToast?: (message: string) => void;
  onSelectIndicator: (indicator: StrategicIndicator) => void;
  onOpenAdminScraper?: (statId?: string) => void;
}

type PeriodViewMode = 'single_year' | 'multi_year';
type SortOrderMode = 'desc' | 'asc' | 'default';
type SingleYearChartType = 'horizontal_bar' | 'vertical_bar' | 'lollipop';
type MultiYearChartType = 'multi_line' | 'grouped_bar';

interface EnrichedBenchmarkMetric extends MultiRegionMetricDataset {
  latestYear: string;
  availableYears: string[];
  yearlyByRegion: Record<string, Record<string, number>>; // [region_code][year] -> number
}

interface RegionRowPoint {
  code: string;
  shortName: string;
  fullName: string;
  hex: string;
  val: number;
  prevVal: number | null;
  delta: number;
  deltaPct: number | null;
  yearUsed: string;
}

const CHECKED_REGIONS_STORAGE_KEY = 'blindspot_checked_regions_v1';

interface WebTriLevelStyle {
  isHighlighted: boolean;
  tag: string;
  rowClass: string;
  nameClass: string;
  valClass: string;
  svgFillClass: string;
  svgBackdropFill: string;
  chipClass: string;
  accentHex: string;
}

function getWebTriLevelStyle(code: string): WebTriLevelStyle {
  if (code === '6108') {
    return {
      isHighlighted: true,
      tag: 'Kab',
      rowClass:
        'bg-sky-50/90 dark:bg-sky-950/45 border border-sky-200/90 dark:border-sky-800/80',
      nameClass: 'font-extrabold text-[#0284C7] dark:text-sky-400',
      valClass: 'text-[#0284C7] dark:text-sky-300',
      svgFillClass: 'fill-[#0284C7] dark:fill-sky-400 font-extrabold',
      svgBackdropFill: 'rgba(2, 132, 199, 0.10)',
      chipClass:
        'px-2 py-0.5 rounded-lg bg-sky-50 dark:bg-sky-950/60 border border-sky-200/90 dark:border-sky-800/80',
      accentHex: '#0284C7',
    };
  }
  if (code === '6100') {
    return {
      isHighlighted: true,
      tag: 'Prov',
      rowClass:
        'bg-indigo-50/85 dark:bg-indigo-950/40 border border-indigo-200/90 dark:border-indigo-800/80',
      nameClass: 'font-extrabold text-indigo-700 dark:text-indigo-300',
      valClass: 'text-indigo-700 dark:text-indigo-300',
      svgFillClass: 'fill-indigo-600 dark:fill-indigo-400 font-extrabold',
      svgBackdropFill: 'rgba(79, 70, 229, 0.09)',
      chipClass:
        'px-2 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/55 border border-indigo-200/90 dark:border-indigo-800/80',
      accentHex: '#4F46E5',
    };
  }
  if (code === '0000') {
    return {
      isHighlighted: true,
      tag: 'Nas',
      rowClass:
        'bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200/90 dark:border-amber-800/80',
      nameClass: 'font-extrabold text-amber-700 dark:text-amber-300',
      valClass: 'text-amber-700 dark:text-amber-300',
      svgFillClass: 'fill-amber-600 dark:fill-amber-400 font-extrabold',
      svgBackdropFill: 'rgba(217, 119, 6, 0.10)',
      chipClass:
        'px-2 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/55 border border-amber-200/90 dark:border-amber-800/80',
      accentHex: '#D97706',
    };
  }
  return {
    isHighlighted: false,
    tag: '',
    rowClass: '',
    nameClass: 'font-semibold text-neutral-700 dark:text-slate-200',
    valClass: 'text-[#141414] dark:text-white',
    svgFillClass: 'fill-neutral-600 dark:fill-slate-400 font-semibold',
    svgBackdropFill: 'transparent',
    chipClass: '',
    accentHex: '#64748B',
  };
}

export const RegionalBenchmarkSection: React.FC<
  RegionalBenchmarkSectionProps
> = ({
  indicators,
  benchmarkMetrics,
  brandName = 'BLINDSPOT',
  subBrand = "Revealing the facts you didn't see coming.",
  isDarkMode,
  isAdmin,
  onShowToast,
  onSelectIndicator,
  onOpenAdminScraper,
}) => {
  // Checked region codes (default: Kapuas Hulu, Prov. Kalbar, Nasional, Sintang, Pontianak)
  const [checkedRegionCodes, setCheckedRegionCodes] = useState<string[]>(() => {
    try {
      const saved = window.localStorage.getItem(CHECKED_REGIONS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return ['6108', '6100', '0000', '6107', '6171'];
  });

  // View controls: 1-Year Cross-Section vs Multi-Year, Sorting, and Chart Type
  const [periodViewMode, setPeriodViewMode] =
    useState<PeriodViewMode>('single_year');
  const [selectedYear, setSelectedYear] = useState<string>('LATEST');
  const [sortOrder, setSortOrder] = useState<SortOrderMode>('desc');
  const [singleChartType, setSingleChartType] =
    useState<SingleYearChartType>('horizontal_bar');
  const [multiChartType, setMultiChartType] =
    useState<MultiYearChartType>('multi_line');

  // Hover states per card for clean floating hover tooltips
  const [hoveredSingleKey, setHoveredSingleKey] = useState<string | null>(null);
  const [hoveredMultiYear, setHoveredMultiYear] = useState<{
    statId: string;
    year: string;
  } | null>(null);

  // Selected indicators specifically for AI Regional Analysis
  const [selectedAiStatIds, setSelectedAiStatIds] = useState<string[]>(() =>
    benchmarkMetrics.slice(0, 2).map((m) => m.statistic_id)
  );
  const [selectedMultiYears, setSelectedMultiYears] = useState<string[] | null>(
    null
  );
  const [benchmarkAiAnalysis, setBenchmarkAiAnalysis] =
    useState<AiChartAnalysisResult | null>(null);
  const [includeAiInCardPng, setIncludeAiInCardPng] = useState<boolean>(false);

  // Build unified per-region, per-year data matrix from active benchmarkMetrics + live indicators
  const syncedMetrics: EnrichedBenchmarkMetric[] = useMemo(() => {
    const activeHeadlineStatIds = new Set(
      indicators
        .filter((ind) => ind.default_theme !== 'benchmark_region' && ind.is_show)
        .map((ind) => ind.statistic_id)
    );

    return benchmarkMetrics
      .filter((metric) => activeHeadlineStatIds.has(metric.statistic_id))
      .map((metric) => {
      const nextVals = { ...metric.regionValues };
      const nextDeltas = { ...metric.regionYoYDelta };
      let resolvedLatestYear = metric.latestYear || '2025';
      const yearlyByRegion: Record<string, Record<string, number>> = {};

      // 1. Seed baseline snapshot + implied prior year from regionYoYDelta
      Object.entries(metric.regionValues).forEach(([regCode, val]) => {
        if (!yearlyByRegion[regCode]) yearlyByRegion[regCode] = {};
        yearlyByRegion[regCode][resolvedLatestYear] = val;
        const d = metric.regionYoYDelta[regCode];
        const prevYrNum = parseInt(resolvedLatestYear, 10) - 1;
        if (typeof d === 'number' && Number.isFinite(d) && prevYrNum >= 2000) {
          yearlyByRegion[regCode][String(prevYrNum)] = Number(
            (val - d).toFixed(metric.decimals)
          );
        }
      });

      // 2. Merge persisted regionYearlyValues ([year][region_code])
      if (metric.regionYearlyValues) {
        Object.entries(metric.regionYearlyValues).forEach(([yr, regMap]) => {
          if (!/^\d{4}$/.test(yr)) return;
          if (yr > resolvedLatestYear) resolvedLatestYear = yr;
          Object.entries(regMap || {}).forEach(([regCode, val]) => {
            if (typeof val !== 'number' || Number.isNaN(val)) return;
            if (!yearlyByRegion[regCode]) yearlyByRegion[regCode] = {};
            yearlyByRegion[regCode][yr] = val;
          });
        });
      }

      // 3. Merge live StrategicIndicator historical series (source of truth in Firestore)
      indicators.forEach((ind) => {
        if (ind.statistic_id === metric.statistic_id) {
          if (!yearlyByRegion[ind.region_code]) {
            yearlyByRegion[ind.region_code] = {};
          }
          for (let i = 0; i < ind.historical_years.length; i++) {
            const hy = String(ind.historical_years[i] || '').trim();
            const hv = Number(ind.historical_values[i]);
            if (/^\d{4}$/.test(hy) && Number.isFinite(hv)) {
              yearlyByRegion[ind.region_code][hy] = hv;
              if (hy > resolvedLatestYear) resolvedLatestYear = hy;
            }
          }
          const parsedVal = parseFloat(ind.value);
          if (!Number.isNaN(parsedVal)) {
            nextVals[ind.region_code] = parsedVal;
            if (/^\d{4}$/.test(ind.year)) {
              yearlyByRegion[ind.region_code][ind.year] = parsedVal;
              if (ind.year > resolvedLatestYear) resolvedLatestYear = ind.year;
            }
          }
          const parsedDelta = parseFloat(ind.changes_in_point);
          if (!Number.isNaN(parsedDelta)) {
            nextDeltas[ind.region_code] = parsedDelta;
          }
        }
      });

      // Collect all available years across all regions
      const yearSet = new Set<string>();
      Object.values(yearlyByRegion).forEach((ym) => {
        Object.keys(ym).forEach((y) => {
          if (/^\d{4}$/.test(y)) yearSet.add(y);
        });
      });
      const availableYears = Array.from(yearSet).sort();

      return {
        ...metric,
        latestYear: resolvedLatestYear,
        availableYears,
        regionValues: nextVals,
        regionYoYDelta: nextDeltas,
        yearlyByRegion,
      };
    });
  }, [benchmarkMetrics, indicators]);

  // Prune any deleted/hidden statistic_id from selectedAiStatIds automatically
  useEffect(() => {
    const validSet = new Set(syncedMetrics.map((m) => m.statistic_id));
    setSelectedAiStatIds((prev) => {
      const filtered = prev.filter((id) => validSet.has(id));
      if (filtered.length > 0) {
        return filtered.length === prev.length ? prev : filtered;
      }
      return syncedMetrics[0] ? [syncedMetrics[0].statistic_id] : [];
    });
  }, [syncedMetrics]);

  // Global available years list for 1-Year dropdown (descending) & Multi-Year picker (ascending)
  const globalAvailableYears = useMemo(() => {
    const set = new Set<string>();
    syncedMetrics.forEach((m) => m.availableYears.forEach((y) => set.add(y)));
    return Array.from(set).sort().reverse();
  }, [syncedMetrics]);

  const globalAvailableYearsAsc = useMemo(
    () => [...globalAvailableYears].sort(),
    [globalAvailableYears]
  );

  const effectiveMultiYears = useMemo(() => {
    if (!selectedMultiYears || selectedMultiYears.length === 0) {
      return globalAvailableYearsAsc;
    }
    const valid = globalAvailableYearsAsc.filter((y) =>
      selectedMultiYears.includes(y)
    );
    return valid.length > 0 ? valid : globalAvailableYearsAsc;
  }, [selectedMultiYears, globalAvailableYearsAsc]);

  const handleToggleMultiYear = (yr: string) => {
    setSelectedMultiYears((prev) => {
      const base =
        prev && prev.length > 0 ? prev : [...globalAvailableYearsAsc];
      if (base.includes(yr)) {
        if (base.length <= 1) return base;
        return base.filter((y) => y !== yr);
      }
      return [...base, yr].sort();
    });
  };

  const updateCheckedRegions = (nextCodes: string[]) => {
    const withAnchor = nextCodes.includes('6108')
      ? nextCodes
      : ['6108', ...nextCodes];
    setCheckedRegionCodes(withAnchor);
    try {
      window.localStorage.setItem(
        CHECKED_REGIONS_STORAGE_KEY,
        JSON.stringify(withAnchor)
      );
    } catch {
      // ignore
    }
  };

  const handleToggleRegion = (code: string) => {
    if (code === '6108') return;
    if (checkedRegionCodes.includes(code)) {
      updateCheckedRegions(checkedRegionCodes.filter((c) => c !== code));
    } else {
      updateCheckedRegions([...checkedRegionCodes, code]);
    }
  };

  const handleToggleAiIndicator = (statId: string) => {
    setSelectedAiStatIds((prev) => {
      if (prev.includes(statId)) {
        return prev.length > 1 ? prev.filter((id) => id !== statId) : prev;
      }
      return [...prev, statId];
    });
  };

  const activeAiMetrics = useMemo(() => {
    const matched = syncedMetrics.filter((m) =>
      selectedAiStatIds.includes(m.statistic_id)
    );
    return matched.length > 0 ? matched : syncedMetrics.slice(0, 1);
  }, [syncedMetrics, selectedAiStatIds]);

  // Helper to resolve rows for a metric in 1-Year Cross-Section mode
  const buildSingleYearRows = (metric: EnrichedBenchmarkMetric): RegionRowPoint[] => {
    const targetYr =
      selectedYear === 'LATEST' ? metric.latestYear : selectedYear;

    const rawRows: RegionRowPoint[] = checkedRegionCodes.map((code) => {
      const regInfo = INITIAL_REGIONS.find((r) => r.code === code);
      const palette = REGION_COLOR_PALETTE[code] || {
        code,
        shortName: regInfo?.name || code,
        fullName: regInfo?.name || code,
        hex: '#0284C7',
        badgeBg: 'rgba(2, 132, 199, 0.14)',
      };
      const regYearsMap = metric.yearlyByRegion[code] || {};
      const sortedRegYears = Object.keys(regYearsMap).sort();

      let yearUsed = targetYr;
      let val = regYearsMap[targetYr];
      if (val === undefined) {
        // Fallback to nearest available year if targetYr not yet scraped for this region
        yearUsed = sortedRegYears[sortedRegYears.length - 1] || metric.latestYear;
        val = regYearsMap[yearUsed] ?? metric.regionValues[code] ?? 0;
      }

      const prevYearStr = String(parseInt(yearUsed, 10) - 1);
      let prevVal: number | null =
        regYearsMap[prevYearStr] !== undefined ? regYearsMap[prevYearStr] : null;
      let delta = 0;

      if (prevVal !== null) {
        delta = Number((val - prevVal).toFixed(metric.decimals));
      } else if (yearUsed === metric.latestYear && metric.regionYoYDelta[code] !== undefined) {
        delta = metric.regionYoYDelta[code];
        prevVal = Number((val - delta).toFixed(metric.decimals));
      }

      const deltaPct =
        prevVal !== null && prevVal !== 0
          ? Number(((delta / Math.abs(prevVal)) * 100).toFixed(2))
          : null;

      return {
        code,
        shortName: palette.shortName,
        fullName: palette.fullName || regInfo?.name || code,
        hex: palette.hex,
        val,
        prevVal,
        delta,
        deltaPct,
        yearUsed,
      };
    });

    if (sortOrder === 'desc') {
      return [...rawRows].sort((a, b) => b.val - a.val);
    }
    if (sortOrder === 'asc') {
      return [...rawRows].sort((a, b) => a.val - b.val);
    }
    return rawRows;
  };

  // Smart visualization recommendation copy based on user's current selections
  const chartRecommendation = useMemo(() => {
    const count = checkedRegionCodes.length;
    if (periodViewMode === 'single_year') {
      if (count >= 5) {
        return {
          recommendedId: 'horizontal_bar' as const,
          label: 'Horizontal Bar',
          reason: `Ideal untuk membandingkan ${count} kabupaten/kota dalam 1 tahun karena nama wilayah terbaca utuh tanpa miring dan urutan peringkat terlihat instan. Arahkan kursor ke batang untuk melihat kenaikan YoY & persentasenya.`,
        };
      }
      return {
        recommendedId: 'horizontal_bar' as const,
        label: 'Horizontal Bar',
        reason: `Paling jernih untuk cross-section 1 tahun (${count} wilayah); gunakan Lollipop Plot bila angka antar wilayah berdekatan agar selisih kecil lebih kontras.`,
      };
    }
    return {
      recommendedId: 'multi_line' as const,
      label: 'Multi-Line Trend',
      reason: `Paling efektif untuk perbandingan multi-tahun karena menampilkan arah laju dan penyempitan jarak antar ${count} wilayah dari tahun ke tahun secara langsung.`,
    };
  }, [checkedRegionCodes.length, periodViewMode]);

  const aiBenchmarkSummary = useMemo(() => {
    return activeAiMetrics
      .map((m) => {
        const rows = buildSingleYearRows(m);
        const regParts = rows
          .map((r) => {
            const pctStr =
              r.deltaPct !== null
                ? `, ${r.deltaPct > 0 ? '+' : ''}${r.deltaPct.toFixed(2)}%`
                : '';
            const deltaStr = ` (${r.delta > 0 ? '+' : ''}${r.delta.toFixed(m.decimals)} YoY${pctStr})`;
            return `${r.shortName} (${r.yearUsed}): ${r.val.toFixed(m.decimals)} ${m.unit}${deltaStr}`;
          })
          .join(', ');
        return `${m.title} [${
          m.direction_semantics === 'lower_is_better'
            ? 'lebih rendah lebih baik'
            : m.direction_semantics === 'neutral'
            ? 'netral / angka referensi'
            : 'lebih tinggi lebih baik'
        }] -> ${regParts}`;
      })
      .join(' | ');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeAiMetrics, checkedRegionCodes, selectedYear, sortOrder]);

  return (
    <section className="space-y-6">
      <div className="bg-white dark:bg-[#111827] border border-neutral-200/95 dark:border-slate-800 rounded-3xl p-6 shadow-[0_4px_0_0_rgba(15,23,42,0.05),0_12px_28px_-6px_rgba(15,23,42,0.07)]">
        {/* Clean Public Editorial Header */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-neutral-200/80 dark:border-slate-800">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-[#141414] dark:text-white">
              Perbandingan Lintas Wilayah: 14 Kabupaten/Kota se-Kalimantan Barat &amp; Nasional
            </h2>
            <p className="text-xs text-neutral-500 dark:text-slate-400 mt-0.5">
              Bandingkan peringkat 1 tahun atau tren multi-tahun, urutkan dari tertinggi/terendah, dan arahkan kursor ke grafik untuk melihat detail kenaikan YoY.
            </p>
          </div>

          {isAdmin && onOpenAdminScraper && (
            <button
              type="button"
              onClick={() => onOpenAdminScraper()}
              className="self-start lg:self-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold text-[#0284C7] dark:text-sky-300 bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 hover:bg-sky-100 dark:hover:bg-sky-900/60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Kelola &amp; Scrape di Panel Admin</span>
            </button>
          )}
        </div>

        {/* Interactive Checklist for All 14 Kabupaten/Kota in Kalbar + Provinsi + Nasional */}
        <div className="mt-5 p-4 rounded-2xl bg-[#F8FAFC] dark:bg-slate-900/90 border border-neutral-200/90 dark:border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-extrabold text-[#141414] dark:text-white">
              Pilih Wilayah Pembanding ({checkedRegionCodes.length} dari 16 Wilayah Terpilih):
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => updateCheckedRegions(['6108', '6100', '0000'])}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-neutral-200 dark:border-slate-700 text-neutral-700 dark:text-slate-200 hover:border-[#0284C7] cursor-pointer whitespace-nowrap"
              >
                Utama (3)
              </button>
              <button
                type="button"
                onClick={() =>
                  updateCheckedRegions([
                    '6108',
                    '6107',
                    '6110',
                    '6109',
                    '6105',
                    '6100',
                  ])
                }
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-neutral-200 dark:border-slate-700 text-neutral-700 dark:text-slate-200 hover:border-[#0284C7] cursor-pointer whitespace-nowrap"
              >
                Koridor Timur Kalbar (6)
              </button>
              <button
                type="button"
                onClick={() =>
                  updateCheckedRegions([
                    '6108',
                    '6105',
                    '6102',
                    '6101',
                    '6100',
                    '0000',
                  ])
                }
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-neutral-200 dark:border-slate-700 text-neutral-700 dark:text-slate-200 hover:border-[#0284C7] cursor-pointer whitespace-nowrap"
              >
                Sabuk Perbatasan (6)
              </button>
              <button
                type="button"
                onClick={() =>
                  updateCheckedRegions(INITIAL_REGIONS.map((r) => r.code))
                }
                className="px-2.5 py-1 rounded-lg bg-[#0284C7] text-white hover:bg-sky-700 cursor-pointer whitespace-nowrap"
              >
                Semua 16 Wilayah
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-4 gap-2 pt-1">
            {INITIAL_REGIONS.map((reg) => {
              const palette = REGION_COLOR_PALETTE[reg.code] || {
                hex: '#0284C7',
                shortName: reg.name,
              };
              const isChecked = checkedRegionCodes.includes(reg.code);
              const isPrimaryAnchor = reg.code === '6108';

              return (
                <button
                  key={reg.code}
                  type="button"
                  onClick={() => handleToggleRegion(reg.code)}
                  className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left text-xs font-bold transition-all cursor-pointer ${
                    isChecked
                      ? 'bg-white dark:bg-slate-800 border-neutral-300 dark:border-slate-600 text-[#141414] dark:text-white shadow-2xs'
                      : 'bg-neutral-100/60 dark:bg-slate-900/50 border-transparent text-neutral-400 dark:text-slate-500 hover:text-neutral-700 dark:hover:text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {isChecked ? (
                      <CheckSquare
                        className="w-4 h-4 shrink-0"
                        style={{ color: palette.hex }}
                      />
                    ) : (
                      <Square className="w-4 h-4 shrink-0 text-neutral-300 dark:text-slate-600" />
                    )}
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: palette.hex }}
                    />
                    <span className="truncate">{palette.shortName}</span>
                  </div>
                  {isPrimaryAnchor && (
                    <span className="text-[10px] font-bold text-[#0284C7] dark:text-sky-400 shrink-0">
                      Utama
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Visualization Toolbar: Period Mode (1 Year vs Multi-Year), Year Picker, Sorting, and Chart Type + Smart Recommendation */}
        <div className="mt-4 p-4 rounded-2xl bg-white dark:bg-slate-900/60 border border-neutral-200/90 dark:border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* 1. Period Mode Toggle + Year Picker */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center p-1 rounded-xl bg-neutral-100 dark:bg-slate-800 border border-neutral-200/80 dark:border-slate-700 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setPeriodViewMode('single_year')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    periodViewMode === 'single_year'
                      ? 'bg-white dark:bg-slate-900 text-[#0284C7] dark:text-sky-400 shadow-2xs'
                      : 'text-neutral-600 dark:text-slate-300 hover:text-[#141414] dark:hover:text-white'
                  }`}
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  <span>1 Tahun (Cross-Section)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPeriodViewMode('multi_year')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    periodViewMode === 'multi_year'
                      ? 'bg-white dark:bg-slate-900 text-[#0284C7] dark:text-sky-400 shadow-2xs'
                      : 'text-neutral-600 dark:text-slate-300 hover:text-[#141414] dark:hover:text-white'
                  }`}
                >
                  <CalendarRange className="w-3.5 h-3.5" />
                  <span>Multi-Tahun (Tren)</span>
                </button>
              </div>

              {periodViewMode === 'single_year' && (
                <CustomDropdown
                  ariaLabel="Pilih tahun perbandingan"
                  value={selectedYear}
                  onChange={(val) => setSelectedYear(val)}
                  className="min-w-[165px]"
                  menuWidthClass="min-w-[180px]"
                  options={[
                    { value: 'LATEST', label: 'Tahun Terbaru' },
                    ...globalAvailableYears.map((yr) => ({
                      value: yr,
                      label: `Tahun ${yr}`,
                    })),
                  ]}
                />
              )}
            </div>

            {/* 2. Sorting & Chart Type Controls */}
            <div className="flex flex-wrap items-center gap-2">
              {periodViewMode === 'single_year' && (
                <div className="inline-flex items-center p-1 rounded-xl bg-neutral-100 dark:bg-slate-800 border border-neutral-200/80 dark:border-slate-700 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setSortOrder('desc')}
                    title="Urutkan dari nilai tertinggi ke terendah"
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      sortOrder === 'desc'
                        ? 'bg-white dark:bg-slate-900 text-[#141414] dark:text-white shadow-2xs'
                        : 'text-neutral-500 dark:text-slate-400 hover:text-[#141414] dark:hover:text-white'
                    }`}
                  >
                    <ArrowDownNarrowWide className="w-3.5 h-3.5" />
                    <span>Tertinggi</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSortOrder('asc')}
                    title="Urutkan dari nilai terendah ke tertinggi"
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      sortOrder === 'asc'
                        ? 'bg-white dark:bg-slate-900 text-[#141414] dark:text-white shadow-2xs'
                        : 'text-neutral-500 dark:text-slate-400 hover:text-[#141414] dark:hover:text-white'
                    }`}
                  >
                    <ArrowUpNarrowWide className="w-3.5 h-3.5" />
                    <span>Terendah</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSortOrder('default')}
                    title="Urutan wilayah default"
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      sortOrder === 'default'
                        ? 'bg-white dark:bg-slate-900 text-[#141414] dark:text-white shadow-2xs'
                        : 'text-neutral-500 dark:text-slate-400 hover:text-[#141414] dark:hover:text-white'
                    }`}
                  >
                    <ListOrdered className="w-3.5 h-3.5" />
                    <span>Default</span>
                  </button>
                </div>
              )}

              {/* Chart Type Selector */}
              {periodViewMode === 'single_year' ? (
                <div className="inline-flex items-center p-1 rounded-xl bg-neutral-100 dark:bg-slate-800 border border-neutral-200/80 dark:border-slate-700 text-xs font-bold">
                  {(
                    [
                      {
                        id: 'horizontal_bar',
                        label: 'Horizontal Bar',
                        icon: BarChart3,
                        rec: true,
                      },
                      {
                        id: 'vertical_bar',
                        label: 'Column',
                        icon: BarChart2,
                        rec: false,
                      },
                      {
                        id: 'lollipop',
                        label: 'Lollipop',
                        icon: GitCommitHorizontal,
                        rec: false,
                      },
                    ] as const
                  ).map((opt) => {
                    const Icon = opt.icon;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSingleChartType(opt.id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                          singleChartType === opt.id
                            ? 'bg-[#0284C7] text-white shadow-2xs'
                            : 'text-neutral-600 dark:text-slate-300 hover:text-[#141414] dark:hover:text-white'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="inline-flex items-center p-1 rounded-xl bg-neutral-100 dark:bg-slate-800 border border-neutral-200/80 dark:border-slate-700 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setMultiChartType('multi_line')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      multiChartType === 'multi_line'
                        ? 'bg-[#0284C7] text-white shadow-2xs'
                        : 'text-neutral-600 dark:text-slate-300 hover:text-[#141414] dark:hover:text-white'
                    }`}
                  >
                    <LineChart className="w-3.5 h-3.5" />
                    <span>Multi-Line Trend</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMultiChartType('grouped_bar')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      multiChartType === 'grouped_bar'
                        ? 'bg-[#0284C7] text-white shadow-2xs'
                        : 'text-neutral-600 dark:text-slate-300 hover:text-[#141414] dark:hover:text-white'
                    }`}
                  >
                    <BarChart2 className="w-3.5 h-3.5" />
                    <span>Grouped Column</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Multi-Year Custom Year Selector Strip (pilih tahun mana saja yang diikutkan) */}
          {periodViewMode === 'multi_year' && globalAvailableYearsAsc.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-neutral-200/70 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-extrabold text-neutral-600 dark:text-slate-300 mr-1">
                  Tahun Diikutkan ({effectiveMultiYears.length}/{globalAvailableYearsAsc.length}):
                </span>
                {globalAvailableYearsAsc.map((yr) => {
                  const isIncluded = effectiveMultiYears.includes(yr);
                  return (
                    <button
                      key={yr}
                      type="button"
                      onClick={() => handleToggleMultiYear(yr)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-mono-tabular font-extrabold border transition-colors cursor-pointer ${
                        isIncluded
                          ? 'bg-[#0284C7] text-white border-[#0284C7] shadow-2xs'
                          : 'bg-neutral-100 dark:bg-slate-800 text-neutral-500 dark:text-slate-400 border-neutral-200 dark:border-slate-700 hover:border-[#0284C7]'
                      }`}
                    >
                      {yr}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-bold">
                <button
                  type="button"
                  onClick={() => setSelectedMultiYears([...globalAvailableYearsAsc])}
                  className="px-2 py-1 rounded-lg bg-neutral-100 dark:bg-slate-800 text-neutral-700 dark:text-slate-200 hover:bg-neutral-200 dark:hover:bg-slate-700 cursor-pointer"
                >
                  Semua
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedMultiYears(globalAvailableYearsAsc.slice(-5))
                  }
                  className="px-2 py-1 rounded-lg bg-neutral-100 dark:bg-slate-800 text-neutral-700 dark:text-slate-200 hover:bg-neutral-200 dark:hover:bg-slate-700 cursor-pointer"
                >
                  5Th Terakhir
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const postCovid = globalAvailableYearsAsc.filter(
                      (y) => parseInt(y, 10) >= 2022
                    );
                    if (postCovid.length > 0) setSelectedMultiYears(postCovid);
                  }}
                  className="px-2 py-1 rounded-lg bg-neutral-100 dark:bg-slate-800 text-neutral-700 dark:text-slate-200 hover:bg-neutral-200 dark:hover:bg-slate-700 cursor-pointer"
                >
                  Pasca-COVID (2022+)
                </button>
              </div>
            </div>
          )}

          {/* Clean 1-Line Visualization Recommendation + Tri-Level Reference Highlight Key */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-neutral-200/70 dark:border-slate-800 text-[11.5px] text-neutral-600 dark:text-slate-300 leading-relaxed">
            <div className="flex items-start gap-2">
              <Info className="w-3.5 h-3.5 text-[#0284C7] dark:text-sky-400 shrink-0 mt-0.5" />
              <span>
                <strong className="text-[#141414] dark:text-white">
                  Rekomendasi Grafik ({chartRecommendation.label}):
                </strong>{' '}
                {chartRecommendation.reason}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0 text-[10.5px] font-extrabold">
              <span className="text-neutral-400 dark:text-slate-500 font-bold">
                Sorotan Acuan:
              </span>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-sky-50 dark:bg-sky-950/60 border border-sky-200/90 dark:border-sky-800 text-[#0284C7] dark:text-sky-300">
                <span className="w-2 h-2 rounded-full bg-[#0284C7]" />
                <span>Kapuas Hulu</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/90 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300">
                <span className="w-2 h-2 rounded-full bg-indigo-600" />
                <span>Prov. Kalbar</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/60 border border-amber-200/90 dark:border-amber-800 text-amber-700 dark:text-amber-300">
                <span className="w-2 h-2 rounded-full bg-amber-600" />
                <span>Nasional</span>
              </span>
            </div>
          </div>
        </div>

        {/* Multi-Region Comparison Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-6">
          {syncedMetrics.map((metric) => {
            const khIndicator = indicators.find(
              (i) =>
                i.region_code === '6108' &&
                i.statistic_id === metric.statistic_id
            );

            const activeRows = buildSingleYearRows(metric);
            const displayYear =
              selectedYear === 'LATEST' ? metric.latestYear : selectedYear;

            const maxRowVal = Math.max(
              ...activeRows.map((r) => r.val),
              0.001
            );
            const minRowVal = Math.min(...activeRows.map((r) => r.val), 0);
            const chartScaleMax = Math.max(maxRowVal * 1.12, metric.maxScale * 0.45);

            const khRow = activeRows.find((r) => r.code === '6108');
            const kbRow = activeRows.find((r) => r.code === '6100');
            const khVal = khRow?.val ?? metric.regionValues['6108'] ?? 0;
            const kbVal = kbRow?.val ?? metric.regionValues['6100'] ?? 0;
            const diffVsKalbar = khVal - kbVal;
            const khVsKalbarSem = evaluateChangeConnotation(
              diffVsKalbar,
              metric.direction_semantics
            );

            // Multi-year series across checked regions filtered by user-selected years
            const filteredMetricYears = metric.availableYears.filter((yr) =>
              effectiveMultiYears.includes(yr)
            );
            const multiYears =
              filteredMetricYears.length > 0
                ? filteredMetricYears
                : metric.availableYears;

            return (
              <div
                key={metric.statistic_id}
                className="bg-gradient-to-b from-white via-white to-[#FAFAFA] dark:from-[#111827] dark:via-[#111827] dark:to-[#0F172A] border border-neutral-200/95 dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4 shadow-[0_4px_0_0_rgba(15,23,42,0.06),0_10px_24px_-6px_rgba(15,23,42,0.08)]"
              >
                {/* Card Header + Per-Chart PNG Download Button */}
                <div className="pb-3 border-b border-neutral-200/80 dark:border-slate-800 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3
                      onClick={() =>
                        khIndicator && onSelectIndicator(khIndicator)
                      }
                      className="text-sm sm:text-base font-extrabold text-[#141414] dark:text-white hover:text-[#0284C7] dark:hover:text-sky-400 cursor-pointer leading-snug"
                    >
                      {metric.title}
                    </h3>
                    <div className="text-[11px] text-neutral-500 dark:text-slate-400 mt-0.5">
                      {periodViewMode === 'single_year' ? (
                        <>
                          Tahun{' '}
                          <strong className="font-mono-tabular text-neutral-700 dark:text-slate-300">
                            {displayYear}
                          </strong>
                        </>
                      ) : (
                        <>
                          Periode{' '}
                          <strong className="font-mono-tabular text-neutral-700 dark:text-slate-300">
                            {multiYears[0]}–{multiYears[multiYears.length - 1]}
                          </strong>
                        </>
                      )}{' '}
                      · Diperbarui: {formatIndonesianDate(metric.releaseDate)} ·{' '}
                      {metric.direction_semantics === 'lower_is_better'
                        ? 'Semakin rendah semakin baik'
                        : metric.direction_semantics === 'neutral'
                        ? 'Netral / angka referensi kontekstual'
                        : 'Semakin tinggi semakin baik'}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const withAi = Boolean(
                        includeAiInCardPng && benchmarkAiAnalysis
                      );
                      const multiSeriesData = checkedRegionCodes.map((code) => {
                        const pal = REGION_COLOR_PALETTE[code];
                        const ym = metric.yearlyByRegion[code] || {};
                        return {
                          code,
                          shortName: pal?.shortName || code,
                          hex: pal?.hex || '#0284C7',
                          values: multiYears.map((yr) =>
                            typeof ym[yr] === 'number' ? ym[yr] : null
                          ),
                        };
                      });

                      downloadRegionalBenchmarkCardPng({
                        statisticId: metric.statistic_id,
                        title: metric.title,
                        unit: metric.unit,
                        decimals: metric.decimals,
                        directionSemantics: metric.direction_semantics,
                        sourceNote: metric.sourceNote,
                        yearMode:
                          periodViewMode === 'single_year' ? '1Y' : 'MULTI',
                        chartType:
                          periodViewMode === 'single_year'
                            ? singleChartType
                            : multiChartType,
                        selectedYear: displayYear,
                        singleYearRows: activeRows.map((r) => ({
                          code: r.code,
                          shortName: r.shortName,
                          hex: r.hex,
                          val: r.val,
                        })),
                        multiYears,
                        multiSeries: multiSeriesData,
                        brandName,
                        subBrand,
                        isDarkMode,
                        includeAiAnalysis: withAi,
                        aiAnalysis: withAi ? benchmarkAiAnalysis : null,
                      });
                      onShowToast?.(
                        withAi
                          ? `PNG HD + Analisis AI diunduh: ${metric.title}`
                          : `PNG HD grafik diunduh: ${metric.title}`
                      );
                    }}
                    title={
                      includeAiInCardPng && benchmarkAiAnalysis
                        ? `Unduh grafik ${metric.title} + Analisis AI (PNG HD)`
                        : `Unduh grafik ${metric.title} (PNG HD)`
                    }
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/60 hover:bg-[#0284C7] text-[#0284C7] dark:text-sky-300 hover:text-white border border-sky-200/90 dark:border-sky-800 text-[11px] font-extrabold transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>PNG</span>
                  </button>
                </div>

                {/* =========================================================
                    MODE A: 1-YEAR CROSS-SECTION CHARTS
                   ========================================================= */}
                {periodViewMode === 'single_year' && (
                  <>
                    {/* A1. HORIZONTAL BAR CHART (Clean, Ranked, Hover Tooltip for YoY & %) */}
                    {singleChartType === 'horizontal_bar' && (
                      <div className="space-y-1.5 relative">
                        {activeRows.map((row, idx) => {
                          const barKey = `${metric.statistic_id}_${row.code}`;
                          const isHovered = hoveredSingleKey === barKey;
                          const triStyle = getWebTriLevelStyle(row.code);
                          const pct = Math.min(
                            100,
                            Math.max(4, (row.val / chartScaleMax) * 100)
                          );
                          const rowSem = evaluateChangeConnotation(
                            row.delta,
                            metric.direction_semantics
                          );
                          const diffRowVsKalbar = row.val - kbVal;

                          return (
                            <div
                              key={row.code}
                              tabIndex={0}
                              onMouseEnter={() => setHoveredSingleKey(barKey)}
                              onMouseLeave={() =>
                                setHoveredSingleKey((prev) =>
                                  prev === barKey ? null : prev
                                )
                              }
                              onFocus={() => setHoveredSingleKey(barKey)}
                              onBlur={() =>
                                setHoveredSingleKey((prev) =>
                                  prev === barKey ? null : prev
                                )
                              }
                              onClick={() =>
                                khIndicator && onSelectIndicator(khIndicator)
                              }
                              className={`relative group grid grid-cols-12 items-center gap-2.5 px-2.5 py-2 rounded-xl transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0284C7] ${
                                triStyle.isHighlighted
                                  ? triStyle.rowClass
                                  : isHovered
                                  ? 'bg-neutral-100/80 dark:bg-slate-800/70'
                                  : 'hover:bg-neutral-50 dark:hover:bg-slate-800/40'
                              }`}
                            >
                              {/* Left Label */}
                              <div className="col-span-4 flex items-center gap-1.5 min-w-0">
                                {sortOrder !== 'default' && (
                                  <span className="text-[10px] font-mono-tabular font-bold text-neutral-400 dark:text-slate-500 w-4 shrink-0">
                                    {idx + 1}
                                  </span>
                                )}
                                <span
                                  className={`text-xs truncate ${triStyle.nameClass}`}
                                >
                                  {row.shortName}
                                </span>
                              </div>

                              {/* Horizontal Bar Track */}
                              <div className="col-span-5 h-3.5 bg-neutral-200/70 dark:bg-slate-800 rounded-r-full rounded-l-xs overflow-hidden">
                                <div
                                  className="h-full rounded-r-full transition-all duration-300"
                                  style={{
                                    width: `${pct}%`,
                                    backgroundColor: row.hex,
                                    opacity:
                                      isHovered || triStyle.isHighlighted
                                        ? 1
                                        : 0.82,
                                  }}
                                />
                              </div>

                              {/* Right Value */}
                              <div
                                className={`col-span-3 text-right font-mono-tabular text-xs font-extrabold whitespace-nowrap ${triStyle.valClass}`}
                              >
                                {row.val
                                  .toFixed(metric.decimals)
                                  .replace('.', ',')}{' '}
                                <span className="text-[10px] font-semibold text-neutral-500 dark:text-slate-400">
                                  {metric.unit}
                                </span>
                              </div>

                              {/* Floating Hover Tooltip with Exact YoY Change & % */}
                              {isHovered && (
                                <div className="pointer-events-none absolute right-2 bottom-full mb-2 z-30 w-64 p-3 rounded-xl bg-[#0F172A] dark:bg-slate-950 text-white border border-slate-700 shadow-xl text-[11px] space-y-1.5">
                                  <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-1.5">
                                    <span className="font-extrabold truncate">
                                      {row.fullName}
                                    </span>
                                    <span className="font-mono-tabular text-sky-400 font-bold shrink-0">
                                      {row.yearUsed}
                                    </span>
                                  </div>

                                  <div className="flex items-center justify-between">
                                    <span className="text-slate-400">Capaian:</span>
                                    <span className="font-mono-tabular font-extrabold text-sm">
                                      {row.val
                                        .toFixed(metric.decimals)
                                        .replace('.', ',')}{' '}
                                      {metric.unit}
                                    </span>
                                  </div>

                                  <div className="flex items-center justify-between">
                                    <span className="text-slate-400">Perubahan YoY:</span>
                                    <span
                                      className={`inline-flex items-center gap-0.5 font-mono-tabular font-extrabold ${
                                        rowSem.isNeutral
                                          ? 'text-sky-300'
                                          : rowSem.isFavorable
                                          ? 'text-emerald-400'
                                          : rowSem.isUnfavorable
                                          ? 'text-rose-400'
                                          : 'text-slate-300'
                                      }`}
                                    >
                                      {rowSem.isUp ? (
                                        <ArrowUpRight className="w-3.5 h-3.5" />
                                      ) : rowSem.isDown ? (
                                        <ArrowDownRight className="w-3.5 h-3.5" />
                                      ) : null}
                                      <span>
                                        {row.delta > 0 ? '+' : ''}
                                        {row.delta
                                          .toFixed(metric.decimals)
                                          .replace('.', ',')}{' '}
                                        {row.deltaPct !== null
                                          ? `(${row.deltaPct > 0 ? '+' : ''}${row.deltaPct
                                              .toFixed(2)
                                              .replace('.', ',')}%)`
                                          : ''}
                                      </span>
                                    </span>
                                  </div>

                                  <div className="flex items-center justify-between text-[10.5px] text-slate-400 pt-0.5 border-t border-slate-800/80">
                                    <span>
                                      {sortOrder !== 'default'
                                        ? `Peringkat #${idx + 1} dari ${activeRows.length}`
                                        : 'Selisih vs Kalbar:'}
                                    </span>
                                    <span className="font-mono-tabular font-semibold text-slate-200">
                                      {row.code === '6100'
                                        ? 'Acuan Provinsi'
                                        : `${diffRowVsKalbar >= 0 ? '+' : ''}${diffRowVsKalbar
                                            .toFixed(metric.decimals)
                                            .replace('.', ',')} vs Kalbar`}
                                    </span>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* A2. VERTICAL COLUMN CHART (1-Year Cross-Section with Hover YoY Tooltip) */}
                    {singleChartType === 'vertical_bar' && (
                      <div className="relative">
                        {(() => {
                          const svgW = 540;
                          const svgH = 240;
                          const padL = 42;
                          const padR = 16;
                          const padT = 26;
                          const padB = 56;
                          const plotW = svgW - padL - padR;
                          const plotH = svgH - padT - padB;
                          const slotW = plotW / Math.max(1, activeRows.length);
                          const barW = Math.min(34, Math.max(10, slotW * 0.62));
                          const hoveredRow = activeRows.find(
                            (r) =>
                              hoveredSingleKey === `${metric.statistic_id}_${r.code}`
                          );

                          return (
                            <>
                              <svg
                                viewBox={`0 0 ${svgW} ${svgH}`}
                                className="w-full h-auto overflow-visible"
                              >
                                {[0, 0.5, 1].map((ratio) => {
                                  const yPos = padT + plotH - ratio * plotH;
                                  const tickVal = ratio * chartScaleMax;
                                  return (
                                    <g key={ratio}>
                                      <line
                                        x1={padL}
                                        y1={yPos}
                                        x2={svgW - padR}
                                        y2={yPos}
                                        stroke="#94A3B8"
                                        strokeOpacity="0.25"
                                        strokeDasharray={ratio === 0 ? undefined : '4 4'}
                                      />
                                      <text
                                        x={padL - 8}
                                        y={yPos + 3.5}
                                        textAnchor="end"
                                        className="fill-neutral-400 dark:fill-slate-500 text-[10px] font-mono-tabular"
                                      >
                                        {tickVal.toFixed(Math.max(2, metric.decimals)).replace('.', ',')}
                                      </text>
                                    </g>
                                  );
                                })}

                                {activeRows.map((row, idx) => {
                                  const barKey = `${metric.statistic_id}_${row.code}`;
                                  const isHovered = hoveredSingleKey === barKey;
                                  const cx = padL + slotW * idx + slotW / 2;
                                  const barH = Math.max(
                                    4,
                                    (row.val / chartScaleMax) * plotH
                                  );
                                  const y = padT + plotH - barH;
                                  const triStyle = getWebTriLevelStyle(row.code);

                                  return (
                                    <g
                                      key={row.code}
                                      onMouseEnter={() => setHoveredSingleKey(barKey)}
                                      onMouseLeave={() =>
                                        setHoveredSingleKey((prev) =>
                                          prev === barKey ? null : prev
                                        )
                                      }
                                      onClick={() =>
                                        khIndicator && onSelectIndicator(khIndicator)
                                      }
                                      className="cursor-pointer"
                                    >
                                      {triStyle.isHighlighted && (
                                        <rect
                                          x={cx - Math.max(barW + 8, slotW * 0.78) / 2}
                                          y={padT - 10}
                                          width={Math.max(barW + 8, slotW * 0.78)}
                                          height={plotH + 14}
                                          rx={7}
                                          fill={triStyle.svgBackdropFill}
                                        />
                                      )}
                                      <rect
                                        x={cx - barW / 2}
                                        y={y}
                                        width={barW}
                                        height={barH}
                                        rx={5}
                                        fill={row.hex}
                                        opacity={
                                          isHovered || triStyle.isHighlighted
                                            ? 1
                                            : 0.8
                                        }
                                      />
                                      <text
                                        x={cx}
                                        y={y - 6}
                                        textAnchor="middle"
                                        className={`text-[9.5px] font-mono-tabular ${
                                          triStyle.isHighlighted
                                            ? triStyle.svgFillClass
                                            : isHovered
                                            ? 'fill-[#0284C7] dark:fill-sky-400 font-extrabold'
                                            : 'fill-neutral-600 dark:fill-slate-300 font-bold'
                                        }`}
                                      >
                                        {row.val
                                          .toFixed(metric.decimals)
                                          .replace('.', ',')}
                                      </text>
                                      <text
                                        x={cx}
                                        y={padT + plotH + 14}
                                        textAnchor="end"
                                        transform={`rotate(-32 ${cx} ${padT + plotH + 14})`}
                                        className={`text-[9.5px] ${triStyle.svgFillClass}`}
                                      >
                                        {row.shortName.slice(0, 12)}
                                      </text>
                                    </g>
                                  );
                                })}
                              </svg>

                              {hoveredRow && (
                                <div className="mt-2 px-3 py-2 rounded-xl bg-[#0F172A] text-white text-[11px] flex flex-wrap items-center justify-between gap-2 border border-slate-700">
                                  <span className="font-extrabold">
                                    {hoveredRow.fullName} ({hoveredRow.yearUsed}):{' '}
                                    <span className="font-mono-tabular text-sky-300">
                                      {hoveredRow.val
                                        .toFixed(metric.decimals)
                                        .replace('.', ',')}{' '}
                                      {metric.unit}
                                    </span>
                                  </span>
                                  <span className="font-mono-tabular font-bold text-slate-200">
                                    YoY: {hoveredRow.delta > 0 ? '+' : ''}
                                    {hoveredRow.delta
                                      .toFixed(metric.decimals)
                                      .replace('.', ',')}{' '}
                                    {hoveredRow.deltaPct !== null
                                      ? `(${hoveredRow.deltaPct > 0 ? '+' : ''}${hoveredRow.deltaPct
                                          .toFixed(2)
                                          .replace('.', ',')}%)`
                                      : ''}
                                  </span>
                                </div>
                              )}
                            </>
                          );
                        })()}
                      </div>
                    )}

                    {/* A3. LOLLIPOP / DOT PLOT (Ideal for tightly clustered metrics like IPM/Gini) */}
                    {singleChartType === 'lollipop' && (
                      <div className="space-y-1.5 relative">
                        {activeRows.map((row, idx) => {
                          const barKey = `${metric.statistic_id}_${row.code}`;
                          const isHovered = hoveredSingleKey === barKey;
                          const triStyle = getWebTriLevelStyle(row.code);
                          const span = Math.max(0.01, maxRowVal - minRowVal * 0.9);
                          const baseFloor = Math.max(0, minRowVal * 0.9);
                          const dotPct = Math.min(
                            96,
                            Math.max(8, ((row.val - baseFloor) / (span * 1.12)) * 100)
                          );
                          const rowSem = evaluateChangeConnotation(
                            row.delta,
                            metric.direction_semantics
                          );

                          return (
                            <div
                              key={row.code}
                              onMouseEnter={() => setHoveredSingleKey(barKey)}
                              onMouseLeave={() =>
                                setHoveredSingleKey((prev) =>
                                  prev === barKey ? null : prev
                                )
                              }
                              onClick={() =>
                                khIndicator && onSelectIndicator(khIndicator)
                              }
                              className={`relative grid grid-cols-12 items-center gap-2.5 px-2.5 py-2 rounded-xl transition-colors cursor-pointer ${
                                triStyle.isHighlighted
                                  ? triStyle.rowClass
                                  : isHovered
                                  ? 'bg-neutral-100/80 dark:bg-slate-800/70'
                                  : ''
                              }`}
                            >
                              <div className="col-span-4 flex items-center gap-1.5 min-w-0">
                                {sortOrder !== 'default' && (
                                  <span className="text-[10px] font-mono-tabular font-bold text-neutral-400 w-4 shrink-0">
                                    {idx + 1}
                                  </span>
                                )}
                                <span
                                  className={`text-xs truncate ${triStyle.nameClass}`}
                                >
                                  {row.shortName}
                                </span>
                              </div>

                              <div className="col-span-5 relative h-4 flex items-center">
                                <div className="w-full h-[2px] bg-neutral-200 dark:bg-slate-700 rounded-full" />
                                <div
                                  className="absolute left-0 h-[3px] rounded-full transition-all duration-300"
                                  style={{
                                    width: `${dotPct}%`,
                                    backgroundColor: row.hex,
                                  }}
                                />
                                <div
                                  className={`absolute rounded-full border-2 border-white dark:border-slate-900 shadow-xs transition-all duration-300 -translate-x-1/2 ${
                                    triStyle.isHighlighted ? 'w-4 h-4' : 'w-3.5 h-3.5'
                                  }`}
                                  style={{
                                    left: `${dotPct}%`,
                                    backgroundColor: row.hex,
                                  }}
                                />
                              </div>

                              <div
                                className={`col-span-3 text-right font-mono-tabular text-xs font-extrabold whitespace-nowrap ${triStyle.valClass}`}
                              >
                                {row.val
                                  .toFixed(metric.decimals)
                                  .replace('.', ',')}{' '}
                                <span className="text-[10px] font-semibold text-neutral-500 dark:text-slate-400">
                                  {metric.unit}
                                </span>
                              </div>

                              {isHovered && (
                                <div className="pointer-events-none absolute right-2 bottom-full mb-2 z-30 w-60 p-2.5 rounded-xl bg-[#0F172A] text-white border border-slate-700 shadow-xl text-[11px] space-y-1">
                                  <div className="font-extrabold">
                                    {row.fullName} ({row.yearUsed})
                                  </div>
                                  <div className="flex items-center justify-between">
                                    <span className="text-slate-400">Perubahan YoY:</span>
                                    <span
                                      className={`font-mono-tabular font-extrabold ${
                                        rowSem.isNeutral
                                          ? 'text-sky-300'
                                          : rowSem.isFavorable
                                          ? 'text-emerald-400'
                                          : rowSem.isUnfavorable
                                          ? 'text-rose-400'
                                          : 'text-slate-200'
                                      }`}
                                    >
                                      {row.delta > 0 ? '+' : ''}
                                      {row.delta
                                        .toFixed(metric.decimals)
                                        .replace('.', ',')}{' '}
                                      {row.deltaPct !== null
                                        ? `(${row.deltaPct > 0 ? '+' : ''}${row.deltaPct
                                            .toFixed(2)
                                            .replace('.', ',')}%)`
                                        : ''}
                                    </span>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}

                {/* =========================================================
                    MODE B: MULTI-YEAR REGIONAL COMPARISON CHARTS
                   ========================================================= */}
                {periodViewMode === 'multi_year' && (
                  <div className="space-y-3">
                    {(() => {
                      const svgW = 540;
                      const svgH = 225;
                      const padL = 46;
                      const padR = 20;
                      const padT = 22;
                      const padB = 34;
                      const plotW = svgW - padL - padR;
                      const plotH = svgH - padT - padB;

                      const allVals: number[] = [];
                      checkedRegionCodes.forEach((code) => {
                        const ym = metric.yearlyByRegion[code] || {};
                        multiYears.forEach((y) => {
                          if (typeof ym[y] === 'number') allVals.push(ym[y]);
                        });
                      });

                      const yMinRaw = allVals.length > 0 ? Math.min(...allVals) : 0;
                      const yMaxRaw = allVals.length > 0 ? Math.max(...allVals) : 10;
                      const yPad = (yMaxRaw - yMinRaw || 1) * 0.14;
                      const yMin =
                        multiChartType === 'grouped_bar'
                          ? Math.min(0, yMinRaw)
                          : yMinRaw - yPad;
                      const yMax = yMaxRaw + yPad;
                      const ySpan = yMax - yMin || 1;

                      const activeHoverYr =
                        hoveredMultiYear?.statId === metric.statistic_id
                          ? hoveredMultiYear.year
                          : multiYears[multiYears.length - 1];

                      return (
                        <>
                          {multiChartType === 'multi_line' ? (
                            <svg
                              viewBox={`0 0 ${svgW} ${svgH}`}
                              className="w-full h-auto overflow-visible"
                            >
                              {[0, 0.5, 1].map((ratio) => {
                                const yPos = padT + plotH - ratio * plotH;
                                const tickVal = yMin + ratio * ySpan;
                                return (
                                  <g key={ratio}>
                                    <line
                                      x1={padL}
                                      y1={yPos}
                                      x2={svgW - padR}
                                      y2={yPos}
                                      stroke="#94A3B8"
                                      strokeOpacity="0.25"
                                      strokeDasharray={ratio === 0 ? undefined : '4 4'}
                                    />
                                    <text
                                      x={padL - 8}
                                      y={yPos + 3.5}
                                      textAnchor="end"
                                      className="fill-neutral-400 dark:fill-slate-500 text-[10px] font-mono-tabular"
                                    >
                                      {tickVal.toFixed(Math.max(2, metric.decimals)).replace('.', ',')}
                                    </text>
                                  </g>
                                );
                              })}

                              {/* Hoverable Year Columns */}
                              {multiYears.map((yr, yi) => {
                                const x =
                                  multiYears.length > 1
                                    ? padL + (yi / (multiYears.length - 1)) * plotW
                                    : padL + plotW / 2;
                                const isActiveYr = yr === activeHoverYr;
                                return (
                                  <g
                                    key={yr}
                                    onMouseEnter={() =>
                                      setHoveredMultiYear({
                                        statId: metric.statistic_id,
                                        year: yr,
                                      })
                                    }
                                    className="cursor-pointer"
                                  >
                                    {isActiveYr && (
                                      <line
                                        x1={x}
                                        y1={padT}
                                        x2={x}
                                        y2={padT + plotH}
                                        stroke="#0284C7"
                                        strokeOpacity="0.45"
                                        strokeDasharray="3 3"
                                      />
                                    )}
                                    <rect
                                      x={x - Math.max(20, plotW / (multiYears.length * 2))}
                                      y={padT}
                                      width={Math.max(40, plotW / multiYears.length)}
                                      height={plotH + 26}
                                      fill="transparent"
                                    />
                                    <text
                                      x={x}
                                      y={padT + plotH + 20}
                                      textAnchor="middle"
                                      className={`text-[10.5px] font-mono-tabular ${
                                        isActiveYr
                                          ? 'fill-[#0284C7] dark:fill-sky-400 font-extrabold'
                                          : 'fill-neutral-500 dark:fill-slate-400 font-semibold'
                                      }`}
                                    >
                                      {yr}
                                    </text>
                                  </g>
                                );
                              })}

                              {/* Region Trend Lines */}
                              {checkedRegionCodes.map((code) => {
                                const pal = REGION_COLOR_PALETTE[code];
                                const ym = metric.yearlyByRegion[code] || {};
                                const pts = multiYears
                                  .map((yr, yi) => {
                                    const v = ym[yr];
                                    if (typeof v !== 'number') return null;
                                    const x =
                                      multiYears.length > 1
                                        ? padL + (yi / (multiYears.length - 1)) * plotW
                                        : padL + plotW / 2;
                                    const y =
                                      padT + plotH - ((v - yMin) / ySpan) * plotH;
                                    return { x, y, yr, v };
                                  })
                                  .filter(
                                    (p): p is { x: number; y: number; yr: string; v: number } =>
                                      p !== null
                                  );

                                if (pts.length === 0) return null;
                                const isKh = code === '6108';
                                const isProv = code === '6100';
                                const isNas = code === '0000';
                                const isRef = isKh || isProv || isNas;
                                const pathD = pts
                                  .map(
                                    (p, idx) =>
                                      `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`
                                  )
                                  .join(' ');

                                return (
                                  <g key={code} className="pointer-events-none">
                                    {pts.length > 1 && (
                                      <path
                                        d={pathD}
                                        fill="none"
                                        stroke={pal?.hex || '#0284C7'}
                                        strokeWidth={
                                          isKh ? 3.2 : isRef ? 2.6 : 1.9
                                        }
                                        strokeOpacity={isRef ? 1 : 0.72}
                                        strokeDasharray={
                                          isNas ? '6 4' : undefined
                                        }
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                      />
                                    )}
                                    {pts.map((p) => (
                                      <circle
                                        key={p.yr}
                                        cx={p.x}
                                        cy={p.y}
                                        r={
                                          p.yr === activeHoverYr
                                            ? isKh
                                              ? 5.5
                                              : isRef
                                              ? 5
                                              : 4.2
                                            : isKh
                                            ? 3.6
                                            : isRef
                                            ? 3.2
                                            : 2.4
                                        }
                                        fill="#FFFFFF"
                                        stroke={pal?.hex || '#0284C7'}
                                        strokeWidth={isRef ? 2.5 : 1.9}
                                      />
                                    ))}
                                  </g>
                                );
                              })}
                            </svg>
                          ) : (
                            /* Grouped Multi-Year Bar Chart */
                            <svg
                              viewBox={`0 0 ${svgW} ${svgH}`}
                              className="w-full h-auto overflow-visible"
                            >
                              {[0, 0.5, 1].map((ratio) => {
                                const yPos = padT + plotH - ratio * plotH;
                                const tickVal = yMin + ratio * ySpan;
                                return (
                                  <g key={ratio}>
                                    <line
                                      x1={padL}
                                      y1={yPos}
                                      x2={svgW - padR}
                                      y2={yPos}
                                      stroke="#94A3B8"
                                      strokeOpacity="0.25"
                                      strokeDasharray={ratio === 0 ? undefined : '4 4'}
                                    />
                                    <text
                                      x={padL - 8}
                                      y={yPos + 3.5}
                                      textAnchor="end"
                                      className="fill-neutral-400 dark:fill-slate-500 text-[10px] font-mono-tabular"
                                    >
                                      {tickVal.toFixed(Math.max(2, metric.decimals)).replace('.', ',')}
                                    </text>
                                  </g>
                                );
                              })}

                              {multiYears.map((yr, yi) => {
                                const groupW = plotW / Math.max(1, multiYears.length);
                                const gx = padL + yi * groupW;
                                const innerPad = 6;
                                const usableW = Math.max(8, groupW - innerPad * 2);
                                const subW = Math.max(
                                  3,
                                  Math.min(18, usableW / Math.max(1, checkedRegionCodes.length) - 2)
                                );
                                const totalBarsW =
                                  checkedRegionCodes.length * (subW + 2) - 2;
                                const startX = gx + (groupW - totalBarsW) / 2;
                                const isActiveYr = yr === activeHoverYr;

                                return (
                                  <g
                                    key={yr}
                                    onMouseEnter={() =>
                                      setHoveredMultiYear({
                                        statId: metric.statistic_id,
                                        year: yr,
                                      })
                                    }
                                    className="cursor-pointer"
                                  >
                                    {checkedRegionCodes.map((code, ci) => {
                                      const pal = REGION_COLOR_PALETTE[code];
                                      const v = metric.yearlyByRegion[code]?.[yr];
                                      if (typeof v !== 'number') return null;
                                      const barH = Math.max(
                                        3,
                                        ((v - yMin) / ySpan) * plotH
                                      );
                                      const bx = startX + ci * (subW + 2);
                                      const by = padT + plotH - barH;
                                        const isRef =
                                          code === '6108' ||
                                          code === '6100' ||
                                          code === '0000';
                                        return (
                                          <rect
                                            key={code}
                                            x={bx}
                                            y={by}
                                            width={subW}
                                            height={barH}
                                            rx={2.5}
                                            fill={pal?.hex || '#0284C7'}
                                            stroke={
                                              isRef
                                                ? isDarkMode
                                                  ? '#F8FAFC'
                                                  : '#0F172A'
                                                : undefined
                                            }
                                            strokeWidth={isRef ? 0.75 : 0}
                                            opacity={
                                              isActiveYr || isRef ? 1 : 0.68
                                            }
                                          />
                                        );
                                      })}
                                    <text
                                      x={gx + groupW / 2}
                                      y={padT + plotH + 20}
                                      textAnchor="middle"
                                      className={`text-[10.5px] font-mono-tabular ${
                                        isActiveYr
                                          ? 'fill-[#0284C7] dark:fill-sky-400 font-extrabold'
                                          : 'fill-neutral-500 dark:fill-slate-400 font-semibold'
                                      }`}
                                    >
                                      {yr}
                                    </text>
                                  </g>
                                );
                              })}
                            </svg>
                          )}

                          {/* Interactive Year Inspection Strip below Multi-Year Chart */}
                          <div className="p-3 rounded-xl bg-[#F8FAFC] dark:bg-slate-900/80 border border-neutral-200/80 dark:border-slate-800 space-y-1.5">
                            <div className="flex items-center justify-between text-[11px] font-extrabold text-neutral-600 dark:text-slate-300">
                              <span>
                                Ringkasan Tahun{' '}
                                <span className="font-mono-tabular text-[#0284C7] dark:text-sky-400">
                                  {activeHoverYr}
                                </span>{' '}
                                (arahkan kursor ke tahun lain pada grafik)
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-[11px]">
                              {checkedRegionCodes.map((code) => {
                                const pal = REGION_COLOR_PALETTE[code];
                                const triStyle = getWebTriLevelStyle(code);
                                const ym = metric.yearlyByRegion[code] || {};
                                const v = ym[activeHoverYr];
                                const prevV =
                                  ym[String(parseInt(activeHoverYr, 10) - 1)];
                                const diff =
                                  typeof v === 'number' && typeof prevV === 'number'
                                    ? v - prevV
                                    : null;
                                return (
                                  <div
                                    key={code}
                                    className={`inline-flex items-center gap-1.5 ${triStyle.chipClass}`}
                                  >
                                    <span
                                      className="w-2 h-2 rounded-full shrink-0"
                                      style={{ backgroundColor: pal?.hex || '#0284C7' }}
                                    />
                                    <span className={triStyle.nameClass}>
                                      {pal?.shortName || code}:
                                    </span>
                                    <span
                                      className={`font-mono-tabular font-extrabold ${triStyle.valClass}`}
                                    >
                                      {typeof v === 'number'
                                        ? `${v.toFixed(metric.decimals).replace('.', ',')} ${metric.unit}`
                                        : '—'}
                                    </span>
                                    {diff !== null && (
                                      <span className="font-mono-tabular text-[10px] text-neutral-500 dark:text-slate-400">
                                        ({diff > 0 ? '+' : ''}
                                        {diff.toFixed(metric.decimals).replace('.', ',')})
                                      </span>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </>
                      );
                    })()}
                  </div>
                )}

                {/* Card Verdict Footer */}
                <div className="pt-3 border-t border-neutral-200/80 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                  <span
                    className={`font-bold ${
                      khVsKalbarSem.isNeutral
                        ? 'text-slate-700 dark:text-sky-300'
                        : khVsKalbarSem.isFavorable
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    Kapuas Hulu (
                    {khVal.toFixed(metric.decimals).replace('.', ',')}{' '}
                    {metric.unit}){' '}
                    {diffVsKalbar >= 0
                      ? `+${diffVsKalbar.toFixed(metric.decimals).replace('.', ',')}`
                      : diffVsKalbar.toFixed(metric.decimals).replace('.', ',')}{' '}
                    vs Prov. Kalbar (
                    {kbVal.toFixed(metric.decimals).replace('.', ',')})
                  </span>
                  <span className="text-[11px] text-neutral-400 dark:text-slate-500 truncate max-w-[180px]">
                    {metric.sourceNote}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Interactive Indicator Picker for Regional AI Analysis */}
        <div className="mt-6 p-4 rounded-2xl bg-[#F8FAFC] dark:bg-slate-900/90 border border-neutral-200/90 dark:border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs sm:text-sm font-extrabold text-[#141414] dark:text-white">
                Pilih Indikator untuk Analisis AI Lintas Wilayah ({activeAiMetrics.length} Indikator · {checkedRegionCodes.length} Wilayah)
              </h3>
              <p className="text-[11px] text-neutral-500 dark:text-slate-400 mt-0.5">
                Tentukan indikator yang ingin dibedah AI bersama daftar kabupaten/kota yang Anda ceklis di atas.
              </p>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() =>
                  setSelectedAiStatIds(syncedMetrics.map((m) => m.statistic_id))
                }
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-neutral-200 dark:border-slate-700 text-neutral-700 dark:text-slate-200 hover:border-[#0284C7] cursor-pointer"
              >
                Pilih Semua ({syncedMetrics.length})
              </button>
              <button
                type="button"
                onClick={() =>
                  setSelectedAiStatIds(
                    syncedMetrics[0] ? [syncedMetrics[0].statistic_id] : []
                  )
                }
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-neutral-200 dark:border-slate-700 text-neutral-700 dark:text-slate-200 hover:border-[#0284C7] cursor-pointer"
              >
                Fokus 1 Indikator
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {syncedMetrics.map((metric) => {
              const isSelected = selectedAiStatIds.includes(metric.statistic_id);
              return (
                <button
                  key={metric.statistic_id}
                  type="button"
                  onClick={() => handleToggleAiIndicator(metric.statistic_id)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-left text-xs font-bold transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-sky-50/90 dark:bg-sky-950/50 border-[#0284C7] text-[#141414] dark:text-white'
                      : 'bg-white dark:bg-slate-800/60 border-neutral-200 dark:border-slate-700 text-neutral-500 dark:text-slate-400 hover:text-[#141414] dark:hover:text-slate-200'
                  }`}
                >
                  {isSelected ? (
                    <CheckSquare className="w-4 h-4 text-[#0284C7] dark:text-sky-400 shrink-0" />
                  ) : (
                    <Square className="w-4 h-4 text-neutral-300 dark:text-slate-600 shrink-0" />
                  )}
                  <span className="truncate">{metric.title}</span>
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <label
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-[11px] font-bold transition-colors select-none ${
                benchmarkAiAnalysis
                  ? 'bg-sky-50/90 dark:bg-sky-950/50 border-sky-200 dark:border-sky-800 text-[#0284C7] dark:text-sky-300 cursor-pointer'
                  : 'bg-white dark:bg-slate-800/60 border-neutral-200 dark:border-slate-700 text-neutral-400 dark:text-slate-500 cursor-not-allowed'
              }`}
            >
              <input
                type="checkbox"
                checked={Boolean(includeAiInCardPng && benchmarkAiAnalysis)}
                disabled={!benchmarkAiAnalysis}
                onChange={(e) => setIncludeAiInCardPng(e.target.checked)}
                className="accent-[#0284C7] w-3.5 h-3.5 rounded cursor-pointer disabled:cursor-not-allowed"
              />
              <span>
                Sertakan Analisis AI saat mengunduh PNG satuan grafik wilayah di atas
              </span>
            </label>
          </div>
        </div>

        {/* Embedded AI Analisator Panel in Perbandingan Wilayah */}
        <AiChartAnalyzerPanel
          contextType="regional_benchmark"
          title={
            activeAiMetrics.length === 1
              ? `Komparasi ${activeAiMetrics[0].title} Lintas Wilayah`
              : `Komparasi ${activeAiMetrics.map((m) => m.title).join(', ')}`
          }
          subtitle={`${checkedRegionCodes.length} Wilayah Dipilih · Mode ${
            periodViewMode === 'single_year'
              ? `1 Tahun (${selectedYear === 'LATEST' ? activeAiMetrics[0]?.latestYear || '2025' : selectedYear})`
              : `Multi-Tahun (${effectiveMultiYears[0] || ''}–${effectiveMultiYears[effectiveMultiYears.length - 1] || ''})`
          }`}
          unit={
            activeAiMetrics.length === 1
              ? activeAiMetrics[0].unit
              : activeAiMetrics.map((m) => m.unit).join(', ')
          }
          directionSemantics={
            activeAiMetrics.length === 1
              ? activeAiMetrics[0].direction_semantics
              : 'higher_is_better'
          }
          selectedYear={
            selectedYear === 'LATEST'
              ? activeAiMetrics[0]?.latestYear || '2025'
              : selectedYear
          }
          seriesSummary={`Analisis perbandingan ${activeAiMetrics.length} indikator terpilih (${activeAiMetrics.map((m) => m.title).join(', ')}) pada ${checkedRegionCodes.length} wilayah: ${checkedRegionCodes.map((c) => REGION_COLOR_PALETTE[c]?.shortName || c).join(', ')}.`}
          regionsSummary={aiBenchmarkSummary}
          officialNotes={Array.from(
            new Set(activeAiMetrics.map((m) => m.sourceNote))
          ).join(' · ')}
          onAnalysisChange={(res) => {
            setBenchmarkAiAnalysis(res);
            if (res) setIncludeAiInCardPng(true);
          }}
        />
      </div>
    </section>
  );
};
