import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarClock,
  Clock,
  Download,
  FileText,
  Minus,
  Pause,
  Play,
  Sparkles,
} from 'lucide-react';
import {
  KALBAR_MULTI_REGION_BENCHMARKS,
  REGION_COLOR_PALETTE,
} from '../data/kapuasHulu6108Data';
import { AiChartAnalysisResult, StrategicIndicator } from '../types';
import {
  evaluateChangeConnotation,
  formatIndonesianDate,
} from '../utils/dateUtils';
import { downloadCorrelationTrendPng } from '../utils/exportUtils';
import { AiChartAnalyzerPanel } from './AiChartAnalyzerPanel';
import { CustomDropdown, DropdownOption } from './CustomDropdown';

interface GapminderExplorerSectionProps {
  indicators: StrategicIndicator[];
  brandName?: string;
  subBrand?: string;
  isDarkMode?: boolean;
  onShowToast?: (message: string) => void;
  onSelectIndicator: (indicator: StrategicIndicator) => void;
}

interface CorrelationPreset {
  id: string;
  label: string;
  primaryId: string;
  secondaryId: string;
  insight: string;
}

type TimeRangeFilter = '5Y' | '10Y' | 'ALL';

const CORRELATION_PRESETS: CorrelationPreset[] = [
  {
    id: 'growth_vs_poverty',
    label: 'Pertumbuhan Ekonomi vs Kemiskinan',
    primaryId: 'kh_6108_pertumbuhan_ekonomi',
    secondaryId: 'kh_6108_kemiskinan',
    insight:
      'Korelasi terbalik yang sehat: akselerasi laju PDRB Kapuas Hulu (menuju 4,77%) berjalan seiring penurunan persentase penduduk miskin dari 7,52% ke 6,16%.',
  },
  {
    id: 'ipm_vs_spending',
    label: 'IPM vs Pengeluaran Per Kapita',
    primaryId: 'kh_6108_ipm',
    secondaryId: 'kh_6108_pengeluaran_perkapita',
    insight:
      'Korelasi positif kuat: kenaikan daya beli riil masyarakat ke Rp9,84 juta/tahun menjadi pendorong langsung peningkatan IPM Kapuas Hulu ke 68,58 poin.',
  },
  {
    id: 'growth_vs_tpt',
    label: 'Pertumbuhan Ekonomi vs Pengangguran (TPT)',
    primaryId: 'kh_6108_pertumbuhan_ekonomi',
    secondaryId: 'kh_6108_tpt',
    insight:
      'Ekspansi sektor pertanian, perikanan air tawar, dan perdagangan lintas batas menekan Tingkat Pengangguran Terbuka turun konsisten ke 2,84%.',
  },
  {
    id: 'fishery_vs_pdrb',
    label: 'Produksi Perikanan vs Total PDRB',
    primaryId: 'kh_6108_perikanan_air_tawar',
    secondaryId: 'kh_6108_pdrb_adhb_total',
    insight:
      'Produksi perikanan ekosistem Danau Sentarum dan Sungai Kapuas (46,85 ribu ton) berkorelasi erat dengan ekspansi nilai tambah PDRB daerah (Rp15,75 triliun).',
  },
];

