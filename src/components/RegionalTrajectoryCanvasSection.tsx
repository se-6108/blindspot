import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  CheckSquare,
  Download,
  Eye,
  EyeOff,
  FastForward,
  Info,
  Layers,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Square,
  Tag,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  INITIAL_REGIONS,
  MultiRegionMetricDataset,
  REGION_COLOR_PALETTE,
} from '../data/kapuasHulu6108Data';
import { AiChartAnalysisResult, DirectionSemantics, StrategicIndicator } from '../types';
import {
  evaluateChangeConnotation,
  formatIndonesianDate,
} from '../utils/dateUtils';
import {
  downloadMultiRegionCanvasPng,
  MultiRegionCanvasExportSeries,
  TrajectoryLineStyle,
} from '../utils/exportUtils';
import { AiChartAnalyzerPanel } from './AiChartAnalyzerPanel';
import { CustomDropdown, DropdownOption } from './CustomDropdown';

interface RegionalTrajectoryCanvasSectionProps {
  indicators: StrategicIndicator[];
  benchmarkMetrics: MultiRegionMetricDataset[];
  brandName?: string;
  subBrand?: string;
  isDarkMode?: boolean;
  onShowToast?: (message: string) => void;
}

interface UnifiedCanvasMetric {
  statistic_id: string;
  title: string;
  unit: string;
  decimals: number;
  direction_semantics: DirectionSemantics;
  sourceNote: string;
  releaseDate: string;
  availableYears: string[];
  yearlyByRegion: Record<string, Record<string, number>>;
}

interface PlotPoint {
  x: number;
  y: number;
  val: number;
  year: string;
  idx: number;
}

interface CanvasSeriesItem {
  code: string;
  shortName: string;
  fullName: string;
  level: string;
  hex: string;
  isPrimary: boolean;
  values: (number | null)[];
  pts: PlotPoint[];
  fullPath: string;
  areaPath: string;
  head: { x: number; y: number } | null;
  discreteVal: number | null;
  discreteYear: string;
}

interface RightEdgeLabelItem {
  key: string;
  code: string;
  indicatorIndex: 1 | 2;
  indicatorTag: string;
  rawY: number;
  y: number;
  hex: string;
  shortName: string;
  valStr: string;
  unit: string;
  isPrimary: boolean;
  headX: number;
  lineStyle: TrajectoryLineStyle;
}

const CANVAS_SELECTED_REGIONS_KEY = 'blindspot_canvas_regions_v1';
const CANVAS_SHORT_LABELS_KEY = 'blindspot_canvas_short_labels_v1';

function deriveDefaultShortLabel(title: string, statId: string): string {
  const t = `${title} ${statId}`.toLowerCase();
  if (t.includes('garis kemiskinan') || t.includes('gk_')) return 'GK';
  if (t.includes('(p0)') || t.includes('penduduk miskin')) return 'P0';
  if (t.includes('(p1)') || t.includes('kedalaman kemiskinan')) return 'P1';
  if (t.includes('(p2)') || t.includes('keparahan kemiskinan')) return 'P2';
  if (t.includes('(tpt)') || t.includes('pengangguran terbuka')) return 'TPT';
  if (t.includes('(tpak)') || t.includes('partisipasi angkatan')) return 'TPAK';
  if (t.includes('(ipm)') || t.includes('pembangunan manusia')) return 'IPM';
  if (t.includes('(uhh)') || t.includes('harapan hidup')) return 'UHH';
  if (t.includes('(hls)') || t.includes('harapan lama sekolah')) return 'HLS';
  if (t.includes('(rls)') || t.includes('rata-rata lama sekolah')) return 'RLS';
  if (t.includes('pertumbuhan ekonomi') || t.includes('pdrb')) return 'PDRB';
  if (t.includes('gini')) return 'Gini';
  if (t.includes('inflasi')) return 'Inflasi';
  if (t.includes('jumlah penduduk')) return 'Penduduk';

  // Extract short acronym inside parentheses if present (e.g., "(IKP)")
  const parenMatch = title.match(/\(([A-Za-z0-9\-]{2,8})\)/);
  if (parenMatch) return parenMatch[1];

  const words = title.trim().split(/\s+/).filter(Boolean);
  if (words.length === 1) return words[0].slice(0, 12);
  return words.slice(0, 2).join(' ').slice(0, 12);
}

const LINE_STYLE_OPTIONS: {
  value: TrajectoryLineStyle;
  label: string;
  dashArray?: string;
}[] = [
  { value: 'solid', label: 'Solid', dashArray: undefined },
  { value: 'dashed', label: 'Putus-putus', dashArray: '8 5' },
  { value: 'dotted', label: 'Titik-titik', dashArray: '2.5 4.5' },
  { value: 'dashdot', label: 'Garis-Titik', dashArray: '9 4 2.5 4' },
];

function getSvgDashArray(style: TrajectoryLineStyle): string | undefined {
  switch (style) {
    case 'dashed':
      return '8 5';
    case 'dotted':
      return '2.5 4.5';
    case 'dashdot':
      return '9 4 2.5 4';
    case 'solid':
    default:
      return undefined;
  }
}

const REGION_PRESETS: {
  id: string;
  label: string;
  description: string;
  codes: string[];
}[] = [
  {
    id: 'tri_level',
    label: 'Lintas Level (Kab · Prov · Nasional)',
    description: 'Kapuas Hulu vs Prov. Kalbar vs Nasional',
    codes: ['6108', '6100', '0000'],
  },
  {
    id: 'tetangga',
    label: 'Koridor Timur Kalbar',
    description: 'Kapuas Hulu, Sintang, Melawi, Sekadau, Sanggau',
    codes: ['6108', '6107', '6110', '6109', '6105'],
  },
  {
    id: 'kota_prov',
    label: 'Hulu vs Pusat Kota',
    description: 'Kapuas Hulu, Pontianak, Singkawang, Kubu Raya, Kalbar',
    codes: ['6108', '6171', '6172', '6112', '6100'],
  },
  {
    id: 'all_kalbar',
    label: 'Semua 16 Wilayah',
    description: 'Seluruh 14 Kab/Kota Kalbar + Provinsi + Nasional',
    codes: INITIAL_REGIONS.map((r) => r.code),
  },
];

function buildSmoothCubicPath(pts: { x: number; y: number }[]): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    // Uniform 1/3 & 2/3 X control points guarantee Bx(t) === x0 + t*(x1 - x0) identically,
    // so By(t) = y0 + (y1 - y0)*(3t^2 - 2t^3) locks moving head dots onto the curve with 0px drift!
    const dx = p1.x - p0.x;
    const cpx1 = p0.x + dx / 3;
    const cpy1 = p0.y;
    const cpx2 = p0.x + (2 * dx) / 3;
    const cpy2 = p1.y;
    d += ` C ${cpx1.toFixed(2)} ${cpy1.toFixed(2)}, ${cpx2.toFixed(2)} ${cpy2.toFixed(2)}, ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`;
  }
  return d;
}

function resolveDiscreteAtIdx(
  values: (number | null)[],
  years: string[],
  targetIdx: number
): { val: number; yearUsed: string; usedIdx: number } | null {
  if (years.length === 0) return null;
  const clamped = Math.min(years.length - 1, Math.max(0, targetIdx));
  const direct = values[clamped];
  if (typeof direct === 'number' && Number.isFinite(direct)) {
    return { val: direct, yearUsed: years[clamped], usedIdx: clamped };
  }
  for (let i = clamped - 1; i >= 0; i--) {
    const prev = values[i];
    if (typeof prev === 'number' && Number.isFinite(prev)) {
      return { val: prev, yearUsed: years[i], usedIdx: i };
    }
  }
  return null;
}

function formatMetricNum(v: number, decimals: number): string {
  return v.toFixed(Math.max(2, decimals)).replace('.', ',');
}

function diamondPoints(cx: number, cy: number, r: number): string {
  return `${cx.toFixed(1)},${(cy - r).toFixed(1)} ${(cx + r).toFixed(1)},${cy.toFixed(1)} ${cx.toFixed(1)},${(cy + r).toFixed(1)} ${(cx - r).toFixed(1)},${cy.toFixed(1)}`;
}

export const RegionalTrajectoryCanvasSection: React.FC<
  RegionalTrajectoryCanvasSectionProps
