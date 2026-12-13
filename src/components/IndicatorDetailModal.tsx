import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarClock,
  ChevronDown,
  Clock,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Minus,
  Pause,
  Play,
  Sparkles,
  X,
} from 'lucide-react';
import {
  CATEGORY_THEME_MAP,
  KALBAR_MULTI_REGION_BENCHMARKS,
  REGION_COLOR_PALETTE,
} from '../data/kapuasHulu6108Data';
import { AiChartAnalysisResult, StrategicIndicator } from '../types';
import {
  evaluateChangeConnotation,
  formatIndonesianDate,
} from '../utils/dateUtils';
import { AiChartAnalyzerPanel } from './AiChartAnalyzerPanel';

interface IndicatorDetailModalProps {
  indicator: StrategicIndicator | null;
  brandName: string;
  isAdmin: boolean;
  onClose: () => void;
  onDownloadPng: (
    indicator: StrategicIndicator,
    options?: {
      includeAiAnalysis?: boolean;
      aiAnalysis?: AiChartAnalysisResult | null;
    }
  ) => void;
  onEditIndicator: (indicator: StrategicIndicator) => void;
}

type TimeRangeFilter = '5Y' | '10Y' | 'ALL';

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

export const IndicatorDetailModal: React.FC<IndicatorDetailModalProps> = ({
  indicator,
  isAdmin,
  onClose,
  onDownloadPng,
  onEditIndicator,
}) => {
  const [timeRange, setTimeRange] = useState<TimeRangeFilter>('ALL');
  const [animProgress, setAnimProgress] = useState<number>(0);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [isPlayingTimeline, setIsPlayingTimeline] = useState<boolean>(false);
  const [generatedAnalysis, setGeneratedAnalysis] =
    useState<AiChartAnalysisResult | null>(null);
  const [showExportMenu, setShowExportMenu] = useState<boolean>(false);
  const rafRef = useRef<number | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  const { years, values } = useMemo(() => {
    if (!indicator) return { years: [], values: [] };
    const rawY = indicator.historical_years;
    const rawV = indicator.historical_values;
    const len = Math.min(rawY.length, rawV.length);
    const maxCount =
      timeRange === '5Y' ? 5 : timeRange === '10Y' ? 10 : len;
    const startIdx = Math.max(0, len - maxCount);
    return {
      years: rawY.slice(startIdx, len),
      values: rawV.slice(startIdx, len),
    };
  }, [indicator, timeRange]);

  const maxIdx = Math.max(0, values.length - 1);

  useEffect(() => {
    if (indicator) {
      setAnimProgress(maxIdx);
      setIsPlayingTimeline(false);
    }
  }, [indicator, maxIdx]);

  useEffect(() => {
    setGeneratedAnalysis(null);
    setShowExportMenu(false);
  }, [indicator?.id]);

  useEffect(() => {
    if (!showExportMenu) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        exportMenuRef.current &&
        !exportMenuRef.current.contains(event.target as Node)
      ) {
        setShowExportMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [showExportMenu]);

  // 60fps requestAnimationFrame smooth simulation
  useEffect(() => {
    if (!isPlayingTimeline || !indicator) return;
    if (maxIdx <= 0) {
      setIsPlayingTimeline(false);
      return;
    }

    let lastTime = performance.now();
    const durationMs = 2400;

    const tick = (now: number) => {
      const dt = now - lastTime;
      lastTime = now;
      setAnimProgress((prev) => {
        const next = prev + (dt / durationMs) * maxIdx;
        if (next >= maxIdx) {
          setIsPlayingTimeline(false);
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
  }, [isPlayingTimeline, indicator, maxIdx]);

  if (!indicator) return null;

  const catTheme = CATEGORY_THEME_MAP[indicator.category];
  const activePointIdx = Math.min(maxIdx, Math.round(animProgress));

  const handlePlayTimeline = () => {
    if (isPlayingTimeline) {
      setIsPlayingTimeline(false);
      setAnimProgress((prev) => Math.round(prev));
    } else {
      setAnimProgress(0);
      setIsPlayingTimeline(true);
    }
  };

  // Smooth SVG Chart Geometry
  const svgW = 640;
  const svgH = 240;
  const padL = 54;
  const padR = 34;
  const padT = 38;
  const padB = 42;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const minVal = values.length > 0 ? Math.min(...values) : 0;
  const maxVal = values.length > 0 ? Math.max(...values) : 1;
  const valRange = maxVal - minVal || 1;
  const minValIdx = values.indexOf(minVal);
  const maxValIdx = values.indexOf(maxVal);

  const chartPoints = values.map((val, idx) => {
    const x =
      values.length > 1
        ? padL + (idx / (values.length - 1)) * plotW
        : padL + plotW / 2;
    const y = padT + plotH - ((val - minVal) / valRange) * plotH;
    return { x, y, val, year: years[idx] || String(idx + 1) };
  });

  const fullSmoothPath = buildSmoothCubicPath(chartPoints);
  const areaBaseY = padT + plotH;
  const fullAreaPath =
    chartPoints.length > 1
      ? `${fullSmoothPath} L ${chartPoints[chartPoints.length - 1].x.toFixed(1)} ${areaBaseY} L ${chartPoints[0].x.toFixed(1)} ${areaBaseY} Z`
      : '';

  const progressRatio = maxIdx > 0 ? Math.min(1, Math.max(0, animProgress / maxIdx)) : 1;
  const revealClipWidth = padL + progressRatio * plotW + 18;

  const primaryDeltaString =
    indicator.changes_unit === 'persen'
      ? indicator.changes_in_percent
      : indicator.changes_in_point;
  const deltaNum = parseFloat(primaryDeltaString);
  const { isUp, isDown, isFavorable, isUnfavorable } =
    evaluateChangeConnotation(deltaNum, indicator.direction_semantics);

  const selectedPt = chartPoints[activePointIdx] || chartPoints[chartPoints.length - 1];
  const isLongSeries = chartPoints.length > 6;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-[#111827] border border-neutral-200/95 dark:border-slate-800 rounded-3xl max-w-3xl w-full overflow-hidden shadow-[0_24px_48px_-12px_rgba(15,23,42,0.28),0_4px_0_0_rgba(15,23,42,0.06)] my-8"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Accent Strip */}
        <div
          className="h-1.5 w-full"
          style={{ backgroundColor: '#0284C7' }}
        />

        {/* Header */}
        <div className="px-6 py-4 border-b border-neutral-200/80 dark:border-slate-800 flex items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-neutral-500 dark:text-slate-400 mb-1">
              <span className="dark:brightness-125" style={{ color: catTheme.bgHex }}>
                {indicator.category}
              </span>
              <span aria-hidden="true">·</span>
              <span>{indicator.region_name}</span>
              <span aria-hidden="true">·</span>
              <span>
                {indicator.period} {indicator.year}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-[#141414] dark:text-white">
              {indicator.name}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="p-2 rounded-xl text-neutral-500 dark:text-slate-400 hover:text-black dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[78vh] overflow-y-auto">
          {/* Metric Strip with Clean Editorial Left-Accent Typography & Connotation-Aware Badge */}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-neutral-200/80 dark:border-slate-800">
            <div className="flex items-baseline gap-2.5 pl-3.5 border-l-[3px] border-[#0284C7] dark:border-sky-400">
              <span className="text-4xl font-extrabold font-mono-tabular tracking-tight leading-none text-[#141414] dark:text-white">
                {indicator.value.replace('.', ',')}
              </span>
              <span className="text-sm font-bold text-neutral-600 dark:text-slate-400">
                {indicator.unit}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono-tabular">
              <span
                className={`inline-flex items-center gap-1.5 text-sm font-extrabold px-3 py-1.5 rounded-xl border ${
                  isFavorable
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-300/80 dark:border-emerald-700/70'
                    : isUnfavorable
                    ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-300/80 dark:border-rose-700/70'
                    : 'bg-neutral-100 dark:bg-slate-800 text-neutral-600 dark:text-slate-300 border-neutral-200 dark:border-slate-700'
                }`}
              >
                {(isFavorable || isUnfavorable) && (
                  <span className="relative flex h-2.5 w-2.5 shrink-0">
                    <span
                      className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                        isFavorable ? 'bg-emerald-500' : 'bg-rose-500'
                      }`}
                    />
                    <span
                      className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                        isFavorable ? 'bg-emerald-600' : 'bg-rose-600'
                      }`}
                    />
                  </span>
                )}
                {isUp ? (
                  <ArrowUpRight className="w-4 h-4" />
                ) : isDown ? (
                  <ArrowDownRight className="w-4 h-4" />
                ) : (
                  <Minus className="w-4 h-4" />
                )}
                <span>
                  {deltaNum > 0
                    ? `+${primaryDeltaString.replace('.', ',')}`
                    : primaryDeltaString.replace('.', ',')}{' '}
                  {indicator.changes_unit} ({indicator.changes_in_percent.replace('.', ',')}%)
                </span>
              </span>

              <span className="inline-flex items-center gap-1 text-neutral-500 dark:text-slate-400 font-sans font-medium">
                <CalendarClock className="w-3.5 h-3.5 text-[#0284C7]" />
                <span>
                  Diperbarui: {formatIndonesianDate(indicator.release_date)}
                </span>
              </span>
            </div>
          </div>

          {/* Smooth Bright-Blue Trend Chart with Time-Range Filter & Play/Pause Attached Inside Frame */}
          <div className="border border-neutral-200/90 dark:border-slate-800 rounded-2xl p-4 bg-gradient-to-b from-[#F8FAFC] to-white dark:from-[#0F172A] dark:to-[#111827] shadow-inner">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-1 border-b border-neutral-200/60 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#0284C7]" />
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-neutral-700 dark:text-slate-200">
                  Tren Historis ({years[0]}–{years[years.length - 1]})
                </h3>
              </div>

              <div className="flex items-center gap-2">
                {/* Point 8: Range Filter (5Th/10Th/Semua) */}
                <div className="inline-flex items-center bg-neutral-100 dark:bg-slate-800 p-0.5 rounded-lg border border-neutral-200 dark:border-slate-700 text-[11px] font-bold">
                  <Clock className="w-3 h-3 text-[#0284C7] ml-1.5 mr-1" />
                  {(
                    [
                      { id: '5Y', label: '5Th' },
                      { id: '10Y', label: '10Th' },
                      { id: 'ALL', label: 'Semua' },
                    ] as { id: TimeRangeFilter; label: string }[]
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTimeRange(t.id)}
                      className={`px-2 py-0.5 rounded-md cursor-pointer transition-colors ${
                        timeRange === t.id
                          ? 'bg-[#0284C7] text-white'
                          : 'text-neutral-600 dark:text-slate-300 hover:text-black dark:hover:text-white'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {/* Play/Pause Button Directly Attached to the Chart Header */}
                <button
                  type="button"
                  onClick={handlePlayTimeline}
                  className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold text-white bg-[#0284C7] hover:bg-sky-700 rounded-lg transition-colors cursor-pointer shadow-2xs"
                >
                  {isPlayingTimeline ? (
                    <>
                      <Pause className="w-3.5 h-3.5" />
                      <span>Jeda</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      <span>Putar Tren</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              className="w-full h-auto overflow-visible"
              role="img"
              aria-label={`Tren ${indicator.name}`}
            >
              <defs>
                <linearGradient
                  id="blindspotBlueAreaGrad"
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop offset="0%" stopColor="#0284C7" stopOpacity="0.26" />
                  <stop offset="100%" stopColor="#0284C7" stopOpacity="0.01" />
                </linearGradient>
                <clipPath id="smoothRevealClip">
                  <rect
                    x="0"
                    y="0"
                    width={revealClipWidth}
                    height={svgH}
                  />
                </clipPath>
              </defs>

              {/* Horizontal Grid Lines */}
              {[0, 0.5, 1].map((ratio) => {
                const yPos = padT + plotH - ratio * plotH;
                const labelVal = minVal + ratio * valRange;
                return (
                  <g key={ratio}>
                    <line
                      x1={padL}
                      y1={yPos}
                      x2={svgW - padR}
                      y2={yPos}
                      stroke="#94A3B8"
                      strokeOpacity="0.3"
                      strokeDasharray={ratio === 0 ? undefined : '4 4'}
                      strokeWidth="1"
                    />
                    <text
                      x={padL - 10}
                      y={yPos + 4}
                      textAnchor="end"
                      className="fill-neutral-400 dark:fill-slate-400 text-[11px] font-mono-tabular"
                    >
                      {labelVal.toFixed(1).replace('.', ',')}
                    </text>
                  </g>
                );
              })}

              {/* Background Ghost Curve */}
              {fullSmoothPath && (
                <path
                  d={fullSmoothPath}
                  fill="none"
                  stroke="#94A3B8"
                  strokeOpacity="0.4"
                  strokeWidth="2"
                  strokeDasharray="4 4"
                  strokeLinecap="round"
                />
              )}

              {/* Smoothly Clipped Active Area & Curve */}
              <g clipPath="url(#smoothRevealClip)">
                {fullAreaPath && (
                  <path d={fullAreaPath} fill="url(#blindspotBlueAreaGrad)" />
                )}
                {fullSmoothPath && (
                  <path
                    d={fullSmoothPath}
                    fill="none"
                    stroke="#0284C7"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                  />
                )}
              </g>

              {/* Vertical Guide Line on Active Point */}
              {selectedPt && (
                <line
                  x1={selectedPt.x}
                  y1={selectedPt.y}
                  x2={selectedPt.x}
                  y2={areaBaseY}
                  stroke="#0284C7"
                  strokeWidth="1.2"
                  strokeDasharray="3 3"
                  opacity="0.55"
                />
              )}

              {/* Interactive Data Nodes & Smart Decimated Pill Labels (Point 8) */}
              {chartPoints.map((pt, idx) => {
                const isSelected = idx === activePointIdx;
                const isHovered = idx === hoveredIdx;
                const isReached = idx <= animProgress + 0.05;
                const showPill =
                  !isLongSeries ||
                  idx === 0 ||
                  idx === chartPoints.length - 1 ||
                  idx === minValIdx ||
                  idx === maxValIdx ||
                  isSelected ||
                  isHovered;
                const valLabel = pt.val.toString().replace('.', ',');

                return (
                  <g
                    key={pt.year}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    onClick={() => {
                      setIsPlayingTimeline(false);
                      setAnimProgress(idx);
                    }}
                    className="cursor-pointer"
                  >
                    {(isSelected || isHovered) && (
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={11}
                        fill="#0284C7"
                        opacity="0.18"
                      />
                    )}
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isSelected || isHovered ? 6 : 4.5}
                      fill={isReached ? '#ffffff' : '#F1F5F9'}
                      stroke={isReached ? '#0284C7' : '#94A3B8'}
                      strokeWidth={isSelected || isHovered ? 3 : 2}
                    />

                    {/* Floating Value Badge */}
                    {showPill && (
                      <>
                        <rect
                          x={pt.x - 24}
                          y={pt.y - 29}
                          width={48}
                          height={19}
                          rx={6}
                          className={
                            isSelected
                              ? 'fill-[#0284C7] stroke-[#0284C7]'
                              : 'fill-white dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-600'
                          }
                          strokeWidth="1"
                        />
                        <text
                          x={pt.x}
                          y={pt.y - 16}
                          textAnchor="middle"
                          className={`text-[10.5px] font-mono-tabular ${
                            isSelected
                              ? 'fill-white font-extrabold'
                              : 'fill-neutral-700 dark:fill-slate-100 font-semibold'
                          }`}
                        >
                          {valLabel}
                        </text>
                      </>
                    )}

                    {/* X-Axis Year */}
                    <text
                      x={pt.x}
                      y={padT + plotH + 22}
                      textAnchor="middle"
                      className={`text-[11px] font-mono-tabular ${
                        isSelected
                          ? 'fill-[#0284C7] dark:fill-sky-400 font-extrabold'
                          : 'fill-neutral-500 dark:fill-slate-400 font-medium'
                      }`}
                    >
                      {pt.year}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Definition & Mandatory Source Reference */}
          <div className="space-y-3 pt-2 border-t border-neutral-200/80 dark:border-slate-800 text-xs text-neutral-700 dark:text-slate-300 leading-relaxed">
            {indicator.description && (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <strong className="text-[#141414] dark:text-white">
                    Definisi Indikator:
                  </strong>
                  <a
                    href="https://sirusa.web.bps.go.id/metadata/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0284C7] dark:text-sky-400 hover:underline"
                  >
                    <span>Referensi Metadata SIRUSA BPS</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <p>{indicator.description}</p>
              </div>
            )}

            <div className="p-3 rounded-xl bg-neutral-50 dark:bg-slate-900 border border-neutral-200/80 dark:border-slate-800 flex items-start gap-2">
              <FileText className="w-4 h-4 text-[#0284C7] shrink-0 mt-0.5" />
              <div>
                <span className="font-bold text-[#141414] dark:text-white">
                  Sumber Rujukan Data:{' '}
                </span>
                <span className="text-neutral-600 dark:text-slate-300">
                  {indicator.notes || 'Publikasi Resmi Badan Pusat Statistik'}
                </span>
              </div>
            </div>
          </div>

          {/* Embedded AI Analisator Panel inside Pop-up Detail Indikator */}
          <AiChartAnalyzerPanel
            contextType="indicator_detail"
            title={indicator.name}
            subtitle={`${indicator.region_name} · ${indicator.period} ${indicator.year}`}
            unit={indicator.unit}
            directionSemantics={indicator.direction_semantics}
            selectedYear={years[activePointIdx] || indicator.year}
            seriesSummary={`Bergerak dari ${values[0]} ${indicator.unit} (${years[0]}) menjadi ${indicator.value} ${indicator.unit} (${indicator.year}) dengan perubahan terbaru ${primaryDeltaString} ${indicator.changes_unit} (${indicator.changes_in_percent}%).`}
            regionsSummary={(() => {
              const matched = KALBAR_MULTI_REGION_BENCHMARKS.find(
                (m) => m.statistic_id === indicator.statistic_id
              );
              if (matched) {
                const keyCodes = ['6108', '6107', '6110', '6109', '6105', '6171', '6100', '0000'];
                const parts = keyCodes
                  .filter((code) => matched.regionValues[code] !== undefined)
                  .map(
                    (code) =>
                      `${REGION_COLOR_PALETTE[code]?.shortName || code}: ${matched.regionValues[code]} ${matched.unit}`
                  );
                return `${matched.title} -> ${parts.join(', ')}`;
              }
              return `Posisikan ${indicator.name} Kabupaten Kapuas Hulu (${indicator.value} ${indicator.unit}) terhadap kabupaten tetangga di Kalimantan Barat (Sintang, Melawi, Sanggau, Sekadau, Sambas), rata-rata Provinsi Kalimantan Barat, dan Nasional.`;
            })()}
            officialNotes={indicator.notes}
            onAnalysisChange={setGeneratedAnalysis}
          />
        </div>

        {/* Footer Actions */}
        <div className="relative z-20 px-6 py-4 bg-neutral-50 dark:bg-slate-900 border-t border-neutral-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <span className="text-[11px] text-neutral-500 dark:text-slate-400 font-mono-tabular">
            {indicator.region_name} · {indicator.periods}
          </span>

          <div className="flex items-center gap-2">
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEditIndicator(indicator);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-neutral-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-neutral-200/90 dark:border-slate-700 rounded-xl hover:bg-neutral-100 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit Admin</span>
              </button>
            )}

            {/* HD PNG Export Menu: Default View vs With AI Analysis */}
            <div ref={exportMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setShowExportMenu((prev) => !prev)}
                aria-expanded={showExportMenu}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#141414] dark:bg-sky-600 rounded-xl hover:bg-neutral-800 dark:hover:bg-sky-500 transition-colors cursor-pointer shadow-xs whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh PNG HD</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${
                    showExportMenu ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {showExportMenu && (
                <div className="absolute right-0 bottom-full mb-2 w-72 rounded-2xl bg-white dark:bg-[#0F172A] border border-neutral-200 dark:border-slate-700 shadow-2xl p-1.5 z-30">
                  <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-neutral-400 dark:text-slate-400 border-b border-neutral-100 dark:border-slate-800 mb-1">
                    Pilih Format Ekspor PNG (2× HD · Sesuai Tema)
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setShowExportMenu(false);
                      onDownloadPng(indicator, {
                        includeAiAnalysis: false,
                        aiAnalysis: null,
                      });
                    }}
                    className="w-full text-left px-2.5 py-2.5 rounded-xl hover:bg-neutral-100 dark:hover:bg-slate-800 transition-colors cursor-pointer flex items-start gap-2.5"
                  >
                    <ImageIcon className="w-4 h-4 text-[#0284C7] dark:text-sky-400 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#141414] dark:text-white">
                        Tampilan Indikator Default (HD)
                      </div>
                      <div className="text-[11px] text-neutral-500 dark:text-slate-400 leading-snug mt-0.5">
                        Grafik tren, capaian utama, definisi & sumber data.
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={!generatedAnalysis}
                    onClick={() => {
                      if (!generatedAnalysis) return;
                      setShowExportMenu(false);
                      onDownloadPng(indicator, {
                        includeAiAnalysis: true,
                        aiAnalysis: generatedAnalysis,
                      });
                    }}
                    className={`w-full text-left px-2.5 py-2.5 rounded-xl transition-colors flex items-start gap-2.5 mt-0.5 ${
                      generatedAnalysis
                        ? 'hover:bg-neutral-100 dark:hover:bg-slate-800 cursor-pointer'
                        : 'opacity-55 cursor-not-allowed'
                    }`}
                  >
                    <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#141414] dark:text-white">
                        Indikator + Teks Analisis AI (HD)
                      </div>
                      <div className="text-[11px] text-neutral-500 dark:text-slate-400 leading-snug mt-0.5">
                        {generatedAnalysis
                          ? 'Sertakan headline, fakta, konteks & rekomendasi AI.'
                          : 'Klik tombol Analisis AI di atas terlebih dahulu.'}
                      </div>
                    </div>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