function buildSmoothCubicPath(pts: { x: number; y: number }[]): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const cpx1 = p0.x + (p1.x - p0.x) * 0.45;
    const cpy1 = p0.y;
    const cpx2 = p0.x + (p1.x - p0.x) * 0.55;
    const cpy2 = p1.y;
    d += ` C ${cpx1.toFixed(1)} ${cpy1.toFixed(1)}, ${cpx2.toFixed(1)} ${cpy2.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

function computePearsonCorrelation(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  if (n < 2) return 0;
  const sliceA = a.slice(0, n);
  const sliceB = b.slice(0, n);
  const meanA = sliceA.reduce((s, v) => s + v, 0) / n;
  const meanB = sliceB.reduce((s, v) => s + v, 0) / n;
  let num = 0;
  let denA = 0;
  let denB = 0;
  for (let i = 0; i < n; i++) {
    const da = sliceA[i] - meanA;
    const db = sliceB[i] - meanB;
    num += da * db;
    denA += da * da;
    denB += db * db;
  }
  const den = Math.sqrt(denA * denB);
  return den === 0 ? 0 : num / den;
}

export const GapminderExplorerSection: React.FC<
  GapminderExplorerSectionProps
> = ({
  indicators,
  brandName = 'BLINDSPOT',
  subBrand = "Revealing the facts you didn't see coming.",
  isDarkMode,
  onShowToast,
  onSelectIndicator,
}) => {
  const [primaryId, setPrimaryId] = useState<string>(
    'kh_6108_pertumbuhan_ekonomi'
  );
  const [secondaryId, setSecondaryId] = useState<string>('kh_6108_kemiskinan');
  const [timeRange, setTimeRange] = useState<TimeRangeFilter>('ALL');
  const [animProgress, setAnimProgress] = useState<number>(5);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [trendAiAnalysis, setTrendAiAnalysis] =
    useState<AiChartAnalysisResult | null>(null);
  const [includeAiInPng, setIncludeAiInPng] = useState<boolean>(true);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (indicators.length > 0 && !indicators.some((i) => i.id === primaryId)) {
      setPrimaryId(indicators[0].id);
    }
    if (
      indicators.length > 1 &&
      !indicators.some((i) => i.id === secondaryId)
    ) {
      setSecondaryId(indicators[1].id);
    } else if (indicators.length === 1) {
      setSecondaryId(indicators[0].id);
    }
  }, [indicators, primaryId, secondaryId]);

  const primaryInd =
    indicators.find((i) => i.id === primaryId) || indicators[0];
  const secondaryInd =
    indicators.find((i) => i.id === secondaryId) ||
    indicators[1] ||
    indicators[0];

  // Point 8: Slice series according to TimeRangeFilter ('5Y' | '10Y' | 'ALL')
  const { years, valsA, valsB } = useMemo(() => {
    if (!primaryInd || !secondaryInd) {
      return { years: [], valsA: [], valsB: [] };
    }
    const rawYears = primaryInd.historical_years;
    const rawA = primaryInd.historical_values;
    const rawB = secondaryInd.historical_values;
    const len = Math.min(rawYears.length, rawA.length, rawB.length);
    const maxCount =
      timeRange === '5Y' ? 5 : timeRange === '10Y' ? 10 : len;
    const startIdx = Math.max(0, len - maxCount);

    return {
      years: rawYears.slice(startIdx, len),
      valsA: rawA.slice(startIdx, len),
      valsB: rawB.slice(startIdx, len),
    };
  }, [primaryInd, secondaryInd, timeRange]);

  const maxIdx = Math.max(0, years.length - 1);

  useEffect(() => {
    setAnimProgress(maxIdx);
    setIsPlaying(false);
  }, [maxIdx, primaryId, secondaryId, timeRange]);

  // 60fps smooth requestAnimationFrame correlation animation, snapping to exact discrete year when stopped
  useEffect(() => {
    if (!isPlaying) return;
    if (maxIdx <= 0) {
      setIsPlaying(false);
      return;
    }

    let lastTime = performance.now();
    const durationMs = 2800;

    const tick = (now: number) => {
      const dt = now - lastTime;
      lastTime = now;
      setAnimProgress((prev) => {
        const next = prev + (dt / durationMs) * maxIdx;
        if (next >= maxIdx) {
          setIsPlaying(false);
          return maxIdx;
        }
        return next;
      });
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, maxIdx]);

  const dropdownOptions: DropdownOption[] = useMemo(
    () =>
      indicators.map((ind) => ({
        value: ind.id,
        label: ind.name,
        sublabel: `${ind.region_name} · ${ind.unit}`,
      })),
    [indicators]
  );

  if (!primaryInd || !secondaryInd || years.length === 0) return null;

  // Discrete year index (0..maxIdx)
  const safeIdx = Math.min(maxIdx, Math.max(0, Math.round(animProgress)));
  const activeYearLabel = years[safeIdx] || primaryInd.year;

  // Dual-Axis 1-Canvas SVG Geometry with inset vertical curve band so nodes & pills NEVER touch the X-axis
  const svgW = 880;
  const svgH = 380;
  const padL = 72;
  const padR = 72;
  const padT = 46;
  const padB = 58;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const areaBaseY = padT + plotH;

  const curveTopY = padT + 18;
  const curveBottomY = areaBaseY - 34;
  const curveSpanH = Math.max(40, curveBottomY - curveTopY);

  const minA = Math.min(...valsA);
  const maxA = Math.max(...valsA);
  const spanA = maxA - minA || 1;
  const minIdxA = valsA.indexOf(minA);
  const maxIdxA = valsA.indexOf(maxA);

  const minB = Math.min(...valsB);
  const maxB = Math.max(...valsB);
  const spanB = maxB - minB || 1;
  const minIdxB = valsB.indexOf(minB);
  const maxIdxB = valsB.indexOf(maxB);

  const pointsA = valsA.map((v, idx) => {
    const x =
      valsA.length > 1
        ? padL + (idx / (valsA.length - 1)) * plotW
        : padL + plotW / 2;
    const y = curveBottomY - ((v - minA) / spanA) * curveSpanH;
    return { x, y, val: v, year: years[idx] || String(idx + 1) };
  });

  const pointsB = valsB.map((v, idx) => {
    const x =
      valsB.length > 1
        ? padL + (idx / (valsB.length - 1)) * plotW
        : padL + plotW / 2;
    const y = curveBottomY - ((v - minB) / spanB) * curveSpanH;
    return { x, y, val: v, year: years[idx] || String(idx + 1) };
  });

  const fullPathA = buildSmoothCubicPath(pointsA);
  const fullPathB = buildSmoothCubicPath(pointsB);

  const fullAreaPathA =
    pointsA.length > 1
      ? `${fullPathA} L ${pointsA[pointsA.length - 1].x.toFixed(1)} ${areaBaseY} L ${pointsA[0].x.toFixed(1)} ${areaBaseY} Z`
      : '';

  const effectiveProgress = isPlaying ? animProgress : safeIdx;
  const progressRatio =
    maxIdx > 0 ? Math.min(1, Math.max(0, effectiveProgress / maxIdx)) : 1;
  const revealClipWidth = padL + progressRatio * plotW + 28;

  const pearsonR = computePearsonCorrelation(valsA, valsB);
  const activePreset = CORRELATION_PRESETS.find(
    (p) =>
      (p.primaryId === primaryInd.id && p.secondaryId === secondaryInd.id) ||
      (p.primaryId === secondaryInd.id && p.secondaryId === primaryInd.id)
  );

  const curPtA = pointsA[safeIdx] || pointsA[pointsA.length - 1];
  const curPtB =
    pointsB[Math.min(safeIdx, pointsB.length - 1)] ||
    pointsB[pointsB.length - 1];

  // Compute YoY change at active selected year for Card 1 & Card 2 + semantic connotation
  const prevIdxA = Math.max(0, safeIdx - 1);
  const diffYoYA = curPtA ? curPtA.val - (pointsA[prevIdxA]?.val ?? curPtA.val) : 0;
  const diffTotalA = curPtA ? curPtA.val - (pointsA[0]?.val ?? curPtA.val) : 0;
  const pctRangeA = curPtA ? Math.round(((curPtA.val - minA) / spanA) * 100) : 100;
  const semA = evaluateChangeConnotation(
    diffYoYA,
    primaryInd.direction_semantics
  );

  const safeIdxB = Math.min(safeIdx, pointsB.length - 1);
  const prevIdxB = Math.max(0, safeIdxB - 1);
  const diffYoYB = curPtB ? curPtB.val - (pointsB[prevIdxB]?.val ?? curPtB.val) : 0;
  const diffTotalB = curPtB ? curPtB.val - (pointsB[0]?.val ?? curPtB.val) : 0;
  const pctRangeB = curPtB ? Math.round(((curPtB.val - minB) / spanB) * 100) : 100;
  const semB = evaluateChangeConnotation(
    diffYoYB,
    secondaryInd.direction_semantics
  );

  const correlationStrengthLabel =
    Math.abs(pearsonR) >= 0.7
      ? pearsonR < 0
        ? 'Korelasi Terbalik Kuat'
        : 'Korelasi Positif Kuat'
      : Math.abs(pearsonR) >= 0.4
      ? 'Korelasi Moderat'
      : 'Korelasi Lemah';

  const timeWindowLabel =
    timeRange === '5Y'
      ? '5 Tahun Terakhir'
      : timeRange === '10Y'
      ? '10 Tahun Terakhir'
      : 'Semua Periode';

  const handleExportTrendPng = () => {
    const withAi = Boolean(includeAiInPng && trendAiAnalysis);
    downloadCorrelationTrendPng({
      primaryInd,
      secondaryInd,
      years,
      valsA,
      valsB,
      selectedIdx: safeIdx,
      pearsonR,
      brandName,
      subBrand,
      timeWindowLabel,
      isDarkMode,
      includeAiAnalysis: withAi,
      aiAnalysis: withAi ? trendAiAnalysis : null,
    });
    onShowToast?.(
      withAi
        ? 'PNG HD Tren Korelasi + Analisis AI diunduh.'
        : 'PNG HD Tren Korelasi diunduh.'
    );
  };

  // Point 8: Smart Label Decimation for Long Time-Series
  const isLongSeries = pointsA.length > 6;

  return (
    <section className="space-y-6">
      <div className="bg-white dark:bg-[#111827] border border-neutral-200/95 dark:border-slate-800 rounded-3xl p-6 shadow-[0_4px_0_0_rgba(15,23,42,0.05),0_12px_28px_-6px_rgba(15,23,42,0.07)]">
        {/* Top Bar: Title + Time Range Filter (Point 8) + Correlation Index + PNG Export (Point 1) */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-neutral-200/80 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="inline-block w-2.5 h-6 rounded-full bg-[#0284C7] shrink-0" />
              <h2 className="text-base sm:text-lg font-extrabold text-[#141414] dark:text-white">
                Kanvas Korelasi Deret Waktu ({years[0]}–{years[years.length - 1]})
              </h2>
            </div>
            <p className="text-xs text-neutral-500 dark:text-slate-400 mt-1 pl-5">
              Bandingkan dua indikator dalam satu kanvas waktu untuk menguji hubungan sebab-akibat pembangunan daerah.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Point 8: Long Time-Series Range Filter (5Th / 10Th / Semua) */}
            <div className="inline-flex items-center bg-neutral-100 dark:bg-slate-800/90 p-1 rounded-xl border border-neutral-200/80 dark:border-slate-700 text-xs font-bold">
              <Clock className="w-3.5 h-3.5 text-[#0284C7] ml-2 mr-1.5 shrink-0" />
              {(
                [
                  { id: '5Y', label: '5 Tahun' },
                  { id: '10Y', label: '10 Tahun' },
                  { id: 'ALL', label: 'Semua' },
                ] as { id: TimeRangeFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTimeRange(tab.id)}
                  className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                    timeRange === tab.id
                      ? 'bg-[#0284C7] text-white shadow-2xs'
                      : 'text-neutral-600 dark:text-slate-300 hover:text-[#141414] dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/60 border border-sky-200/80 dark:border-sky-800 text-xs font-mono-tabular">
              <span className="font-semibold text-neutral-600 dark:text-slate-300">
                Korelasi (r):
              </span>
              <span className="font-extrabold text-[#0284C7] dark:text-sky-400 text-sm">
                {pearsonR >= 0 ? `+${pearsonR.toFixed(2)}` : pearsonR.toFixed(2)}
              </span>
            </div>

            {/* Export Eksplorasi Tren to PNG + Optional Include AI Toggle */}
            <div className="inline-flex flex-wrap items-center gap-2">
              <label
                title={
                  trendAiAnalysis
                    ? 'Centang untuk mencetak kartu Analisis AI di dalam gambar PNG'
                    : 'Klik tombol Analisis AI di bawah terlebih dahulu untuk menyertakan analisis AI di PNG'
                }
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[11px] font-bold transition-colors select-none ${
                  trendAiAnalysis
                    ? 'bg-sky-50/90 dark:bg-sky-950/50 border-sky-200 dark:border-sky-800 text-[#0284C7] dark:text-sky-300 cursor-pointer'
                    : 'bg-neutral-50 dark:bg-slate-800/70 border-neutral-200 dark:border-slate-700 text-neutral-400 dark:text-slate-500 cursor-not-allowed'
                }`}
              >
                <input
                  type="checkbox"
                  checked={Boolean(includeAiInPng && trendAiAnalysis)}
                  disabled={!trendAiAnalysis}
                  onChange={(e) => setIncludeAiInPng(e.target.checked)}
                  className="accent-[#0284C7] w-3.5 h-3.5 rounded cursor-pointer disabled:cursor-not-allowed"
                />
                <span>Sertakan Analisis AI</span>
              </label>

              <button
                type="button"
                onClick={handleExportTrendPng}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-[#0284C7] hover:bg-sky-700 transition-colors cursor-pointer whitespace-nowrap shadow-[0_3px_0_0_rgba(3,105,161,0.35)]"
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  {includeAiInPng && trendAiAnalysis
                    ? 'Unduh PNG + AI'
                    : 'Unduh PNG Tren'}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Quick Relevant Correlation Presets */}
        <div className="pt-4">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-neutral-400 dark:text-slate-500 mb-2">
            <Sparkles className="w-3.5 h-3.5 text-[#0284C7]" />
            <span>Pilih Cepat Korelasi Indikator Relevan:</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {CORRELATION_PRESETS.map((preset) => {
              const isPresetActive =
                primaryInd.id === preset.primaryId &&
                secondaryInd.id === preset.secondaryId;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    if (indicators.some((i) => i.id === preset.primaryId)) {
                      setPrimaryId(preset.primaryId);
                    }
                    if (indicators.some((i) => i.id === preset.secondaryId)) {
                      setSecondaryId(preset.secondaryId);
                    }
                    setIsPlaying(false);
                    setAnimProgress(maxIdx);
                  }}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    isPresetActive
                      ? 'bg-[#0284C7] text-white shadow-xs'
                      : 'bg-neutral-100/90 dark:bg-slate-800 text-neutral-700 dark:text-slate-300 hover:bg-neutral-200/80 dark:hover:bg-slate-700'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom Rounded Dropdown Selectors & Discrete Year Scrubber */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-5 items-end">
          <div className="lg:col-span-4">
            <label className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#0284C7] dark:text-sky-400 mb-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#0284C7]" />
              <span>Sumbu Kiri (Indikator A)</span>
            </label>
            <CustomDropdown
              value={primaryInd.id}
              options={dropdownOptions}
              onChange={(val) => setPrimaryId(val)}
              className="w-full"
              menuWidthClass="w-full min-w-[280px]"
            />
          </div>

          <div className="lg:col-span-4">
            <label className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#0D9488] dark:text-teal-400 mb-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#0D9488]" />
              <span>Sumbu Kanan (Indikator B)</span>
            </label>
            <CustomDropdown
              value={secondaryInd.id}
              options={dropdownOptions}
              onChange={(val) => setSecondaryId(val)}
              className="w-full"
              menuWidthClass="w-full min-w-[280px]"
            />
          </div>

          {/* Discrete Year Scrubber (step={1}) */}
          <div className="lg:col-span-4 bg-[#F8FAFC] dark:bg-slate-900/90 border border-neutral-200/90 dark:border-slate-800 rounded-2xl p-3.5">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-bold text-neutral-700 dark:text-slate-300">
                Tahun Sorotan (Diskrit)
              </span>
              <span className="px-2.5 py-0.5 rounded-lg bg-[#0284C7] text-white font-mono-tabular font-extrabold text-xs">
                Tahun {activeYearLabel}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={maxIdx}
              step={1}
              value={safeIdx}
              onChange={(e) => {
                setIsPlaying(false);
                setAnimProgress(Number(e.target.value));
              }}
              aria-label="Pilih Tahun Sorotan"
              className="w-full accent-[#0284C7] cursor-pointer"
            />
            <div className="flex justify-between text-[11px] font-mono-tabular text-neutral-500 dark:text-slate-400 mt-1.5 overflow-x-auto">
              {years.map((yr, idx) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setAnimProgress(idx);
                  }}
                  className={`px-1.5 py-0.5 rounded-md transition-colors cursor-pointer ${
                    idx === safeIdx
                      ? 'bg-sky-100 dark:bg-sky-900/70 text-[#0284C7] dark:text-sky-300 font-extrabold'
                      : 'hover:text-[#141414] dark:hover:text-white'
                  }`}
                >
                  {yr}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* =====================================================================
            SINGLE UNIFIED DUAL-AXIS CORRELATION CANVAS
           ===================================================================== */}
        <div className="mt-6 border border-neutral-200/90 dark:border-slate-800 rounded-2xl p-5 bg-gradient-to-b from-[#F8FAFC] via-white to-white dark:from-[#0F172A] dark:via-[#111827] dark:to-[#111827]">
          {/* Canvas Top Legend & Attached Play/Pause + PNG Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 mb-2 border-b border-neutral-200/70 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-5 text-xs">
              <button
                type="button"
                onClick={() => onSelectIndicator(primaryInd)}
                className="inline-flex items-center gap-2 font-bold text-[#141414] dark:text-slate-100 hover:text-[#0284C7] cursor-pointer"
              >
                <span className="w-3 h-3 rounded-full bg-[#0284C7]" />
                <span>
                  {primaryInd.name} ({primaryInd.unit})
                </span>
              </button>

              <button
                type="button"
                onClick={() => onSelectIndicator(secondaryInd)}
                className="inline-flex items-center gap-2 font-bold text-[#141414] dark:text-slate-100 hover:text-[#0D9488] cursor-pointer"
              >
                <span className="w-3 h-3 rounded-full bg-[#0D9488]" />
                <span>
                  {secondaryInd.name} ({secondaryInd.unit})
                </span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              {isLongSeries && (
                <span className="text-[11px] font-semibold text-neutral-500 dark:text-slate-400">
                  Label otomatis pada titik kunci & hover
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  if (isPlaying) {
                    setIsPlaying(false);
                    setAnimProgress((prev) => Math.round(prev));
                  } else {
                    setAnimProgress(0);
                    setIsPlaying(true);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-[#0284C7] hover:bg-sky-700 rounded-xl transition-colors cursor-pointer whitespace-nowrap shadow-2xs"
              >
                {isPlaying ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>Jeda Simulasi</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>Putar Simulasi Tren</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="w-full h-auto overflow-visible"
            role="img"
            aria-label={`Grafik korelasi ${primaryInd.name} dan ${secondaryInd.name}`}
          >
            <defs>
              <linearGradient
                id="corrBlueAreaGrad"
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop offset="0%" stopColor="#0284C7" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#0284C7" stopOpacity="0.01" />
              </linearGradient>
              <clipPath id="corrSmoothRevealClip">
                <rect x="0" y="0" width={revealClipWidth} height={svgH} />
              </clipPath>
            </defs>

            {/* Horizontal Grid Lines */}
            {[0, 0.5, 1].map((ratio) => {
              const yPos = curveBottomY - ratio * curveSpanH;
              const valLeft = minA + ratio * spanA;
              const valRight = minB + ratio * spanB;
              return (
                <g key={ratio}>
                  <line
                    x1={padL}
                    y1={yPos}
                    x2={svgW - padR}
                    y2={yPos}
                    stroke="#94A3B8"
                    strokeOpacity="0.3"
                    strokeDasharray="4 4"
                    strokeWidth="1"
                  />
                  <text
                    x={padL - 14}
                    y={yPos + 4}
                    textAnchor="end"
                    className="fill-[#0284C7] text-[11px] font-bold font-mono-tabular"
                  >
                    {valLeft.toFixed(1).replace('.', ',')}
                  </text>
                  <text
                    x={svgW - padR + 14}
                    y={yPos + 4}
                    textAnchor="start"
                    className="fill-[#0D9488] text-[11px] font-bold font-mono-tabular"
                  >
                    {valRight.toFixed(1).replace('.', ',')}
                  </text>
                </g>
              );
            })}

            {/* Bottom X-Axis Baseline */}
            <line
              x1={padL}
              y1={areaBaseY}
              x2={svgW - padR}
              y2={areaBaseY}
              stroke="#94A3B8"
              strokeOpacity="0.5"
              strokeWidth="1.5"
            />

            {/* Full Ghost Curves */}
            {fullPathA && (
              <path
                d={fullPathA}
                fill="none"
                stroke="#94A3B8"
                strokeOpacity="0.4"
                strokeWidth="2"
                strokeDasharray="4 4"
              />
            )}
            {fullPathB && (
              <path
                d={fullPathB}
                fill="none"
                stroke="#94A3B8"
                strokeOpacity="0.4"
                strokeWidth="2"
                strokeDasharray="4 4"
              />
            )}

            {/* Smoothly Clipped Active Curves */}
            <g clipPath="url(#corrSmoothRevealClip)">
              {fullAreaPathA && (
                <path d={fullAreaPathA} fill="url(#corrBlueAreaGrad)" />
              )}
              {fullPathA && (
                <path
                  d={fullPathA}
                  fill="none"
                  stroke="#0284C7"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
              )}
              {fullPathB && (
                <path
                  d={fullPathB}
                  fill="none"
                  stroke="#0D9488"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
              )}
            </g>

            {/* Active Year Vertical Scrubber Guide */}
            {curPtA && (
              <line
                x1={curPtA.x}
                y1={padT - 6}
                x2={curPtA.x}
                y2={areaBaseY}
                stroke="#64748B"
                strokeWidth="1.5"
                strokeDasharray="3 3"
                opacity="0.55"
              />
            )}

            {/* Data Nodes & Smart Decimated Pill Value Badges (Point 8) */}
            {pointsA.map((ptA, idx) => {
              const ptB = pointsB[Math.min(idx, pointsB.length - 1)];
              const isSelected = idx === safeIdx;
              const isHovered = idx === hoveredIdx;
              const isReached = idx <= effectiveProgress + 0.05;

              // Point 8: When series > 6 points, only display value pills on start, end, min/max extrema, active selected year, or hovered point
              const isKeyPointA =
                !isLongSeries ||
                idx === 0 ||
                idx === pointsA.length - 1 ||
                idx === minIdxA ||
                idx === maxIdxA ||
                isSelected ||
                isHovered;

              const isKeyPointB =
                !isLongSeries ||
                idx === 0 ||
                idx === pointsB.length - 1 ||
                idx === minIdxB ||
                idx === maxIdxB ||
                isSelected ||
                isHovered;

              const pillW = 50;
              const pillH = 20;

              const verticalDist = ptB ? Math.abs(ptA.y - ptB.y) : 999;
              const aIsHigher = ptB ? ptA.y <= ptB.y : true;

              let labelAY = ptA.y - 28;
              let labelBY = ptB ? ptB.y - 28 : 0;

              if (ptB && verticalDist <= 32) {
                if (aIsHigher) {
                  labelAY = ptA.y - 28;
                  labelBY = Math.min(areaBaseY - pillH - 4, ptB.y + 9);
                } else {
                  labelBY = ptB.y - 28;
                  labelAY = Math.min(areaBaseY - pillH - 4, ptA.y + 9);
                }
              }

              return (
                <g
                  key={ptA.year}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() => {
                    setIsPlaying(false);
                    setAnimProgress(idx);
                  }}
                  className="cursor-pointer"
                >
                  {/* Node A (Bright Blue) */}
                  <circle
                    cx={ptA.x}
                    cy={ptA.y}
                    r={isSelected || isHovered ? 6.5 : 4.5}
                    fill="#ffffff"
                    stroke={isReached ? '#0284C7' : '#94A3B8'}
                    strokeWidth={isSelected || isHovered ? 3.2 : 2.2}
                  />

                  {/* Node B (Teal) */}
                  {ptB && (
                    <circle
                      cx={ptB.x}
                      cy={ptB.y}
                      r={isSelected || isHovered ? 6.5 : 4.5}
                      fill="#ffffff"
                      stroke={isReached ? '#0D9488' : '#94A3B8'}
                      strokeWidth={isSelected || isHovered ? 3.2 : 2.2}
                    />
                  )}

                  {/* Pill Badge for Indicator A */}
                  {isKeyPointA && (
                    <>
                      <rect
                        x={ptA.x - pillW / 2}
                        y={labelAY}
                        width={pillW}
                        height={pillH}
                        rx={6}
                        className={
                          isSelected
                            ? 'fill-[#0284C7] stroke-[#0284C7]'
                            : 'fill-white dark:fill-slate-800 stroke-[#0284C7]'
                        }
                        strokeWidth={isSelected ? 1.5 : 1.1}
                      />
                      <text
                        x={ptA.x}
                        y={labelAY + 13.5}
                        textAnchor="middle"
                        className={`text-[10.5px] font-mono-tabular ${
                          isSelected
                            ? 'fill-white font-extrabold'
                            : 'fill-[#0284C7] dark:fill-sky-300 font-bold'
                        }`}
                      >
                        {ptA.val.toString().replace('.', ',')}
                      </text>
                    </>
                  )}

                  {/* Pill Badge for Indicator B */}
                  {ptB && isKeyPointB && (
                    <>
                      <rect
                        x={ptB.x - pillW / 2}
                        y={labelBY}
                        width={pillW}
                        height={pillH}
                        rx={6}
                        className={
                          isSelected
                            ? 'fill-[#0D9488] stroke-[#0D9488]'
                            : 'fill-white dark:fill-slate-800 stroke-[#0D9488]'
                        }
                        strokeWidth={isSelected ? 1.5 : 1.1}
                      />
                      <text
                        x={ptB.x}
                        y={labelBY + 13.5}
                        textAnchor="middle"
                        className={`text-[10.5px] font-mono-tabular ${
                          isSelected
                            ? 'fill-white font-extrabold'
                            : 'fill-[#0D9488] dark:fill-teal-300 font-bold'
                        }`}
                      >
                        {ptB.val.toString().replace('.', ',')}
                      </text>
                    </>
                  )}

                  {/* X-Axis Year Pill / Text */}
                  {isSelected && (
                    <rect
                      x={ptA.x - 24}
                      y={areaBaseY + 11}
                      width={48}
                      height={22}
                      rx={7}
                      fill="#0284C7"
                    />
                  )}
                  <text
                    x={ptA.x}
                    y={areaBaseY + 26}
                    textAnchor="middle"
                    className={`text-xs font-mono-tabular ${
                      isSelected
                        ? 'fill-white font-extrabold'
                        : 'fill-neutral-500 dark:fill-slate-400 font-semibold'
                    }`}
                  >
                    {ptA.year}
                  </text>
                </g>
              );
            })}
          </svg>

          {/* =================================================================
              ENRICHED BOTTOM SUMMARY CARDS WITH CONNOTATION-AWARE GREEN/RED
             ================================================================= */}
          <div className="mt-6 pt-5 border-t border-neutral-200/80 dark:border-slate-800 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* Card 1: Indikator A (Sumbu Kiri) */}
            <div
              onClick={() => onSelectIndicator(primaryInd)}
              className="lg:col-span-4 p-5 rounded-2xl bg-gradient-to-br from-sky-50/90 via-white to-white dark:from-sky-950/30 dark:via-[#111827] dark:to-[#111827] border border-sky-200/90 dark:border-sky-800/70 hover:border-[#0284C7] transition-all cursor-pointer flex flex-col justify-between gap-4 group shadow-xs"
            >
              <div>
                <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-[#0284C7] dark:text-sky-400 mb-1.5">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#0284C7]" />
                    <span>Sumbu Kiri · Tahun {activeYearLabel}</span>
                  </span>
                  <ArrowUpRight className="w-4 h-4 opacity-60 group-hover:opacity-100" />
                </div>
                <div className="text-base font-extrabold text-[#141414] dark:text-white leading-snug group-hover:text-[#0284C7] dark:group-hover:text-sky-400 transition-colors">
                  {primaryInd.name}
                </div>
                <div className="text-xs font-semibold text-neutral-500 dark:text-slate-400 mt-0.5">
                  {primaryInd.region_name} · {primaryInd.period}
                </div>
              </div>

              {/* Clean Editorial Value with Left Accent + Connotation-Aware YoY Badge */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-sky-100 dark:border-slate-800">
                <div className="flex items-baseline gap-2 pl-3 border-l-[3px] border-[#0284C7] dark:border-sky-400">
                  <span className="text-3xl sm:text-4xl font-extrabold font-mono-tabular leading-none tracking-tight text-[#141414] dark:text-white">
                    {curPtA?.val.toString().replace('.', ',')}
                  </span>
                  <span className="text-xs font-extrabold text-neutral-600 dark:text-slate-400">
                    {primaryInd.unit}
                  </span>
                </div>

                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-extrabold font-mono-tabular border ${
                    semA.isFavorable
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : semA.isUnfavorable
                      ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                      : 'bg-neutral-100 dark:bg-slate-800 text-neutral-600 dark:text-slate-300 border-neutral-200 dark:border-slate-700'
                  }`}
                >
                  {semA.isUp ? (
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  ) : semA.isDown ? (
                    <ArrowDownRight className="w-3.5 h-3.5" />
                  ) : (
                    <Minus className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {diffYoYA > 0 ? '+' : ''}
                    {diffYoYA.toFixed(2).replace('.', ',')} YoY
                  </span>
                </span>
              </div>

              {/* Historical Range Bar & Metadata */}
              <div className="space-y-2 pt-2 border-t border-sky-100/80 dark:border-slate-800 text-[11px]">
                <div className="flex items-center justify-between text-neutral-500 dark:text-slate-400 font-mono-tabular">
                  <span>
                    Min ({years[0]}–{years[years.length - 1]}):{' '}
                    <strong className="text-neutral-700 dark:text-slate-200">
                      {minA.toString().replace('.', ',')}
                    </strong>
                  </span>
                  <span>
                    Maks:{' '}
                    <strong className="text-neutral-700 dark:text-slate-200">
                      {maxA.toString().replace('.', ',')}
                    </strong>
                  </span>
                </div>
                <div className="h-1.5 w-full bg-sky-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#0284C7] rounded-full transition-all duration-300"
                    style={{ width: `${Math.max(8, pctRangeA)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-neutral-500 dark:text-slate-400 pt-0.5">
                  <span className="inline-flex items-center gap-1">
                    <CalendarClock className="w-3 h-3 text-[#0284C7]" />
                    <span>{formatIndonesianDate(primaryInd.release_date)}</span>
                  </span>
                  <span className="font-bold text-[#0284C7] dark:text-sky-400">
                    Δ {years[0]}–{activeYearLabel}: {diffTotalA > 0 ? '+' : ''}
                    {diffTotalA.toFixed(2).replace('.', ',')}
                  </span>
                </div>
              </div>
            </div>

            {/* Card 2: Indikator B (Sumbu Kanan) */}
            <div
              onClick={() => onSelectIndicator(secondaryInd)}
              className="lg:col-span-4 p-5 rounded-2xl bg-gradient-to-br from-teal-50/90 via-white to-white dark:from-teal-950/30 dark:via-[#111827] dark:to-[#111827] border border-teal-200/90 dark:border-teal-800/70 hover:border-[#0D9488] transition-all cursor-pointer flex flex-col justify-between gap-4 group shadow-xs"
            >
              <div>
                <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-[#0D9488] dark:text-teal-400 mb-1.5">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#0D9488]" />
                    <span>Sumbu Kanan · Tahun {activeYearLabel}</span>
                  </span>
                  <ArrowUpRight className="w-4 h-4 opacity-60 group-hover:opacity-100" />
                </div>
                <div className="text-base font-extrabold text-[#141414] dark:text-white leading-snug group-hover:text-[#0D9488] dark:group-hover:text-teal-400 transition-colors">
                  {secondaryInd.name}
                </div>
                <div className="text-xs font-semibold text-neutral-500 dark:text-slate-400 mt-0.5">
                  {secondaryInd.region_name} · {secondaryInd.period}
                </div>
              </div>

              {/* Clean Editorial Value with Left Accent + Connotation-Aware YoY Badge */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-teal-100 dark:border-slate-800">
                <div className="flex items-baseline gap-2 pl-3 border-l-[3px] border-[#0D9488] dark:border-teal-400">
                  <span className="text-3xl sm:text-4xl font-extrabold font-mono-tabular leading-none tracking-tight text-[#141414] dark:text-white">
                    {curPtB?.val.toString().replace('.', ',')}
                  </span>
                  <span className="text-xs font-extrabold text-neutral-600 dark:text-slate-400">
                    {secondaryInd.unit}
                  </span>
                </div>

                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-extrabold font-mono-tabular border ${
                    semB.isFavorable
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : semB.isUnfavorable
                      ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                      : 'bg-neutral-100 dark:bg-slate-800 text-neutral-600 dark:text-slate-300 border-neutral-200 dark:border-slate-700'
                  }`}
                >
                  {semB.isUp ? (
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  ) : semB.isDown ? (
                    <ArrowDownRight className="w-3.5 h-3.5" />
                  ) : (
                    <Minus className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {diffYoYB > 0 ? '+' : ''}
                    {diffYoYB.toFixed(2).replace('.', ',')} YoY
                  </span>
                </span>
              </div>

              {/* Historical Range Bar & Metadata */}
              <div className="space-y-2 pt-2 border-t border-teal-100/80 dark:border-slate-800 text-[11px]">
                <div className="flex items-center justify-between text-neutral-500 dark:text-slate-400 font-mono-tabular">
                  <span>
                    Min ({years[0]}–{years[years.length - 1]}):{' '}
                    <strong className="text-neutral-700 dark:text-slate-200">
                      {minB.toString().replace('.', ',')}
                    </strong>
                  </span>
                  <span>
                    Maks:{' '}
                    <strong className="text-neutral-700 dark:text-slate-200">
                      {maxB.toString().replace('.', ',')}
                    </strong>
                  </span>
                </div>
                <div className="h-1.5 w-full bg-teal-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#0D9488] rounded-full transition-all duration-300"
                    style={{ width: `${Math.max(8, pctRangeB)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-neutral-500 dark:text-slate-400 pt-0.5">
                  <span className="inline-flex items-center gap-1">
                    <CalendarClock className="w-3 h-3 text-[#0D9488]" />
                    <span>{formatIndonesianDate(secondaryInd.release_date)}</span>
                  </span>
                  <span className="font-bold text-[#0D9488] dark:text-teal-400">
                    Δ {years[0]}–{activeYearLabel}: {diffTotalB > 0 ? '+' : ''}
                    {diffTotalB.toFixed(2).replace('.', ',')}
                  </span>
                </div>
              </div>
            </div>

            {/* Card 3: Interpretasi Korelasi & Statistik Hubungan */}
            <div className="lg:col-span-4 p-5 rounded-2xl bg-gradient-to-br from-slate-50 via-white to-neutral-50 dark:from-slate-900 dark:via-[#111827] dark:to-slate-900 border border-neutral-200/95 dark:border-slate-800 flex flex-col justify-between gap-3 shadow-xs">
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-neutral-500 dark:text-slate-400">
                    Sintesis Korelasi ({activeYearLabel})
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950 text-[#0284C7] dark:text-sky-300 text-[10px] font-extrabold">
                    {correlationStrengthLabel}
                  </span>
                </div>

                <div className="flex items-baseline gap-2.5 mb-2">
                  <span className="px-3 py-1 rounded-xl bg-slate-900 dark:bg-sky-600 text-white font-mono-tabular font-extrabold text-2xl">
                    r = {pearsonR >= 0 ? `+${pearsonR.toFixed(2)}` : pearsonR.toFixed(2)}
                  </span>
                  <span className="text-xs font-bold text-neutral-600 dark:text-slate-400">
                    Koefisien Pearson
                  </span>
                </div>

                <p className="text-xs text-neutral-700 dark:text-slate-300 font-medium leading-relaxed">
                  {activePreset
                    ? activePreset.insight
                    : `Membandingkan pergerakan simultan ${primaryInd.name} (${curPtA?.val.toString().replace('.', ',')} ${primaryInd.unit}) dan ${secondaryInd.name} (${curPtB?.val.toString().replace('.', ',')} ${secondaryInd.unit}) pada tahun ${activeYearLabel}.`}
                </p>
              </div>

              <div className="pt-3 border-t border-neutral-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1 truncate">
                  <FileText className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
                  <span className="truncate font-semibold">Rujukan Resmi BPS</span>
                </span>
                <button
                  type="button"
                  onClick={handleExportTrendPng}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0284C7] hover:bg-sky-700 text-white text-[11px] font-extrabold transition-colors cursor-pointer shadow-xs shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    {includeAiInPng && trendAiAnalysis
                      ? 'Unduh PNG + AI'
                      : 'Unduh PNG'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Embedded AI Analisator Panel in Eksplorasi Tren */}
        <AiChartAnalyzerPanel
          contextType="trend_correlation"
          title={`Korelasi ${primaryInd.name} vs ${secondaryInd.name}`}
          subtitle={`${primaryInd.region_name} · Periode ${years[0]} hingga ${years[years.length - 1]}`}
          unit={`${primaryInd.unit} & ${secondaryInd.unit}`}
          directionSemantics={primaryInd.direction_semantics}
          selectedYear={activeYearLabel}
          correlationValue={Number(pearsonR.toFixed(2))}
          seriesSummary={`${primaryInd.name} bergerak dari ${valsA[0]} (${years[0]}) menjadi ${curPtA?.val} ${primaryInd.unit} (${activeYearLabel}); sedangkan ${secondaryInd.name} bergerak dari ${valsB[0]} (${years[0]}) menjadi ${curPtB?.val} ${secondaryInd.unit} (${activeYearLabel}) dengan koefisien korelasi Pearson r = ${pearsonR.toFixed(2)}.`}
          regionsSummary={(() => {
            const keyCodes = ['6108', '6107', '6110', '6105', '6171', '6100', '0000'];
            const matchedParts = [primaryInd.statistic_id, secondaryInd.statistic_id]
              .map((sid) =>
                KALBAR_MULTI_REGION_BENCHMARKS.find((m) => m.statistic_id === sid)
              )
              .filter(Boolean)
              .map((m) => {
                const vals = keyCodes
                  .filter((c) => m!.regionValues[c] !== undefined)
                  .map(
                    (c) =>
                      `${REGION_COLOR_PALETTE[c]?.shortName || c}: ${m!.regionValues[c]} ${m!.unit}`
                  )
                  .join(', ');
                return `${m!.title} (${vals})`;
              });
            return matchedParts.length > 0
              ? matchedParts.join(' | ')
              : `Bandingkan korelasi ${primaryInd.name} dan ${secondaryInd.name} Kabupaten Kapuas Hulu terhadap kabupaten tetangga di Kalimantan Barat, Provinsi Kalimantan Barat, dan Nasional.`;
          })()}
          officialNotes={`${primaryInd.notes} | ${secondaryInd.notes}`}
          onAnalysisChange={setTrendAiAnalysis}
        />
      </div>
    </section>
  );
};
