import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Calendar,
  CalendarClock,
  Clock,
  Download,
  FastForward,
  FileText,
  Minus,
  Pause,
  Play,
  RotateCcw,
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

type TimeRangeFilter = '5Y' | '10Y' | 'ALL' | 'CUSTOM';
type PlaybackSpeed = 0.1 | 0.25 | 0.5 | 1 | 2;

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

function getScopeBadge(ind: StrategicIndicator): {
  label: string;
  className: string;
} {
  if (ind.region_code === '6108' || /kapuas hulu/i.test(ind.region_name)) {
    return {
      label: 'Kapuas Hulu',
      className:
        'bg-sky-50 dark:bg-sky-950/70 text-[#0284C7] dark:text-sky-300 border-sky-200 dark:border-sky-800',
    };
  }
  if (ind.region_code === '6100' || /kalimantan barat|kalbar/i.test(ind.region_name)) {
    return {
      label: 'Prov. Kalbar',
      className:
        'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
    };
  }
  if (ind.region_code === '0000' || /nasional|indonesia/i.test(ind.region_name)) {
    return {
      label: 'Nasional',
      className:
        'bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
    };
  }
  return {
    label: ind.region_name || ind.region_code,
    className:
      'bg-neutral-100 dark:bg-slate-800 text-neutral-600 dark:text-slate-300 border-neutral-200 dark:border-slate-700',
  };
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
  const [primaryId, setPrimaryId] = useState<string>('');
  const [secondaryId, setSecondaryId] = useState<string>('');
  const [timeRange, setTimeRange] = useState<TimeRangeFilter>('ALL');
  const [customSelectedYears, setCustomSelectedYears] = useState<string[]>([]);
  const [animProgress, setAnimProgress] = useState<number>(5);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<PlaybackSpeed>(0.25);
  const [pauseTargetIdx, setPauseTargetIdx] = useState<number | null>(null);
  const [trendAiAnalysis, setTrendAiAnalysis] =
    useState<AiChartAnalysisResult | null>(null);
  const [includeAiInPng, setIncludeAiInPng] = useState<boolean>(true);
  const rafRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number | null>(null);
  const pauseTargetRef = useRef<number | null>(null);

  useEffect(() => {
    pauseTargetRef.current = pauseTargetIdx;
  }, [pauseTargetIdx]);

  useEffect(() => {
    if (primaryId && !indicators.some((i) => i.id === primaryId)) {
      setPrimaryId('');
    }
    if (
      secondaryId &&
      (!indicators.some((i) => i.id === secondaryId) || secondaryId === primaryId)
    ) {
      setSecondaryId('');
    }
  }, [indicators, primaryId, secondaryId]);

  const primaryInd = primaryId
    ? indicators.find((i) => i.id === primaryId)
    : undefined;
  const secondaryInd =
    secondaryId && secondaryId !== primaryId
      ? indicators.find((i) => i.id === secondaryId)
      : undefined;

  const rawSeriesBundle = useMemo(() => {
    if (!primaryInd || !secondaryInd) {
      return { rawAllYears: [] as string[], rawAllA: [] as number[], rawAllB: [] as number[] };
    }
    const rawYears = primaryInd.historical_years;
    const rawA = primaryInd.historical_values;
    const rawB = secondaryInd.historical_values;
    const len = Math.min(rawYears.length, rawA.length, rawB.length);
    return {
      rawAllYears: rawYears.slice(0, len),
      rawAllA: rawA.slice(0, len),
      rawAllB: rawB.slice(0, len),
    };
  }, [primaryInd, secondaryInd]);

  const { rawAllYears, rawAllA, rawAllB } = rawSeriesBundle;

  useEffect(() => {
    setCustomSelectedYears(rawAllYears);
  }, [primaryId, secondaryId, rawAllYears]);

  // Slice series according to TimeRangeFilter ('5Y' | '10Y' | 'ALL' | 'CUSTOM')
  const { years, valsA, valsB } = useMemo(() => {
    const len = rawAllYears.length;
    if (len === 0) {
      return { years: [] as string[], valsA: [] as number[], valsB: [] as number[] };
    }

    if (timeRange === 'CUSTOM' && customSelectedYears.length > 0) {
      const nextY: string[] = [];
      const nextA: number[] = [];
      const nextB: number[] = [];
      rawAllYears.forEach((yr, idx) => {
        if (customSelectedYears.includes(yr)) {
          nextY.push(yr);
          nextA.push(rawAllA[idx]);
          nextB.push(rawAllB[idx]);
        }
      });
      if (nextY.length > 0) {
        return { years: nextY, valsA: nextA, valsB: nextB };
      }
    }

    const maxCount =
      timeRange === '5Y' ? 5 : timeRange === '10Y' ? 10 : len;
    const startIdx = Math.max(0, len - maxCount);

    return {
      years: rawAllYears.slice(startIdx, len),
      valsA: rawAllA.slice(startIdx, len),
      valsB: rawAllB.slice(startIdx, len),
    };
  }, [rawAllYears, rawAllA, rawAllB, timeRange, customSelectedYears]);

  const maxIdx = Math.max(0, years.length - 1);

  useEffect(() => {
    setAnimProgress(maxIdx);
    setIsPlaying(false);
    setPauseTargetIdx(null);
  }, [maxIdx, primaryId, secondaryId, timeRange]);

  // Lab Analisis-style 60fps requestAnimationFrame playback (default 0.25x, auto-locate settle to next year on Pause)
  useEffect(() => {
    if (!isPlaying) {
      lastFrameTimeRef.current = null;
      return;
    }
    if (maxIdx <= 0) {
      setIsPlaying(false);
      setPauseTargetIdx(null);
      return;
    }

    const stepPerMs = 0.0014 * playbackSpeed;

    const tick = (now: number) => {
      if (lastFrameTimeRef.current === null) {
        lastFrameTimeRef.current = now;
      }
      const dt = Math.min(64, Math.max(0, now - lastFrameTimeRef.current));
      lastFrameTimeRef.current = now;

      let shouldStop = false;
      const targetStop = pauseTargetRef.current;

      setAnimProgress((prev) => {
        const next = prev + dt * stepPerMs;
        if (targetStop !== null && next >= targetStop) {
          shouldStop = true;
          return targetStop;
        }
        if (next >= maxIdx) {
          shouldStop = true;
          return maxIdx;
        }
        return next;
      });

      if (shouldStop) {
        setIsPlaying(false);
        setPauseTargetIdx(null);
        return;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      lastFrameTimeRef.current = null;
    };
  }, [isPlaying, maxIdx, playbackSpeed]);

  const dropdownOptions: DropdownOption[] = useMemo(
    () =>
      indicators.map((ind) => {
        const scope = getScopeBadge(ind);
        return {
          value: ind.id,
          label: ind.name,
          sublabel: `${ind.region_name} · ${ind.unit} · ${ind.year}`,
          badge: scope.label,
          badgeClassName: scope.className,
        };
      }),
    [indicators]
  );

  const primaryDropdownOptions = useMemo(
    () => dropdownOptions.filter((opt) => opt.value !== secondaryId),
    [dropdownOptions, secondaryId]
  );

  const secondaryDropdownOptions = useMemo(
    () => dropdownOptions.filter((opt) => opt.value !== primaryId),
    [dropdownOptions, primaryId]
  );

  if (indicators.length === 0) {
    return (
      <section className="bg-white dark:bg-[#111827] border border-neutral-200/95 dark:border-slate-800 rounded-3xl p-8 text-center shadow-xs">
        <p className="text-sm font-bold text-[#141414] dark:text-white">
          Belum ada indikator aktif yang tersedia untuk Eksplorasi Kapuas Hulu.
        </p>
        <p className="text-xs text-neutral-500 dark:text-slate-400 mt-1">
          Aktifkan atau tambah indikator strategis melalui Panel Admin untuk membandingkan tren historis.
        </p>
      </section>
    );
  }

  const hasReadyComparison = Boolean(primaryInd && secondaryInd && years.length > 0);

  // Discrete year index (0..maxIdx) - hold previous year until arriving at new year during playback
  const safeIdx = isPlaying
    ? Math.min(maxIdx, Math.max(0, Math.floor(animProgress + 0.0001)))
    : Math.min(maxIdx, Math.max(0, Math.round(animProgress)));
  const activeYearLabel = years[safeIdx] || primaryInd?.year || '';
  const isAtEnd = !isPlaying && animProgress >= maxIdx - 0.01;

  const handleTogglePlay = () => {
    if (maxIdx <= 0) return;
    if (isPlaying) {
      const nextStop = Math.min(maxIdx, Math.ceil(animProgress - 0.001));
      if (Math.abs(animProgress - nextStop) < 0.02) {
        setIsPlaying(false);
        setPauseTargetIdx(null);
        setAnimProgress(nextStop);
      } else {
        setPauseTargetIdx(nextStop);
      }
    } else {
      setPauseTargetIdx(null);
      if (animProgress >= maxIdx - 0.01) {
        setAnimProgress(0);
      }
      setIsPlaying(true);
    }
  };

  const handleReplay = () => {
    if (maxIdx <= 0) return;
    setPauseTargetIdx(null);
    setAnimProgress(0);
    setIsPlaying(true);
  };

  const handleToggleCustomYear = (yr: string) => {
    setTimeRange('CUSTOM');
    setCustomSelectedYears((prev) => {
      const base = prev.length > 0 ? prev : [...rawAllYears];
      if (base.includes(yr)) {
        if (base.length <= 1) return base;
        return base.filter((y) => y !== yr);
      }
      return rawAllYears.filter((y) => y === yr || base.includes(y));
    });
  };

  // Dual-Axis 1-Canvas SVG Geometry with generous vertical band so ALL point pills stay crisp & unclipped
  const svgW = 880;
  const svgH = 404;
  const padL = 72;
  const padR = 72;
  const padT = 56;
  const padB = 56;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const areaBaseY = padT + plotH;

  const curveTopY = padT + 22;
  const curveBottomY = areaBaseY - 38;
  const curveSpanH = Math.max(44, curveBottomY - curveTopY);

  const minA = valsA.length > 0 ? Math.min(...valsA) : 0;
  const maxA = valsA.length > 0 ? Math.max(...valsA) : 1;
  const spanA = maxA - minA || 1;

  const minB = valsB.length > 0 ? Math.min(...valsB) : 0;
  const maxB = valsB.length > 0 ? Math.max(...valsB) : 1;
  const spanB = maxB - minB || 1;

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

  // Pre-compute non-overlapping pill badge Y coordinates for EVERY year point (both Indikator A & B)
  const pillH = 20;
  const avgStepX =
    pointsA.length > 1 ? plotW / (pointsA.length - 1) : plotW;
  const computedLabelAPos: number[] = [];
  const computedLabelBPos: number[] = [];

  pointsA.forEach((ptA, idx) => {
    const ptB = pointsB[Math.min(idx, pointsB.length - 1)];
    const verticalDist = ptB ? Math.abs(ptA.y - ptB.y) : 999;
    const aIsHigher = ptB ? ptA.y <= ptB.y : true;

    let labelAY = ptA.y - 29;
    let labelBY = ptB ? ptB.y - 29 : 0;

    if (ptB && verticalDist <= 34) {
      if (aIsHigher) {
        labelAY = ptA.y - 29;
        labelBY = Math.min(areaBaseY - pillH - 3, ptB.y + 10);
      } else {
        labelBY = ptB.y - 29;
        labelAY = Math.min(areaBaseY - pillH - 3, ptA.y + 10);
      }
    }

    if (idx > 0 && avgStepX < 68) {
      const prevAY = computedLabelAPos[idx - 1];
      const prevBY = computedLabelBPos[idx - 1];
      if (
        Math.abs(labelAY - prevAY) < 21 ||
        (ptB && Math.abs(labelAY - prevBY) < 21)
      ) {
        const altBelowA = Math.min(areaBaseY - pillH - 3, ptA.y + 10);
        const altAboveHighA = Math.max(8, ptA.y - 51);
        if (
          Math.abs(altBelowA - labelBY) >= 21 &&
          Math.abs(altBelowA - prevAY) >= 18
        ) {
          labelAY = altBelowA;
        } else {
          labelAY = altAboveHighA;
        }
      }
      if (ptB) {
        if (
          Math.abs(labelBY - prevBY) < 21 ||
          Math.abs(labelBY - prevAY) < 21 ||
          Math.abs(labelBY - labelAY) < 21
        ) {
          const altBelowB = Math.min(areaBaseY - pillH - 3, ptB.y + 10);
          const altAboveHighB = Math.max(8, ptB.y - 51);
          if (
            Math.abs(altBelowB - labelAY) >= 21 &&
            Math.abs(altBelowB - prevBY) >= 18
          ) {
            labelBY = altBelowB;
          } else if (Math.abs(altAboveHighB - labelAY) >= 21) {
            labelBY = altAboveHighB;
          }
        }
      }
    }

    computedLabelAPos.push(Math.max(8, Math.min(areaBaseY - pillH - 3, labelAY)));
    computedLabelBPos.push(Math.max(8, Math.min(areaBaseY - pillH - 3, labelBY)));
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
  const activePreset =
    primaryInd && secondaryInd
      ? CORRELATION_PRESETS.find(
          (p) =>
            (p.primaryId === primaryInd.id && p.secondaryId === secondaryInd.id) ||
            (p.primaryId === secondaryInd.id && p.secondaryId === primaryInd.id)
        )
      : undefined;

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
    primaryInd?.direction_semantics || 'higher_is_better'
  );

  const safeIdxB = Math.min(safeIdx, Math.max(0, pointsB.length - 1));
  const prevIdxB = Math.max(0, safeIdxB - 1);
  const diffYoYB = curPtB ? curPtB.val - (pointsB[prevIdxB]?.val ?? curPtB.val) : 0;
  const diffTotalB = curPtB ? curPtB.val - (pointsB[0]?.val ?? curPtB.val) : 0;
  const pctRangeB = curPtB ? Math.round(((curPtB.val - minB) / spanB) * 100) : 100;
  const semB = evaluateChangeConnotation(
    diffYoYB,
    secondaryInd?.direction_semantics || 'higher_is_better'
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
      : timeRange === 'CUSTOM'
      ? `Tahun Terpilih (${years.length} Titik)`
      : 'Semua Periode';

  const handleExportTrendPng = () => {
    if (!primaryInd || !secondaryInd || years.length === 0) return;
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

  const primaryScope = primaryInd ? getScopeBadge(primaryInd) : null;
  const secondaryScope = secondaryInd ? getScopeBadge(secondaryInd) : null;

  return (
    <section className="space-y-6">
      <div className="bg-white dark:bg-[#111827] border border-neutral-200/95 dark:border-slate-800 rounded-3xl p-6 shadow-[0_4px_0_0_rgba(15,23,42,0.05),0_12px_28px_-6px_rgba(15,23,42,0.07)]">
        {/* Top Bar: Title + Time Range Filter + Correlation Index + PNG Export */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-neutral-200/80 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="inline-block w-2.5 h-6 rounded-full bg-[#0284C7] shrink-0" />
              <h2 className="text-base sm:text-lg font-extrabold text-[#141414] dark:text-white">
                {years.length > 0
                  ? `Kanvas Korelasi Deret Waktu (${years[0]}–${years[years.length - 1]})`
                  : 'Kanvas Korelasi Deret Waktu (Pilih 2 Indikator)'}
              </h2>
            </div>
            <p className="text-xs text-neutral-500 dark:text-slate-400 mt-1 pl-5">
              Bandingkan dua indikator berbeda dalam satu kanvas waktu (perhatikan chip cakupan Kapuas Hulu / Prov. Kalbar / Nasional).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Flexible Time-Series Range Filter (5Th / 10Th / Semua / Pilih Tahun) */}
            <div className="inline-flex items-center bg-neutral-100 dark:bg-slate-800/90 p-1 rounded-xl border border-neutral-200/80 dark:border-slate-700 text-xs font-bold">
              <Clock className="w-3.5 h-3.5 text-[#0284C7] ml-2 mr-1.5 shrink-0" />
              {(
                [
                  { id: '5Y', label: '5 Tahun' },
                  { id: '10Y', label: '10 Tahun' },
                  { id: 'ALL', label: 'Semua' },
                  { id: 'CUSTOM', label: 'Pilih Tahun' },
                ] as { id: TimeRangeFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    if (tab.id === 'CUSTOM' && timeRange !== 'CUSTOM') {
                      setCustomSelectedYears(years.length > 0 ? years : rawAllYears);
                    }
                    setTimeRange(tab.id);
                  }}
                  className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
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
                {hasReadyComparison
                  ? pearsonR >= 0
                    ? `+${pearsonR.toFixed(2)}`
                    : pearsonR.toFixed(2)
                  : '—'}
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
                disabled={!hasReadyComparison}
                onClick={handleExportTrendPng}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold text-white bg-[#0284C7] hover:bg-sky-700 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shadow-[0_3px_0_0_rgba(3,105,161,0.35)]"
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

        {/* Custom Multi-Year Toggle Strip when Pilih Tahun is active */}
        {timeRange === 'CUSTOM' && rawAllYears.length > 0 && (
          <div className="mt-4 p-3 rounded-2xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-800/70 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#0284C7] dark:text-sky-300 mr-1">
                <Calendar className="w-3.5 h-3.5" />
                <span>Tahun Diikutkan ({years.length}/{rawAllYears.length}):</span>
              </span>
              {rawAllYears.map((yr) => {
                const isChecked = years.includes(yr);
                return (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => handleToggleCustomYear(yr)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-mono-tabular font-extrabold border transition-colors cursor-pointer ${
                      isChecked
                        ? 'bg-[#0284C7] text-white border-[#0284C7] shadow-2xs'
                        : 'bg-white dark:bg-slate-800 text-neutral-500 dark:text-slate-400 border-neutral-200 dark:border-slate-700 hover:border-[#0284C7]'
                    }`}
                  >
                    {yr}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCustomSelectedYears([...rawAllYears])}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white dark:bg-slate-800 border border-neutral-200 dark:border-slate-700 text-neutral-700 dark:text-slate-200 hover:border-[#0284C7] cursor-pointer"
              >
                Pilih Semua
              </button>
            </div>
          </div>
        )}

        {/* Quick Relevant Correlation Presets */}
        <div className="pt-4">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-neutral-400 dark:text-slate-500 mb-2">
            <Sparkles className="w-3.5 h-3.5 text-[#0284C7]" />
            <span>Pilih Cepat Korelasi Indikator Relevan:</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {CORRELATION_PRESETS.filter(
              (preset) =>
                indicators.some((i) => i.id === preset.primaryId) &&
                indicators.some((i) => i.id === preset.secondaryId)
            ).map((preset) => {
              const isPresetActive =
                primaryInd?.id === preset.primaryId &&
                secondaryInd?.id === preset.secondaryId;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setPrimaryId(preset.primaryId);
                    setSecondaryId(preset.secondaryId);
                    setIsPlaying(false);
                    setPauseTargetIdx(null);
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

        {/* Custom Rounded Dropdown Selectors with Scope Chip & Mutual Exclusion */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-5 items-end">
          <div>
            <label className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-[#0284C7] dark:text-sky-400 mb-1.5">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#0284C7]" />
                <span>Sumbu Kiri (Indikator A)</span>
              </span>
              {primaryScope && (
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold border normal-case tracking-normal ${primaryScope.className}`}
                >
                  Cakupan: {primaryScope.label}
                </span>
              )}
            </label>
            <CustomDropdown
              value={primaryId}
              placeholder="Pilih Indikator A..."
              options={primaryDropdownOptions}
              onChange={(val) => {
                if (val && val === secondaryId) return;
                setPrimaryId(val);
              }}
              className="w-full"
              menuWidthClass="w-full min-w-[280px]"
            />
          </div>

          <div>
            <label className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-[#0D9488] dark:text-teal-400 mb-1.5">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#0D9488]" />
                <span>Sumbu Kanan (Indikator B)</span>
              </span>
              {secondaryScope && (
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold border normal-case tracking-normal ${secondaryScope.className}`}
                >
                  Cakupan: {secondaryScope.label}
                </span>
              )}
            </label>
            <CustomDropdown
              value={secondaryId}
              placeholder="Pilih Indikator B..."
              options={secondaryDropdownOptions}
              onChange={(val) => {
                if (val && val === primaryId) return;
                setSecondaryId(val);
              }}
              className="w-full"
              menuWidthClass="w-full min-w-[280px]"
            />
          </div>
        </div>

        {/* =====================================================================
            SINGLE UNIFIED DUAL-AXIS CORRELATION CANVAS (or Empty Selection Guide)
           ===================================================================== */}
        {!hasReadyComparison || !primaryInd || !secondaryInd ? (
          <div className="mt-6 border border-dashed border-neutral-300 dark:border-slate-700 rounded-2xl p-10 text-center bg-gradient-to-b from-[#F8FAFC] to-white dark:from-[#0F172A] dark:to-[#111827]">
            <div className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 text-[#0284C7] dark:text-sky-400 mb-3">
              <Sparkles className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-extrabold text-[#141414] dark:text-white">
              Pilih Indikator A &amp; Indikator B untuk Memulai Eksplorasi
            </h3>
            <p className="text-xs text-neutral-500 dark:text-slate-400 mt-1.5 max-w-xl mx-auto leading-relaxed">
              Pilih dua indikator yang berbeda pada dropdown <strong>Sumbu Kiri</strong> dan <strong>Sumbu Kanan</strong> (perhatikan label chip cakupan <strong>Kapuas Hulu</strong>, <strong>Prov. Kalbar</strong>, atau <strong>Nasional</strong>), atau klik salah satu paket korelasi cepat di atas.
            </p>
          </div>
        ) : (
        <>
        <div className="mt-6 border border-neutral-200/90 dark:border-slate-800 rounded-2xl p-5 bg-gradient-to-b from-[#F8FAFC] via-white to-white dark:from-[#0F172A] dark:via-[#111827] dark:to-[#111827]">
          {/* Canvas Top Legend & Discrete Year Badge */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 mb-2 border-b border-neutral-200/70 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <button
                type="button"
                onClick={() => onSelectIndicator(primaryInd)}
                className="inline-flex items-center gap-2 font-bold text-[#141414] dark:text-slate-100 hover:text-[#0284C7] cursor-pointer"
              >
                <span className="w-3 h-3 rounded-full bg-[#0284C7] shrink-0" />
                <span>
                  {primaryInd.name} ({primaryInd.unit})
                </span>
                {primaryScope && (
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold border ${primaryScope.className}`}
                  >
                    {primaryScope.label}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => onSelectIndicator(secondaryInd)}
                className="inline-flex items-center gap-2 font-bold text-[#141414] dark:text-slate-100 hover:text-[#0D9488] cursor-pointer"
              >
                <span className="w-3 h-3 rounded-full bg-[#0D9488] shrink-0" />
                <span>
                  {secondaryInd.name} ({secondaryInd.unit})
                </span>
                {secondaryScope && (
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold border ${secondaryScope.className}`}
                  >
                    {secondaryScope.label}
                  </span>
                )}
              </button>
            </div>

            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-xl bg-[#0284C7] text-white font-mono-tabular font-extrabold text-xs">
                Tahun {activeYearLabel}
              </span>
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

            {/* Data Nodes & Full Collision-Free Pill Value Badges on ALL Reached / Completed Points */}
            {pointsA.map((ptA, idx) => {
              const ptB = pointsB[Math.min(idx, pointsB.length - 1)];
              const isSelected = idx === safeIdx;
              const isHovered = idx === hoveredIdx;
              const isReached = idx <= effectiveProgress + 0.05;
              const showBadge = isAtEnd || isReached || isHovered;

              const valStrA = ptA.val.toString().replace('.', ',');
              const pillWA = Math.max(46, valStrA.length * 6.6 + 14);
              const valStrB = ptB ? ptB.val.toString().replace('.', ',') : '';
              const pillWB = ptB ? Math.max(46, valStrB.length * 6.6 + 14) : 46;

              const labelAY = computedLabelAPos[idx] ?? ptA.y - 29;
              const labelBY = computedLabelBPos[idx] ?? (ptB ? ptB.y - 29 : 0);

              return (
                <g
                  key={ptA.year}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() => {
                    setIsPlaying(false);
                    setPauseTargetIdx(null);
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
                    stroke={isReached || isAtEnd ? '#0284C7' : '#94A3B8'}
                    strokeWidth={isSelected || isHovered ? 3.2 : 2.2}
                  />

                  {/* Node B (Teal) */}
                  {ptB && (
                    <circle
                      cx={ptB.x}
                      cy={ptB.y}
                      r={isSelected || isHovered ? 6.5 : 4.5}
                      fill="#ffffff"
                      stroke={isReached || isAtEnd ? '#0D9488' : '#94A3B8'}
                      strokeWidth={isSelected || isHovered ? 3.2 : 2.2}
                    />
                  )}

                  {/* Pill Badge for Indicator A */}
                  {showBadge && (
                    <>
                      <rect
                        x={ptA.x - pillWA / 2}
                        y={labelAY}
                        width={pillWA}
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
                        {valStrA}
                      </text>
                    </>
                  )}

                  {/* Pill Badge for Indicator B */}
                  {ptB && showBadge && (
                    <>
                      <rect
                        x={ptB.x - pillWB / 2}
                        y={labelBY}
                        width={pillWB}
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
                        {valStrB}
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

          {/* Lab Analisis-Style Playback Controls Bar (Default 0.25x, Auto-Locate Pause, Replay, Scrubber & Clickable Checkpoints) */}
          {years.length > 1 && (
            <div className="mt-4 rounded-2xl bg-white/95 dark:bg-slate-900/95 border border-neutral-200/80 dark:border-slate-800 p-3.5 space-y-2.5 shadow-2xs">
              <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleTogglePlay}
                    disabled={maxIdx <= 0}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold text-white bg-[#0284C7] hover:bg-sky-700 disabled:opacity-40 transition-colors cursor-pointer shadow-xs"
                  >
                    {isPlaying ? (
                      <>
                        <Pause className="w-3.5 h-3.5" />
                        <span>
                          {pauseTargetIdx !== null
                            ? `Berhenti ${years[pauseTargetIdx]}...`
                            : 'Jeda Simulasi'}
                        </span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" />
                        <span>
                          {animProgress >= maxIdx - 0.01
                            ? 'Putar Ulang'
                            : 'Putar Simulasi'}
                        </span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleReplay}
                    disabled={maxIdx <= 0}
                    title="Ulangi dari tahun awal"
                    className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-neutral-100 dark:bg-slate-800 border border-neutral-200 dark:border-slate-700 text-neutral-600 dark:text-slate-300 hover:text-[#0284C7] transition-colors cursor-pointer disabled:opacity-40"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>

                  <div className="inline-flex items-center bg-neutral-100 dark:bg-slate-800 border border-neutral-200 dark:border-slate-700 rounded-xl p-1 text-[11px] font-bold">
                    <FastForward className="w-3.5 h-3.5 text-neutral-400 mx-1 shrink-0" />
                    {([0.1, 0.25, 0.5, 1, 2] as const).map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => setPlaybackSpeed(spd)}
                        className={`px-2 py-0.5 rounded-lg transition-colors cursor-pointer font-mono-tabular ${
                          playbackSpeed === spd
                            ? 'bg-[#141414] dark:bg-sky-600 text-white'
                            : 'text-neutral-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
                        }`}
                      >
                        {spd}×
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex-1 flex items-center gap-2.5 min-w-0">
                  <span className="text-[11px] font-mono-tabular font-bold text-neutral-500 dark:text-slate-400 shrink-0">
                    {years[0]}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(1, maxIdx)}
                    step={0.01}
                    value={maxIdx > 0 ? animProgress : 1}
                    onChange={(e) => {
                      setIsPlaying(false);
                      setPauseTargetIdx(null);
                      setAnimProgress(parseFloat(e.target.value));
                    }}
                    onMouseUp={() =>
                      setAnimProgress((prev) =>
                        Math.min(maxIdx, Math.max(0, Math.round(prev)))
                      )
                    }
                    onTouchEnd={() =>
                      setAnimProgress((prev) =>
                        Math.min(maxIdx, Math.max(0, Math.round(prev)))
                      )
                    }
                    aria-label="Geser Tahun Korelasi"
                    className="flex-1 accent-[#0284C7] cursor-pointer"
                  />
                  <span className="text-[11px] font-mono-tabular font-bold text-neutral-500 dark:text-slate-400 shrink-0">
                    {years[years.length - 1]}
                  </span>
                </div>
              </div>

              {/* Clickable Year Checkpoints */}
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-neutral-200/70 dark:border-slate-800">
                <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-neutral-400 dark:text-slate-500 mr-1">
                  Titik Tahun:
                </span>
                {years.map((yr, idx) => {
                  const isAct = idx === safeIdx;
                  const isSettle = pauseTargetIdx === idx;
                  return (
                    <button
                      key={yr}
                      type="button"
                      onClick={() => {
                        setIsPlaying(false);
                        setPauseTargetIdx(null);
                        setAnimProgress(idx);
                      }}
                      className={`px-2.5 py-0.5 rounded-lg text-[11px] font-mono-tabular font-extrabold border transition-colors cursor-pointer ${
                        isAct
                          ? 'bg-[#0284C7] text-white border-[#0284C7]'
                          : isSettle
                          ? 'bg-sky-100 dark:bg-sky-900/60 text-[#0284C7] border-sky-400 animate-pulse'
                          : idx <= safeIdx || isAtEnd
                          ? 'bg-white dark:bg-slate-800 text-neutral-700 dark:text-slate-200 border-neutral-200 dark:border-slate-700 hover:border-[#0284C7]'
                          : 'bg-transparent text-neutral-400 dark:text-slate-500 border-neutral-200/60 dark:border-slate-800 hover:text-neutral-700'
                      }`}
                    >
                      {yr}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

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
                <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-neutral-500 dark:text-slate-400 mt-1">
                  {primaryScope && (
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold border ${primaryScope.className}`}
                    >
                      {primaryScope.label}
                    </span>
                  )}
                  <span>· {primaryInd.period}</span>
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
                    semA.isNeutral
                      ? 'bg-sky-50 dark:bg-slate-800 text-slate-700 dark:text-sky-200 border-sky-200 dark:border-slate-600'
                      : semA.isFavorable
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
                <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-neutral-500 dark:text-slate-400 mt-1">
                  {secondaryScope && (
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold border ${secondaryScope.className}`}
                    >
                      {secondaryScope.label}
                    </span>
                  )}
                  <span>· {secondaryInd.period}</span>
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
                    semB.isNeutral
                      ? 'bg-sky-50 dark:bg-slate-800 text-slate-700 dark:text-sky-200 border-sky-200 dark:border-slate-600'
                      : semB.isFavorable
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
        </>
        )}
      </div>
    </section>
  );
};