> = ({
  indicators,
  benchmarkMetrics,
  brandName = 'BLINDSPOT',
  subBrand = "Revealing the facts you didn't see coming.",
  isDarkMode,
  onShowToast,
}) => {
  // 1. Build unified catalog combining active benchmarkMetrics + any multi-year indicators from Supabase/Admin
  const unifiedMetrics: UnifiedCanvasMetric[] = useMemo(() => {
    const map = new Map<string, UnifiedCanvasMetric>();
    const activeHeadlineStatIds = new Set(
      indicators
        .filter((ind) => ind.default_theme !== 'benchmark_region' && ind.is_show)
        .map((ind) => ind.statistic_id || ind.id)
    );

    benchmarkMetrics.forEach((metric) => {
      if (!activeHeadlineStatIds.has(metric.statistic_id)) return;
      let resolvedLatestYear = metric.latestYear || '2025';
      const yearlyByRegion: Record<string, Record<string, number>> = {};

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

      map.set(metric.statistic_id, {
        statistic_id: metric.statistic_id,
        title: metric.title,
        unit: metric.unit,
        decimals: metric.decimals,
        direction_semantics: metric.direction_semantics,
        sourceNote: metric.sourceNote,
        releaseDate: metric.releaseDate,
        availableYears: [],
        yearlyByRegion,
      });
    });

    const mergeIndicatorIntoEntry = (
      entry: UnifiedCanvasMetric,
      ind: StrategicIndicator
    ) => {
      if (!entry.yearlyByRegion[ind.region_code]) {
        entry.yearlyByRegion[ind.region_code] = {};
      }
      for (let i = 0; i < ind.historical_years.length; i++) {
        const hy = String(ind.historical_years[i] || '').trim();
        const hv = Number(ind.historical_values[i]);
        if (/^\d{4}$/.test(hy) && Number.isFinite(hv)) {
          entry.yearlyByRegion[ind.region_code][hy] = hv;
        }
      }
      const parsedVal = parseFloat(ind.value);
      if (/^\d{4}$/.test(ind.year) && !Number.isNaN(parsedVal)) {
        entry.yearlyByRegion[ind.region_code][ind.year] = parsedVal;
      }
      if (ind.region_code === '6108' && ind.release_date) {
        entry.releaseDate = ind.release_date;
      }
    };

    // Pass 1: Headline visible indicators (create entry if not already in benchmarkMetrics)
    indicators.forEach((ind) => {
      if (ind.default_theme === 'benchmark_region' || !ind.is_show) return;
      const statId = ind.statistic_id || ind.id;
      let entry = map.get(statId);
      if (!entry) {
        const sampleVal = String(ind.value || '');
        const decMatch = sampleVal.split('.')[1];
        const guessedDecimals = decMatch ? Math.min(3, decMatch.length) : 2;
        entry = {
          statistic_id: statId,
          title: ind.name,
          unit: ind.unit,
          decimals: guessedDecimals,
          direction_semantics: ind.direction_semantics,
          sourceNote: ind.notes || 'Publikasi Resmi BPS',
          releaseDate: ind.release_date || '',
          availableYears: [],
          yearlyByRegion: {},
        };
        map.set(statId, entry);
      }
      mergeIndicatorIntoEntry(entry, ind);
    });

    // Pass 2: Persisted non-core Kalbar district benchmark rows from Supabase DB
    indicators.forEach((ind) => {
      if (ind.default_theme !== 'benchmark_region') return;
      const statId = ind.statistic_id || ind.id;
      const entry = map.get(statId);
      if (!entry) return;
      mergeIndicatorIntoEntry(entry, ind);
    });

    const list: UnifiedCanvasMetric[] = [];
    map.forEach((entry) => {
      const yearSet = new Set<string>();
      Object.values(entry.yearlyByRegion).forEach((ym) => {
        Object.keys(ym).forEach((y) => yearSet.add(y));
      });
      entry.availableYears = Array.from(yearSet).sort((a, b) =>
        a.localeCompare(b)
      );
      if (entry.availableYears.length > 0) {
        list.push(entry);
      }
    });

    return list;
  }, [benchmarkMetrics, indicators]);

  // Indicator 1 (primary) & optional Indicator 2 (max 2 indicators)
  const [selectedStatId, setSelectedStatId] = useState<string>(
    () => unifiedMetrics[0]?.statistic_id || 'stat_ekon_pdrb_growth'
  );
  const [selectedStatId2, setSelectedStatId2] = useState<string | null>(null);

  useEffect(() => {
    if (
      unifiedMetrics.length > 0 &&
      !unifiedMetrics.some((m) => m.statistic_id === selectedStatId)
    ) {
      setSelectedStatId(unifiedMetrics[0].statistic_id);
    }
    if (
      selectedStatId2 &&
      !unifiedMetrics.some((m) => m.statistic_id === selectedStatId2)
    ) {
      setSelectedStatId2(null);
    }
  }, [unifiedMetrics, selectedStatId, selectedStatId2]);
  const [lineStyle1, setLineStyle1] = useState<TrajectoryLineStyle>('solid');
  const [lineStyle2, setLineStyle2] = useState<TrajectoryLineStyle>('dashed');

  // Custom short labels (aliases) per indicator persisted in localStorage
  const [customShortLabels, setCustomShortLabels] = useState<
    Record<string, string>
  >(() => {
    try {
      const raw = window.localStorage.getItem(CANVAS_SHORT_LABELS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {
      // ignore
    }
    return {};
  });

  const updateCustomShortLabel = (statId: string, nextVal: string) => {
    setCustomShortLabels((prev) => {
      const copy = { ...prev };
      const cleaned = nextVal.slice(0, 14);
      if (cleaned.trim() === '') {
        delete copy[statId];
      } else {
        copy[statId] = cleaned;
      }
      try {
        window.localStorage.setItem(
          CANVAS_SHORT_LABELS_KEY,
          JSON.stringify(copy)
        );
      } catch {
        // ignore
      }
      return copy;
    });
  };

  // Quick in-canvas & fullscreen visibility toggles (without scrolling up!)
  const [hiddenRegionCodes, setHiddenRegionCodes] = useState<string[]>([]);
  const [showSeries1, setShowSeries1] = useState<boolean>(true);
  const [showSeries2, setShowSeries2] = useState<boolean>(true);
  const [showCovidBoundary, setShowCovidBoundary] = useState<boolean>(true);
  const [showStageRegionPicker, setShowStageRegionPicker] =
    useState<boolean>(false);

  const activeMetric = useMemo(
    () =>
      unifiedMetrics.find((m) => m.statistic_id === selectedStatId) ||
      unifiedMetrics[0],
    [unifiedMetrics, selectedStatId]
  );

  const activeMetric2 = useMemo(() => {
    if (!selectedStatId2 || !activeMetric) return null;
    if (selectedStatId2 === activeMetric.statistic_id) return null;
    return (
      unifiedMetrics.find((m) => m.statistic_id === selectedStatId2) || null
    );
  }, [unifiedMetrics, selectedStatId2, activeMetric]);

  const isDualMode = Boolean(activeMetric2);

  const shortLabel1 = useMemo(() => {
    if (!activeMetric) return 'Ind. 1';
    const custom = customShortLabels[activeMetric.statistic_id]?.trim();
    return custom || deriveDefaultShortLabel(activeMetric.title, activeMetric.statistic_id);
  }, [activeMetric, customShortLabels]);

  const shortLabel2 = useMemo(() => {
    if (!activeMetric2) return 'Ind. 2';
    const custom = customShortLabels[activeMetric2.statistic_id]?.trim();
    return custom || deriveDefaultShortLabel(activeMetric2.title, activeMetric2.statistic_id);
  }, [activeMetric2, customShortLabels]);

  const hasCustomLabel1 = Boolean(
    activeMetric && customShortLabels[activeMetric.statistic_id]?.trim()
  );

  // Selected regions (persisted in localStorage)
  const [selectedRegionCodes, setSelectedRegionCodes] = useState<string[]>(
    () => {
      try {
        const raw = window.localStorage.getItem(CANVAS_SELECTED_REGIONS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      } catch {
        // ignore
      }
      return ['6108', '6100', '0000'];
    }
  );

  const persistRegions = (next: string[]) => {
    setSelectedRegionCodes(next);
    setHiddenRegionCodes((prev) => prev.filter((c) => next.includes(c)));
    try {
      window.localStorage.setItem(
        CANVAS_SELECTED_REGIONS_KEY,
        JSON.stringify(next)
      );
    } catch {
      // ignore
    }
  };

  // Regions that have data for activeMetric (or activeMetric2)
  const availableRegionsForMetric = useMemo(() => {
    if (!activeMetric) return [];
    const codeSet = new Set<string>();
    Object.keys(activeMetric.yearlyByRegion).forEach((code) => {
      if (Object.keys(activeMetric.yearlyByRegion[code] || {}).length > 0) {
        codeSet.add(code);
      }
    });
    if (activeMetric2) {
      Object.keys(activeMetric2.yearlyByRegion).forEach((code) => {
        if (Object.keys(activeMetric2.yearlyByRegion[code] || {}).length > 0) {
          codeSet.add(code);
        }
      });
    }
    return INITIAL_REGIONS.filter((r) => codeSet.has(r.code));
  }, [activeMetric, activeMetric2]);

  const effectiveRegionCodes = useMemo(() => {
    const availSet = new Set(availableRegionsForMetric.map((r) => r.code));
    const filtered = selectedRegionCodes.filter((c) => availSet.has(c));
    if (filtered.length > 0) return filtered;
    return availableRegionsForMetric.slice(0, 3).map((r) => r.code);
  }, [selectedRegionCodes, availableRegionsForMetric]);

  const visibleRegionCodes = useMemo(() => {
    const shown = effectiveRegionCodes.filter(
      (c) => !hiddenRegionCodes.includes(c)
    );
    return shown;
  }, [effectiveRegionCodes, hiddenRegionCodes]);

  // Timeline years spanned by chosen regions across Indicator 1 (and Indicator 2 if active)
  const timelineYears = useMemo(() => {
    if (!activeMetric) return [];
    const yrSet = new Set<string>();
    effectiveRegionCodes.forEach((code) => {
      Object.keys(activeMetric.yearlyByRegion[code] || {}).forEach((yr) =>
        yrSet.add(yr)
      );
      if (activeMetric2) {
        Object.keys(activeMetric2.yearlyByRegion[code] || {}).forEach((yr) =>
          yrSet.add(yr)
        );
      }
    });
    const sorted = Array.from(yrSet).sort((a, b) => a.localeCompare(b));
    return sorted.length > 0 ? sorted : activeMetric.availableYears;
  }, [activeMetric, activeMetric2, effectiveRegionCodes]);

  // Playback state — Default speed is 0.1x; Pause smoothly auto-locates to next integer year!
  const maxStep = Math.max(0, timelineYears.length - 1);
  const [animProgress, setAnimProgress] = useState<number>(maxStep);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [pauseTargetIdx, setPauseTargetIdx] = useState<number | null>(null);
  const [playbackSpeed, setPlaybackSpeed] = useState<0.1 | 0.25 | 0.5 | 1 | 2>(
    0.1
  );
  const [hoveredYearIdx, setHoveredYearIdx] = useState<number | null>(null);
  const [hoveredPointKey, setHoveredPointKey] = useState<string | null>(null);
  const [showRegionDrawer, setShowRegionDrawer] = useState<boolean>(false);
  const [canvasAiAnalysis, setCanvasAiAnalysis] =
    useState<AiChartAnalysisResult | null>(null);
  const [includeAiInPng, setIncludeAiInPng] = useState<boolean>(false);

  // Fullscreen state (native Fullscreen API + full-viewport fallback for iframes)
  const canvasStageRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState<boolean>(false);
  const [isFallbackFullscreen, setIsFallbackFullscreen] =
    useState<boolean>(false);
  const isFullscreen = isNativeFullscreen || isFallbackFullscreen;

  const rafRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number | null>(null);
  const pauseTargetRef = useRef<number | null>(null);
  pauseTargetRef.current = pauseTargetIdx;

  // Reset to latest year when indicators or timeline length change
  useEffect(() => {
    setIsPlaying(false);
    setPauseTargetIdx(null);
    setAnimProgress(maxStep);
    setHoveredYearIdx(null);
    setHoveredPointKey(null);
    setCanvasAiAnalysis(null);
  }, [selectedStatId, selectedStatId2, maxStep]);

  // Smooth 60fps requestAnimationFrame loop with auto-locate settle on Pause
  useEffect(() => {
    if (!isPlaying || maxStep <= 0) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      lastFrameTimeRef.current = null;
      return;
    }

    const baseStepsPerSecond = 0.85 * playbackSpeed;

    const tick = (now: number) => {
      if (lastFrameTimeRef.current === null) {
        lastFrameTimeRef.current = now;
      }
      const dtSec = Math.min(0.1, (now - lastFrameTimeRef.current) / 1000);
      lastFrameTimeRef.current = now;

      const settleTarget = pauseTargetRef.current;
      // When settling to a paused integer checkpoint, glide smoothly at a crisp pace so user doesn't wait long at 0.1x
      const effectiveSpeed =
        settleTarget !== null
          ? Math.max(baseStepsPerSecond, 1.35)
          : baseStepsPerSecond;

      let shouldStop = false;
      setAnimProgress((prev) => {
        const next = prev + dtSec * effectiveSpeed;
        if (settleTarget !== null && next >= settleTarget) {
          shouldStop = true;
          return settleTarget;
        }
        if (next >= maxStep) {
          shouldStop = true;
          return maxStep;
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
  }, [isPlaying, maxStep, playbackSpeed]);

  const handleTogglePlay = useCallback(() => {
    if (maxStep <= 0) return;
    if (isPlaying) {
      // If user clicks Jeda a second time while already settling, snap immediately to checkpoint
      if (pauseTargetRef.current !== null) {
        const snapIdx = pauseTargetRef.current;
        setIsPlaying(false);
        setPauseTargetIdx(null);
        setAnimProgress(snapIdx);
        return;
      }
      const nearestInt = Math.round(animProgress);
      if (Math.abs(animProgress - nearestInt) <= 0.025) {
        setIsPlaying(false);
        setPauseTargetIdx(null);
        setAnimProgress(nearestInt);
        return;
      }
      // Smoothly continue and auto-locate onto the next official integer year
      const nextCheckpoint = Math.min(maxStep, Math.ceil(animProgress));
      setPauseTargetIdx(nextCheckpoint);
      return;
    }

    setPauseTargetIdx(null);
    setHoveredYearIdx(null);
    if (animProgress >= maxStep - 0.01) {
      setAnimProgress(0);
    }
    setIsPlaying(true);
  }, [animProgress, isPlaying, maxStep]);

  const handleReplay = () => {
    if (maxStep <= 0) return;
    setPauseTargetIdx(null);
    setHoveredYearIdx(null);
    setAnimProgress(0);
    setIsPlaying(true);
  };

  const handleJumpToYear = (idx: number) => {
    const clamped = Math.min(maxStep, Math.max(0, idx));
    setIsPlaying(false);
    setPauseTargetIdx(null);
    setHoveredYearIdx(null);
    setAnimProgress(clamped);
  };

  // Fullscreen listeners & Esc / Space shortcuts
  useEffect(() => {
    const onFsChange = () => {
      const active = document.fullscreenElement === canvasStageRef.current;
      setIsNativeFullscreen(active);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'Escape' && isFallbackFullscreen) {
        setIsFallbackFullscreen(false);
      } else if (e.key === ' ' && tag !== 'BUTTON') {
        e.preventDefault();
        handleTogglePlay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen, isFallbackFullscreen, handleTogglePlay]);

  const handleToggleFullscreen = async () => {
    if (isFullscreen) {
      if (document.fullscreenElement) {
        try {
          await document.exitFullscreen();
        } catch {
          // ignore
        }
      }
      setIsNativeFullscreen(false);
      setIsFallbackFullscreen(false);
      return;
    }

    const el = canvasStageRef.current;
    if (el && typeof el.requestFullscreen === 'function') {
      try {
        await el.requestFullscreen();
        setIsNativeFullscreen(true);
        return;
      } catch {
        // Fallback for sandboxed iframes where Fullscreen API is blocked
      }
    }
    setIsFallbackFullscreen(true);
  };

  const handleToggleRegion = (code: string) => {
    if (selectedRegionCodes.includes(code)) {
      if (selectedRegionCodes.length <= 1) {
        onShowToast?.('Minimal 1 wilayah harus tetap dipilih di kanvas.');
        return;
      }
      persistRegions(selectedRegionCodes.filter((c) => c !== code));
    } else {
      persistRegions([...selectedRegionCodes, code]);
    }
  };

  const handleToggleRegionVisibility = (code: string) => {
    setHiddenRegionCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  // STRICT DISCRETE STEP-FLOOR YEAR INDEX:
  // Holds the official year `Math.floor(animProgress)` until the moving dot reaches the next integer year!
  const discreteYearIdx = Math.min(
    maxStep,
    Math.max(0, Math.floor(animProgress + 1e-6))
  );
  const inspectedYearIdx =
    hoveredYearIdx !== null ? hoveredYearIdx : discreteYearIdx;
  const activeYearLabel = timelineYears[inspectedYearIdx] || '';

  const indicatorDropdownOptions: DropdownOption[] = useMemo(
    () =>
      unifiedMetrics.map((m) => {
        const regCount = Object.keys(m.yearlyByRegion).length;
        return {
          value: m.statistic_id,
          label: m.title,
          sublabel: `${regCount} wilayah · ${m.availableYears[0] || ''}–${
            m.availableYears[m.availableYears.length - 1] || ''
          } (${m.unit})`,
        };
      }),
    [unifiedMetrics]
  );

  const indicator2DropdownOptions: DropdownOption[] = useMemo(
    () => [
      {
        value: '',
        label: 'Tidak ada (1 Indikator saja)',
        sublabel: 'Hanya tampilkan Indikator Utama',
      },
      ...unifiedMetrics
        .filter((m) => m.statistic_id !== activeMetric?.statistic_id)
        .map((m) => {
          const regCount = Object.keys(m.yearlyByRegion).length;
          return {
            value: m.statistic_id,
            label: m.title,
            sublabel: `${regCount} wilayah · ${m.availableYears[0] || ''}–${
              m.availableYears[m.availableYears.length - 1] || ''
            } (${m.unit})`,
          };
        }),
    ],
    [unifiedMetrics, activeMetric?.statistic_id]
  );

  // SVG layout geometry (dynamically expands for Dual Y-Axis + short indicator tags when Indikator 2 is enabled)
  const svgW = isDualMode ? 1250 : 1100;
  const svgH = isDualMode ? 458 : 434;
  const padL = isDualMode ? 72 : 66;
  const rightAxisW = isDualMode ? 78 : 0;
  const padR = isDualMode ? rightAxisW + 368 : 308;
  const padT = isDualMode ? 50 : 44;
  const padB = 48;
  const plotW = svgW - padL - padR;
  const plotR = padL + plotW;
  const plotH = svgH - padT - padB;

  const seriesData = useMemo(() => {
    if (!activeMetric || !showSeries1) return [];
    return visibleRegionCodes.map((code) => {
      const regInfo = INITIAL_REGIONS.find((r) => r.code === code);
      const pal = REGION_COLOR_PALETTE[code] || {
        hex: '#64748B',
        shortName: regInfo?.name || code,
      };
      const yearMap = activeMetric.yearlyByRegion[code] || {};
      const values = timelineYears.map((yr) =>
        yearMap[yr] !== undefined ? yearMap[yr] : null
      );
      return {
        code,
        shortName: pal.shortName,
        fullName: regInfo?.name || pal.shortName,
        level: regInfo?.level || 'Kabupaten',
        hex: pal.hex,
        isPrimary: code === '6108',
        values,
      };
    });
  }, [activeMetric, visibleRegionCodes, timelineYears, showSeries1]);

  const seriesData2 = useMemo(() => {
    if (!activeMetric2 || !showSeries2) return [];
    return visibleRegionCodes.map((code) => {
      const regInfo = INITIAL_REGIONS.find((r) => r.code === code);
      const pal = REGION_COLOR_PALETTE[code] || {
        hex: '#64748B',
        shortName: regInfo?.name || code,
      };
      const yearMap = activeMetric2.yearlyByRegion[code] || {};
      const values = timelineYears.map((yr) =>
        yearMap[yr] !== undefined ? yearMap[yr] : null
      );
      return {
        code,
        shortName: pal.shortName,
        fullName: regInfo?.name || pal.shortName,
        level: regInfo?.level || 'Kabupaten',
        hex: pal.hex,
        isPrimary: code === '6108',
        values,
      };
    });
  }, [activeMetric2, visibleRegionCodes, timelineYears, showSeries2]);

  // Global Y1 scale locked across all timelineYears
  const { minY, spanY } = useMemo(() => {
    const vals: number[] = [];
    seriesData.forEach((s) => {
      s.values.forEach((v) => {
        if (typeof v === 'number' && Number.isFinite(v)) vals.push(v);
      });
    });
    if (vals.length === 0) return { minY: 0, spanY: 10 };
    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    const sp = hi - lo || 1;
    const paddedMin = lo - sp * 0.14;
    const paddedMax = hi + sp * 0.16;
    return {
      minY: paddedMin,
      spanY: paddedMax - paddedMin || 1,
    };
  }, [seriesData]);

  // Global Y2 scale (Right Y-Axis) locked across all timelineYears
  const { minY2, spanY2 } = useMemo(() => {
    const vals: number[] = [];
    seriesData2.forEach((s) => {
      s.values.forEach((v) => {
        if (typeof v === 'number' && Number.isFinite(v)) vals.push(v);
      });
    });
    if (vals.length === 0) return { minY2: 0, spanY2: 10 };
    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    const sp = hi - lo || 1;
    const paddedMin = lo - sp * 0.14;
    const paddedMax = hi + sp * 0.16;
    return {
      minY2: paddedMin,
      spanY2: paddedMax - paddedMin || 1,
    };
  }, [seriesData2]);

  const getX = (idx: number) =>
    timelineYears.length > 1
      ? padL + (idx / (timelineYears.length - 1)) * plotW
      : padL + plotW / 2;
  const getY1 = (val: number) => padT + plotH - ((val - minY) / spanY) * plotH;
  const getY2 = (val: number) =>
    padT + plotH - ((val - minY2) / spanY2) * plotH;

  // Clip X coordinate driven by smooth continuous animProgress
  const animatedClipX =
    timelineYears.length > 1
      ? padL + (animProgress / (timelineYears.length - 1)) * plotW
      : padL + plotW;

  // Helper to build curves + smooth head coordinates + DISCRETE official values
  const buildSeriesGeometry = (
    rawList: typeof seriesData,
    yMapper: (v: number) => number,
    allowArea: boolean
  ): CanvasSeriesItem[] => {
    const ordered = [
      ...rawList.filter((s) => !s.isPrimary),
      ...rawList.filter((s) => s.isPrimary),
    ];

    return ordered.map((s) => {
      const pts: PlotPoint[] = [];
      s.values.forEach((v, idx) => {
        if (typeof v === 'number' && Number.isFinite(v)) {
          pts.push({
            x: getX(idx),
            y: yMapper(v),
            val: v,
            year: timelineYears[idx],
            idx,
          });
        }
      });

      const fullPath = buildSmoothCubicPath(pts);
      const areaPath =
        allowArea && s.isPrimary && pts.length > 1
          ? `${fullPath} L ${pts[pts.length - 1].x.toFixed(1)} ${(
              padT + plotH
            ).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padT + plotH).toFixed(
              1
            )} Z`
          : '';

      // Smooth visual head position along the exact cubic Bezier curve
      let head: { x: number; y: number } | null = null;
      if (pts.length > 0 && animProgress >= pts[0].idx) {
        let segIdx = -1;
        for (let i = 0; i < pts.length - 1; i++) {
          if (animProgress >= pts[i].idx && animProgress <= pts[i + 1].idx) {
            segIdx = i;
            break;
          }
        }
        if (segIdx >= 0) {
          const p0 = pts[segIdx];
          const p1 = pts[segIdx + 1];
          const t =
            p1.idx > p0.idx ? (animProgress - p0.idx) / (p1.idx - p0.idx) : 1;
          const smoothT = t * t * (3 - 2 * t);
          head = {
            x: p0.x + (p1.x - p0.x) * t,
            y: p0.y + (p1.y - p0.y) * smoothT,
          };
        } else {
          const reached = pts.filter((p) => p.idx <= animProgress + 0.001);
          const last = reached[reached.length - 1];
          if (last) {
            head = { x: last.x, y: last.y };
          }
        }
      }

      // STRICT DISCRETE OFFICIAL VALUE (holds previous year until new integer year is reached)
      const discrete = resolveDiscreteAtIdx(
        s.values,
        timelineYears,
        inspectedYearIdx
      );

      return {
        ...s,
        pts,
        fullPath,
        areaPath,
        head,
        discreteVal: discrete ? discrete.val : null,
        discreteYear: discrete ? discrete.yearUsed : '',
      };
    });
  };

  // Compute curves, smooth heads, and unified de-overlapped discrete right-edge labels
  const renderedData = useMemo(() => {
    const items1 = buildSeriesGeometry(seriesData, getY1, true);
    const items2 = activeMetric2
      ? buildSeriesGeometry(seriesData2, getY2, false)
      : [];

    const labels: RightEdgeLabelItem[] = [];

    items1.forEach((it) => {
      if (it.head && it.discreteVal !== null && activeMetric) {
        labels.push({
          key: `ind1-${it.code}`,
          code: it.code,
          indicatorIndex: 1,
          indicatorTag: shortLabel1,
          rawY: it.head.y,
          y: it.head.y,
          hex: it.hex,
          shortName: it.shortName,
          valStr: formatMetricNum(it.discreteVal, activeMetric.decimals),
          unit: activeMetric.unit,
          isPrimary: it.isPrimary,
          headX: it.head.x,
          lineStyle: lineStyle1,
        });
      }
    });

    if (activeMetric2) {
      items2.forEach((it) => {
        if (it.head && it.discreteVal !== null) {
          labels.push({
            key: `ind2-${it.code}`,
            code: it.code,
            indicatorIndex: 2,
            indicatorTag: shortLabel2,
            rawY: it.head.y,
            y: it.head.y,
            hex: it.hex,
            shortName: it.shortName,
            valStr: formatMetricNum(it.discreteVal, activeMetric2.decimals),
            unit: activeMetric2.unit,
            isPrimary: it.isPrimary,
            headX: it.head.x,
            lineStyle: lineStyle2,
          });
        }
      });
    }

    labels.sort((a, b) => a.rawY - b.rawY);

    const minGap = isDualMode ? 17 : 20;
    const minTop = padT + 6;
    const maxBottom = padT + plotH - 4;

    for (let i = 1; i < labels.length; i++) {
      if (labels[i].y - labels[i - 1].y < minGap) {
        labels[i].y = labels[i - 1].y + minGap;
      }
    }
    for (let i = labels.length - 1; i >= 0; i--) {
      if (labels[i].y > maxBottom) labels[i].y = maxBottom;
      if (i > 0 && labels[i].y - labels[i - 1].y < minGap) {
        labels[i - 1].y = labels[i].y - minGap;
      }
    }
    for (let i = 0; i < labels.length; i++) {
      if (labels[i].y < minTop) labels[i].y = minTop;
    }

    return { items1, items2, labels };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    seriesData,
    seriesData2,
    timelineYears,
    animProgress,
    inspectedYearIdx,
    minY,
    spanY,
    minY2,
    spanY2,
    activeMetric,
    activeMetric2,
    lineStyle1,
    lineStyle2,
    isDualMode,
    shortLabel1,
    shortLabel2,
  ]);

  // Compute COVID-19 structural break reference boundary on timelineYears
  const covidBoundary = useMemo(() => {
    if (timelineYears.length < 2) return null;
    const nums = timelineYears.map((y) => parseInt(y, 10));
    let lastPreIdx = -1;
    let firstCovidIdx = -1;
    let lastPandemicIdx = -1;
    let firstPostIdx = -1;

    nums.forEach((n, idx) => {
      if (n <= 2019) lastPreIdx = idx;
      if (n >= 2020 && firstCovidIdx === -1) firstCovidIdx = idx;
      if (n >= 2020 && n <= 2021) lastPandemicIdx = idx;
      if (n >= 2022 && firstPostIdx === -1) firstPostIdx = idx;
    });

    // Primary case: spans Pre-COVID (<=2019) to COVID/Post-COVID (>=2020)
    if (lastPreIdx >= 0 && firstCovidIdx >= 0) {
      const dividerX = (getX(lastPreIdx) + getX(firstCovidIdx)) / 2;
      const bandEndX =
        lastPandemicIdx >= 0 && firstPostIdx >= 0
          ? (getX(lastPandemicIdx) + getX(firstPostIdx)) / 2
          : lastPandemicIdx >= 0
          ? getX(lastPandemicIdx)
          : dividerX;
      return {
        dividerX,
        bandStartX: dividerX,
        bandEndX: Math.max(dividerX, bandEndX),
        leftLabel: 'Pra-COVID',
        rightLabel: 'COVID-19 & Pasca-COVID',
        bandLabel: bandEndX > dividerX + 32 ? 'Era COVID-19' : '',
      };
    }

    // Secondary case: starts in 2020/2021 and extends into Post-COVID (>=2022)
    if (lastPandemicIdx >= 0 && firstPostIdx >= 0) {
      const dividerX = (getX(lastPandemicIdx) + getX(firstPostIdx)) / 2;
      return {
        dividerX,
        bandStartX: padL,
        bandEndX: dividerX,
        leftLabel: 'Era COVID-19',
        rightLabel: 'Pasca-COVID',
        bandLabel: '',
      };
    }

    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timelineYears, padL, plotW]);

  // Live ranked breakdown at inspectedYearIdx (strict discrete values for Indikator 1 + optional Indikator 2)
  const rankedAtInspectedYear = useMemo(() => {
    if (!activeMetric) return [];
    const map2 = new Map(seriesData2.map((s) => [s.code, s]));

    return seriesData
      .map((s) => {
        const res1 = resolveDiscreteAtIdx(
          s.values,
          timelineYears,
          inspectedYearIdx
        );
        let prevVal: number | null = null;
        let prevYearUsed: string | null = null;
        if (res1) {
          for (let i = res1.usedIdx - 1; i >= 0; i--) {
            if (s.values[i] !== null) {
              prevVal = s.values[i];
              prevYearUsed = timelineYears[i] || null;
              break;
            }
          }
        }
        const delta =
          res1 && prevVal !== null ? res1.val - prevVal : null;

        // Optional Indicator 2 value & delta for the same region
        let val2: number | null = null;
        let delta2: number | null = null;
        let yearUsed2 = '';
        let prevYearUsed2: string | null = null;
        if (activeMetric2) {
          const s2 = map2.get(s.code);
          if (s2) {
            const res2 = resolveDiscreteAtIdx(
              s2.values,
              timelineYears,
              inspectedYearIdx
            );
            if (res2) {
              val2 = res2.val;
              yearUsed2 = res2.yearUsed;
              for (let i = res2.usedIdx - 1; i >= 0; i--) {
                if (s2.values[i] !== null) {
                  delta2 = res2.val - (s2.values[i] as number);
                  prevYearUsed2 = timelineYears[i] || null;
                  break;
                }
              }
            }
          }
        }

        return {
          ...s,
          val: res1 ? res1.val : null,
          yearUsed: res1 ? res1.yearUsed : '',
          prevYearUsed,
          delta,
          val2,
          yearUsed2,
          prevYearUsed2,
          delta2,
        };
      })
      .filter((r) => r.val !== null)
      .sort((a, b) =>
        activeMetric.direction_semantics === 'lower_is_better'
          ? (a.val as number) - (b.val as number)
          : (b.val as number) - (a.val as number)
      );
  }, [
    activeMetric,
    activeMetric2,
    seriesData,
    seriesData2,
    inspectedYearIdx,
    timelineYears,
  ]);

  // Hover point value chips (ALL visible points in hovered year) + floating detail tooltip
  const hoverOverlay = useMemo(() => {
    if (hoveredYearIdx === null || isPlaying || !activeMetric) return null;
    if (hoveredYearIdx < 0 || hoveredYearIdx >= timelineYears.length) return null;
    const yr = timelineYears[hoveredYearIdx];
    const colX = getX(hoveredYearIdx);

    interface HoverChipItem {
      key: string;
      indicatorIndex: 1 | 2;
      code: string;
      shortName: string;
      fullName: string;
      hex: string;
      val: number;
      valFormatted: string;
      unit: string;
      indicatorTag: string;
      indicatorTitle: string;
      rawX: number;
      rawY: number;
      chipY: number;
      isPrimary: boolean;
      delta: number | null;
      prevYear: string;
      directionSemantics: DirectionSemantics;
      decimals: number;
    }

    const collectFrom = (
      items: CanvasSeriesItem[],
      metric: UnifiedCanvasMetric,
      indIdx: 1 | 2,
      tag: string
    ): HoverChipItem[] => {
      const out: HoverChipItem[] = [];
      items.forEach((it) => {
        const pt = it.pts.find((p) => p.idx === hoveredYearIdx);
        if (!pt || pt.idx > animProgress + 0.001) return;
        const prevPts = it.pts.filter((p) => p.idx < hoveredYearIdx);
        const prevPt = prevPts.length > 0 ? prevPts[prevPts.length - 1] : null;
        out.push({
          key: `${indIdx}-${it.code}`,
          indicatorIndex: indIdx,
          code: it.code,
          shortName: it.shortName,
          fullName: it.fullName,
          hex: it.hex,
          val: pt.val,
          valFormatted: formatMetricNum(pt.val, metric.decimals),
          unit: metric.unit,
          indicatorTag: tag,
          indicatorTitle: metric.title,
          rawX: pt.x,
          rawY: pt.y,
          chipY: pt.y,
          isPrimary: it.isPrimary,
          delta: prevPt ? pt.val - prevPt.val : null,
          prevYear: prevPt ? prevPt.year : '',
          directionSemantics: metric.direction_semantics,
          decimals: metric.decimals,
        });
      });
      return out;
    };

    const chips: HoverChipItem[] = [
      ...collectFrom(renderedData.items1, activeMetric, 1, shortLabel1),
      ...(activeMetric2
        ? collectFrom(renderedData.items2, activeMetric2, 2, shortLabel2)
        : []),
    ];

    if (chips.length === 0) return null;

    // Collision-avoidance vertically so every chip in the year column is readable
    chips.sort((a, b) => a.rawY - b.rawY);
    const minGap = 19;
    const minYBound = padT + 10;
    const maxYBound = padT + plotH - 10;
    for (let i = 0; i < chips.length; i++) {
      chips[i].chipY = Math.max(minYBound, Math.min(maxYBound, chips[i].rawY));
    }
    for (let i = 1; i < chips.length; i++) {
      if (chips[i].chipY - chips[i - 1].chipY < minGap) {
        chips[i].chipY = chips[i - 1].chipY + minGap;
      }
    }
    if (chips[chips.length - 1].chipY > maxYBound) {
      chips[chips.length - 1].chipY = maxYBound;
      for (let i = chips.length - 2; i >= 0; i--) {
        if (chips[i + 1].chipY - chips[i].chipY < minGap) {
          chips[i].chipY = Math.max(minYBound, chips[i + 1].chipY - minGap);
        }
      }
    }

    const placeLeft = colX > plotR - 92;
    const focused =
      (hoveredPointKey && chips.find((c) => c.key === hoveredPointKey)) ||
      chips.find((c) => c.isPrimary && c.indicatorIndex === 1) ||
      chips[0];

    return { yr, colX, chips, placeLeft, focused };
  }, [
    hoveredYearIdx,
    hoveredPointKey,
    isPlaying,
    activeMetric,
    activeMetric2,
    timelineYears,
    renderedData,
    animProgress,
    shortLabel1,
    shortLabel2,
    padT,
    plotH,
    plotR,
  ]);

  const handleSvgMouseMove = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      if (isPlaying || timelineYears.length === 0 || !svgRef.current) return;
      const svg = svgRef.current;
      let svgX = 0;
      let svgY = 0;
      const ctm = svg.getScreenCTM();
      if (ctm) {
        const pt = svg.createSVGPoint();
        pt.x = e.clientX;
        pt.y = e.clientY;
        const local = pt.matrixTransform(ctm.inverse());
        svgX = local.x;
        svgY = local.y;
      } else {
        const rect = svg.getBoundingClientRect();
        svgX = ((e.clientX - rect.left) / rect.width) * svgW;
        svgY = ((e.clientY - rect.top) / rect.height) * svgH;
      }

      if (
        svgX < padL - 28 ||
        svgX > plotR + 28 ||
        svgY < padT - 18 ||
        svgY > padT + plotH + 44
      ) {
        setHoveredYearIdx(null);
        setHoveredPointKey(null);
        return;
      }

      let nearestIdx = 0;
      let bestDistX = Infinity;
      for (let i = 0; i < timelineYears.length; i++) {
        if (i > animProgress + 0.001) continue;
        const dx = Math.abs(getX(i) - svgX);
        if (dx < bestDistX) {
          bestDistX = dx;
          nearestIdx = i;
        }
      }

      setHoveredYearIdx(nearestIdx);

      // Find closest visible data point in that year column
      let closestKey: string | null = null;
      let closestDist = 110;
      const scanItems = (items: CanvasSeriesItem[], indIdx: 1 | 2) => {
        items.forEach((it) => {
          const pt = it.pts.find((p) => p.idx === nearestIdx);
          if (!pt || pt.idx > animProgress + 0.001) return;
          const dist = Math.hypot(pt.x - svgX, pt.y - svgY);
          if (dist < closestDist) {
            closestDist = dist;
            closestKey = `${indIdx}-${it.code}`;
          }
        });
      };
      scanItems(renderedData.items1, 1);
      if (activeMetric2) scanItems(renderedData.items2, 2);
      setHoveredPointKey(closestKey);
    },
    [
      isPlaying,
      timelineYears,
      svgW,
      svgH,
      padL,
      plotR,
      padT,
      plotH,
      animProgress,
      renderedData,
      activeMetric2,
    ]
  );

  // AI Analyzer context summary strings (includes Indikator 2 when active)
  const aiSummaryStrings = useMemo(() => {
    if (!activeMetric) return { seriesSummary: '', regionsSummary: '' };
    const part1 = seriesData
      .map((s) => {
        const pts = timelineYears
          .map((yr, idx) =>
            s.values[idx] !== null
              ? `${yr}: ${formatMetricNum(
                  s.values[idx] as number,
                  activeMetric.decimals
                )}`
              : null
          )
          .filter(Boolean)
          .join(', ');
        return `${s.fullName} (${s.level}) [${pts}]`;
      })
      .join(' | ');

    let seriesSummary = `[Indikator 1: ${activeMetric.title} (${activeMetric.unit})] ${part1}`;

    if (activeMetric2 && seriesData2.length > 0) {
      const part2 = seriesData2
        .map((s) => {
          const pts = timelineYears
            .map((yr, idx) =>
              s.values[idx] !== null
                ? `${yr}: ${formatMetricNum(
                    s.values[idx] as number,
                    activeMetric2.decimals
                  )}`
                : null
            )
            .filter(Boolean)
            .join(', ');
          return `${s.fullName} [${pts}]`;
        })
        .join(' | ');
      seriesSummary += ` || [Indikator 2: ${activeMetric2.title} (${activeMetric2.unit})] ${part2}`;
    }

    const regionsSummary = rankedAtInspectedYear
      .map((r, idx) => {
        const dStr =
          r.delta !== null
            ? ` (${r.delta > 0 ? '+' : ''}${formatMetricNum(
                r.delta,
                activeMetric.decimals
              )})`
            : '';
        const ind2Part =
          activeMetric2 && r.val2 !== null
            ? ` | ${activeMetric2.title}: ${formatMetricNum(
                r.val2,
                activeMetric2.decimals
              )} ${activeMetric2.unit}`
            : '';
        return `#${idx + 1} ${r.fullName} [${r.level}]: ${formatMetricNum(
          r.val as number,
          activeMetric.decimals
        )} ${activeMetric.unit}${dStr}${ind2Part}`;
      })
      .join('; ');

    return { seriesSummary, regionsSummary };
  }, [
    activeMetric,
    activeMetric2,
    seriesData,
    seriesData2,
    timelineYears,
    rankedAtInspectedYear,
  ]);

  if (!activeMetric) return null;

  const fmtVal = (v: number) => formatMetricNum(v, activeMetric.decimals);
  const fmtVal2 = (v: number) =>
    activeMetric2 ? formatMetricNum(v, activeMetric2.decimals) : String(v);

  const handleDownloadPng = () => {
    if (seriesData.length === 0 && seriesData2.length === 0) {
      onShowToast?.(
        'Tampilkan minimal 1 wilayah/garis di grafik sebelum mengekspor PNG.'
      );
      return;
    }

    const exportSeries: MultiRegionCanvasExportSeries[] = seriesData.map((s) => ({
      code: s.code,
      shortName: s.shortName,
      fullName: s.fullName,
      level: s.level,
      hex: s.hex,
      isPrimary: s.isPrimary,
      values: s.values,
    }));

    const exportSecondary =
      activeMetric2 && seriesData2.length > 0
        ? {
            title: activeMetric2.title,
            shortLabel: shortLabel2,
            unit: activeMetric2.unit,
            decimals: activeMetric2.decimals,
            directionSemantics: activeMetric2.direction_semantics,
            lineStyle: lineStyle2,
            series: seriesData2.map((s) => ({
              code: s.code,
              shortName: s.shortName,
              fullName: s.fullName,
              level: s.level,
              hex: s.hex,
              isPrimary: s.isPrimary,
              values: s.values,
            })),
          }
        : null;

    downloadMultiRegionCanvasPng({
      indicatorTitle: activeMetric.title,
      indicatorShortLabel1: shortLabel1,
      unit: activeMetric.unit,
      decimals: activeMetric.decimals,
      directionSemantics: activeMetric.direction_semantics,
      lineStyle1,
      showCovidBoundary,
      years: timelineYears,
      activeYearIdx: inspectedYearIdx,
      series: exportSeries,
      secondaryMetric: exportSecondary,
      sourceNote: activeMetric2
        ? `${activeMetric.sourceNote} · ${activeMetric2.sourceNote}`
        : activeMetric.sourceNote,
      releaseDate: activeMetric.releaseDate,
      brandName,
      subBrand,
      isDarkMode,
      includeAiAnalysis: includeAiInPng,
      aiAnalysis: canvasAiAnalysis,
    });

    onShowToast?.(
      includeAiInPng && canvasAiAnalysis
        ? `PNG HD Lab Analisis + Analisis AI diunduh (${activeYearLabel}).`
        : `PNG HD Lab Analisis diunduh (${activeYearLabel}).`
    );
  };

  const macroRegions = availableRegionsForMetric.filter(
    (r) => r.level === 'Nasional' || r.level === 'Provinsi'
  );
  const kabKotaRegions = availableRegionsForMetric.filter(
    (r) => r.level === 'Kabupaten' || r.level === 'Kota'
  );

  const dash1 = getSvgDashArray(lineStyle1);
  const dash2 = getSvgDashArray(lineStyle2);

  const lineStyleDropdownOptions: DropdownOption[] = LINE_STYLE_OPTIONS.map(
    (opt) => ({
      value: opt.value,
      label: opt.label,
    })
  );

  return (
    <section className="space-y-6">
      {/* =====================================================================
          1. CONTROL HEADER CARD: Indicator 1 & Optional Indicator 2 + Line Styles + Presets + Export PNG
         ===================================================================== */}
      <div className="bg-white dark:bg-[#111827] border border-neutral-200/95 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-[0_4px_0_0_rgba(15,23,42,0.05),0_12px_28px_-8px_rgba(15,23,42,0.08)] space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-neutral-200/80 dark:border-slate-800">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-[#0284C7] dark:text-sky-400">
              <Layers className="w-3.5 h-3.5" />
              <span>Lab Analisis Lintas Wilayah &amp; Dual Indikator</span>
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-[#141414] dark:text-white tracking-tight">
              Bandingkan Pergerakan Antar Daerah hingga 2 Indikator Sekaligus
            </h2>
            <p className="text-xs text-neutral-500 dark:text-slate-400 max-w-2xl">
              Angka label bersifat diskrit sesuai rilis tahun resmi. Putar animasi, klik langsung titik tahun untuk lompat cepat, ubah mode Layar Penuh, atau sandingkan Indikator ke-2 dengan Dual Sumbu Y.
            </p>
          </div>

          {/* Export PNG HD + Optional AI Toggle */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <label
              className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer select-none transition-colors ${
                includeAiInPng
                  ? 'bg-sky-50 dark:bg-sky-950/60 border-sky-300 dark:border-sky-700 text-[#0284C7] dark:text-sky-300'
                  : 'bg-[#F8FAFC] dark:bg-slate-800 border-neutral-200 dark:border-slate-700 text-neutral-600 dark:text-slate-300'
              }`}
              title={
                canvasAiAnalysis
                  ? 'Sertakan ringkasan Analisis AI di bagian bawah gambar PNG'
                  : 'Klik tombol Analisis AI di bawah grafik terlebih dahulu agar analisis ikut tercetak'
              }
            >
              <input
                type="checkbox"
                checked={includeAiInPng}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setIncludeAiInPng(checked);
                  if (checked && !canvasAiAnalysis) {
                    onShowToast?.(
                      'Klik tombol "Analisis AI" di bawah kanvas agar hasil analisis ikut tercetak di PNG.'
                    );
                  }
                }}
                className="w-3.5 h-3.5 accent-[#0284C7]"
              />
              <Sparkles className="w-3.5 h-3.5 text-[#0284C7] dark:text-sky-400" />
              <span>Sertakan Analisis AI</span>
            </label>

            <button
              type="button"
              onClick={handleDownloadPng}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold text-white bg-[#0284C7] hover:bg-sky-700 shadow-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>Unduh PNG HD</span>
            </button>
          </div>
        </div>

        {/* Row 2: Dual Indicator Pickers, Line Styles & Custom Short Label Aliases */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Indicator 1 Picker + Line Style + Short Label Alias */}
          <div className="lg:col-span-6 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[11px] font-extrabold uppercase tracking-wider text-neutral-500 dark:text-slate-400">
                1. Indikator Utama {isDualMode ? '(Sumbu Y Kiri · ●)' : ''}
              </label>
              <span className="text-[10.5px] font-bold text-[#0284C7] dark:text-sky-400">
                Gaya Garis 1
              </span>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <CustomDropdown
                value={activeMetric.statistic_id}
                options={indicatorDropdownOptions}
                onChange={(val) => {
                  setSelectedStatId(val);
                  if (val === selectedStatId2) {
                    setSelectedStatId2(null);
                  }
                }}
                ariaLabel="Pilih Indikator Utama Lab Analisis"
                icon={<TrendingUp className="w-3.5 h-3.5 text-[#0284C7]" />}
                className="flex-1 min-w-0"
                menuWidthClass="w-full min-w-[280px]"
              />
              <CustomDropdown
                value={lineStyle1}
                options={lineStyleDropdownOptions}
                onChange={(val) => setLineStyle1(val as TrajectoryLineStyle)}
                ariaLabel="Gaya Garis Indikator 1"
                className="sm:w-[140px] shrink-0"
                menuWidthClass="min-w-[148px]"
              />
            </div>
            <div className="flex items-center gap-2 text-[11px]">
              <Tag className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
              <span className="font-bold text-neutral-500 dark:text-slate-400 shrink-0">
                Label Singkat 1:
              </span>
              <input
                type="text"
                maxLength={14}
                value={customShortLabels[activeMetric.statistic_id] ?? ''}
                onChange={(e) =>
                  updateCustomShortLabel(
                    activeMetric.statistic_id,
                    e.target.value
                  )
                }
                placeholder={`Otomatis: ${deriveDefaultShortLabel(
                  activeMetric.title,
                  activeMetric.statistic_id
                )}`}
                aria-label="Kustomisasi label singkat Indikator 1"
                className="w-40 px-2.5 py-1 rounded-lg bg-[#F8FAFC] dark:bg-slate-800/90 border border-neutral-200 dark:border-slate-700 text-xs font-bold text-[#141414] dark:text-white placeholder:text-neutral-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#0284C7]"
              />
              {hasCustomLabel1 && (
                <button
                  type="button"
                  onClick={() =>
                    updateCustomShortLabel(activeMetric.statistic_id, '')
                  }
                  className="text-[10.5px] font-bold text-neutral-400 hover:text-rose-500 cursor-pointer"
                  title="Kembalikan label default"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          {/* Optional Indicator 2 Clean Dropdown (Never Auto-Selects) + Line Style + Short Label */}
          <div className="lg:col-span-6 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                className={`text-[11px] font-extrabold uppercase tracking-wider ${
                  activeMetric2
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-neutral-500 dark:text-slate-400'
                }`}
              >
                2. Indikator Pembanding{' '}
                {activeMetric2
                  ? '(Sumbu Y Kanan · ◆)'
                  : '(Opsional · Dual Sumbu Y)'}
              </label>
              {activeMetric2 ? (
                <button
                  type="button"
                  onClick={() => setSelectedStatId2(null)}
                  className="inline-flex items-center gap-1 text-[11px] font-extrabold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                >
                  <X className="w-3 h-3" />
                  <span>Hapus Indikator 2</span>
                </button>
              ) : (
                <span className="text-[10.5px] font-bold text-neutral-400 dark:text-slate-500">
                  Maks. 2 indikator
                </span>
              )}
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <CustomDropdown
                value={activeMetric2 ? activeMetric2.statistic_id : ''}
                options={indicator2DropdownOptions}
                placeholder="Pilih indikator pembanding..."
                onChange={(val) => {
                  setSelectedStatId2(val ? val : null);
                  if (val) setShowSeries2(true);
                }}
                ariaLabel="Pilih Indikator Pembanding ke-2"
                icon={
                  <TrendingUp
                    className={`w-3.5 h-3.5 ${
                      activeMetric2
                        ? 'text-amber-600'
                        : 'text-neutral-400 dark:text-slate-500'
                    }`}
                  />
                }
                className="flex-1 min-w-0"
                menuWidthClass="w-full min-w-[280px]"
              />
              {activeMetric2 && (
                <CustomDropdown
                  value={lineStyle2}
                  options={lineStyleDropdownOptions}
                  onChange={(val) => setLineStyle2(val as TrajectoryLineStyle)}
                  ariaLabel="Gaya Garis Indikator 2"
                  className="sm:w-[140px] shrink-0"
                  menuWidthClass="min-w-[148px]"
                />
              )}
            </div>
            {activeMetric2 && (
              <div className="flex items-center gap-2 text-[11px]">
                <Tag className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span className="font-bold text-neutral-500 dark:text-slate-400 shrink-0">
                  Label Singkat 2:
                </span>
                <input
                  type="text"
                  maxLength={14}
                  value={customShortLabels[activeMetric2.statistic_id] ?? ''}
                  onChange={(e) =>
                    updateCustomShortLabel(
                      activeMetric2.statistic_id,
                      e.target.value
                    )
                  }
                  placeholder={`Otomatis: ${deriveDefaultShortLabel(
                    activeMetric2.title,
                    activeMetric2.statistic_id
                  )}`}
                  aria-label="Kustomisasi label singkat Indikator 2"
                  className="w-40 px-2.5 py-1 rounded-lg bg-[#F8FAFC] dark:bg-slate-800/90 border border-neutral-200 dark:border-slate-700 text-xs font-bold text-[#141414] dark:text-white placeholder:text-neutral-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
                />
                {customShortLabels[activeMetric2.statistic_id]?.trim() && (
                  <button
                    type="button"
                    onClick={() =>
                      updateCustomShortLabel(activeMetric2.statistic_id, '')
                    }
                    className="text-[10.5px] font-bold text-neutral-400 hover:text-rose-500 cursor-pointer"
                    title="Kembalikan label default"
                  >
                    Reset
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Row 3: Quick Region Presets + Drawer Toggle */}
        <div className="space-y-2 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-neutral-500 dark:text-slate-400">
              3. Preset Cepat Perbandingan Level &amp; Wilayah
            </span>
            <button
              type="button"
              onClick={() => setShowRegionDrawer((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#0284C7] dark:text-sky-400 hover:underline cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>
                {showRegionDrawer
                  ? 'Sembunyikan Pilihan Daerah'
                  : `Pilih Manual (${effectiveRegionCodes.length} wilayah)`}
              </span>
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {REGION_PRESETS.map((preset) => {
              const availSet = new Set(
                availableRegionsForMetric.map((r) => r.code)
              );
              const validCodes = preset.codes.filter((c) => availSet.has(c));
              if (validCodes.length === 0) return null;
              const isMatch =
                validCodes.length === effectiveRegionCodes.length &&
                validCodes.every((c) => effectiveRegionCodes.includes(c));
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => persistRegions(validCodes)}
                  title={preset.description}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    isMatch
                      ? 'bg-[#141414] dark:bg-sky-600 text-white border-[#141414] dark:border-sky-500 shadow-xs'
                      : 'bg-[#F8FAFC] dark:bg-slate-800/80 text-neutral-700 dark:text-slate-200 border-neutral-200 dark:border-slate-700 hover:border-sky-400'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Collapsible Region & Administrative Level Multi-Picker */}
        {showRegionDrawer && (
          <div className="rounded-2xl bg-[#F8FAFC] dark:bg-slate-900/80 border border-neutral-200/90 dark:border-slate-800 p-4 space-y-4">
            {macroRegions.length > 0 && (
              <div className="space-y-2">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-neutral-500 dark:text-slate-400">
                  Level Makro (Provinsi &amp; Nasional)
                </div>
                <div className="flex flex-wrap gap-2">
                  {macroRegions.map((reg) => {
                    const checked = effectiveRegionCodes.includes(reg.code);
                    const pal = REGION_COLOR_PALETTE[reg.code] || {
                      hex: '#64748B',
                      shortName: reg.name,
                    };
                    const yrCount = Object.keys(
                      activeMetric.yearlyByRegion[reg.code] || {}
                    ).length;
                    return (
                      <button
                        key={reg.code}
                        type="button"
                        onClick={() => handleToggleRegion(reg.code)}
                        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                          checked
                            ? 'bg-white dark:bg-[#111827] text-[#141414] dark:text-white shadow-2xs'
                            : 'bg-transparent text-neutral-500 dark:text-slate-400 border-neutral-200 dark:border-slate-700 hover:bg-white/70 dark:hover:bg-slate-800'
                        }`}
                        style={
                          checked
                            ? {
                                borderColor: pal.hex,
                                boxShadow: `inset 0 0 0 1px ${pal.hex}33`,
                              }
                            : undefined
                        }
                      >
                        {checked ? (
                          <CheckSquare
                            className="w-3.5 h-3.5 shrink-0"
                            style={{ color: pal.hex }}
                          />
                        ) : (
                          <Square className="w-3.5 h-3.5 shrink-0 opacity-50" />
                        )}
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: pal.hex }}
                        />
                        <span>{reg.name}</span>
                        <span className="text-[10px] font-mono-tabular text-neutral-400 dark:text-slate-500">
                          ({yrCount} thn)
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {kabKotaRegions.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-neutral-500 dark:text-slate-400">
                    Level Kabupaten &amp; Kota se-Kalimantan Barat (
                    {kabKotaRegions.length} Wilayah)
                  </span>
                  <span className="text-[11px] text-neutral-500 dark:text-slate-400">
                    Terpilih: <strong>{effectiveRegionCodes.length}</strong>{' '}
                    daerah
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2">
                  {kabKotaRegions.map((reg) => {
                    const checked = effectiveRegionCodes.includes(reg.code);
                    const pal = REGION_COLOR_PALETTE[reg.code] || {
                      hex: '#64748B',
                      shortName: reg.name,
                    };
                    const isKapuasHulu = reg.code === '6108';
                    return (
                      <button
                        key={reg.code}
                        type="button"
                        onClick={() => handleToggleRegion(reg.code)}
                        className={`flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-bold border text-left transition-all cursor-pointer ${
                          checked
                            ? 'bg-white dark:bg-[#111827] text-[#141414] dark:text-white shadow-2xs'
                            : 'bg-transparent text-neutral-500 dark:text-slate-400 border-neutral-200 dark:border-slate-700 hover:bg-white/70 dark:hover:bg-slate-800'
                        }`}
                        style={
                          checked
                            ? {
                                borderColor: pal.hex,
                                boxShadow: `inset 0 0 0 1px ${pal.hex}33`,
                              }
                            : undefined
                        }
                      >
                        {checked ? (
                          <CheckSquare
                            className="w-3.5 h-3.5 shrink-0"
                            style={{ color: pal.hex }}
                          />
                        ) : (
                          <Square className="w-3.5 h-3.5 shrink-0 opacity-50" />
                        )}
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: pal.hex }}
                        />
                        <span className="truncate">
                          {pal.shortName}
                          {isKapuasHulu ? ' ★' : ''}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* =====================================================================
          2. INTERACTIVE ANIMATED MULTI-REGION CANVAS + FULLSCREEN PRESENTATION STAGE
         ===================================================================== */}
      <div
        ref={canvasStageRef}
        className={
          isFallbackFullscreen
            ? 'fixed inset-0 z-50 bg-white dark:bg-[#0B1120] p-4 sm:p-6 overflow-y-auto flex flex-col justify-between gap-4'
            : isNativeFullscreen
            ? 'w-full h-full bg-white dark:bg-[#0B1120] p-5 sm:p-7 overflow-y-auto flex flex-col justify-between gap-4'
            : 'bg-white dark:bg-[#111827] border border-neutral-200/95 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-[0_4px_0_0_rgba(15,23,42,0.05),0_12px_28px_-8px_rgba(15,23,42,0.08)] space-y-5'
        }
      >
        {/* Canvas Stage Header with Dual Indicator Legend + Fullscreen & Export Controls */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <h3 className="text-base sm:text-lg font-extrabold text-[#141414] dark:text-white leading-snug">
              {activeMetric2
                ? `${activeMetric.title}  vs.  ${activeMetric2.title}`
                : activeMetric.title}
            </h3>
            <p className="text-xs text-neutral-500 dark:text-slate-400">
              {activeMetric2 ? (
                <>
                  Sumbu Kiri: <strong>{activeMetric.unit}</strong> · Sumbu Kanan:{' '}
                  <strong className="text-amber-700 dark:text-amber-400">
                    {activeMetric2.unit}
                  </strong>{' '}
                  · Rentang: {timelineYears[0]}–
                  {timelineYears[timelineYears.length - 1]}
                </>
              ) : (
                <>
                  Satuan: <strong>{activeMetric.unit}</strong> ·{' '}
                  {activeMetric.direction_semantics === 'lower_is_better'
                    ? 'Semakin rendah semakin baik'
                    : activeMetric.direction_semantics === 'neutral'
                    ? 'Netral / angka referensi kontekstual'
                    : 'Semakin tinggi semakin baik'}{' '}
                  · Rentang tersedia: {timelineYears[0]}–
                  {timelineYears[timelineYears.length - 1]}
                </>
              )}
            </p>

            {/* Line Style Legend Strip when Dual Indicator is active */}
            {activeMetric2 && (
              <div className="flex flex-wrap items-center gap-4 pt-1.5 text-[11px] font-bold">
                <div className="inline-flex items-center gap-2 text-[#141414] dark:text-slate-200">
                  <svg width="30" height="12" className="shrink-0">
                    <line
                      x1="1"
                      y1="6"
                      x2="29"
                      y2="6"
                      stroke="#0284C7"
                      strokeWidth="2.5"
                      strokeDasharray={dash1}
                    />
                    <circle cx="15" cy="6" r="3" fill="#0284C7" />
                  </svg>
                  <span>
                    ({shortLabel1}) {activeMetric.title} · Y Kiri ({activeMetric.unit})
                  </span>
                </div>
                <div className="inline-flex items-center gap-2 text-amber-800 dark:text-amber-300">
                  <svg width="30" height="12" className="shrink-0">
                    <line
                      x1="1"
                      y1="6"
                      x2="29"
                      y2="6"
                      stroke="#D97706"
                      strokeWidth="2.4"
                      strokeDasharray={dash2}
                    />
                    <polygon points={diamondPoints(15, 6, 3.6)} fill="#D97706" />
                  </svg>
                  <span>
                    ({shortLabel2}) {activeMetric2.title} · Y Kanan ({activeMetric2.unit})
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Stage Quick Actions: PNG Export (always reachable in Full Screen) + Full Screen Toggle */}
          <div className="flex items-center gap-2 shrink-0">
            {isFullscreen && (
              <button
                type="button"
                onClick={handleDownloadPng}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-extrabold text-white bg-[#0284C7] hover:bg-sky-700 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh PNG HD</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleToggleFullscreen}
              title={
                isFullscreen
                  ? 'Keluar dari mode Layar Penuh (Esc)'
                  : 'Tampilkan animasi grafik dalam mode Layar Penuh'
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-extrabold border border-neutral-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 text-neutral-700 dark:text-slate-200 hover:border-[#0284C7] hover:text-[#0284C7] dark:hover:text-sky-400 transition-colors cursor-pointer whitespace-nowrap"
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>Keluar Layar Penuh</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Layar Penuh</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* In-Canvas & Fullscreen Hide/Show Interactive Filter Strip (No Scrolling Up Needed!) */}
        <div className="rounded-2xl bg-[#F8FAFC] dark:bg-slate-900/75 border border-neutral-200/85 dark:border-slate-800 px-3 py-2.5 space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-neutral-400 dark:text-slate-500 mr-1">
              Tampil/Sembunyi:
            </span>

            {/* Individual Selected Region Eye Toggles */}
            {effectiveRegionCodes.map((code) => {
              const pal = REGION_COLOR_PALETTE[code];
              const isHidden = hiddenRegionCodes.includes(code);
              return (
                <button
                  key={`vis-${code}`}
                  type="button"
                  onClick={() => handleToggleRegionVisibility(code)}
                  title={
                    isHidden
                      ? `Tampilkan ${pal?.shortName || code} di grafik`
                      : `Sembunyikan sementara ${pal?.shortName || code} dari grafik`
                  }
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                    isHidden
                      ? 'bg-transparent text-neutral-400 dark:text-slate-500 border-neutral-200/70 dark:border-slate-800 line-through opacity-65 hover:opacity-100'
                      : 'bg-white dark:bg-[#111827] text-[#141414] dark:text-slate-100 shadow-2xs'
                  }`}
                  style={
                    !isHidden && pal
                      ? {
                          borderColor: `${pal.hex}66`,
                        }
                      : undefined
                  }
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{
                      backgroundColor: pal?.hex || '#64748B',
                      opacity: isHidden ? 0.35 : 1,
                    }}
                  />
                  <span className="truncate max-w-[130px]">
                    {pal?.shortName || code}
                  </span>
                  {isHidden ? (
                    <EyeOff className="w-3 h-3 shrink-0 text-neutral-400" />
                  ) : (
                    <Eye
                      className="w-3 h-3 shrink-0"
                      style={{ color: pal?.hex || '#0284C7' }}
                    />
                  )}
                </button>
              );
            })}

            {hiddenRegionCodes.length > 0 && (
              <button
                type="button"
                onClick={() => setHiddenRegionCodes([])}
                className="px-2 py-1 rounded-lg text-[10.5px] font-extrabold text-[#0284C7] dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/50 cursor-pointer"
              >
                Tampilkan Semua
              </button>
            )}

            {/* Quick Add/Manage All 16 Regions directly inside Canvas / Full Screen */}
            <button
              type="button"
              onClick={() => setShowStageRegionPicker((p) => !p)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-extrabold border transition-colors cursor-pointer ${
                showStageRegionPicker
                  ? 'bg-[#141414] dark:bg-sky-600 text-white border-[#141414] dark:border-sky-500'
                  : 'bg-white dark:bg-slate-800 text-[#0284C7] dark:text-sky-400 border-sky-200 dark:border-sky-800 hover:bg-sky-50 dark:hover:bg-sky-950/50'
              }`}
            >
              <Plus className="w-3 h-3" />
              <span>
                {showStageRegionPicker ? 'Tutup Wilayah' : 'Atur Wilayah'}
              </span>
            </button>

            {/* Dual Indicator Series Visibility Toggles */}
            {isDualMode && activeMetric2 && (
              <div className="inline-flex items-center gap-1 ml-auto pl-2 border-l border-neutral-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setShowSeries1((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10.5px] font-extrabold border transition-colors cursor-pointer ${
                    showSeries1
                      ? 'bg-sky-50 dark:bg-sky-950/60 text-[#0284C7] dark:text-sky-300 border-sky-300 dark:border-sky-700'
                      : 'bg-transparent text-neutral-400 border-neutral-200 dark:border-slate-800 line-through'
                  }`}
                >
                  {showSeries1 ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                  <span>● {shortLabel1}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowSeries2((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10.5px] font-extrabold border transition-colors cursor-pointer ${
                    showSeries2
                      ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                      : 'bg-transparent text-neutral-400 border-neutral-200 dark:border-slate-800 line-through'
                  }`}
                >
                  {showSeries2 ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                  <span>◆ {shortLabel2}</span>
                </button>
              </div>
            )}

            {/* COVID-19 Structural Break Boundary Toggle */}
            {covidBoundary && (
              <button
                type="button"
                onClick={() => setShowCovidBoundary((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10.5px] font-extrabold border transition-colors cursor-pointer ${
                  isDualMode ? '' : 'ml-auto'
                } ${
                  showCovidBoundary
                    ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                    : 'bg-transparent text-neutral-400 dark:text-slate-500 border-neutral-200 dark:border-slate-800'
                }`}
              >
                {showCovidBoundary ? (
                  <Eye className="w-3 h-3" />
                ) : (
                  <EyeOff className="w-3 h-3" />
                )}
                <span>Batas COVID-19</span>
              </button>
            )}
          </div>

          {/* Inline Full-16-Region Selector (reachable inside Full Screen without scrolling up!) */}
          {showStageRegionPicker && (
            <div className="pt-2 border-t border-neutral-200/80 dark:border-slate-800 flex flex-wrap gap-1.5">
              {availableRegionsForMetric.map((reg) => {
                const checked = effectiveRegionCodes.includes(reg.code);
                const pal = REGION_COLOR_PALETTE[reg.code];
                return (
                  <button
                    key={`stage-pick-${reg.code}`}
                    type="button"
                    onClick={() => handleToggleRegion(reg.code)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                      checked
                        ? 'bg-white dark:bg-[#111827] text-[#141414] dark:text-white shadow-2xs'
                        : 'bg-transparent text-neutral-500 dark:text-slate-400 border-neutral-200 dark:border-slate-700 hover:bg-white/70 dark:hover:bg-slate-800'
                    }`}
                    style={
                      checked && pal
                        ? { borderColor: pal.hex }
                        : undefined
                    }
                  >
                    {checked ? (
                      <CheckSquare
                        className="w-3 h-3 shrink-0"
                        style={{ color: pal?.hex || '#0284C7' }}
                      />
                    ) : (
                      <Square className="w-3 h-3 shrink-0 opacity-45" />
                    )}
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: pal?.hex || '#64748B' }}
                    />
                    <span>{pal?.shortName || reg.name}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* SVG Animated Canvas */}
        <div
          className={`relative rounded-2xl bg-[#F8FAFC] dark:bg-[#0B1120] border border-neutral-200/90 dark:border-slate-800 p-3 sm:p-4 overflow-x-auto ${
            isFullscreen ? 'flex-1 flex items-center justify-center' : ''
          }`}
        >
          <svg
            ref={svgRef}
            viewBox={`0 0 ${svgW} ${svgH}`}
            className={
              isFullscreen
                ? 'w-full h-full max-h-[68vh] min-w-[720px] select-none'
                : 'w-full min-w-[720px] h-auto select-none'
            }
            role="img"
            aria-label={`Animasi tren ${activeMetric.title} lintas wilayah`}
            onMouseMove={handleSvgMouseMove}
            onMouseLeave={() => {
              setHoveredYearIdx(null);
              setHoveredPointKey(null);
            }}
          >
            <defs>
              <linearGradient
                id="khCanvasAreaGrad"
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop offset="0%" stopColor="#0284C7" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#0284C7" stopOpacity="0.01" />
              </linearGradient>
              <clipPath id="trajectoryRevealClip">
                <rect
                  x={padL - 14}
                  y={padT - 20}
                  width={Math.max(0, animatedClipX - (padL - 14))}
                  height={plotH + 36}
                />
              </clipPath>
            </defs>

            {/* Dual Y-Axis Unit Headers (uses custom short indicator labels) */}
            {isDualMode && activeMetric2 && (
              <>
                <text
                  x={padL}
                  y={padT - 18}
                  textAnchor="start"
                  className="fill-[#0284C7] dark:fill-sky-400 text-[11px] font-extrabold"
                >
                  ← {shortLabel1} ({activeMetric.unit})
                </text>
                <text
                  x={plotR}
                  y={padT - 18}
                  textAnchor="end"
                  className="fill-amber-600 dark:fill-amber-400 text-[11px] font-extrabold"
                >
                  {shortLabel2} ({activeMetric2.unit}) →
                </text>
                <line
                  x1={plotR}
                  x2={plotR}
                  y1={padT}
                  y2={padT + plotH}
                  stroke={
                    isDarkMode
                      ? 'rgba(251, 191, 36, 0.35)'
                      : 'rgba(217, 119, 6, 0.35)'
                  }
                  strokeWidth={1.2}
                />
              </>
            )}

            {/* Horizontal Gridlines & Left Y1 Ticks (+ Right Y2 Ticks when Dual Mode) */}
            {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
              const yPos = padT + plotH - ratio * plotH;
              const tickVal1 = minY + ratio * spanY;
              const tickVal2 = minY2 + ratio * spanY2;
              return (
                <g key={ratio}>
                  <line
                    x1={padL}
                    x2={plotR}
                    y1={yPos}
                    y2={yPos}
                    stroke={
                      isDarkMode
                        ? 'rgba(148, 163, 184, 0.18)'
                        : 'rgba(148, 163, 184, 0.35)'
                    }
                    strokeDasharray="4 4"
                    strokeWidth={1}
                  />
                  <text
                    x={padL - 10}
                    y={yPos + 4}
                    textAnchor="end"
                    className="fill-neutral-500 dark:fill-slate-400 text-[11px] font-mono-tabular font-semibold"
                  >
                    {fmtVal(tickVal1)}
                  </text>
                  {isDualMode && activeMetric2 && (
                    <text
                      x={plotR + 10}
                      y={yPos + 4}
                      textAnchor="start"
                      className="fill-amber-700 dark:fill-amber-400 text-[11px] font-mono-tabular font-semibold"
                    >
                      {fmtVal2(tickVal2)}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Large Centered Gapminder-style Subtle Discrete Year Watermark */}
            {activeYearLabel && (
              <text
                x={padL + plotW / 2}
                y={padT + plotH / 2}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={164}
                fontWeight={800}
                fill={
                  isDarkMode
                    ? 'rgba(148, 163, 184, 0.085)'
                    : 'rgba(15, 23, 42, 0.06)'
                }
                className="font-mono-tabular tracking-tight pointer-events-none select-none"
              >
                {activeYearLabel}
              </text>
            )}

            {/* Pre-COVID vs COVID-19 / Post-COVID Structural Break Divider */}
            {showCovidBoundary && covidBoundary && (
              <g className="pointer-events-none select-none">
                {covidBoundary.bandEndX > covidBoundary.bandStartX + 4 && (
                  <rect
                    x={covidBoundary.bandStartX}
                    y={padT}
                    width={covidBoundary.bandEndX - covidBoundary.bandStartX}
                    height={plotH}
                    fill={
                      isDarkMode
                        ? 'rgba(244, 63, 94, 0.065)'
                        : 'rgba(225, 29, 72, 0.045)'
                    }
                  />
                )}
                <line
                  x1={covidBoundary.dividerX}
                  x2={covidBoundary.dividerX}
                  y1={padT - 4}
                  y2={padT + plotH}
                  stroke={
                    isDarkMode
                      ? 'rgba(251, 113, 133, 0.65)'
                      : 'rgba(225, 29, 72, 0.55)'
                  }
                  strokeWidth={1.6}
                  strokeDasharray="5 4"
                />
                <text
                  x={covidBoundary.dividerX - 8}
                  y={padT + 13}
                  textAnchor="end"
                  className="fill-neutral-500 dark:fill-slate-400 text-[9.5px] font-extrabold uppercase tracking-wider"
                >
                  ← {covidBoundary.leftLabel}
                </text>
                <text
                  x={covidBoundary.dividerX + 8}
                  y={padT + 13}
                  textAnchor="start"
                  className="fill-rose-600 dark:fill-rose-400 text-[9.5px] font-extrabold uppercase tracking-wider"
                >
                  {covidBoundary.rightLabel} →
                </text>
              </g>
            )}

            {/* Vertical Year Columns & Clickable X-Axis Year Checkpoints */}
            {timelineYears.map((yr, idx) => {
              const xPos = getX(idx);
              const isInspected = idx === inspectedYearIdx;
              const colW =
                timelineYears.length > 1
                  ? plotW / (timelineYears.length - 1)
                  : plotW;
              return (
                <g key={yr}>
                  {isInspected && (
                    <line
                      x1={xPos}
                      x2={xPos}
                      y1={padT - 6}
                      y2={padT + plotH}
                      stroke="#0284C7"
                      strokeWidth={1.6}
                      strokeDasharray="4 4"
                      opacity={0.75}
                    />
                  )}

                  {/* Full-column click + hover hit zone */}
                  <rect
                    x={xPos - colW / 2}
                    y={padT - 8}
                    width={colW}
                    height={plotH + 46}
                    fill="transparent"
                    className="cursor-pointer"
                    onMouseEnter={() => {
                      if (!isPlaying) setHoveredYearIdx(idx);
                    }}
                    onClick={() => handleJumpToYear(idx)}
                  />

                  {/* Clickable X-Axis Year Pill/Button */}
                  <g
                    className="cursor-pointer"
                    onClick={() => handleJumpToYear(idx)}
                  >
                    {isInspected ? (
                      <>
                        <rect
                          x={xPos - 25}
                          y={padT + plotH + 10}
                          width={50}
                          height={23}
                          rx={8}
                          fill="#0284C7"
                        />
                        <text
                          x={xPos}
                          y={padT + plotH + 25.5}
                          textAnchor="middle"
                          className="fill-white text-[11px] font-extrabold font-mono-tabular"
                        >
                          {yr}
                        </text>
                      </>
                    ) : (
                      <>
                        <rect
                          x={xPos - 22}
                          y={padT + plotH + 11}
                          width={44}
                          height={21}
                          rx={7}
                          fill="transparent"
                          className="hover:fill-sky-100/80 dark:hover:fill-slate-800/80 transition-colors"
                        />
                        <text
                          x={xPos}
                          y={padT + plotH + 25.5}
                          textAnchor="middle"
                          className={`text-[11px] font-bold font-mono-tabular ${
                            idx <= discreteYearIdx
                              ? 'fill-neutral-600 dark:fill-slate-300'
                              : 'fill-neutral-400 dark:fill-slate-500'
                          }`}
                        >
                          {yr}
                        </text>
                      </>
                    )}
                  </g>
                </g>
              );
            })}

            {/* Ghost Faint Preview Curves — Indikator 2 (behind) & Indikator 1 */}
            {renderedData.items2.map((item) =>
              item.pts.length > 1 ? (
                <path
                  key={`ghost2-${item.code}`}
                  d={item.fullPath}
                  fill="none"
                  stroke={item.hex}
                  strokeWidth={1.3}
                  strokeOpacity={0.14}
                  strokeDasharray={dash2}
                />
              ) : null
            )}
            {renderedData.items1.map((item) =>
              item.pts.length > 1 ? (
                <path
                  key={`ghost1-${item.code}`}
                  d={item.fullPath}
                  fill="none"
                  stroke={item.hex}
                  strokeWidth={1.5}
                  strokeOpacity={0.14}
                  strokeDasharray={dash1}
                />
              ) : null
            )}

            {/* Animated Clipped Active Curves */}
            <g clipPath="url(#trajectoryRevealClip)">
              {/* Indicator 2 Curves (Right Y-Axis, Diamond Markers, User-chosen Line Style) */}
              {renderedData.items2.map((item) => (
                <g key={`curve2-${item.code}`}>
                  {item.pts.length > 1 && (
                    <path
                      d={item.fullPath}
                      fill="none"
                      stroke={item.hex}
                      strokeWidth={item.isPrimary ? 2.8 : 2.1}
                      strokeLinecap="round"
                      strokeOpacity={0.9}
                      strokeDasharray={dash2}
                    />
                  )}
                  {item.pts.map((pt) => (
                    <polygon
                      key={`pt2-${item.code}-${pt.year}`}
                      points={diamondPoints(
                        pt.x,
                        pt.y,
                        pt.idx === inspectedYearIdx ? 5.2 : 3.6
                      )}
                      fill={isDarkMode ? '#0B1120' : '#FFFFFF'}
                      stroke={item.hex}
                      strokeWidth={1.9}
                    />
                  ))}
                </g>
              ))}

              {/* Indicator 1 Curves (Left Y-Axis, Circle Markers, Strictly Follows User-chosen Line Style for ALL Regions) */}
              {renderedData.items1.map((item) => (
                <g key={`curve1-${item.code}`}>
                  {item.areaPath && (
                    <path d={item.areaPath} fill="url(#khCanvasAreaGrad)" />
                  )}
                  {item.pts.length > 1 && (
                    <path
                      d={item.fullPath}
                      fill="none"
                      stroke={item.hex}
                      strokeWidth={item.isPrimary ? 3.8 : 2.5}
                      strokeLinecap="round"
                      strokeDasharray={dash1}
                    />
                  )}
                  {item.pts.map((pt) => (
                    <circle
                      key={`pt1-${item.code}-${pt.year}`}
                      cx={pt.x}
                      cy={pt.y}
                      r={
                        pt.idx === inspectedYearIdx
                          ? item.isPrimary
                            ? 5.8
                            : 4.6
                          : 3.2
                      }
                      fill={isDarkMode ? '#0B1120' : '#FFFFFF'}
                      stroke={item.hex}
                      strokeWidth={item.isPrimary ? 2.6 : 2}
                    />
                  ))}
                </g>
              ))}
            </g>

            {/* Live Moving Head Markers — Indikator 2 (Diamonds) & Indikator 1 (Circles) */}
            {renderedData.items2.map(
              (item) =>
                item.head && (
                  <g key={`head2-${item.code}`}>
                    <polygon
                      points={diamondPoints(
                        item.head.x,
                        item.head.y,
                        item.isPrimary ? 6.5 : 5.4
                      )}
                      fill={item.hex}
                      stroke={isDarkMode ? '#0B1120' : '#FFFFFF'}
                      strokeWidth={2}
                    />
                  </g>
                )
            )}
            {renderedData.items1.map(
              (item) =>
                item.head && (
                  <g key={`head1-${item.code}`}>
                    {item.isPrimary && (
                      <circle
                        cx={item.head.x}
                        cy={item.head.y}
                        r={10}
                        fill={item.hex}
                        opacity={0.2}
                      />
                    )}
                    <circle
                      cx={item.head.x}
                      cy={item.head.y}
                      r={item.isPrimary ? 6 : 4.8}
                      fill={item.hex}
                      stroke={isDarkMode ? '#0B1120' : '#FFFFFF'}
                      strokeWidth={2.2}
                    />
                  </g>
                )
            )}

            {/* Separate De-Overlapped Right-Edge Discrete Labels (never interpolated!) */}
            {renderedData.labels.map((lbl) => {
              const labelStartX = plotR + rightAxisW + 14;
              const swatchLen = isDualMode ? 20 : 0;
              const textX = isDualMode
                ? labelStartX + swatchLen + 8
                : labelStartX;
              const lblDash = getSvgDashArray(lbl.lineStyle);

              return (
                <g key={lbl.key}>
                  <line
                    x1={lbl.headX + 6}
                    y1={lbl.rawY}
                    x2={labelStartX - 5}
                    y2={lbl.y}
                    stroke={lbl.hex}
                    strokeOpacity={0.34}
                    strokeWidth={1.05}
                    strokeDasharray={
                      lbl.indicatorIndex === 2 ? '3 3' : undefined
                    }
                  />

                  {/* Miniature line-style + marker swatch in Dual Indicator mode */}
                  {isDualMode && (
                    <g>
                      <line
                        x1={labelStartX}
                        y1={lbl.y}
                        x2={labelStartX + swatchLen}
                        y2={lbl.y}
                        stroke={lbl.hex}
                        strokeWidth={2.1}
                        strokeDasharray={lblDash}
                      />
                      {lbl.indicatorIndex === 2 ? (
                        <polygon
                          points={diamondPoints(
                            labelStartX + swatchLen / 2,
                            lbl.y,
                            3.1
                          )}
                          fill={lbl.hex}
                        />
                      ) : (
                        <circle
                          cx={labelStartX + swatchLen / 2}
                          cy={lbl.y}
                          r={2.6}
                          fill={lbl.hex}
                        />
                      )}
                    </g>
                  )}

                  <text
                    x={textX}
                    y={lbl.y + 3.8}
                    fill={lbl.hex}
                    className={`font-mono-tabular ${
                      isDualMode ? 'text-[10.5px]' : 'text-[11px]'
                    } ${lbl.isPrimary ? 'font-black' : 'font-bold'}`}
                  >
                    {lbl.shortName}
                    {isDualMode || hasCustomLabel1 ? ` (${lbl.indicatorTag})` : ''} ·{' '}
                    {lbl.valStr}
                    {isDualMode ? ` ${lbl.unit}` : ''}
                  </text>
                </g>
              );
            })}

            {/* Hover Overlay: Value chips for ALL visible points in hovered year + Floating Detail Tooltip */}
            {hoverOverlay && (
              <g className="pointer-events-none select-none">
                {/* Active column vertical hairline */}
                <line
                  x1={hoverOverlay.colX}
                  x2={hoverOverlay.colX}
                  y1={padT - 4}
                  y2={padT + plotH}
                  stroke={isDarkMode ? '#38BDF8' : '#0284C7'}
                  strokeWidth={1.25}
                  strokeOpacity={0.55}
                />

                {/* Collision-avoided numeric value chips for ALL points in the hovered year */}
                {hoverOverlay.chips.map((chip) => {
                  const isFocused = hoverOverlay.focused.key === chip.key;
                  const chipLabel = isDualMode
                    ? `${chip.indicatorTag}: ${chip.valFormatted}`
                    : chip.valFormatted;
                  const chipW = Math.max(42, chipLabel.length * 6.4 + 18);
                  const chipH = 17;
                  const chipX = hoverOverlay.placeLeft
                    ? chip.rawX - 11 - chipW
                    : chip.rawX + 11;
                  const safeChipX = Math.max(padL + 2, Math.min(plotR - chipW - 2, chipX));
                  const chipTop = chip.chipY - chipH / 2;

                  return (
                    <g key={`hover-chip-${chip.key}`}>
                      {Math.abs(chip.chipY - chip.rawY) > 2 && (
                        <line
                          x1={chip.rawX}
                          y1={chip.rawY}
                          x2={hoverOverlay.placeLeft ? safeChipX + chipW : safeChipX}
                          y2={chip.chipY}
                          stroke={chip.hex}
                          strokeWidth={0.9}
                          strokeOpacity={0.45}
                        />
                      )}
                      {isFocused && (
                        <circle
                          cx={chip.rawX}
                          cy={chip.rawY}
                          r={8.5}
                          fill={chip.hex}
                          fillOpacity={0.2}
                          stroke={chip.hex}
                          strokeWidth={1.4}
                        />
                      )}
                      <rect
                        x={safeChipX}
                        y={chipTop}
                        width={chipW}
                        height={chipH}
                        rx={5}
                        fill={
                          isFocused
                            ? chip.hex
                            : isDarkMode
                            ? '#0F172A'
                            : '#FFFFFF'
                        }
                        fillOpacity={isFocused ? 0.96 : 0.94}
                        stroke={chip.hex}
                        strokeWidth={isFocused ? 1.5 : 1.05}
                      />
                      <circle
                        cx={safeChipX + 7}
                        cy={chip.chipY}
                        r={2.5}
                        fill={isFocused ? '#FFFFFF' : chip.hex}
                      />
                      <text
                        x={safeChipX + 13}
                        y={chip.chipY + 3.4}
                        fill={
                          isFocused
                            ? '#FFFFFF'
                            : isDarkMode
                            ? '#F1F5F9'
                            : '#0F172A'
                        }
                        className="font-mono-tabular text-[10px] font-bold"
                      >
                        {chipLabel}
                      </text>
                    </g>
                  );
                })}

                {/* Single floating detailed tooltip for the point closest to cursor */}
                {(() => {
                  const f = hoverOverlay.focused;
                  const conn =
                    f.delta !== null
                      ? evaluateChangeConnotation(f.delta, f.directionSemantics)
                      : null;
                  const statusLabel = conn
                    ? conn.isNeutral
                      ? 'Netral'
                      : conn.isFavorable
                      ? 'Membaik'
                      : conn.isUnfavorable
                      ? 'Memburuk'
                      : 'Stabil'
                    : '';
                  const statusBg = conn?.isNeutral
                    ? isDarkMode
                      ? '#1E293B'
                      : '#E0F2FE'
                    : conn?.isFavorable
                    ? isDarkMode
                      ? '#064E3B'
                      : '#ECFDF5'
                    : conn?.isUnfavorable
                    ? isDarkMode
                      ? '#881337'
                      : '#FFF1F2'
                    : isDarkMode
                    ? '#1E293B'
                    : '#F1F5F9';
                  const statusText = conn?.isNeutral
                    ? isDarkMode
                      ? '#BAE6FD'
                      : '#0369A1'
                    : conn?.isFavorable
                    ? isDarkMode
                      ? '#6EE7B7'
                      : '#047857'
                    : conn?.isUnfavorable
                    ? isDarkMode
                      ? '#FDA4AF'
                      : '#BE123C'
                    : isDarkMode
                    ? '#CBD5E1'
                    : '#475569';

                  const boxW = 228;
                  const boxH = f.delta !== null ? 86 : 64;
                  // Position opposite side of the chips so tooltip never covers chips
                  const preferredX = hoverOverlay.placeLeft
                    ? Math.min(plotR - boxW - 6, hoverOverlay.colX + 18)
                    : Math.max(padL + 6, hoverOverlay.colX - boxW - 18);
                  const boxX = Math.max(
                    padL + 6,
                    Math.min(plotR - boxW - 6, preferredX)
                  );
                  const boxY = Math.max(
                    padT + 8,
                    Math.min(padT + plotH - boxH - 8, f.rawY - boxH / 2)
                  );
                  const truncatedIndTitle =
                    f.indicatorTitle.length > 26
                      ? `${f.indicatorTitle.slice(0, 25)}…`
                      : f.indicatorTitle;
                  const deltaStr =
                    f.delta !== null
                      ? `${f.delta > 0 ? '+' : ''}${formatMetricNum(
                          f.delta,
                          f.decimals
                        )}${f.prevYear ? ` vs ${f.prevYear}` : ''}`
                      : '';

                  return (
                    <g transform={`translate(${boxX}, ${boxY})`}>
                      <rect
                        x={0}
                        y={2}
                        width={boxW}
                        height={boxH}
                        rx={10}
                        fill="#0F172A"
                        fillOpacity={isDarkMode ? 0.5 : 0.1}
                      />
                      <rect
                        x={0}
                        y={0}
                        width={boxW}
                        height={boxH}
                        rx={10}
                        fill={isDarkMode ? '#0F172A' : '#FFFFFF'}
                        fillOpacity={0.97}
                        stroke={isDarkMode ? '#334155' : '#CBD5E1'}
                        strokeWidth={1.1}
                      />
                      <circle cx={14} cy={17} r={4} fill={f.hex} />
                      <text
                        x={24}
                        y={20.5}
                        fill={isDarkMode ? '#F8FAFC' : '#0F172A'}
                        className="text-[11px] font-extrabold"
                      >
                        {f.fullName.length > 24
                          ? `${f.fullName.slice(0, 23)}…`
                          : f.fullName}
                      </text>
                      <text
                        x={boxW - 10}
                        y={20}
                        textAnchor="end"
                        fill={isDarkMode ? '#94A3B8' : '#64748B'}
                        className="font-mono-tabular text-[10px] font-bold"
                      >
                        {hoverOverlay.yr}
                      </text>
                      <text
                        x={10}
                        y={36}
                        fill={isDarkMode ? '#94A3B8' : '#64748B'}
                        className="text-[10px] font-semibold"
                      >
                        {isDualMode ? `${f.indicatorTag} · ${truncatedIndTitle}` : truncatedIndTitle}
                      </text>
                      <text
                        x={10}
                        y={55}
                        fill={isDarkMode ? '#F8FAFC' : '#0F172A'}
                        className="font-mono-tabular text-[13.5px] font-black"
                      >
                        {f.valFormatted}{' '}
                        <tspan
                          fill={isDarkMode ? '#94A3B8' : '#64748B'}
                          className="text-[10px] font-semibold"
                        >
                          {f.unit}
                        </tspan>
                      </text>
                      {f.delta !== null && (
                        <g transform="translate(10, 63)">
                          <text
                            x={0}
                            y={12}
                            fill={isDarkMode ? '#CBD5E1' : '#334155'}
                            className="font-mono-tabular text-[10px] font-bold"
                          >
                            YoY: {deltaStr}
                          </text>
                          <rect
                            x={boxW - 84}
                            y={0}
                            width={64}
                            height={16}
                            rx={5}
                            fill={statusBg}
                          />
                          <text
                            x={boxW - 52}
                            y={11.2}
                            textAnchor="middle"
                            fill={statusText}
                            className="text-[9.5px] font-extrabold"
                          >
                            {statusLabel}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })()}
              </g>
            )}
          </svg>
        </div>

        {/* Play / Pause (Auto-Locate) / Speed (Default 0.1x) / Timeline Scrubber + Clickable Year Checkpoints */}
        <div className="rounded-2xl bg-[#F8FAFC] dark:bg-slate-900/90 border border-neutral-200/90 dark:border-slate-800 p-3.5 sm:p-4 space-y-3">
          <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3.5">
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleTogglePlay}
                disabled={maxStep <= 0}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold text-white bg-[#0284C7] hover:bg-sky-700 disabled:opacity-40 transition-colors cursor-pointer shadow-xs"
              >
                {isPlaying ? (
                  <>
                    <Pause className="w-4 h-4" />
                    <span>
                      {pauseTargetIdx !== null
                        ? `Berhenti di ${timelineYears[pauseTargetIdx]}...`
                        : 'Jeda'}
                    </span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" />
                    <span>
                      {animProgress >= maxStep - 0.01
                        ? 'Putar Ulang'
                        : 'Putar Animasi'}
                    </span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleReplay}
                disabled={maxStep <= 0}
                title="Ulangi dari tahun awal"
                className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white dark:bg-slate-800 border border-neutral-200 dark:border-slate-700 text-neutral-600 dark:text-slate-300 hover:text-[#0284C7] transition-colors cursor-pointer disabled:opacity-40"
              >
                <RotateCcw className="w-4 h-4" />
              </button>

              {/* Speed Selector (default 0.1x) */}
              <div className="inline-flex items-center bg-white dark:bg-slate-800 border border-neutral-200 dark:border-slate-700 rounded-xl p-0.5 text-[11px] font-bold">
                <FastForward className="w-3.5 h-3.5 text-neutral-400 mx-1.5 shrink-0" />
                {([0.1, 0.25, 0.5, 1, 2] as const).map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => setPlaybackSpeed(spd)}
                    className={`px-2 py-1 rounded-lg transition-colors cursor-pointer font-mono-tabular ${
                      playbackSpeed === spd
                        ? 'bg-[#141414] dark:bg-sky-600 text-white'
                        : 'text-neutral-600 dark:text-slate-300 hover:bg-neutral-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    {spd}×
                  </button>
                ))}
              </div>
            </div>

            {/* Interactive Timeline Scrubber (snaps to integer year on pointer release) */}
            <div className="flex-1 flex items-center gap-3 min-w-0">
              <span className="text-xs font-mono-tabular font-bold text-neutral-500 dark:text-slate-400 shrink-0">
                {timelineYears[0] || '—'}
              </span>
              <input
                type="range"
                min={0}
                max={Math.max(1, maxStep)}
                step={0.01}
                disabled={maxStep <= 0}
                value={maxStep > 0 ? animProgress : 1}
                onChange={(e) => {
                  setIsPlaying(false);
                  setPauseTargetIdx(null);
                  setHoveredYearIdx(null);
                  setAnimProgress(parseFloat(e.target.value));
                }}
                onMouseUp={() =>
                  setAnimProgress((prev) =>
                    Math.min(maxStep, Math.max(0, Math.round(prev)))
                  )
                }
                onTouchEnd={() =>
                  setAnimProgress((prev) =>
                    Math.min(maxStep, Math.max(0, Math.round(prev)))
                  )
                }
                aria-label="Geser Tahun Pergerakan Grafik"
                className="flex-1 accent-[#0284C7] cursor-pointer"
              />
              <span className="text-xs font-mono-tabular font-bold text-neutral-500 dark:text-slate-400 shrink-0">
                {timelineYears[timelineYears.length - 1] || '—'}
              </span>
            </div>
          </div>

          {/* Clickable Year Checkpoint Row inside Play Bar */}
          {timelineYears.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-neutral-200/75 dark:border-slate-800">
              <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-neutral-400 dark:text-slate-500 mr-1">
                Titik Tahun:
              </span>
              {timelineYears.map((yr, idx) => {
                const isActive = idx === inspectedYearIdx;
                const isReached = idx <= discreteYearIdx;
                const isSettleTarget = idx === pauseTargetIdx;
                return (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => handleJumpToYear(idx)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-mono-tabular font-extrabold border transition-all cursor-pointer ${
                      isActive
                        ? 'bg-[#0284C7] text-white border-[#0284C7] shadow-2xs'
                        : isSettleTarget
                        ? 'bg-sky-100 dark:bg-sky-900/60 text-[#0284C7] dark:text-sky-300 border-sky-400 animate-pulse'
                        : isReached
                        ? 'bg-white dark:bg-slate-800 text-neutral-700 dark:text-slate-200 border-neutral-200 dark:border-slate-700 hover:border-[#0284C7]'
                        : 'bg-transparent text-neutral-400 dark:text-slate-500 border-neutral-200/70 dark:border-slate-800 hover:text-neutral-700 dark:hover:text-slate-200 hover:border-neutral-300'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        isActive
                          ? 'bg-white'
                          : isReached
                          ? 'bg-[#0284C7]'
                          : 'bg-neutral-300 dark:bg-slate-600'
                      }`}
                    />
                    <span>{yr}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Live Ranked Cards at Active / Inspected Year (hidden in compact fullscreen to keep canvas huge) */}
        {!isFullscreen && (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-neutral-500 dark:text-slate-400">
                Peringkat Wilayah Terpilih — Tahun {activeYearLabel}
              </h4>
              <span className="inline-flex items-center gap-1.5 text-[11px] text-neutral-500 dark:text-slate-400">
                <Info className="w-3.5 h-3.5 text-[#0284C7]" />
                <span>
                  Sumber: {activeMetric.sourceNote}
                  {activeMetric.releaseDate
                    ? ` · Rilis ${formatIndonesianDate(activeMetric.releaseDate)}`
                    : ''}
                </span>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {rankedAtInspectedYear.map((row, idx) => {
                const connotation1 =
                  row.delta !== null
                    ? evaluateChangeConnotation(
                        row.delta,
                        activeMetric.direction_semantics
                      )
                    : null;
                const connotation2 =
                  activeMetric2 && row.delta2 !== null
                    ? evaluateChangeConnotation(
                        row.delta2,
                        activeMetric2.direction_semantics
                      )
                    : null;

                return (
                  <div
                    key={row.code}
                    className={`rounded-2xl p-3.5 border transition-all flex flex-col justify-between gap-2.5 ${
                      row.isPrimary
                        ? 'bg-sky-50/80 dark:bg-sky-950/40 border-sky-300 dark:border-sky-700 shadow-xs'
                        : 'bg-[#F8FAFC] dark:bg-slate-900/70 border-neutral-200/90 dark:border-slate-800'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-neutral-500 dark:text-slate-400">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: row.hex }}
                          />
                          <span>
                            #{idx + 1} · {row.level}
                          </span>
                        </span>
                        <span className="text-[10px] font-mono-tabular font-bold text-neutral-400 dark:text-slate-500">
                          Tahun {row.yearUsed}
                        </span>
                      </div>

                      <div className="text-xs font-extrabold text-[#141414] dark:text-white truncate">
                        {row.fullName}
                      </div>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-neutral-200/80 dark:border-slate-800">
                      {/* Indicator 1 Row — Equal typography size & explicit short label + YoY delta */}
                      <div className="space-y-1">
                        <div
                          className="flex items-center justify-between gap-2 text-[11px] font-extrabold text-[#0284C7] dark:text-sky-400"
                          title={activeMetric.title}
                        >
                          <span className="truncate">● {shortLabel1}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-baseline gap-1 min-w-0">
                            <span
                              className="text-base sm:text-[17px] font-black font-mono-tabular text-[#141414] dark:text-white"
                              style={{
                                color: row.isPrimary ? row.hex : undefined,
                              }}
                            >
                              {fmtVal(row.val as number)}
                            </span>
                            <span className="text-[11px] font-semibold text-neutral-500 dark:text-slate-400 truncate">
                              {activeMetric.unit}
                            </span>
                          </div>

                          {row.delta !== null && (
                            <span
                              className={`inline-flex items-center gap-0.5 text-[10.5px] font-bold font-mono-tabular px-1.5 py-0.5 rounded-md shrink-0 ${
                                connotation1?.isNeutral
                                  ? 'bg-sky-50 dark:bg-slate-800 text-slate-700 dark:text-sky-200 border border-sky-200/80 dark:border-slate-600'
                                  : connotation1?.isFavorable
                                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                  : connotation1?.isUnfavorable
                                  ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                                  : 'bg-neutral-100 dark:bg-slate-800 text-neutral-600 dark:text-slate-300'
                              }`}
                              title={
                                row.prevYearUsed
                                  ? `Perubahan dari tahun ${row.prevYearUsed}`
                                  : 'Perubahan dari tahun sebelumnya'
                              }
                            >
                              {row.delta >= 0 ? (
                                <ArrowUpRight className="w-3 h-3" />
                              ) : (
                                <ArrowDownRight className="w-3 h-3" />
                              )}
                              <span>
                                {row.delta > 0 ? '+' : ''}
                                {fmtVal(row.delta)}
                                {row.prevYearUsed ? ` (${row.prevYearUsed})` : ''}
                              </span>
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Indicator 2 Row — Symmetric typography size & YoY delta */}
                      {activeMetric2 && (
                        <div className="pt-2 border-t border-neutral-200/75 dark:border-slate-800 space-y-1">
                          <div
                            className="flex items-center justify-between gap-2 text-[11px] font-extrabold text-amber-700 dark:text-amber-400"
                            title={activeMetric2.title}
                          >
                            <span className="truncate">◆ {shortLabel2}</span>
                            {row.yearUsed2 && row.yearUsed2 !== row.yearUsed && (
                              <span className="text-[10px] font-mono-tabular font-semibold text-neutral-400 dark:text-slate-500 shrink-0">
                                {row.yearUsed2}
                              </span>
                            )}
                          </div>

                          {row.val2 !== null ? (
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-baseline gap-1 min-w-0">
                                <span className="text-base sm:text-[17px] font-black font-mono-tabular text-[#141414] dark:text-white">
                                  {fmtVal2(row.val2)}
                                </span>
                                <span className="text-[11px] font-semibold text-neutral-500 dark:text-slate-400 truncate">
                                  {activeMetric2.unit}
                                </span>
                              </div>

                              {row.delta2 !== null && (
                                <span
                                  className={`inline-flex items-center gap-0.5 text-[10.5px] font-bold font-mono-tabular px-1.5 py-0.5 rounded-md shrink-0 ${
                                    connotation2?.isNeutral
                                      ? 'bg-sky-50 dark:bg-slate-800 text-slate-700 dark:text-sky-200 border border-sky-200/80 dark:border-slate-600'
                                      : connotation2?.isFavorable
                                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                      : connotation2?.isUnfavorable
                                      ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                                      : 'bg-neutral-100 dark:bg-slate-800 text-neutral-600 dark:text-slate-300'
                                  }`}
                                  title={
                                    row.prevYearUsed2
                                      ? `Perubahan dari tahun ${row.prevYearUsed2}`
                                      : 'Perubahan dari tahun sebelumnya'
                                  }
                                >
                                  {row.delta2 >= 0 ? (
                                    <ArrowUpRight className="w-3 h-3" />
                                  ) : (
                                    <ArrowDownRight className="w-3 h-3" />
                                  )}
                                  <span>
                                    {row.delta2 > 0 ? '+' : ''}
                                    {fmtVal2(row.delta2)}
                                    {row.prevYearUsed2
                                      ? ` (${row.prevYearUsed2})`
                                      : ''}
                                  </span>
                                </span>
                              )}
                            </div>
                          ) : (
                            <div className="text-xs italic text-neutral-400 dark:text-slate-500">
                              Belum tersedia hingga tahun {activeYearLabel}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* =====================================================================
          3. OPTIONAL AI POLICY & REGIONAL COMPARISON ANALYZER (SYNCED WITH PNG)
         ===================================================================== */}
      <AiChartAnalyzerPanel
        contextType="regional_benchmark"
        title={
          activeMetric2
            ? `Lab Analisis Dual Indikator: ${activeMetric.title} vs ${activeMetric2.title}`
            : `Lab Analisis: ${activeMetric.title}`
        }
        subtitle={`Perbandingan ${seriesData.length} wilayah terpilih (${timelineYears[0] || ''}–${activeYearLabel})`}
        unit={
          activeMetric2
            ? `${activeMetric.unit} & ${activeMetric2.unit}`
            : activeMetric.unit
        }
        directionSemantics={activeMetric.direction_semantics}
        seriesSummary={aiSummaryStrings.seriesSummary}
        selectedYear={activeYearLabel}
        regionsSummary={aiSummaryStrings.regionsSummary}
        officialNotes={
          activeMetric2
            ? `${activeMetric.sourceNote} · ${activeMetric2.sourceNote}`
            : activeMetric.sourceNote
        }
        onAnalysisChange={(res) => setCanvasAiAnalysis(res)}
      />
    </section>
  );
};
