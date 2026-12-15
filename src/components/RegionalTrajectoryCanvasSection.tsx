import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  CheckSquare,
  Download,
  FastForward,
  Info,
  Layers,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Square,
  TrendingUp,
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
import {
  downloadMultiRegionCanvasPng,
  MultiRegionCanvasExportSeries,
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
  direction_semantics: 'higher_is_better' | 'lower_is_better';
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

const CANVAS_SELECTED_REGIONS_KEY = 'blindspot_canvas_regions_v1';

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
  // 1. Build unified catalog combining all benchmarkMetrics + any multi-year indicators from Supabase/Admin
  const unifiedMetrics: UnifiedCanvasMetric[] = useMemo(() => {
    const map = new Map<string, UnifiedCanvasMetric>();

    // Seed from multi-region benchmark metrics
    benchmarkMetrics.forEach((metric) => {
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

    // Merge live indicators (Kapuas Hulu 6108, Prov 6100, Nasional 0000, and any Admin-created indicators)
    indicators.forEach((ind) => {
      if (!ind.is_show) return;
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
    });

    // Finalize availableYears per metric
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

  // Selected indicator
  const [selectedStatId, setSelectedStatId] = useState<string>(
    () => unifiedMetrics[0]?.statistic_id || 'stat_ekon_pdrb_growth'
  );

  const activeMetric = useMemo(
    () =>
      unifiedMetrics.find((m) => m.statistic_id === selectedStatId) ||
      unifiedMetrics[0],
    [unifiedMetrics, selectedStatId]
  );

  // Selected regions (persisted in localStorage; default Kapuas Hulu vs Kalbar vs Nasional vs Sintang)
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
    try {
      window.localStorage.setItem(
        CANVAS_SELECTED_REGIONS_KEY,
        JSON.stringify(next)
      );
    } catch {
      // ignore
    }
  };

  // Regions that actually have data for the active indicator
  const availableRegionsForMetric = useMemo(() => {
    if (!activeMetric) return [];
    const codesWithData = Object.keys(activeMetric.yearlyByRegion).filter(
      (code) => Object.keys(activeMetric.yearlyByRegion[code] || {}).length > 0
    );
    return INITIAL_REGIONS.filter((r) => codesWithData.includes(r.code));
  }, [activeMetric]);

  // Effective chosen codes intersected with regions that have data for activeMetric
  const effectiveRegionCodes = useMemo(() => {
    const availSet = new Set(availableRegionsForMetric.map((r) => r.code));
    const filtered = selectedRegionCodes.filter((c) => availSet.has(c));
    if (filtered.length > 0) return filtered;
    return availableRegionsForMetric.slice(0, 3).map((r) => r.code);
  }, [selectedRegionCodes, availableRegionsForMetric]);

  // Timeline years spanned by the chosen regions
  const timelineYears = useMemo(() => {
    if (!activeMetric) return [];
    const yrSet = new Set<string>();
    effectiveRegionCodes.forEach((code) => {
      Object.keys(activeMetric.yearlyByRegion[code] || {}).forEach((yr) =>
        yrSet.add(yr)
      );
    });
    const sorted = Array.from(yrSet).sort((a, b) => a.localeCompare(b));
    return sorted.length > 0 ? sorted : activeMetric.availableYears;
  }, [activeMetric, effectiveRegionCodes]);

  // Smooth continuous animation progress: 0 .. (timelineYears.length - 1)
  const maxStep = Math.max(0, timelineYears.length - 1);
  const [animProgress, setAnimProgress] = useState<number>(maxStep);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<0.1 | 0.25 | 0.5 | 1 | 2>(1);
  const [hoveredYearIdx, setHoveredYearIdx] = useState<number | null>(null);
  const [showRegionDrawer, setShowRegionDrawer] = useState<boolean>(true);
  const [canvasAiAnalysis, setCanvasAiAnalysis] =
    useState<AiChartAnalysisResult | null>(null);
  const [includeAiInPng, setIncludeAiInPng] = useState<boolean>(false);

  const rafRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number | null>(null);

  // Clamp or jump to latest year whenever metric/timeline length changes
  useEffect(() => {
    setIsPlaying(false);
    setAnimProgress(maxStep);
    setHoveredYearIdx(null);
    setCanvasAiAnalysis(null);
  }, [selectedStatId, maxStep]);

  // Smooth 60fps requestAnimationFrame playback loop
  useEffect(() => {
    if (!isPlaying || maxStep <= 0) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      lastFrameTimeRef.current = null;
      return;
    }

    // Duration per year transition in ms (base 1.2s per year at 1x speed)
    const stepsPerSecond = 0.85 * playbackSpeed;

    const tick = (now: number) => {
      if (lastFrameTimeRef.current === null) {
        lastFrameTimeRef.current = now;
      }
      const dtSec = Math.min(0.1, (now - lastFrameTimeRef.current) / 1000);
      lastFrameTimeRef.current = now;

      setAnimProgress((prev) => {
        const next = prev + dtSec * stepsPerSecond;
        if (next >= maxStep) {
          setIsPlaying(false);
          return maxStep;
        }
        return next;
      });

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      lastFrameTimeRef.current = null;
    };
  }, [isPlaying, maxStep, playbackSpeed]);

  const handleTogglePlay = () => {
    if (maxStep <= 0) return;
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (animProgress >= maxStep - 0.01) {
      setAnimProgress(0);
    }
    setIsPlaying(true);
  };

  const handleReplay = () => {
    if (maxStep <= 0) return;
    setAnimProgress(0);
    setIsPlaying(true);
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

  const activeYearIdx = Math.min(
    maxStep,
    Math.max(0, Math.round(animProgress))
  );
  const inspectedYearIdx =
    hoveredYearIdx !== null ? hoveredYearIdx : activeYearIdx;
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

  // Build series geometry for interactive SVG canvas (extra-wide 290px right lane prevents any label clipping)
  const svgW = 1080;
  const svgH = 424;
  const padL = 66;
  const padR = 290;
  const padT = 36;
  const padB = 46;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const seriesData = useMemo(() => {
    if (!activeMetric) return [];
    return effectiveRegionCodes.map((code) => {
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
  }, [activeMetric, effectiveRegionCodes, timelineYears]);

  // Global Y scale across ALL timelineYears of selected series (keeps canvas rock-solid during animation!)
  const { minY, maxY, spanY } = useMemo(() => {
    const vals: number[] = [];
    seriesData.forEach((s) => {
      s.values.forEach((v) => {
        if (typeof v === 'number' && Number.isFinite(v)) vals.push(v);
      });
    });
    if (vals.length === 0) return { minY: 0, maxY: 10, spanY: 10 };
    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    const sp = hi - lo || 1;
    const paddedMin = lo - sp * 0.14;
    const paddedMax = hi + sp * 0.16;
    return {
      minY: paddedMin,
      maxY: paddedMax,
      spanY: paddedMax - paddedMin || 1,
    };
  }, [seriesData]);

  const getX = (idx: number) =>
    timelineYears.length > 1
      ? padL + (idx / (timelineYears.length - 1)) * plotW
      : padL + plotW / 2;
  const getY = (val: number) => padT + plotH - ((val - minY) / spanY) * plotH;

  // Clip X coordinate driven by smooth continuous animProgress
  const animatedClipX =
    timelineYears.length > 1
      ? padL + (animProgress / (timelineYears.length - 1)) * plotW
      : padL + plotW;

  // Compute interpolated moving head positions + curves for each series
  const renderedSeries = useMemo(() => {
    const ordered = [
      ...seriesData.filter((s) => !s.isPrimary),
      ...seriesData.filter((s) => s.isPrimary),
    ];

    const items = ordered.map((s) => {
      const pts: PlotPoint[] = [];
      s.values.forEach((v, idx) => {
        if (typeof v === 'number' && Number.isFinite(v)) {
          pts.push({
            x: getX(idx),
            y: getY(v),
            val: v,
            year: timelineYears[idx],
            idx,
          });
        }
      });

      const fullPath = buildSmoothCubicPath(pts);
      const areaPath =
        s.isPrimary && pts.length > 1
          ? `${fullPath} L ${pts[pts.length - 1].x.toFixed(1)} ${(
              padT + plotH
            ).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padT + plotH).toFixed(
              1
            )} Z`
          : '';

      // Compute live interpolated head point at current `animProgress`
      let head: { x: number; y: number; val: number } | null = null;
      if (pts.length > 0) {
        const firstIdx = pts[0].idx;
        if (animProgress >= firstIdx) {
          // Find segment spanning animProgress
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
            // Exact cubic Bezier vertical evaluation matching buildSmoothCubicPath (3t^2 - 2t^3)
            const smoothT = t * t * (3 - 2 * t);
            head = {
              x: p0.x + (p1.x - p0.x) * t,
              y: p0.y + (p1.y - p0.y) * smoothT,
              val: p0.val + (p1.val - p0.val) * smoothT,
            };
          } else {
            // Find last point <= animProgress
            const reached = pts.filter((p) => p.idx <= animProgress + 0.001);
            const last = reached[reached.length - 1];
            if (last) {
              head = { x: last.x, y: last.y, val: last.val };
            }
          }
        }
      }

      return {
        ...s,
        pts,
        fullPath,
        areaPath,
        head,
      };
    });

    // De-overlap right-edge moving labels cleanly
    const labels = items
      .filter((it) => it.head !== null)
      .map((it) => ({
        code: it.code,
        rawY: it.head!.y,
        y: it.head!.y,
        hex: it.hex,
        shortName: it.shortName,
        val: it.head!.val,
        isPrimary: it.isPrimary,
        headX: it.head!.x,
      }))
      .sort((a, b) => a.rawY - b.rawY);

    const minGap = 20;
    for (let i = 1; i < labels.length; i++) {
      if (labels[i].y - labels[i - 1].y < minGap) {
        labels[i].y = labels[i - 1].y + minGap;
      }
    }
    const maxBottom = padT + plotH - 6;
    for (let i = labels.length - 1; i >= 0; i--) {
      if (labels[i].y > maxBottom) labels[i].y = maxBottom;
      if (i > 0 && labels[i].y - labels[i - 1].y < minGap) {
        labels[i - 1].y = labels[i].y - minGap;
      }
    }

    return { items, labels };
  }, [seriesData, timelineYears, animProgress, minY, spanY]);

  // Live ranked breakdown at inspectedYearIdx (or hover year)
  const rankedAtInspectedYear = useMemo(() => {
    if (!activeMetric) return [];
    return seriesData
      .map((s) => {
        let val = s.values[inspectedYearIdx];
        let yearUsed = timelineYears[inspectedYearIdx] || '';
        let usedIdx = inspectedYearIdx;
        if (val === null || val === undefined) {
          for (let i = inspectedYearIdx - 1; i >= 0; i--) {
            if (s.values[i] !== null) {
              val = s.values[i];
              yearUsed = timelineYears[i];
              usedIdx = i;
              break;
            }
          }
        }
        let prevVal: number | null = null;
        if (val !== null && val !== undefined) {
          for (let i = usedIdx - 1; i >= 0; i--) {
            if (s.values[i] !== null) {
              prevVal = s.values[i];
              break;
            }
          }
        }
        const delta =
          val !== null && val !== undefined && prevVal !== null
            ? val - prevVal
            : null;
        return {
          ...s,
          val: val ?? null,
          yearUsed,
          delta,
        };
      })
      .filter((r) => r.val !== null)
      .sort((a, b) =>
        activeMetric.direction_semantics === 'lower_is_better'
          ? (a.val as number) - (b.val as number)
          : (b.val as number) - (a.val as number)
      );
  }, [activeMetric, seriesData, inspectedYearIdx, timelineYears]);

  // AI Analyzer context summary strings (matching AiChartAnalyzerPanelProps)
  const aiSummaryStrings = useMemo(() => {
    if (!activeMetric) return { seriesSummary: '', regionsSummary: '' };
    const seriesSummary = seriesData
      .map((s) => {
        const pts = timelineYears
          .map((yr, idx) =>
            s.values[idx] !== null
              ? `${yr}: ${(s.values[idx] as number)
                  .toFixed(activeMetric.decimals)
                  .replace('.', ',')}`
              : null
          )
          .filter(Boolean)
          .join(', ');
        return `${s.fullName} (${s.level}) [${pts}]`;
      })
      .join(' | ');

    const regionsSummary = rankedAtInspectedYear
      .map((r, idx) => {
        const dStr =
          r.delta !== null
            ? ` (${r.delta > 0 ? '+' : ''}${r.delta
                .toFixed(activeMetric.decimals)
                .replace('.', ',')})`
            : '';
        return `#${idx + 1} ${r.fullName} [${r.level}]: ${(r.val as number)
          .toFixed(activeMetric.decimals)
          .replace('.', ',')} ${activeMetric.unit}${dStr}`;
      })
      .join('; ');

    return { seriesSummary, regionsSummary };
  }, [activeMetric, seriesData, timelineYears, rankedAtInspectedYear]);

  if (!activeMetric) return null;

  const fmtVal = (v: number) => v.toFixed(activeMetric.decimals).replace('.', ',');

  const handleDownloadPng = () => {
    const exportSeries: MultiRegionCanvasExportSeries[] = seriesData.map((s) => ({
      code: s.code,
      shortName: s.shortName,
      fullName: s.fullName,
      level: s.level,
      hex: s.hex,
      isPrimary: s.isPrimary,
      values: s.values,
    }));

    downloadMultiRegionCanvasPng({
      indicatorTitle: activeMetric.title,
      unit: activeMetric.unit,
      decimals: activeMetric.decimals,
      directionSemantics: activeMetric.direction_semantics,
      years: timelineYears,
      activeYearIdx: inspectedYearIdx,
      series: exportSeries,
      sourceNote: activeMetric.sourceNote,
      releaseDate: activeMetric.releaseDate,
      brandName,
      subBrand,
      isDarkMode,
      includeAiAnalysis: includeAiInPng,
      aiAnalysis: canvasAiAnalysis,
    });

    onShowToast?.(
      includeAiInPng && canvasAiAnalysis
        ? `PNG HD Animasi Tren + Analisis AI diunduh (${activeYearLabel}).`
        : `PNG HD Animasi Tren diunduh (${activeYearLabel}).`
    );
  };

  // Group regions by Administrative Level for ultra-clear selection
  const macroRegions = availableRegionsForMetric.filter(
    (r) => r.level === 'Nasional' || r.level === 'Provinsi'
  );
  const kabKotaRegions = availableRegionsForMetric.filter(
    (r) => r.level === 'Kabupaten' || r.level === 'Kota'
  );

  return (
    <section className="space-y-6">
      {/* =====================================================================
          1. CONTROL HEADER CARD: Indicator Selector + Presets + Export HD PNG
         ===================================================================== */}
      <div className="bg-white dark:bg-[#111827] border border-neutral-200/95 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-[0_4px_0_0_rgba(15,23,42,0.05),0_12px_28px_-8px_rgba(15,23,42,0.08)] space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-neutral-200/80 dark:border-slate-800">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-[#0284C7] dark:text-sky-400">
              <Layers className="w-3.5 h-3.5" />
              <span>Animasi Tren Lintas Wilayah &amp; Level</span>
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-[#141414] dark:text-white tracking-tight">
              Bandingkan Pergerakan Antar Daerah dalam Satu Kanvas Interaktif
            </h2>
            <p className="text-xs text-neutral-500 dark:text-slate-400 max-w-2xl">
              Pilih indikator dan bebas centang kombinasi Kabupaten/Kota, Provinsi Kalimantan Barat, hingga Nasional. Putar animasi pergerakan antar tahun lalu ekspor hasilnya ke PNG HD siap presentasi.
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

        {/* Row 2: Indicator Picker + Quick Region Presets + Drawer Toggle */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-5 space-y-1.5">
            <label className="block text-[11px] font-extrabold uppercase tracking-wider text-neutral-500 dark:text-slate-400">
              1. Pilih Indikator Strategis
            </label>
            <CustomDropdown
              value={activeMetric.statistic_id}
              options={indicatorDropdownOptions}
              onChange={(val) => setSelectedStatId(val)}
              ariaLabel="Pilih Indikator Animasi Tren"
              icon={<TrendingUp className="w-3.5 h-3.5 text-[#0284C7]" />}
              className="w-full"
              menuWidthClass="w-full min-w-[300px]"
            />
          </div>

          <div className="lg:col-span-7 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-neutral-500 dark:text-slate-400">
                2. Preset Cepat Perbandingan Level &amp; Wilayah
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
          2. INTERACTIVE ANIMATED MULTI-REGION CANVAS + PLAY/PAUSE TRANSPORT BAR
         ===================================================================== */}
      <div className="bg-white dark:bg-[#111827] border border-neutral-200/95 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-[0_4px_0_0_rgba(15,23,42,0.05),0_12px_28px_-8px_rgba(15,23,42,0.08)] space-y-5">
        {/* Canvas Title (redundant Tahun Aktif badge removed — active year is displayed as large centered Gapminder watermark) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-[#141414] dark:text-white">
              {activeMetric.title}
            </h3>
            <p className="text-xs text-neutral-500 dark:text-slate-400">
              Satuan: <strong>{activeMetric.unit}</strong> ·{' '}
              {activeMetric.direction_semantics === 'lower_is_better'
                ? 'Semakin rendah semakin baik'
                : 'Semakin tinggi semakin baik'}{' '}
              · Rentang tersedia: {timelineYears[0]}–
              {timelineYears[timelineYears.length - 1]}
            </p>
          </div>
        </div>

        {/* SVG Animated Canvas */}
        <div className="relative rounded-2xl bg-[#F8FAFC] dark:bg-[#0B1120] border border-neutral-200/90 dark:border-slate-800 p-3 sm:p-4 overflow-x-auto">
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="w-full min-w-[700px] h-auto select-none"
            role="img"
            aria-label={`Animasi tren ${activeMetric.title} lintas wilayah`}
            onMouseLeave={() => setHoveredYearIdx(null)}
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

            {/* Horizontal Gridlines & Y-Axis Ticks */}
            {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
              const yPos = padT + plotH - ratio * plotH;
              const tickVal = minY + ratio * spanY;
              return (
                <g key={ratio}>
                  <line
                    x1={padL}
                    x2={svgW - padR}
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
                    {fmtVal(tickVal)}
                  </text>
                </g>
              );
            })}

            {/* Large centered Gapminder-style subtle year watermark */}
            {activeYearLabel && (
              <text
                x={padL + plotW / 2}
                y={padT + plotH / 2}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={164}
                fontWeight={800}
                fill={isDarkMode ? 'rgba(148, 163, 184, 0.085)' : 'rgba(15, 23, 42, 0.06)'}
                className="font-mono-tabular tracking-tight pointer-events-none select-none"
              >
                {activeYearLabel}
              </text>
            )}

            {/* Vertical Year Columns & Interactive Hover Hit Zones */}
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

                  <rect
                    x={xPos - colW / 2}
                    y={padT - 8}
                    width={colW}
                    height={plotH + 38}
                    fill="transparent"
                    className="cursor-pointer"
                    onMouseEnter={() => {
                      if (!isPlaying) setHoveredYearIdx(idx);
                    }}
                    onClick={() => {
                      setIsPlaying(false);
                      setAnimProgress(idx);
                      setHoveredYearIdx(null);
                    }}
                  />

                  {isInspected ? (
                    <g>
                      <rect
                        x={xPos - 24}
                        y={padT + plotH + 10}
                        width={48}
                        height={22}
                        rx={7}
                        fill="#0284C7"
                      />
                      <text
                        x={xPos}
                        y={padT + plotH + 25}
                        textAnchor="middle"
                        className="fill-white text-[11px] font-extrabold font-mono-tabular"
                      >
                        {yr}
                      </text>
                    </g>
                  ) : (
                    <text
                      x={xPos}
                      y={padT + plotH + 25}
                      textAnchor="middle"
                      className={`text-[11px] font-bold font-mono-tabular ${
                        idx <= activeYearIdx
                          ? 'fill-neutral-600 dark:fill-slate-300'
                          : 'fill-neutral-300 dark:fill-slate-600'
                      }`}
                    >
                      {yr}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Ghost faint future preview curves so user sees where trajectories are heading */}
            {renderedSeries.items.map((item) =>
              item.pts.length > 1 ? (
                <path
                  key={`ghost-${item.code}`}
                  d={item.fullPath}
                  fill="none"
                  stroke={item.hex}
                  strokeWidth={1.5}
                  strokeOpacity={0.14}
                  strokeDasharray={item.code === '0000' ? '5 4' : undefined}
                />
              ) : null
            )}

            {/* Animated Clipped Active Curves */}
            <g clipPath="url(#trajectoryRevealClip)">
              {renderedSeries.items.map((item) => (
                <g key={`curve-${item.code}`}>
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
                      strokeDasharray={item.code === '0000' ? '7 4' : undefined}
                    />
                  )}
                  {item.pts.map((pt) => (
                    <circle
                      key={`${item.code}-${pt.year}`}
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

            {/* Live Moving Head Markers + De-Overlapped Right-Side Value Badges */}
            {renderedSeries.items.map(
              (item) =>
                item.head && (
                  <g key={`head-${item.code}`}>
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

            {renderedSeries.labels.map((lbl) => {
              const labelX = svgW - padR + 14;
              return (
                <g key={`lbl-${lbl.code}`}>
                  <line
                    x1={lbl.headX + 6}
                    y1={lbl.rawY}
                    x2={labelX - 4}
                    y2={lbl.y}
                    stroke={lbl.hex}
                    strokeOpacity={0.4}
                    strokeWidth={1.1}
                  />
                  <text
                    x={labelX}
                    y={lbl.y + 4}
                    fill={lbl.hex}
                    className={`text-[11px] font-mono-tabular ${
                      lbl.isPrimary ? 'font-black' : 'font-bold'
                    }`}
                  >
                    {lbl.shortName} · {fmtVal(lbl.val)}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Play / Pause / Replay / Speed / Year Scrubber Transport Controls */}
        <div className="rounded-2xl bg-[#F8FAFC] dark:bg-slate-900/90 border border-neutral-200/90 dark:border-slate-800 p-3.5 sm:p-4 flex flex-col md:flex-row items-stretch md:items-center gap-3.5">
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleTogglePlay}
              disabled={maxStep <= 0}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold text-white bg-[#0284C7] hover:bg-sky-700 disabled:opacity-40 transition-colors cursor-pointer shadow-xs"
            >
              {isPlaying ? (
                <>
                  <Pause className="w-4 h-4" />
                  <span>Jeda</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" />
                  <span>
                    {animProgress >= maxStep - 0.01 ? 'Putar Ulang' : 'Putar Animasi'}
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

            {/* Speed Selector (includes ultra-smooth slow speeds 0.1x & 0.25x) */}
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

          {/* Interactive Timeline Scrubber */}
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
                setHoveredYearIdx(null);
                setAnimProgress(parseFloat(e.target.value));
              }}
              aria-label="Geser Tahun Pergerakan Grafik"
              className="flex-1 accent-[#0284C7] cursor-pointer"
            />
            <span className="text-xs font-mono-tabular font-bold text-neutral-500 dark:text-slate-400 shrink-0">
              {timelineYears[timelineYears.length - 1] || '—'}
            </span>
          </div>
        </div>

        {/* Live Ranked Cards at Active / Inspected Year */}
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
              const connotation =
                row.delta !== null
                  ? evaluateChangeConnotation(
                      row.delta,
                      activeMetric.direction_semantics
                    )
                  : null;
              return (
                <div
                  key={row.code}
                  className={`rounded-2xl p-3.5 border transition-all ${
                    row.isPrimary
                      ? 'bg-sky-50/80 dark:bg-sky-950/40 border-sky-300 dark:border-sky-700 shadow-xs'
                      : 'bg-[#F8FAFC] dark:bg-slate-900/70 border-neutral-200/90 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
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
                      {row.yearUsed}
                    </span>
                  </div>

                  <div className="text-xs font-extrabold text-[#141414] dark:text-white truncate">
                    {row.fullName}
                  </div>

                  <div className="mt-2 flex items-baseline justify-between gap-2">
                    <div className="flex items-baseline gap-1">
                      <span
                        className="text-xl font-black font-mono-tabular"
                        style={{
                          color: row.isPrimary ? row.hex : undefined,
                        }}
                      >
                        {fmtVal(row.val as number)}
                      </span>
                      <span className="text-[11px] font-semibold text-neutral-500 dark:text-slate-400">
                        {activeMetric.unit}
                      </span>
                    </div>

                    {row.delta !== null && (
                      <span
                        className={`inline-flex items-center gap-0.5 text-[11px] font-bold font-mono-tabular px-1.5 py-0.5 rounded-md ${
                          connotation?.isFavorable
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                            : connotation?.isUnfavorable
                            ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                            : 'bg-neutral-100 dark:bg-slate-800 text-neutral-600 dark:text-slate-300'
                        }`}
                      >
                        {row.delta >= 0 ? (
                          <ArrowUpRight className="w-3 h-3" />
                        ) : (
                          <ArrowDownRight className="w-3 h-3" />
                        )}
                        <span>
                          {row.delta > 0 ? '+' : ''}
                          {fmtVal(row.delta)}
                        </span>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* =====================================================================
          3. OPTIONAL AI POLICY & REGIONAL COMPARISON ANALYZER (SYNCED WITH PNG)
         ===================================================================== */}
      <AiChartAnalyzerPanel
        contextType="regional_benchmark"
        title={`Animasi Tren: ${activeMetric.title}`}
        subtitle={`Perbandingan ${seriesData.length} wilayah terpilih (${timelineYears[0] || ''}–${activeYearLabel})`}
        unit={activeMetric.unit}
        directionSemantics={activeMetric.direction_semantics}
        seriesSummary={aiSummaryStrings.seriesSummary}
        selectedYear={activeYearLabel}
        regionsSummary={aiSummaryStrings.regionsSummary}
        officialNotes={activeMetric.sourceNote}
        onAnalysisChange={(res) => setCanvasAiAnalysis(res)}
      />
    </section>
  );
};
