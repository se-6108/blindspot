import React from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Bookmark,
  CalendarClock,
  Edit3,
  FileText,
  MapPin,
  Minus,
} from 'lucide-react';
import { CATEGORY_THEME_MAP } from '../data/kapuasHulu6108Data';
import { StrategicIndicator } from '../types';
import {
  evaluateChangeConnotation,
  formatIndonesianDate,
} from '../utils/dateUtils';

interface CueCardItemProps {
  indicator: StrategicIndicator;
  isAdmin: boolean;
  isPinned?: boolean;
  onTogglePin?: (indicatorId: string) => void;
  onSelectDetail: (indicator: StrategicIndicator) => void;
  onEditIndicator?: (indicator: StrategicIndicator) => void;
}

export const CueCardItem: React.FC<CueCardItemProps> = ({
  indicator,
  isAdmin,
  isPinned = false,
  onTogglePin,
  onSelectDetail,
  onEditIndicator,
}) => {
  const catTheme = CATEGORY_THEME_MAP[indicator.category];

  // Use point delta when unit is not 'persen', otherwise use percent delta
  const primaryDeltaString =
    indicator.changes_unit === 'persen'
      ? indicator.changes_in_percent
      : indicator.changes_in_point;
  const deltaNum = parseFloat(primaryDeltaString);
  const { isUp, isDown, isFavorable, isUnfavorable, isNeutral } =
    evaluateChangeConnotation(deltaNum, indicator.direction_semantics);

  // Build smooth mini sparkline SVG path from historical_values
  const values = indicator.historical_values || [];
  const sparkW = 74;
  const sparkH = 28;
  const minVal = values.length > 0 ? Math.min(...values) : 0;
  const maxVal = values.length > 0 ? Math.max(...values) : 1;
  const range = maxVal - minVal || 1;

  const sparkPts = values.map((v, idx) => {
    const x =
      values.length > 1
        ? 3 + (idx / (values.length - 1)) * (sparkW - 6)
        : sparkW / 2;
    const y = 4 + (sparkH - 8) - ((v - minVal) / range) * (sparkH - 8);
    return { x, y };
  });

  const buildSmoothPath = (pts: { x: number; y: number }[]) => {
    if (pts.length === 0) return '';
    if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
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
  };

  const sparklinePath = buildSmoothPath(sparkPts);
  const lastPt = sparkPts[sparkPts.length - 1];

  const sparkGradientId = `spark-area-${indicator.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const sparkAreaPath =
    sparkPts.length > 1
      ? `${sparklinePath} L ${sparkPts[sparkPts.length - 1].x.toFixed(1)} ${sparkH} L ${sparkPts[0].x.toFixed(1)} ${sparkH} Z`
      : '';

  return (
    <article
      onClick={() => onSelectDetail(indicator)}
      className={`morphic-glare-card group relative flex flex-col justify-between bg-white/95 dark:bg-[#111827]/95 backdrop-blur-xs text-[#141414] dark:text-slate-100 rounded-2xl border transition-all duration-300 cursor-pointer overflow-hidden ${
        isPinned
          ? 'border-[#0284C7] ring-2 ring-[#0284C7]/20 shadow-[0_6px_0_0_rgba(2,132,199,0.22),0_14px_28px_-6px_rgba(15,23,42,0.12)]'
          : 'border-neutral-200/95 dark:border-slate-800 shadow-[0_4px_0_0_rgba(15,23,42,0.06),0_10px_24px_-6px_rgba(15,23,42,0.08)] hover:shadow-[0_8px_0_0_rgba(2,132,199,0.2),0_20px_36px_-10px_rgba(2,132,199,0.22)] hover:border-sky-400/70 dark:hover:border-sky-500/70'
      } hover:-translate-y-1 active:translate-y-0`}
    >
      {/* Morphic Glass Glare Sweep Overlay */}
      <span className="morphic-glare-sweep" aria-hidden="true" />
      <span
        className="pointer-events-none absolute inset-x-0 top-1.5 h-px bg-gradient-to-r from-transparent via-white/80 dark:via-sky-300/30 to-transparent opacity-80"
        aria-hidden="true"
      />

      {/* Top Category Accent Bar */}
      <div
        className="h-1.5 w-full shrink-0 relative z-10"
        style={{ backgroundColor: catTheme.bgHex }}
      />

      <div className="relative z-10 p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3">
        {/* 1. Category Kicker, Pin Button, & Indicator Title */}
        <div>
          <div className="flex items-center justify-between gap-2 text-[11px] font-bold tracking-wide mb-1.5">
            <span
              className="inline-flex items-center gap-1.5 dark:brightness-125"
              style={{ color: catTheme.bgHex }}
            >
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{ backgroundColor: catTheme.bgHex }}
              />
              <span>{catTheme.shortLabel}</span>
            </span>

            <div className="flex items-center gap-1 shrink-0">
              {onTogglePin && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onTogglePin(indicator.id);
                  }}
                  title={
                    isPinned
                      ? 'Lepas sematan prioritas'
                      : 'Sematkan indikator ke urutan teratas'
                  }
                  className={`p-1 rounded-lg transition-colors cursor-pointer ${
                    isPinned
                      ? 'text-[#0284C7] bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 dark:hover:bg-sky-900/60'
                      : 'text-neutral-300 dark:text-slate-600 hover:text-neutral-600 dark:hover:text-slate-300 hover:bg-neutral-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Bookmark
                    className="w-3.5 h-3.5"
                    fill={isPinned ? 'currentColor' : 'none'}
                  />
                </button>
              )}
              {isAdmin && onEditIndicator && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onEditIndicator(indicator);
                  }}
                  title="Edit Indikator"
                  className="p-1 rounded-lg text-neutral-400 dark:text-slate-500 hover:text-[#141414] dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <h3 className="text-[15px] font-extrabold leading-snug text-neutral-900 dark:text-slate-100 group-hover:text-[#0284C7] dark:group-hover:text-sky-400 transition-colors">
            {indicator.name}
          </h3>
        </div>

        {/* 2. Primary Figure (Stacked Value + Unit so long units NEVER overlap the Sparkline) */}
        <div className="flex items-center justify-between gap-3 pt-1">
          <div className="flex flex-col justify-center min-w-0 flex-1 pl-3 border-l-[3px] border-[#0284C7] dark:border-sky-400">
            <span className="text-[26px] sm:text-[30px] font-extrabold font-mono-tabular tracking-tight leading-none text-neutral-950 dark:text-white truncate">
              {indicator.value.replace('.', ',')}
            </span>
            {indicator.unit !== '-' && (
              <span className="mt-1 text-[11px] font-bold text-neutral-500 dark:text-slate-400 leading-tight break-words">
                {indicator.unit}
              </span>
            )}
          </div>

          {sparkPts.length > 1 && (
            <div
              className="shrink-0 flex items-center justify-end pl-1"
              aria-hidden="true"
            >
              <svg
                width={sparkW}
                height={sparkH}
                viewBox={`0 0 ${sparkW} ${sparkH}`}
                className="overflow-visible"
              >
                <defs>
                  <linearGradient
                    id={sparkGradientId}
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="0%" stopColor="#0284C7" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#0284C7" stopOpacity="0.0" />
                  </linearGradient>
                </defs>
                {sparkAreaPath && (
                  <path d={sparkAreaPath} fill={`url(#${sparkGradientId})`} />
                )}
                <path
                  d={sparklinePath}
                  fill="none"
                  stroke="#0284C7"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                {lastPt && (
                  <circle
                    cx={lastPt.x}
                    cy={lastPt.y}
                    r="3.2"
                    fill="#ffffff"
                    stroke="#0284C7"
                    strokeWidth="2.2"
                  />
                )}
              </svg>
            </div>
          )}
        </div>

        {/* 3. Connotation-Aware Change Badge (Green = Favorable, Red = Unfavorable) + Period */}
        <div className="pt-2.5 border-t border-neutral-200/80 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span
              title={
                indicator.direction_semantics === 'lower_is_better'
                  ? 'Indikator ini memiliki konotasi semakin rendah semakin baik'
                  : indicator.direction_semantics === 'neutral'
                  ? 'Indikator referensi netral (naik/turun tidak otomatis baik atau buruk)'
                  : 'Indikator ini memiliki konotasi semakin tinggi semakin baik'
              }
              className={`inline-flex items-center gap-1.5 text-xs font-extrabold font-mono-tabular px-2.5 py-1 rounded-xl border whitespace-nowrap shrink-0 ${
                isNeutral
                  ? 'bg-sky-50 dark:bg-slate-800 text-slate-700 dark:text-sky-200 border-sky-200 dark:border-slate-600'
                  : isFavorable
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-300/80 dark:border-emerald-700/70'
                  : isUnfavorable
                  ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-300/80 dark:border-rose-700/70'
                  : 'bg-neutral-100 dark:bg-slate-800 text-neutral-600 dark:text-slate-300 border-neutral-200 dark:border-slate-700'
              }`}
            >
              {(isFavorable || isUnfavorable) && (
                <span className="relative flex h-2 w-2 shrink-0">
                  <span
                    className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                      isFavorable ? 'bg-emerald-500' : 'bg-rose-500'
                    }`}
                  />
                  <span
                    className={`relative inline-flex rounded-full h-2 w-2 ${
                      isFavorable ? 'bg-emerald-600' : 'bg-rose-600'
                    }`}
                  />
                </span>
              )}
              {isUp ? (
                <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
              ) : isDown ? (
                <ArrowDownRight className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Minus className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>
                {deltaNum > 0
                  ? `+${primaryDeltaString.replace('.', ',')}`
                  : primaryDeltaString.replace('.', ',')}{' '}
                {indicator.changes_unit}
              </span>
            </span>

            <span className="text-[11px] font-bold text-neutral-600 dark:text-slate-400 text-right leading-tight">
              {indicator.period} {indicator.year}
            </span>
          </div>

          {/* 4. Clean Un-truncated Metadata Rows: Region, Formatted Indonesian Date & Source */}
          <div className="pt-2 border-t border-neutral-100 dark:border-slate-800/80 space-y-1 text-[11px] text-neutral-500 dark:text-slate-400">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 font-semibold text-neutral-600 dark:text-slate-300">
                <CalendarClock className="w-3 h-3 text-[#0284C7] shrink-0" />
                <span>
                  Diperbarui: {formatIndonesianDate(indicator.release_date)}
                </span>
              </span>
            </div>

            <div className="flex items-center gap-1 text-neutral-500 dark:text-slate-400 font-medium">
              <MapPin className="w-3 h-3 text-neutral-400 dark:text-slate-500 shrink-0" />
              <span>{indicator.region_name}</span>
            </div>

            {indicator.notes && (
              <div
                className="flex items-start gap-1 text-neutral-500 dark:text-slate-400 leading-snug pt-0.5"
                title={`Sumber: ${indicator.notes}`}
              >
                <FileText className="w-3 h-3 text-neutral-400 dark:text-slate-500 shrink-0 mt-0.5" />
                <span className="line-clamp-2">
                  <strong className="font-semibold text-neutral-600 dark:text-slate-300">
                    Sumber:
                  </strong>{' '}
                  {indicator.notes}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </article>
  );
};
