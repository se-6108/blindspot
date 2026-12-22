import {
  CATEGORY_THEME_MAP,
  REGION_COLOR_PALETTE,
} from '../data/kapuasHulu6108Data';
import {
  AiChartAnalysisResult,
  BrandSettingConfig,
  DataJournalismArticle,
  DirectionSemantics,
  RegionInfo,
  StrategicIndicator,
} from '../types';
import {
  evaluateChangeConnotation,
  formatIndonesianDate,
} from './dateUtils';

const HD_SCALE = 2;

function resolveIsDark(explicitDark?: boolean): boolean {
  if (typeof explicitDark === 'boolean') return explicitDark;
  if (typeof document !== 'undefined') {
    return document.documentElement.classList.contains('dark');
  }
  return false;
}

interface ExportPalette {
  isDark: boolean;
  backdrop: string;
  shadow: string;
  cardBg: string;
  cardBorder: string;
  subCardBg: string;
  subCardBorder: string;
  chartBg: string;
  chartBorder: string;
  divider: string;
  gridLine: string;
  inkPrimary: string;
  inkSecondary: string;
  inkMuted: string;
  accent: string;
  accentSoftBg: string;
  accentSoftBorder: string;
  accentText: string;
  teal: string;
  tealSoftBg: string;
  tealSoftBorder: string;
  favBg: string;
  favBorder: string;
  favText: string;
  favDot: string;
  unfavBg: string;
  unfavBorder: string;
  unfavText: string;
  unfavDot: string;
  neutralBadgeBg: string;
  neutralBadgeBorder: string;
  neutralBadgeText: string;
  pillBg: string;
  pillBorder: string;
  pillText: string;
  amberText: string;
  recBg: string;
  recBorder: string;
}

function getExportPalette(isDark: boolean): ExportPalette {
  if (isDark) {
    return {
      isDark: true,
      backdrop: '#0B0F19',
      shadow: '#020617',
      cardBg: '#111827',
      cardBorder: '#1E293B',
      subCardBg: '#0F172A',
      subCardBorder: '#1E293B',
      chartBg: '#0F172A',
      chartBorder: '#1E293B',
      divider: '#1E293B',
      gridLine: 'rgba(148, 163, 184, 0.22)',
      inkPrimary: '#F8FAFC',
      inkSecondary: '#CBD5E1',
      inkMuted: '#94A3B8',
      accent: '#0284C7',
      accentSoftBg: 'rgba(2, 132, 199, 0.14)',
      accentSoftBorder: 'rgba(56, 189, 248, 0.35)',
      accentText: '#38BDF8',
      teal: '#14B8A6',
      tealSoftBg: 'rgba(20, 184, 166, 0.14)',
      tealSoftBorder: 'rgba(45, 212, 191, 0.35)',
      favBg: 'rgba(6, 78, 59, 0.45)',
      favBorder: 'rgba(16, 185, 129, 0.5)',
      favText: '#6EE7B7',
      favDot: '#10B981',
      unfavBg: 'rgba(136, 19, 55, 0.45)',
      unfavBorder: 'rgba(244, 63, 94, 0.5)',
      unfavText: '#FDA4AF',
      unfavDot: '#F43F5E',
      neutralBadgeBg: '#1E293B',
      neutralBadgeBorder: '#334155',
      neutralBadgeText: '#CBD5E1',
      pillBg: '#1E293B',
      pillBorder: '#475569',
      pillText: '#F1F5F9',
      amberText: '#FBBF24',
      recBg: 'rgba(6, 78, 59, 0.25)',
      recBorder: 'rgba(16, 185, 129, 0.35)',
    };
  }
  return {
    isDark: false,
    backdrop: '#F1F5F9',
    shadow: '#CBD5E1',
    cardBg: '#FFFFFF',
    cardBorder: '#E2E8F0',
    subCardBg: '#F8FAFC',
    subCardBorder: '#E2E8F0',
    chartBg: '#F8FAFC',
    chartBorder: '#E2E8F0',
    divider: '#E2E8F0',
    gridLine: '#CBD5E1',
    inkPrimary: '#141414',
    inkSecondary: '#334155',
    inkMuted: '#64748B',
    accent: '#0284C7',
    accentSoftBg: '#F0F9FF',
    accentSoftBorder: '#BAE6FD',
    accentText: '#0284C7',
    teal: '#0D9488',
    tealSoftBg: '#F0FDFA',
    tealSoftBorder: '#99F6E4',
    favBg: '#ECFDF5',
    favBorder: '#6EE7B7',
    favText: '#047857',
    favDot: '#059669',
    unfavBg: '#FFF1F2',
    unfavBorder: '#FDA4AF',
    unfavText: '#BE123C',
    unfavDot: '#E11D48',
    neutralBadgeBg: '#F0F9FF',
    neutralBadgeBorder: '#BAE6FD',
    neutralBadgeText: '#0369A1',
    pillBg: '#FFFFFF',
    pillBorder: '#CBD5E1',
    pillText: '#334155',
    amberText: '#B45309',
    recBg: '#ECFDF5',
    recBorder: '#A7F3D0',
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const safeR = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + safeR, y);
  ctx.lineTo(x + w - safeR, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + safeR);
  ctx.lineTo(x + w, y + h - safeR);
  ctx.quadraticCurveTo(x + w, y + h, x + w - safeR, y + h);
  ctx.lineTo(x + safeR, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - safeR);
  ctx.lineTo(x, y + safeR);
  ctx.quadraticCurveTo(x, y, x + safeR, y);
  ctx.closePath();
}

function drawBlindspotLogo(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size = 28
): number {
  ctx.save();
  drawRoundedRect(ctx, x, y, size, size, 8);
  ctx.fillStyle = '#0F172A';
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1;
  ctx.stroke();

  const cx = x + size / 2;
  const cy = y + size / 2;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.28, 0, Math.PI * 2);
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx + size * 0.14, cy - size * 0.14, size * 0.12, 0, Math.PI * 2);
  ctx.fillStyle = '#EF4444';
  ctx.fill();
  ctx.restore();
  return x + size + 10;
}

function splitWrappedLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines?: number
): string[] {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const words = clean.split(' ');
  const lines: string[] = [];
  let line = '';

  for (let i = 0; i < words.length; i++) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      lines.push(line);
      if (maxLines && lines.length >= maxLines) {
        const last = lines[lines.length - 1];
        lines[lines.length - 1] = `${last.replace(/[.,;:\s]+$/, '')}...`;
        return lines;
      }
      line = words[i];
    } else {
      line = testLine;
    }
  }
  if (line) {
    if (maxLines && lines.length >= maxLines) {
      lines[lines.length - 1] = `${lines[lines.length - 1].replace(/[.,;:\s]+$/, '')}...`;
    } else {
      lines.push(line);
    }
  }
  return lines;
}

function drawWrappedLines(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  x: number,
  startY: number,
  lineHeight: number
): number {
  let y = startY;
  for (const ln of lines) {
    ctx.fillText(ln, x, y);
    y += lineHeight;
  }
  return y;
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 2
): number {
  const lines = splitWrappedLines(ctx, text, maxWidth, maxLines);
  return drawWrappedLines(ctx, lines, x, y, lineHeight);
}

export interface SingleCueCardPngOptions {
  isDarkMode?: boolean;
  aiAnalysis?: AiChartAnalysisResult | null;
  includeAiAnalysis?: boolean;
  customYears?: string[];
  customValues?: number[];
}

/**
 * Exports an Ultra-HD (2x HiDPI) PNG replica of the current IndicatorDetailModal template:
 * - Matches active Light or Dark theme
 * - Uses modern editorial typography with thin left accent bar (no legacy yellow pill)
 * - Optionally appends the full generated AI Analysis & Policy Recommendations cleanly without clipping
 */
export function downloadSingleCueCardPng(
  indicator: StrategicIndicator,
  brandName: string,
  options: SingleCueCardPngOptions = {}
): void {
  const isDark = resolveIsDark(options.isDarkMode);
  const pal = getExportPalette(isDark);
  const includeAi = Boolean(options.includeAiAnalysis && options.aiAnalysis);
  const ai = includeAi ? options.aiAnalysis! : null;

  const logicalW = 1080;
  const cardX = 36;
  const cardY = 32;
  const cardW = logicalW - 72;
  const padX = cardX + 44;
  const contentW = cardW - 88;

  // Offscreen measurement canvas so dynamic height fits definition + optional AI analysis with ZERO clipping
  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) return;

  mctx.font = '500 14.5px "Montserrat", sans-serif';
  const defLines = splitWrappedLines(mctx, indicator.description || '-', contentW, 4);

  mctx.font = '600 13.5px "Montserrat", sans-serif';
  const srcLines = splitWrappedLines(
    mctx,
    `Sumber Rujukan Data: ${indicator.notes || 'Publikasi Resmi Badan Pusat Statistik'}`,
    contentW - 36,
    2
  );

  // Base layout heights
  const baseChartEndY = cardY + 280 + 305; // 617
  const defBlockH = 26 + defLines.length * 22;
  const srcBoxH = 28 + srcLines.length * 20;
  let aiSectionH = 0;

  let aiHeadlineLines: string[] = [];
  let aiSummaryLines: string[] = [];
  let aiFactsLines: string[] = [];
  let aiContextLines: string[] = [];
  let aiRecBlocks: { titleLines: string[]; actionLines: string[]; impactLines: string[]; boxH: number }[] = [];
  let aiRefLines: string[] = [];

  if (ai) {
    mctx.font = '800 16px "Montserrat", sans-serif';
    aiHeadlineLines = splitWrappedLines(mctx, ai.headline, contentW - 44, 3);

    mctx.font = '500 13.5px "Montserrat", sans-serif';
    aiSummaryLines = splitWrappedLines(mctx, ai.executiveSummaryParagraph || '', contentW - 44, 6);

    mctx.font = '500 13.5px "Montserrat", sans-serif';
    aiFactsLines = splitWrappedLines(mctx, ai.roslingFactfulness || '', contentW - 40, 12);
    aiContextLines = splitWrappedLines(mctx, ai.feynmanAnalogy || '', contentW - 40, 10);

    aiRecBlocks = (ai.mckinseyRecommendations || []).slice(0, 3).map((rec, i) => {
      mctx.font = '800 13.5px "Montserrat", sans-serif';
      const titleLines = splitWrappedLines(mctx, `${i + 1}. ${rec.title}`, contentW - 64, 2);
      mctx.font = '500 13px "Montserrat", sans-serif';
      const actionLines = splitWrappedLines(mctx, rec.action, contentW - 64, 8);
      mctx.font = '700 12px "Montserrat", sans-serif';
      const impactLines = rec.impactTarget
        ? splitWrappedLines(mctx, `Sasaran Dampak: ${rec.impactTarget}`, contentW - 64, 3)
        : [];
      const boxH =
        24 +
        titleLines.length * 19 +
        6 +
        actionLines.length * 19 +
        (impactLines.length > 0 ? 8 + impactLines.length * 17 : 0) +
        14;
      return { titleLines, actionLines, impactLines, boxH };
    });

    mctx.font = '500 12px "Montserrat", sans-serif';
    aiRefLines = splitWrappedLines(
      mctx,
      `Rujukan Analisis: ${(ai.referenceCitations || []).join(' · ')}`,
      contentW,
      3
    );

    const execBoxH =
      26 + aiHeadlineLines.length * 22 + (aiSummaryLines.length > 0 ? 8 + aiSummaryLines.length * 20 : 0) + 16;
    const factsBoxH = 44 + aiFactsLines.length * 20 + 16;
    const contextBoxH = 44 + aiContextLines.length * 20 + 16;
    const recsTotalH =
      48 + aiRecBlocks.reduce((acc, b) => acc + b.boxH + 12, 0) + 10;
    const refH = aiRefLines.length * 18 + 16;

    aiSectionH = 48 + execBoxH + 16 + factsBoxH + 14 + contextBoxH + 14 + recsTotalH + 16 + refH;
  }

  const footerH = 48;
  const cardH =
    baseChartEndY -
    cardY +
    32 +
    defBlockH +
    16 +
    srcBoxH +
    (ai ? 24 + aiSectionH : 0) +
    footerH;
  const logicalH = cardH + 64;

  const canvas = document.createElement('canvas');
  canvas.width = logicalW * HD_SCALE;
  canvas.height = logicalH * HD_SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.scale(HD_SCALE, HD_SCALE);

  const catTheme = CATEGORY_THEME_MAP[indicator.category];
  const primaryDeltaString =
    indicator.changes_unit === 'persen'
      ? indicator.changes_in_percent
      : indicator.changes_in_point;
  const deltaNum = parseFloat(primaryDeltaString);
  const { isUp, isDown, isFavorable, isUnfavorable } =
    evaluateChangeConnotation(deltaNum, indicator.direction_semantics);

  // Backdrop
  ctx.fillStyle = pal.backdrop;
  ctx.fillRect(0, 0, logicalW, logicalH);

  // Subtle Elevation Shadow + Card Surface
  drawRoundedRect(ctx, cardX, cardY + 6, cardW, cardH, 28);
  ctx.fillStyle = pal.shadow;
  ctx.fill();

  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 28);
  ctx.fillStyle = pal.cardBg;
  ctx.fill();
  ctx.strokeStyle = pal.cardBorder;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Top Blue Accent Bar
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 28);
  ctx.clip();
  ctx.fillStyle = '#0284C7';
  ctx.fillRect(cardX, cardY, cardW, 8);
  ctx.restore();

  // 1. Header Kicker & Brand Lockup
  ctx.fillStyle = isDark ? '#38BDF8' : catTheme.bgHex;
  ctx.font = '700 14.5px "Montserrat", sans-serif';
  ctx.fillText(indicator.category, padX, cardY + 46);

  const catW = ctx.measureText(indicator.category).width;
  ctx.fillStyle = pal.inkMuted;
  ctx.font = '600 14.5px "Montserrat", sans-serif';
  ctx.fillText(
    `  ·  ${indicator.region_name}  ·  ${indicator.period} ${indicator.year}`,
    padX + catW,
    cardY + 46
  );

  // Brand Logo on Top Right
  const brandLogoX = logicalW - cardX - 208;
  const textX = drawBlindspotLogo(ctx, brandLogoX, cardY + 26, 26);
  ctx.fillStyle = pal.inkPrimary;
  ctx.font = '800 16.5px "Montserrat", sans-serif';
  ctx.fillText(brandName, textX, cardY + 45);

  // Indicator Main Title
  ctx.fillStyle = pal.inkPrimary;
  ctx.font = '800 26px "Montserrat", sans-serif';
  ctx.fillText(indicator.name, padX, cardY + 86);

  // Header Divider
  ctx.fillStyle = pal.divider;
  ctx.fillRect(cardX, cardY + 110, cardW, 1.2);

  // 2. Metric Strip — Modern Editorial Left-Accent Typography (matching current template!)
  const valStr = indicator.value.replace('.', ',');
  ctx.fillStyle = isDark ? '#38BDF8' : '#0284C7';
  drawRoundedRect(ctx, padX, cardY + 136, 4.5, 58, 2.2);
  ctx.fill();

  ctx.fillStyle = pal.inkPrimary;
  ctx.font = '800 54px "Montserrat", sans-serif';
  const valW = ctx.measureText(valStr).width;
  ctx.fillText(valStr, padX + 20, cardY + 186);

  ctx.fillStyle = pal.inkMuted;
  ctx.font = '700 20px "Montserrat", sans-serif';
  ctx.fillText(indicator.unit, padX + 20 + valW + 12, cardY + 184);

  // Connotation-Aware Delta Badge + Updated Date
  const arrow = isUp ? '↗' : isDown ? '↘' : '•';
  const deltaFormatted =
    deltaNum > 0
      ? `+${primaryDeltaString.replace('.', ',')}`
      : primaryDeltaString.replace('.', ',');
  const badgeText = `${arrow} ${deltaFormatted} ${indicator.changes_unit} (${indicator.changes_in_percent.replace('.', ',')}%)`;

  ctx.font = '800 14.5px "Montserrat", sans-serif';
  const hasDot = isFavorable || isUnfavorable;
  const badgeW = ctx.measureText(badgeText).width + (hasDot ? 46 : 32);
  const releaseStr = `Diperbarui: ${formatIndonesianDate(indicator.release_date)}`;
  ctx.font = '600 14px "Montserrat", sans-serif';
  const relW = ctx.measureText(releaseStr).width;

  const rightEdge = cardX + cardW - 44;
  const badgeX = rightEdge - relW - 18 - badgeW;

  drawRoundedRect(ctx, badgeX, cardY + 148, badgeW, 38, 12);
  ctx.fillStyle = isFavorable
    ? pal.favBg
    : isUnfavorable
    ? pal.unfavBg
    : pal.neutralBadgeBg;
  ctx.fill();
  ctx.strokeStyle = isFavorable
    ? pal.favBorder
    : isUnfavorable
    ? pal.unfavBorder
    : pal.neutralBadgeBorder;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  if (hasDot) {
    ctx.beginPath();
    ctx.arc(badgeX + 18, cardY + 167, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = isFavorable ? pal.favDot : pal.unfavDot;
    ctx.fill();
  }

  ctx.fillStyle = isFavorable
    ? pal.favText
    : isUnfavorable
    ? pal.unfavText
    : pal.neutralBadgeText;
  ctx.font = '800 14.5px "Montserrat", sans-serif';
  ctx.fillText(badgeText, badgeX + (hasDot ? 30 : 16), cardY + 172);

  ctx.fillStyle = pal.inkMuted;
  ctx.font = '600 14px "Montserrat", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(releaseStr, rightEdge, cardY + 172);
  ctx.textAlign = 'left';

  // Metric Divider
  ctx.fillStyle = pal.divider;
  ctx.fillRect(padX, cardY + 218, contentW, 1.2);

  // 3. TREN HISTORIS Chart Card
  const hasCustomSeries =
    options.customYears &&
    options.customValues &&
    options.customYears.length > 0 &&
    options.customYears.length === options.customValues.length;
  const years = hasCustomSeries
    ? options.customYears!
    : indicator.historical_years;
  const values = hasCustomSeries
    ? options.customValues!
    : indicator.historical_values;

  const chartBoxX = padX;
  const chartBoxY = cardY + 238;
  const chartBoxW = contentW;
  const chartBoxH = 344;

  drawRoundedRect(ctx, chartBoxX, chartBoxY, chartBoxW, chartBoxH, 22);
  ctx.fillStyle = pal.chartBg;
  ctx.fill();
  ctx.strokeStyle = pal.chartBorder;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Chart Header inside Box
  ctx.beginPath();
  ctx.arc(chartBoxX + 24, chartBoxY + 28, 5.5, 0, Math.PI * 2);
  ctx.fillStyle = '#0284C7';
  ctx.fill();

  ctx.fillStyle = pal.inkSecondary;
  ctx.font = '800 13.5px "Montserrat", sans-serif';
  ctx.fillText(
    `TREN HISTORIS (${years[0] || ''}–${years[years.length - 1] || ''} · ${years.length} Tahun)`,
    chartBoxX + 38,
    chartBoxY + 33
  );

  ctx.fillStyle = pal.divider;
  ctx.fillRect(chartBoxX + 20, chartBoxY + 46, chartBoxW - 40, 1);

  const plotL = chartBoxX + 74;
  const plotR = chartBoxX + chartBoxW - 48;
  const plotT = chartBoxY + 94;
  const plotB = chartBoxY + chartBoxH - 52;
  const plotW = plotR - plotL;
  const plotH = plotB - plotT;
  const curveTopY = plotT + 8;
  const curveBottomY = plotB - 28;
  const curveSpanH = Math.max(40, curveBottomY - curveTopY);

  const minVal = values.length > 0 ? Math.min(...values) : 0;
  const maxVal = values.length > 0 ? Math.max(...values) : 1;
  const valRange = maxVal - minVal || 1;

  [0, 0.5, 1].forEach((ratio) => {
    const yPos = curveBottomY - ratio * curveSpanH;
    const labelVal = minVal + ratio * valRange;

    ctx.save();
    ctx.beginPath();
    if (ratio > 0) ctx.setLineDash([5, 5]);
    ctx.moveTo(plotL, yPos);
    ctx.lineTo(plotR, yPos);
    ctx.strokeStyle = pal.gridLine;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = pal.inkMuted;
    ctx.font = '600 13px "Montserrat", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(labelVal.toFixed(2).replace('.', ','), plotL - 14, yPos + 4);
    ctx.textAlign = 'left';
  });

  // Bottom baseline
  ctx.beginPath();
  ctx.moveTo(plotL, plotB);
  ctx.lineTo(plotR, plotB);
  ctx.strokeStyle = pal.gridLine;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  const pts = values.map((val, idx) => ({
    x:
      values.length > 1
        ? plotL + (idx / (values.length - 1)) * plotW
        : plotL + plotW / 2,
    y: curveBottomY - ((val - minVal) / valRange) * curveSpanH,
    val,
    year: years[idx] || String(idx + 1),
  }));

  if (pts.length > 1) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cpx1 = p0.x + (p1.x - p0.x) * 0.45;
      const cpx2 = p0.x + (p1.x - p0.x) * 0.55;
      ctx.bezierCurveTo(cpx1, p0.y, cpx2, p1.y, p1.x, p1.y);
    }
    ctx.lineTo(pts[pts.length - 1].x, plotB);
    ctx.lineTo(pts[0].x, plotB);
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, plotT, 0, plotB);
    grad.addColorStop(0, isDark ? 'rgba(56, 189, 248, 0.28)' : 'rgba(2, 132, 199, 0.24)');
    grad.addColorStop(1, 'rgba(2, 132, 199, 0.01)');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cpx1 = p0.x + (p1.x - p0.x) * 0.45;
      const cpx2 = p0.x + (p1.x - p0.x) * 0.55;
      ctx.bezierCurveTo(cpx1, p0.y, cpx2, p1.y, p1.x, p1.y);
    }
    ctx.strokeStyle = isDark ? '#38BDF8' : '#0284C7';
    ctx.lineWidth = 3.8;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
  }

  // Compute collision-free pill Y positions so EVERY point displays its value badge cleanly
  const avgStepX = pts.length > 1 ? plotW / (pts.length - 1) : plotW;
  const pillH = 24;
  const computedLabelYs: number[] = [];
  pts.forEach((pt, idx) => {
    let labelY = pt.y - 38;
    if (idx > 0 && avgStepX < 84) {
      const prevY = computedLabelYs[idx - 1];
      if (Math.abs(prevY - labelY) < 26) {
        const belowY = pt.y + 13;
        if (belowY + pillH <= plotB - 2 && Math.abs(prevY - belowY) >= 22) {
          labelY = belowY;
        } else {
          labelY = Math.max(chartBoxY + 54, pt.y - 64);
        }
      }
    }
    computedLabelYs.push(
      Math.max(chartBoxY + 54, Math.min(plotB - pillH - 2, labelY))
    );
  });

  pts.forEach((pt, idx) => {
    const isLast = idx === pts.length - 1;
    const valLabel = pt.val.toFixed(2).replace('.', ',');

    if (isLast) {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 13, 0, Math.PI * 2);
      ctx.fillStyle = isDark ? 'rgba(56, 189, 248, 0.22)' : 'rgba(2, 132, 199, 0.18)';
      ctx.fill();
    }

    ctx.beginPath();
    ctx.arc(pt.x, pt.y, isLast ? 7 : 5.5, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = isDark ? '#38BDF8' : '#0284C7';
    ctx.lineWidth = isLast ? 3.5 : 2.6;
    ctx.stroke();

    ctx.font = `${isLast ? '800' : '700'} 12.5px "Montserrat", sans-serif`;
    const pillW = Math.max(54, ctx.measureText(valLabel).width + 20);
    const pillY = computedLabelYs[idx] ?? pt.y - 38;
    drawRoundedRect(ctx, pt.x - pillW / 2, pillY, pillW, pillH, 7);
    ctx.fillStyle = isLast ? '#0284C7' : pal.pillBg;
    ctx.fill();
    ctx.strokeStyle = isLast ? '#0284C7' : pal.pillBorder;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = isLast ? '#FFFFFF' : pal.pillText;
    ctx.textAlign = 'center';
    ctx.fillText(valLabel, pt.x, pillY + 16.5);

    ctx.fillStyle = isLast ? pal.accentText : pal.inkMuted;
    ctx.font = `${isLast ? '800' : '600'} 13px "Montserrat", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(pt.year, pt.x, plotB + 28);
    ctx.textAlign = 'left';
  });

  // 4. Definisi Indikator (SIRUSA BPS) & Sumber Rujukan Data
  let curY = baseChartEndY + 26;
  ctx.fillStyle = pal.divider;
  ctx.fillRect(padX, curY - 16, contentW, 1);

  ctx.fillStyle = pal.inkPrimary;
  ctx.font = '800 14.5px "Montserrat", sans-serif';
  ctx.fillText('Definisi Indikator (Metadata SIRUSA BPS):', padX, curY + 6);

  ctx.fillStyle = pal.inkSecondary;
  ctx.font = '500 14.5px "Montserrat", sans-serif';
  curY = drawWrappedLines(ctx, defLines, padX, curY + 28, 22);

  // Source Reference Box
  const srcBoxY = curY + 10;
  drawRoundedRect(ctx, padX, srcBoxY, contentW, srcBoxH, 14);
  ctx.fillStyle = pal.subCardBg;
  ctx.fill();
  ctx.strokeStyle = pal.subCardBorder;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = pal.inkSecondary;
  ctx.font = '600 13.5px "Montserrat", sans-serif';
  drawWrappedLines(ctx, srcLines, padX + 18, srcBoxY + 24, 20);
  curY = srcBoxY + srcBoxH;

  // 5. Optional AI Analysis & Policy Recommendations Section
  if (ai) {
    curY += 24;
    ctx.fillStyle = pal.divider;
    ctx.fillRect(padX, curY, contentW, 1.5);
    curY += 32;

    ctx.fillStyle = pal.accentText;
    ctx.font = '800 14px "Montserrat", sans-serif';
    ctx.fillText('ANALISIS DATA & REKOMENDASI KEBIJAKAN (AI)', padX, curY);
    curY += 18;

    // Executive Summary Box
    const execBoxH =
      26 + aiHeadlineLines.length * 22 + (aiSummaryLines.length > 0 ? 8 + aiSummaryLines.length * 20 : 0) + 16;
    drawRoundedRect(ctx, padX, curY, contentW, execBoxH, 16);
    ctx.fillStyle = pal.subCardBg;
    ctx.fill();
    ctx.strokeStyle = pal.subCardBorder;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = isDark ? '#38BDF8' : '#0284C7';
    drawRoundedRect(ctx, padX, curY, 4.5, execBoxH, 2.2);
    ctx.fill();

    ctx.fillStyle = pal.inkPrimary;
    ctx.font = '800 16px "Montserrat", sans-serif';
    let innerY = drawWrappedLines(ctx, aiHeadlineLines, padX + 22, curY + 26, 22);
    if (aiSummaryLines.length > 0) {
      ctx.fillStyle = pal.inkSecondary;
      ctx.font = '500 13.5px "Montserrat", sans-serif';
      drawWrappedLines(ctx, aiSummaryLines, padX + 22, innerY + 6, 20);
    }
    curY += execBoxH + 16;

    // Box 1: Pembacaan Fakta & Komparasi Wilayah
    const factsBoxH = 44 + aiFactsLines.length * 20 + 16;
    drawRoundedRect(ctx, padX, curY, contentW, factsBoxH, 16);
    ctx.fillStyle = pal.subCardBg;
    ctx.fill();
    ctx.strokeStyle = pal.subCardBorder;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = pal.accentText;
    ctx.font = '800 12.5px "Montserrat", sans-serif';
    ctx.fillText('1. PEMBACAAN FAKTA & KOMPARASI WILAYAH', padX + 20, curY + 26);

    ctx.fillStyle = pal.inkSecondary;
    ctx.font = '500 13.5px "Montserrat", sans-serif';
    drawWrappedLines(ctx, aiFactsLines, padX + 20, curY + 48, 20);
    curY += factsBoxH + 14;

    // Box 2: Penjelasan Sederhana (Bahasa Awam)
    const contextBoxH = 44 + aiContextLines.length * 20 + 16;
    drawRoundedRect(ctx, padX, curY, contentW, contextBoxH, 16);
    ctx.fillStyle = pal.subCardBg;
    ctx.fill();
    ctx.strokeStyle = pal.subCardBorder;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = pal.amberText;
    ctx.font = '800 12.5px "Montserrat", sans-serif';
    ctx.fillText('2. PENJELASAN SEDERHANA (BAHASA AWAM)', padX + 20, curY + 26);

    ctx.fillStyle = pal.inkSecondary;
    ctx.font = '500 13.5px "Montserrat", sans-serif';
    drawWrappedLines(ctx, aiContextLines, padX + 20, curY + 48, 20);
    curY += contextBoxH + 14;

    // Box 3: Rekomendasi Kebijakan Pemda
    const recsTotalH =
      48 + aiRecBlocks.reduce((acc, b) => acc + b.boxH + 12, 0) + 10;
    drawRoundedRect(ctx, padX, curY, contentW, recsTotalH, 16);
    ctx.fillStyle = pal.subCardBg;
    ctx.fill();
    ctx.strokeStyle = pal.subCardBorder;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = pal.favText;
    ctx.font = '800 12.5px "Montserrat", sans-serif';
    ctx.fillText('3. REKOMENDASI KEBIJAKAN PEMDA', padX + 20, curY + 28);

    let recY = curY + 44;
    aiRecBlocks.forEach((rb) => {
      drawRoundedRect(ctx, padX + 18, recY, contentW - 36, rb.boxH, 12);
      ctx.fillStyle = pal.recBg;
      ctx.fill();
      ctx.strokeStyle = pal.recBorder;
      ctx.lineWidth = 1.1;
      ctx.stroke();

      ctx.fillStyle = pal.inkPrimary;
      ctx.font = '800 13.5px "Montserrat", sans-serif';
      let rInnerY = drawWrappedLines(ctx, rb.titleLines, padX + 32, recY + 22, 19);

      ctx.fillStyle = pal.inkSecondary;
      ctx.font = '500 13px "Montserrat", sans-serif';
      rInnerY = drawWrappedLines(ctx, rb.actionLines, padX + 32, rInnerY + 4, 19);

      if (rb.impactLines.length > 0) {
        ctx.fillStyle = pal.favText;
        ctx.font = '700 12px "Montserrat", sans-serif';
        drawWrappedLines(ctx, rb.impactLines, padX + 32, rInnerY + 6, 17);
      }
      recY += rb.boxH + 12;
    });

    curY += recsTotalH + 16;

    if (aiRefLines.length > 0) {
      ctx.fillStyle = pal.inkMuted;
      ctx.font = '500 12px "Montserrat", sans-serif';
      drawWrappedLines(ctx, aiRefLines, padX, curY + 10, 18);
    }
  }

  // Bottom Footer Line
  ctx.fillStyle = pal.inkMuted;
  ctx.font = '600 12px "Montserrat", sans-serif';
  ctx.fillText(
    `${brandName} · ${indicator.region_name} · ${indicator.periods} · Metadata: sirusa.web.bps.go.id`,
    padX,
    cardY + cardH - 18
  );
  ctx.textAlign = 'right';
  ctx.fillText(
    isDark ? 'HD Dark Export' : 'HD Light Export',
    rightEdge,
    cardY + cardH - 18
  );
  ctx.textAlign = 'left';

  const suffix = ai ? '_Dengan_Analisis_AI' : '';
  const themeSuffix = isDark ? '_Dark' : '_Light';
  const link = document.createElement('a');
  link.download = `Blindspot_${indicator.region_code}_${indicator.id}${suffix}${themeSuffix}_HD.png`;
  link.href = canvas.toDataURL('image/png', 1.0);
  link.click();
}

interface MeasuredAiLayout {
  headlineLines: string[];
  summaryLines: string[];
  factsLines: string[];
  contextLines: string[];
  recBlocks: {
    titleLines: string[];
    actionLines: string[];
    impactLines: string[];
    boxH: number;
  }[];
  refLines: string[];
  execBoxH: number;
  factsBoxH: number;
  contextBoxH: number;
  recsTotalH: number;
  totalH: number;
}

function measureAiAnalysisLayout(
  mctx: CanvasRenderingContext2D,
  ai: AiChartAnalysisResult,
  contentW: number
): MeasuredAiLayout {
  mctx.font = '800 16px "Montserrat", sans-serif';
  const headlineLines = splitWrappedLines(mctx, ai.headline || '', contentW - 44, 3);

  mctx.font = '500 13.5px "Montserrat", sans-serif';
  const summaryLines = splitWrappedLines(
    mctx,
    ai.executiveSummaryParagraph || '',
    contentW - 44,
    6
  );

  mctx.font = '500 13.5px "Montserrat", sans-serif';
  const factsLines = splitWrappedLines(mctx, ai.roslingFactfulness || '', contentW - 40, 12);
  const contextLines = splitWrappedLines(mctx, ai.feynmanAnalogy || '', contentW - 40, 10);

  const recBlocks = (ai.mckinseyRecommendations || []).slice(0, 3).map((rec, i) => {
    mctx.font = '800 13.5px "Montserrat", sans-serif';
    const titleLines = splitWrappedLines(mctx, `${i + 1}. ${rec.title}`, contentW - 64, 2);
    mctx.font = '500 13px "Montserrat", sans-serif';
    const actionLines = splitWrappedLines(mctx, rec.action, contentW - 64, 8);
    mctx.font = '700 12px "Montserrat", sans-serif';
    const impactLines = rec.impactTarget
      ? splitWrappedLines(mctx, `Sasaran Dampak: ${rec.impactTarget}`, contentW - 64, 3)
      : [];
    const boxH =
      24 +
      titleLines.length * 19 +
      6 +
      actionLines.length * 19 +
      (impactLines.length > 0 ? 8 + impactLines.length * 17 : 0) +
      14;
    return { titleLines, actionLines, impactLines, boxH };
  });

  mctx.font = '500 12px "Montserrat", sans-serif';
  const refLines = splitWrappedLines(
    mctx,
    `Rujukan Analisis: ${(ai.referenceCitations || []).join(' · ')}`,
    contentW,
    3
  );

  const execBoxH =
    26 +
    headlineLines.length * 22 +
    (summaryLines.length > 0 ? 8 + summaryLines.length * 20 : 0) +
    16;
  const factsBoxH = 44 + factsLines.length * 20 + 16;
  const contextBoxH = 44 + contextLines.length * 20 + 16;
  const recsTotalH = 48 + recBlocks.reduce((acc, b) => acc + b.boxH + 12, 0) + 10;
  const refH = refLines.length * 18 + 16;

  const totalH =
    48 + execBoxH + 16 + factsBoxH + 14 + contextBoxH + 14 + recsTotalH + 16 + refH;

  return {
    headlineLines,
    summaryLines,
    factsLines,
    contextLines,
    recBlocks,
    refLines,
    execBoxH,
    factsBoxH,
    contextBoxH,
    recsTotalH,
    totalH,
  };
}

function drawAiAnalysisSection(
  ctx: CanvasRenderingContext2D,
  layout: MeasuredAiLayout,
  pal: ExportPalette,
  padX: number,
  startY: number,
  contentW: number
): number {
  let curY = startY;
  ctx.fillStyle = pal.divider;
  ctx.fillRect(padX, curY, contentW, 1.5);
  curY += 32;

  ctx.fillStyle = pal.accentText;
  ctx.font = '800 14px "Montserrat", sans-serif';
  ctx.fillText('ANALISIS DATA & REKOMENDASI KEBIJAKAN (AI)', padX, curY);
  curY += 18;

  // Executive Summary Box
  drawRoundedRect(ctx, padX, curY, contentW, layout.execBoxH, 16);
  ctx.fillStyle = pal.subCardBg;
  ctx.fill();
  ctx.strokeStyle = pal.subCardBorder;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = pal.isDark ? '#38BDF8' : '#0284C7';
  drawRoundedRect(ctx, padX, curY, 4.5, layout.execBoxH, 2.2);
  ctx.fill();

  ctx.fillStyle = pal.inkPrimary;
  ctx.font = '800 16px "Montserrat", sans-serif';
  const innerY = drawWrappedLines(ctx, layout.headlineLines, padX + 22, curY + 26, 22);
  if (layout.summaryLines.length > 0) {
    ctx.fillStyle = pal.inkSecondary;
    ctx.font = '500 13.5px "Montserrat", sans-serif';
    drawWrappedLines(ctx, layout.summaryLines, padX + 22, innerY + 6, 20);
  }
  curY += layout.execBoxH + 16;

  // Box 1: Pembacaan Fakta
  drawRoundedRect(ctx, padX, curY, contentW, layout.factsBoxH, 16);
  ctx.fillStyle = pal.subCardBg;
  ctx.fill();
  ctx.strokeStyle = pal.subCardBorder;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = pal.accentText;
  ctx.font = '800 12.5px "Montserrat", sans-serif';
  ctx.fillText('1. PEMBACAAN FAKTA & KOMPARASI WILAYAH', padX + 20, curY + 26);

  ctx.fillStyle = pal.inkSecondary;
  ctx.font = '500 13.5px "Montserrat", sans-serif';
  drawWrappedLines(ctx, layout.factsLines, padX + 20, curY + 48, 20);
  curY += layout.factsBoxH + 14;

  // Box 2: Penjelasan Sederhana (Bahasa Awam)
  drawRoundedRect(ctx, padX, curY, contentW, layout.contextBoxH, 16);
  ctx.fillStyle = pal.subCardBg;
  ctx.fill();
  ctx.strokeStyle = pal.subCardBorder;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = pal.amberText;
  ctx.font = '800 12.5px "Montserrat", sans-serif';
  ctx.fillText('2. PENJELASAN SEDERHANA (BAHASA AWAM)', padX + 20, curY + 26);

  ctx.fillStyle = pal.inkSecondary;
  ctx.font = '500 13.5px "Montserrat", sans-serif';
  drawWrappedLines(ctx, layout.contextLines, padX + 20, curY + 48, 20);
  curY += layout.contextBoxH + 14;

  // Box 3: Rekomendasi Kebijakan Pemda
  drawRoundedRect(ctx, padX, curY, contentW, layout.recsTotalH, 16);
  ctx.fillStyle = pal.subCardBg;
  ctx.fill();
  ctx.strokeStyle = pal.subCardBorder;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = pal.favText;
  ctx.font = '800 12.5px "Montserrat", sans-serif';
  ctx.fillText('3. REKOMENDASI KEBIJAKAN PEMDA', padX + 20, curY + 28);

  let recY = curY + 44;
  layout.recBlocks.forEach((rb) => {
    drawRoundedRect(ctx, padX + 18, recY, contentW - 36, rb.boxH, 12);
    ctx.fillStyle = pal.recBg;
    ctx.fill();
    ctx.strokeStyle = pal.recBorder;
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.fillStyle = pal.inkPrimary;
    ctx.font = '800 13.5px "Montserrat", sans-serif';
    let rInnerY = drawWrappedLines(ctx, rb.titleLines, padX + 32, recY + 22, 19);

    ctx.fillStyle = pal.inkSecondary;
    ctx.font = '500 13px "Montserrat", sans-serif';
    rInnerY = drawWrappedLines(ctx, rb.actionLines, padX + 32, rInnerY + 4, 19);

    if (rb.impactLines.length > 0) {
      ctx.fillStyle = pal.favText;
      ctx.font = '700 12px "Montserrat", sans-serif';
      drawWrappedLines(ctx, rb.impactLines, padX + 32, rInnerY + 6, 17);
    }
    recY += rb.boxH + 12;
  });

  curY += layout.recsTotalH + 16;

  if (layout.refLines.length > 0) {
    ctx.fillStyle = pal.inkMuted;
    ctx.font = '500 12px "Montserrat", sans-serif';
    curY = drawWrappedLines(ctx, layout.refLines, padX, curY + 10, 18);
  }

  return curY;
}

/**
 * High-Resolution (2x HiDPI) PNG Export for Eksplorasi Tren (Dual-Axis Time-Series Correlation Canvas)
 * Matches active Light / Dark mode automatically and optionally includes full AI Analysis.
 */
export function downloadCorrelationTrendPng(params: {
  primaryInd: StrategicIndicator;
  secondaryInd: StrategicIndicator;
  years: string[];
  valsA: number[];
  valsB: number[];
  selectedIdx: number;
  pearsonR: number;
  brandName?: string;
  subBrand?: string;
  timeWindowLabel?: string;
  isDarkMode?: boolean;
  includeAiAnalysis?: boolean;
  aiAnalysis?: AiChartAnalysisResult | null;
}): void {
  const {
    primaryInd,
    secondaryInd,
    years,
    valsA,
    valsB,
    selectedIdx,
    pearsonR,
    brandName = 'BLINDSPOT',
    subBrand = "Revealing the facts you didn't see coming.",
    timeWindowLabel = 'Semua Periode',
  } = params;

  const isDark = resolveIsDark(params.isDarkMode);
  const pal = getExportPalette(isDark);
  const ai = params.includeAiAnalysis && params.aiAnalysis ? params.aiAnalysis : null;

  const logicalW = 1240;
  const cardW = logicalW - 72;
  const contentW = cardW - 88;

  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  const aiLayout = ai && mctx ? measureAiAnalysisLayout(mctx, ai, contentW) : null;

  const logicalH = 860 + (aiLayout ? aiLayout.totalH + 34 : 0);
  const canvas = document.createElement('canvas');
  canvas.width = logicalW * HD_SCALE;
  canvas.height = logicalH * HD_SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.scale(HD_SCALE, HD_SCALE);

  ctx.fillStyle = pal.backdrop;
  ctx.fillRect(0, 0, logicalW, logicalH);

  const cardX = 36;
  const cardY = 30;
  const cardH = logicalH - 60;

  drawRoundedRect(ctx, cardX, cardY + 6, cardW, cardH, 28);
  ctx.fillStyle = pal.shadow;
  ctx.fill();

  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 28);
  ctx.fillStyle = pal.cardBg;
  ctx.fill();
  ctx.strokeStyle = pal.cardBorder;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Top Dual Accent Bar
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 28);
  ctx.clip();
  ctx.fillStyle = '#0284C7';
  ctx.fillRect(cardX, cardY, cardW / 2, 9);
  ctx.fillStyle = pal.teal;
  ctx.fillRect(cardX + cardW / 2, cardY, cardW / 2, 9);
  ctx.restore();

  const padX = cardX + 44;

  // Header & Brand
  ctx.fillStyle = pal.accentText;
  ctx.font = '800 13.5px "Montserrat", sans-serif';
  ctx.fillText(
    `EKSPLORASI TREN & KORELASI DERET WAKTU · ${timeWindowLabel.toUpperCase()}`,
    padX,
    cardY + 46
  );

  const brandLogoX = logicalW - cardX - 220;
  const brandTextX = drawBlindspotLogo(ctx, brandLogoX, cardY + 26, 26);
  ctx.fillStyle = pal.inkPrimary;
  ctx.font = '800 17px "Montserrat", sans-serif';
  ctx.fillText(brandName, brandTextX, cardY + 45);

  ctx.fillStyle = pal.inkPrimary;
  ctx.font = '800 24px "Montserrat", sans-serif';
  ctx.fillText(`${primaryInd.name} vs ${secondaryInd.name}`, padX, cardY + 84);

  const activeYear = years[selectedIdx] || years[years.length - 1] || primaryInd.year;
  ctx.fillStyle = pal.inkMuted;
  ctx.font = '600 14px "Montserrat", sans-serif';
  ctx.fillText(
    `${primaryInd.region_name} · Rentang ${years[0]}–${years[years.length - 1]} · Sorotan Tahun ${activeYear} · Korelasi Pearson r = ${
      pearsonR >= 0 ? `+${pearsonR.toFixed(2)}` : pearsonR.toFixed(2)
    }`,
    padX,
    cardY + 112
  );

  // Chart Box
  const chartBoxX = padX;
  const chartBoxY = cardY + 136;
  const chartBoxW = cardW - 88;
  const chartBoxH = 420;

  drawRoundedRect(ctx, chartBoxX, chartBoxY, chartBoxW, chartBoxH, 22);
  ctx.fillStyle = pal.chartBg;
  ctx.fill();
  ctx.strokeStyle = pal.chartBorder;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Legend inside Chart Top
  ctx.beginPath();
  ctx.arc(chartBoxX + 28, chartBoxY + 28, 6, 0, Math.PI * 2);
  ctx.fillStyle = pal.accentText;
  ctx.fill();
  ctx.fillStyle = pal.accentText;
  ctx.font = '700 13px "Montserrat", sans-serif';
  ctx.fillText(
    `Sumbu Kiri: ${primaryInd.name} (${primaryInd.unit})`,
    chartBoxX + 42,
    chartBoxY + 33
  );

  const leftLegW = ctx.measureText(
    `Sumbu Kiri: ${primaryInd.name} (${primaryInd.unit})`
  ).width;

  ctx.beginPath();
  ctx.arc(chartBoxX + 74 + leftLegW, chartBoxY + 28, 6, 0, Math.PI * 2);
  ctx.fillStyle = pal.teal;
  ctx.fill();
  ctx.fillStyle = pal.teal;
  ctx.fillText(
    `Sumbu Kanan: ${secondaryInd.name} (${secondaryInd.unit})`,
    chartBoxX + 88 + leftLegW,
    chartBoxY + 33
  );

  // Plot geometry
  const plotL = chartBoxX + 80;
  const plotR = chartBoxX + chartBoxW - 80;
  const plotT = chartBoxY + 76;
  const plotB = chartBoxY + chartBoxH - 58;
  const plotW = plotR - plotL;
  const curveTopY = plotT + 12;
  const curveBottomY = plotB - 28;
  const curveSpanH = Math.max(40, curveBottomY - curveTopY);

  const minA = Math.min(...valsA);
  const maxA = Math.max(...valsA);
  const spanA = maxA - minA || 1;

  const minB = Math.min(...valsB);
  const maxB = Math.max(...valsB);
  const spanB = maxB - minB || 1;

  [0, 0.5, 1].forEach((ratio) => {
    const yPos = curveBottomY - ratio * curveSpanH;
    const valLeft = minA + ratio * spanA;
    const valRight = minB + ratio * spanB;

    ctx.save();
    ctx.beginPath();
    ctx.setLineDash([4, 4]);
    ctx.moveTo(plotL, yPos);
    ctx.lineTo(plotR, yPos);
    ctx.strokeStyle = pal.gridLine;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = pal.accentText;
    ctx.font = '700 13px "Montserrat", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(valLeft.toFixed(2).replace('.', ','), plotL - 14, yPos + 4);

    ctx.fillStyle = pal.teal;
    ctx.textAlign = 'left';
    ctx.fillText(valRight.toFixed(2).replace('.', ','), plotR + 14, yPos + 4);
  });

  // Bottom baseline
  ctx.beginPath();
  ctx.moveTo(plotL, plotB);
  ctx.lineTo(plotR, plotB);
  ctx.strokeStyle = pal.gridLine;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const ptsA = valsA.map((v, idx) => ({
    x:
      valsA.length > 1
        ? plotL + (idx / (valsA.length - 1)) * plotW
        : plotL + plotW / 2,
    y: curveBottomY - ((v - minA) / spanA) * curveSpanH,
    val: v,
    year: years[idx] || String(idx + 1),
  }));

  const ptsB = valsB.map((v, idx) => ({
    x:
      valsB.length > 1
        ? plotL + (idx / (valsB.length - 1)) * plotW
        : plotL + plotW / 2,
    y: curveBottomY - ((v - minB) / spanB) * curveSpanH,
    val: v,
    year: years[idx] || String(idx + 1),
  }));

  const drawCurve = (pts: typeof ptsA, color: string, withArea: boolean) => {
    if (pts.length < 2) return;
    if (withArea) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i];
        const p1 = pts[i + 1];
        const cpx1 = p0.x + (p1.x - p0.x) * 0.45;
        const cpx2 = p0.x + (p1.x - p0.x) * 0.55;
        ctx.bezierCurveTo(cpx1, p0.y, cpx2, p1.y, p1.x, p1.y);
      }
      ctx.lineTo(pts[pts.length - 1].x, plotB);
      ctx.lineTo(pts[0].x, plotB);
      ctx.closePath();
      const grad = ctx.createLinearGradient(0, plotT, 0, plotB);
      grad.addColorStop(0, isDark ? 'rgba(56, 189, 248, 0.24)' : 'rgba(2, 132, 199, 0.20)');
      grad.addColorStop(1, 'rgba(2, 132, 199, 0.01)');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cpx1 = p0.x + (p1.x - p0.x) * 0.45;
      const cpx2 = p0.x + (p1.x - p0.x) * 0.55;
      ctx.bezierCurveTo(cpx1, p0.y, cpx2, p1.y, p1.x, p1.y);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
  };

  drawCurve(ptsA, pal.accentText, true);
  drawCurve(ptsB, pal.teal, false);

  const pillH = 22;
  const avgStepX = ptsA.length > 1 ? plotW / (ptsA.length - 1) : plotW;
  const computedLabelAPos: number[] = [];
  const computedLabelBPos: number[] = [];

  ptsA.forEach((ptA, idx) => {
    const ptB = ptsB[Math.min(idx, ptsB.length - 1)];
    const verticalDist = ptB ? Math.abs(ptA.y - ptB.y) : 999;
    const aIsHigher = ptB ? ptA.y <= ptB.y : true;

    let labelAY = ptA.y - 31;
    let labelBY = ptB ? ptB.y - 31 : 0;

    if (ptB && verticalDist <= 36) {
      if (aIsHigher) {
        labelAY = ptA.y - 31;
        labelBY = Math.min(plotB - pillH - 3, ptB.y + 11);
      } else {
        labelBY = ptB.y - 31;
        labelAY = Math.min(plotB - pillH - 3, ptA.y + 11);
      }
    }

    if (idx > 0 && avgStepX < 84) {
      const prevAY = computedLabelAPos[idx - 1];
      const prevBY = computedLabelBPos[idx - 1];
      if (
        Math.abs(labelAY - prevAY) < 23 ||
        (ptB && Math.abs(labelAY - prevBY) < 23)
      ) {
        const altBelowA = Math.min(plotB - pillH - 3, ptA.y + 11);
        const altAboveHighA = Math.max(plotT - 24, ptA.y - 54);
        if (
          Math.abs(altBelowA - labelBY) >= 22 &&
          Math.abs(altBelowA - prevAY) >= 20
        ) {
          labelAY = altBelowA;
        } else {
          labelAY = altAboveHighA;
        }
      }
      if (ptB) {
        if (
          Math.abs(labelBY - prevBY) < 23 ||
          Math.abs(labelBY - prevAY) < 23 ||
          Math.abs(labelBY - labelAY) < 23
        ) {
          const altBelowB = Math.min(plotB - pillH - 3, ptB.y + 11);
          const altAboveHighB = Math.max(plotT - 24, ptB.y - 54);
          if (
            Math.abs(altBelowB - labelAY) >= 22 &&
            Math.abs(altBelowB - prevBY) >= 20
          ) {
            labelBY = altBelowB;
          } else if (Math.abs(altAboveHighB - labelAY) >= 22) {
            labelBY = altAboveHighB;
          }
        }
      }
    }

    computedLabelAPos.push(
      Math.max(plotT - 24, Math.min(plotB - pillH - 3, labelAY))
    );
    computedLabelBPos.push(
      Math.max(plotT - 24, Math.min(plotB - pillH - 3, labelBY))
    );
  });

  ptsA.forEach((ptA, idx) => {
    const ptB = ptsB[Math.min(idx, ptsB.length - 1)];
    const isSelected = idx === selectedIdx;

    ctx.beginPath();
    ctx.arc(ptA.x, ptA.y, isSelected ? 7.5 : 5, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = pal.accentText;
    ctx.lineWidth = isSelected ? 3.5 : 2.5;
    ctx.stroke();

    if (ptB) {
      ctx.beginPath();
      ctx.arc(ptB.x, ptB.y, isSelected ? 7.5 : 5, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = pal.teal;
      ctx.lineWidth = isSelected ? 3.5 : 2.5;
      ctx.stroke();
    }

    const labelAY = computedLabelAPos[idx] ?? ptA.y - 31;
    const labelBY = computedLabelBPos[idx] ?? (ptB ? ptB.y - 31 : 0);

    ctx.font = '800 12px "Montserrat", sans-serif';
    const valStrA = ptA.val.toFixed(2).replace('.', ',');
    const pillWA = Math.max(52, ctx.measureText(valStrA).width + 18);

    drawRoundedRect(ctx, ptA.x - pillWA / 2, labelAY, pillWA, pillH, 7);
    ctx.fillStyle = isSelected ? '#0284C7' : pal.pillBg;
    ctx.fill();
    ctx.strokeStyle = pal.accentText;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.fillStyle = isSelected ? '#FFFFFF' : pal.accentText;
    ctx.textAlign = 'center';
    ctx.fillText(valStrA, ptA.x, labelAY + 15);

    if (ptB) {
      const valStrB = ptB.val.toFixed(2).replace('.', ',');
      const pillWB = Math.max(52, ctx.measureText(valStrB).width + 18);

      drawRoundedRect(ctx, ptB.x - pillWB / 2, labelBY, pillWB, pillH, 7);
      ctx.fillStyle = isSelected ? pal.teal : pal.pillBg;
      ctx.fill();
      ctx.strokeStyle = pal.teal;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = isSelected ? '#FFFFFF' : pal.teal;
      ctx.fillText(valStrB, ptB.x, labelBY + 15);
    }

    ctx.fillStyle = isSelected ? pal.inkPrimary : pal.inkMuted;
    ctx.font = `${isSelected ? '800' : '600'} 13px "Montserrat", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(ptA.year, ptA.x, plotB + 26);
    ctx.textAlign = 'left';
  });

  // Bottom 3 Summary Boxes
  const boxY = chartBoxY + chartBoxH + 24;
  const boxH = 165;
  const boxGap = 18;
  const boxW = (chartBoxW - boxGap * 2) / 3;

  const curA = ptsA[selectedIdx] || ptsA[ptsA.length - 1];
  const curB = ptsB[Math.min(selectedIdx, ptsB.length - 1)] || ptsB[ptsB.length - 1];

  // Box 1: Indikator A
  drawRoundedRect(ctx, padX, boxY, boxW, boxH, 18);
  ctx.fillStyle = pal.accentSoftBg;
  ctx.fill();
  ctx.strokeStyle = pal.accentSoftBorder;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.fillStyle = pal.accentText;
  ctx.font = '800 11px "Montserrat", sans-serif';
  ctx.fillText(`SUMBU KIRI · TAHUN ${activeYear}`, padX + 20, boxY + 28);
  ctx.fillStyle = pal.inkPrimary;
  ctx.font = '800 15px "Montserrat", sans-serif';
  wrapCanvasText(ctx, primaryInd.name, padX + 20, boxY + 52, boxW - 40, 20, 2);

  ctx.fillStyle = pal.accentText;
  ctx.font = '800 34px "Montserrat", sans-serif';
  ctx.fillText(
    `${curA ? curA.val.toFixed(2).replace('.', ',') : '-'} ${primaryInd.unit}`,
    padX + 20,
    boxY + 128
  );

  // Box 2: Indikator B
  const box2X = padX + boxW + boxGap;
  drawRoundedRect(ctx, box2X, boxY, boxW, boxH, 18);
  ctx.fillStyle = pal.tealSoftBg;
  ctx.fill();
  ctx.strokeStyle = pal.tealSoftBorder;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.fillStyle = pal.teal;
  ctx.font = '800 11px "Montserrat", sans-serif';
  ctx.fillText(`SUMBU KANAN · TAHUN ${activeYear}`, box2X + 20, boxY + 28);
  ctx.fillStyle = pal.inkPrimary;
  ctx.font = '800 15px "Montserrat", sans-serif';
  wrapCanvasText(ctx, secondaryInd.name, box2X + 20, boxY + 52, boxW - 40, 20, 2);

  ctx.fillStyle = pal.teal;
  ctx.font = '800 34px "Montserrat", sans-serif';
  ctx.fillText(
    `${curB ? curB.val.toFixed(2).replace('.', ',') : '-'} ${secondaryInd.unit}`,
    box2X + 20,
    boxY + 128
  );

  // Box 3: Korelasi Pearson
  const box3X = box2X + boxW + boxGap;
  drawRoundedRect(ctx, box3X, boxY, boxW, boxH, 18);
  ctx.fillStyle = pal.subCardBg;
  ctx.fill();
  ctx.strokeStyle = pal.subCardBorder;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.fillStyle = pal.inkMuted;
  ctx.font = '800 11px "Montserrat", sans-serif';
  ctx.fillText('INDEKS KORELASI PEARSON', box3X + 20, boxY + 28);

  ctx.fillStyle = pal.inkPrimary;
  ctx.font = '800 32px "Montserrat", sans-serif';
  ctx.fillText(
    `r = ${pearsonR >= 0 ? `+${pearsonR.toFixed(2)}` : pearsonR.toFixed(2)}`,
    box3X + 20,
    boxY + 72
  );

  const corrDesc =
    Math.abs(pearsonR) >= 0.7
      ? pearsonR < 0
        ? 'Korelasi terbalik kuat antara kedua indikator sepanjang periode pengamatan.'
        : 'Korelasi searah positif kuat antara kedua indikator sepanjang periode pengamatan.'
      : 'Hubungan pergerakan moderat antar indikator pada periode terpilih.';
  ctx.fillStyle = pal.inkSecondary;
  ctx.font = '600 13px "Montserrat", sans-serif';
  wrapCanvasText(ctx, corrDesc, box3X + 20, boxY + 104, boxW - 40, 19, 3);

  // Optional AI Analysis Section
  if (aiLayout) {
    drawAiAnalysisSection(ctx, aiLayout, pal, padX, boxY + boxH + 28, contentW);
  }

  // Footer
  ctx.fillStyle = pal.inkMuted;
  ctx.font = '600 12px "Montserrat", sans-serif';
  ctx.fillText(
    `${brandName} · ${subBrand} · Sumber: ${primaryInd.notes || 'BPS'}`,
    padX,
    cardY + cardH - 20
  );

  const aiSuffix = aiLayout ? '_Dengan_Analisis_AI' : '';
  const link = document.createElement('a');
  link.download = `Blindspot_Korelasi_${primaryInd.id}_vs_${secondaryInd.id}${aiSuffix}_${isDark ? 'Dark' : 'Light'}_HD.png`;
  link.href = canvas.toDataURL('image/png', 1.0);
  link.click();
}

export function downloadCueCardSheetPng(
  indicators: StrategicIndicator[],
  region: RegionInfo,
  brand: BrandSettingConfig,
  isDarkMode?: boolean
): void {
  const isDark = resolveIsDark(isDarkMode);
  const pal = getExportPalette(isDark);

  const items = indicators.slice(0, 24);
  const cols = 3;
  const rows = Math.max(1, Math.ceil(items.length / cols));
  const cardW = 420;
  const cardH = 248;
  const gap = 22;
  const padX = 40;
  const headerH = 132;
  const footerH = 64;

  const logicalW = padX * 2 + cols * cardW + (cols - 1) * gap;
  const logicalH = headerH + rows * cardH + (rows - 1) * gap + footerH;

  const canvas = document.createElement('canvas');
  canvas.width = logicalW * HD_SCALE;
  canvas.height = logicalH * HD_SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.scale(HD_SCALE, HD_SCALE);

  ctx.fillStyle = pal.backdrop;
  ctx.fillRect(0, 0, logicalW, logicalH);

  // Masthead Header
  ctx.fillStyle = pal.cardBg;
  ctx.fillRect(0, 0, logicalW, 104);
  ctx.fillStyle = '#0284C7';
  ctx.fillRect(0, 100, logicalW, 4);

  const titleStartX = drawBlindspotLogo(ctx, padX, 24, 30);
  ctx.fillStyle = pal.inkPrimary;
  ctx.font = '800 24px "Montserrat", sans-serif';
  ctx.fillText(`${brand.brand_name} · ${region.name.toUpperCase()}`, titleStartX, 46);

  ctx.fillStyle = pal.inkMuted;
  ctx.font = 'italic 600 14px "Montserrat", sans-serif';
  ctx.fillText(brand.sub_brand, padX, 78);

  items.forEach((ind, index) => {
    const col = index % cols;
    const row = Math.floor(index / cols);
    const x = padX + col * (cardW + gap);
    const y = headerH + row * (cardH + gap);
    const catTheme = CATEGORY_THEME_MAP[ind.category];

    drawRoundedRect(ctx, x, y + 4, cardW, cardH, 18);
    ctx.fillStyle = pal.shadow;
    ctx.fill();

    drawRoundedRect(ctx, x, y, cardW, cardH, 18);
    ctx.fillStyle = pal.cardBg;
    ctx.fill();
    ctx.strokeStyle = pal.cardBorder;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.save();
    drawRoundedRect(ctx, x, y, cardW, cardH, 18);
    ctx.clip();
    ctx.fillStyle = catTheme.bgHex;
    ctx.fillRect(x, y, cardW, 5);
    ctx.restore();

    ctx.fillStyle = isDark ? '#38BDF8' : catTheme.bgHex;
    ctx.font = '700 11px "Montserrat", sans-serif';
    ctx.fillText(ind.category.toUpperCase(), x + 22, y + 28);

    ctx.fillStyle = pal.inkPrimary;
    ctx.font = '700 15px "Montserrat", sans-serif';
    wrapCanvasText(ctx, ind.name, x + 22, y + 52, cardW - 44, 20, 2);

    // Editorial Left-Accent Value + Stacked Unit (never overlaps sparkline)
    const valStr = ind.value.replace('.', ',');
    ctx.fillStyle = isDark ? '#38BDF8' : '#0284C7';
    drawRoundedRect(ctx, x + 22, y + 104, 3.5, 52, 1.8);
    ctx.fill();

    ctx.fillStyle = pal.inkPrimary;
    ctx.font = '800 34px "Montserrat", sans-serif';
    ctx.fillText(valStr, x + 36, y + 134);

    if (ind.unit && ind.unit !== '-') {
      ctx.fillStyle = pal.inkMuted;
      ctx.font = '700 12.5px "Montserrat", sans-serif';
      ctx.fillText(ind.unit, x + 36, y + 154);
    }

    // Crisp Mini Sparkline on Right Side of Card (mirrors CueCardItem SVG)
    const sparkValues = ind.historical_values || [];
    if (sparkValues.length > 1) {
      const sparkW = 104;
      const sparkH = 42;
      const sparkX = x + cardW - 24 - sparkW;
      const sparkY = y + 110;
      const minV = Math.min(...sparkValues);
      const maxV = Math.max(...sparkValues);
      const rng = maxV - minV || 1;

      const sPts = sparkValues.map((v, sIdx) => ({
        x: sparkX + 4 + (sIdx / (sparkValues.length - 1)) * (sparkW - 8),
        y: sparkY + 4 + (sparkH - 8) - ((v - minV) / rng) * (sparkH - 8),
      }));

      // Soft gradient fill beneath sparkline
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(sPts[0].x, sPts[0].y);
      for (let i = 0; i < sPts.length - 1; i++) {
        const p0 = sPts[i];
        const p1 = sPts[i + 1];
        const cpx1 = p0.x + (p1.x - p0.x) * 0.45;
        const cpx2 = p0.x + (p1.x - p0.x) * 0.55;
        ctx.bezierCurveTo(cpx1, p0.y, cpx2, p1.y, p1.x, p1.y);
      }
      ctx.lineTo(sPts[sPts.length - 1].x, sparkY + sparkH);
      ctx.lineTo(sPts[0].x, sparkY + sparkH);
      ctx.closePath();
      const sGrad = ctx.createLinearGradient(0, sparkY, 0, sparkY + sparkH);
      sGrad.addColorStop(0, isDark ? 'rgba(56, 189, 248, 0.28)' : 'rgba(2, 132, 199, 0.22)');
      sGrad.addColorStop(1, 'rgba(2, 132, 199, 0.0)');
      ctx.fillStyle = sGrad;
      ctx.fill();
      ctx.restore();

      // Smooth cubic sparkline curve
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(sPts[0].x, sPts[0].y);
      for (let i = 0; i < sPts.length - 1; i++) {
        const p0 = sPts[i];
        const p1 = sPts[i + 1];
        const cpx1 = p0.x + (p1.x - p0.x) * 0.45;
        const cpx2 = p0.x + (p1.x - p0.x) * 0.55;
        ctx.bezierCurveTo(cpx1, p0.y, cpx2, p1.y, p1.x, p1.y);
      }
      ctx.strokeStyle = isDark ? '#38BDF8' : '#0284C7';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.stroke();

      // Highlighted latest point circle
      const lastP = sPts[sPts.length - 1];
      ctx.beginPath();
      ctx.arc(lastP.x, lastP.y, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = pal.cardBg;
      ctx.fill();
      ctx.strokeStyle = isDark ? '#38BDF8' : '#0284C7';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.restore();
    }

    ctx.fillStyle = pal.divider;
    ctx.fillRect(x + 22, y + 174, cardW - 44, 1);

    const primaryDeltaString =
      ind.changes_unit === 'persen'
        ? ind.changes_in_percent
        : ind.changes_in_point;
    const changeNum = parseFloat(primaryDeltaString);
    const { isUp, isDown, isFavorable, isUnfavorable, isNeutral } =
      evaluateChangeConnotation(changeNum, ind.direction_semantics);
    const arrow = isUp ? '▲' : isDown ? '▼' : '•';
    const primaryDelta = `${changeNum > 0 ? '+' : ''}${primaryDeltaString.replace('.', ',')} ${ind.changes_unit}`;

    ctx.fillStyle = isNeutral
      ? pal.neutralBadgeText
      : isFavorable
      ? pal.favText
      : isUnfavorable
      ? pal.unfavText
      : pal.inkMuted;
    ctx.font = '800 13px "Montserrat", sans-serif';
    ctx.fillText(`${arrow} ${primaryDelta}`, x + 22, y + 199);

    ctx.fillStyle = pal.inkMuted;
    ctx.font = '600 11.5px "Montserrat", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${ind.period} ${ind.year}`, x + cardW - 22, y + 199);
    ctx.textAlign = 'left';

    ctx.fillStyle = pal.inkMuted;
    ctx.font = '500 10.5px "Montserrat", sans-serif';
    ctx.fillText(
      `Diperbarui: ${formatIndonesianDate(ind.release_date)} · ${(ind.notes || 'BPS').slice(0, 34)}`,
      x + 22,
      y + 226
    );
  });

  const footerY = logicalH - 22;
  ctx.fillStyle = pal.inkMuted;
  ctx.font = '600 13px "Montserrat", sans-serif';
  ctx.fillText(`${brand.brand_name} · ${brand.sub_brand}`, padX, footerY);

  const link = document.createElement('a');
  link.download = `Blindspot_Lembar_${region.code}_${isDark ? 'Dark' : 'Light'}_HD.png`;
  link.href = canvas.toDataURL('image/png', 1.0);
  link.click();
}

/**
 * High-Resolution (2x HiDPI) Per-Chart PNG Export for Perbandingan Wilayah
 * Renders either Single-Year ranked horizontal bars or Multi-Year trend lines,
 * with optional AI Analysis section appended cleanly.
 */
export type BenchmarkPngChartType =
  | 'horizontal_bar'
  | 'vertical_bar'
  | 'lollipop'
  | 'multi_line'
  | 'grouped_bar';

export type TrajectoryLineStyle = 'solid' | 'dashed' | 'dotted' | 'dashdot';

function getCanvasLineDash(style: TrajectoryLineStyle): number[] {
  switch (style) {
    case 'dashed':
      return [8, 5];
    case 'dotted':
      return [2.5, 4.5];
    case 'dashdot':
      return [9, 4, 2.5, 4];
    default:
      return [];
  }
}

interface TriLevelPngStyle {
  isHighlighted: boolean;
  labelTag: string;
  rowBg: string;
  rowBorder: string;
  textColor: string;
  accentHex: string;
}

function getTriLevelPngStyle(code: string, isDark: boolean): TriLevelPngStyle {
  if (code === '6108') {
    return {
      isHighlighted: true,
      labelTag: 'UTAMA',
      rowBg: isDark ? 'rgba(2, 132, 199, 0.20)' : 'rgba(224, 242, 254, 0.85)',
      rowBorder: isDark ? 'rgba(56, 189, 248, 0.55)' : 'rgba(2, 132, 199, 0.42)',
      textColor: isDark ? '#38BDF8' : '#0284C7',
      accentHex: '#0284C7',
    };
  }
  if (code === '6100') {
    return {
      isHighlighted: true,
      labelTag: 'PROV',
      rowBg: isDark ? 'rgba(79, 70, 229, 0.22)' : 'rgba(238, 242, 255, 0.92)',
      rowBorder: isDark ? 'rgba(129, 140, 248, 0.55)' : 'rgba(79, 70, 229, 0.38)',
      textColor: isDark ? '#A5B4FC' : '#4338CA',
      accentHex: '#4F46E5',
    };
  }
  if (code === '0000') {
    return {
      isHighlighted: true,
      labelTag: 'NAS',
      rowBg: isDark ? 'rgba(217, 119, 6, 0.20)' : 'rgba(254, 243, 199, 0.82)',
      rowBorder: isDark ? 'rgba(251, 191, 36, 0.52)' : 'rgba(217, 119, 6, 0.42)',
      textColor: isDark ? '#FCD34D' : '#B45309',
      accentHex: '#D97706',
    };
  }
  return {
    isHighlighted: false,
    labelTag: '',
    rowBg: 'transparent',
    rowBorder: 'transparent',
    textColor: isDark ? '#F1F5F9' : '#141414',
    accentHex: REGION_COLOR_PALETTE[code]?.hex || '#64748B',
  };
}

export function downloadRegionalBenchmarkCardPng(params: {
  statisticId: string;
  title: string;
  unit: string;
  decimals: number;
  directionSemantics: DirectionSemantics;
  sourceNote?: string;
  yearMode: '1Y' | 'MULTI';
  chartType?: BenchmarkPngChartType;
  selectedYear: string;
  singleYearRows: {
    code: string;
    shortName: string;
    hex: string;
    val: number;
  }[];
  multiYears: string[];
  multiSeries: {
    code: string;
    shortName: string;
    hex: string;
    values: (number | null)[];
  }[];
  brandName?: string;
  subBrand?: string;
  isDarkMode?: boolean;
  includeAiAnalysis?: boolean;
  aiAnalysis?: AiChartAnalysisResult | null;
}): void {
  const {
    statisticId,
    title,
    unit,
    decimals,
    directionSemantics,
    sourceNote,
    yearMode,
    selectedYear,
    singleYearRows,
    multiYears,
    multiSeries,
    brandName = 'BLINDSPOT',
    subBrand = "Revealing the facts you didn't see coming.",
  } = params;

  const resolvedChartType: BenchmarkPngChartType =
    params.chartType || (yearMode === '1Y' ? 'horizontal_bar' : 'multi_line');

  const isDark = resolveIsDark(params.isDarkMode);
  const pal = getExportPalette(isDark);
  const ai = params.includeAiAnalysis && params.aiAnalysis ? params.aiAnalysis : null;

  const logicalW = 1220;
  const cardX = 36;
  const cardY = 30;
  const cardW = logicalW - 72;
  const padX = cardX + 44;
  const contentW = cardW - 88;

  const chartAreaH =
    resolvedChartType === 'horizontal_bar' || resolvedChartType === 'lollipop'
      ? Math.max(300, singleYearRows.length * 46 + 68)
      : resolvedChartType === 'vertical_bar'
      ? 455
      : 460;

  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  const aiLayout = ai && mctx ? measureAiAnalysisLayout(mctx, ai, contentW) : null;

  const triLegendH = 34;
  const baseCardH = 192 + triLegendH + chartAreaH + 104;
  const cardH = baseCardH + (aiLayout ? aiLayout.totalH + 28 : 0);
  const logicalH = cardH + 60;

  const canvas = document.createElement('canvas');
  canvas.width = logicalW * HD_SCALE;
  canvas.height = logicalH * HD_SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.scale(HD_SCALE, HD_SCALE);

  ctx.fillStyle = pal.backdrop;
  ctx.fillRect(0, 0, logicalW, logicalH);

  drawRoundedRect(ctx, cardX, cardY + 6, cardW, cardH, 28);
  ctx.fillStyle = pal.shadow;
  ctx.fill();

  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 28);
  ctx.fillStyle = pal.cardBg;
  ctx.fill();
  ctx.strokeStyle = pal.cardBorder;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Top tricolor reference stripe (Kapuas Hulu Sky + Prov Kalbar Indigo + Nasional Amber)
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 28);
  ctx.clip();
  ctx.fillStyle = '#0284C7';
  ctx.fillRect(cardX, cardY, cardW * 0.56, 8);
  ctx.fillStyle = '#4F46E5';
  ctx.fillRect(cardX + cardW * 0.56, cardY, cardW * 0.24, 8);
  ctx.fillStyle = '#D97706';
  ctx.fillRect(cardX + cardW * 0.8, cardY, cardW * 0.2, 8);
  ctx.restore();

  const regionCount = yearMode === '1Y' ? singleYearRows.length : multiSeries.length;
  const multiRangeLabel =
    multiYears.length > 0
      ? `${multiYears[0]}–${multiYears[multiYears.length - 1]}`
      : selectedYear;

  const chartTypeLabelMap: Record<BenchmarkPngChartType, string> = {
    horizontal_bar: 'BATANG HORIZONTAL',
    vertical_bar: 'BATANG VERTIKAL',
    lollipop: 'LOLLIPOP',
    multi_line: 'GARIS TREN MULTI-TAHUN',
    grouped_bar: 'BATANG BERKELOMPOK',
  };

  // Kicker + Brand
  ctx.fillStyle = pal.accentText;
  ctx.font = '800 12.5px "Montserrat", sans-serif';
  ctx.fillText(
    `PERBANDINGAN WILAYAH · ${
      yearMode === '1Y' ? `TAHUN ${selectedYear}` : `DERET ${multiRangeLabel}`
    } · ${chartTypeLabelMap[resolvedChartType]}`,
    padX,
    cardY + 46
  );

  const brandLogoX = logicalW - cardX - 210;
  const brandTextX = drawBlindspotLogo(ctx, brandLogoX, cardY + 26, 26);
  ctx.fillStyle = pal.inkPrimary;
  ctx.font = '800 17px "Montserrat", sans-serif';
  ctx.fillText(brandName, brandTextX, cardY + 45);

  ctx.fillStyle = pal.inkPrimary;
  ctx.font = '800 25px "Montserrat", sans-serif';
  const titleLines = splitWrappedLines(ctx, title, contentW - 220, 1);
  ctx.fillText(titleLines[0] || title, padX, cardY + 84);

  ctx.fillStyle = pal.inkMuted;
  ctx.font = '600 13px "Montserrat", sans-serif';
  ctx.fillText(
    `Satuan: ${unit} · ${
      directionSemantics === 'lower_is_better'
        ? 'Semakin rendah semakin baik'
        : directionSemantics === 'neutral'
        ? 'Netral / angka referensi kontekstual'
        : 'Semakin tinggi semakin baik'
    } · ${regionCount} wilayah dibandingkan`,
    padX,
    cardY + 111
  );

  // Tri-Level Reference Highlight Key Strip
  const keyY = cardY + 132;
  const keyItems = [
    { code: '6108', label: 'Sorotan Utama: Kab. Kapuas Hulu' },
    { code: '6100', label: 'Acuan Provinsi: Prov. Kalbar' },
    { code: '0000', label: 'Acuan Nasional: Indonesia' },
  ];
  let keyX = padX;
  keyItems.forEach((ki) => {
    const st = getTriLevelPngStyle(ki.code, isDark);
    ctx.font = '700 11.5px "Montserrat", sans-serif';
    const textW = ctx.measureText(ki.label).width;
    const chipW = textW + 28;
    drawRoundedRect(ctx, keyX, keyY, chipW, 24, 8);
    ctx.fillStyle = st.rowBg;
    ctx.fill();
    ctx.strokeStyle = st.rowBorder;
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(keyX + 12, keyY + 12, 4, 0, Math.PI * 2);
    ctx.fillStyle = st.accentHex;
    ctx.fill();

    ctx.fillStyle = st.textColor;
    ctx.fillText(ki.label, keyX + 21, keyY + 16);
    keyX += chipW + 10;
  });

  // Chart Container
  const chartX = padX;
  const chartY = keyY + triLegendH + 4;
  const chartW = contentW;

  drawRoundedRect(ctx, chartX, chartY, chartW, chartAreaH, 20);
  ctx.fillStyle = pal.chartBg;
  ctx.fill();
  ctx.strokeStyle = pal.chartBorder;
  ctx.lineWidth = 1.3;
  ctx.stroke();

  if (resolvedChartType === 'horizontal_bar') {
    const maxVal = Math.max(...singleYearRows.map((r) => Math.abs(r.val)), 0.01);
    const labelW = 248;
    const valColW = 134;
    const barTrackW = chartW - labelW - valColW - 60;
    const startRowY = chartY + 34;
    const rowStep = 46;

    singleYearRows.forEach((row, idx) => {
      const yCenter = startRowY + idx * rowStep + 14;
      const hi = getTriLevelPngStyle(row.code, isDark);
      const barColor =
        row.hex || REGION_COLOR_PALETTE[row.code]?.hex || '#64748B';

      if (hi.isHighlighted) {
        drawRoundedRect(ctx, chartX + 14, yCenter - 19, chartW - 28, 38, 11);
        ctx.fillStyle = hi.rowBg;
        ctx.fill();
        ctx.strokeStyle = hi.rowBorder;
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }

      ctx.fillStyle = hi.isHighlighted ? hi.textColor : pal.inkPrimary;
      ctx.font = `${hi.isHighlighted ? '800' : '600'} 13px "Montserrat", sans-serif`;
      const rowTitle = `${idx + 1}. ${row.shortName}`;
      ctx.fillText(
        splitWrappedLines(ctx, rowTitle, labelW - 14, 1)[0] || rowTitle,
        chartX + 26,
        yCenter + 5
      );

      const trackX = chartX + labelW + 20;
      drawRoundedRect(ctx, trackX, yCenter - 9, barTrackW, 18, 7);
      ctx.fillStyle = isDark ? 'rgba(51,65,85,0.45)' : 'rgba(226,232,240,0.72)';
      ctx.fill();

      const fillW = Math.max(8, (Math.max(0, row.val) / maxVal) * barTrackW);
      drawRoundedRect(ctx, trackX, yCenter - 9, fillW, 18, 7);
      ctx.fillStyle = barColor;
      ctx.fill();

      ctx.fillStyle = hi.isHighlighted ? hi.textColor : pal.inkPrimary;
      ctx.font = '800 13.5px "Montserrat", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(
        `${row.val.toFixed(decimals).replace('.', ',')} ${unit}`,
        chartX + chartW - 26,
        yCenter + 5
      );
      ctx.textAlign = 'left';
    });
  } else if (resolvedChartType === 'lollipop') {
    const vals = singleYearRows.map((r) => r.val);
    const minRowVal = vals.length > 0 ? Math.min(...vals) : 0;
    const maxRowVal = vals.length > 0 ? Math.max(...vals) : 10;
    const baseFloor = Math.max(0, minRowVal * 0.9);
    const span = Math.max(0.01, maxRowVal - baseFloor);

    const labelW = 248;
    const valColW = 134;
    const trackW = chartW - labelW - valColW - 68;
    const startRowY = chartY + 34;
    const rowStep = 46;

    singleYearRows.forEach((row, idx) => {
      const yCenter = startRowY + idx * rowStep + 14;
      const hi = getTriLevelPngStyle(row.code, isDark);
      const dotColor =
        row.hex || REGION_COLOR_PALETTE[row.code]?.hex || '#64748B';

      if (hi.isHighlighted) {
        drawRoundedRect(ctx, chartX + 14, yCenter - 19, chartW - 28, 38, 11);
        ctx.fillStyle = hi.rowBg;
        ctx.fill();
        ctx.strokeStyle = hi.rowBorder;
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }

      ctx.fillStyle = hi.isHighlighted ? hi.textColor : pal.inkPrimary;
      ctx.font = `${hi.isHighlighted ? '800' : '600'} 13px "Montserrat", sans-serif`;
      const rowTitle = `${idx + 1}. ${row.shortName}`;
      ctx.fillText(
        splitWrappedLines(ctx, rowTitle, labelW - 14, 1)[0] || rowTitle,
        chartX + 26,
        yCenter + 5
      );

      const trackX = chartX + labelW + 22;
      const dotRatio = Math.min(
        0.96,
        Math.max(0.06, (row.val - baseFloor) / (span * 1.12))
      );
      const dotX = trackX + dotRatio * trackW;

      // Full baseline rail
      ctx.beginPath();
      ctx.moveTo(trackX, yCenter);
      ctx.lineTo(trackX + trackW, yCenter);
      ctx.strokeStyle = isDark ? 'rgba(71,85,105,0.65)' : 'rgba(203,213,225,0.9)';
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.stroke();

      // Colored lollipop stem
      ctx.beginPath();
      ctx.moveTo(trackX, yCenter);
      ctx.lineTo(dotX, yCenter);
      ctx.strokeStyle = dotColor;
      ctx.lineWidth = hi.isHighlighted ? 4.5 : 3.5;
      ctx.lineCap = 'round';
      ctx.stroke();

      // Soft outer halo for highlighted tri-level benchmarks
      if (hi.isHighlighted) {
        ctx.beginPath();
        ctx.arc(dotX, yCenter, 11.5, 0, Math.PI * 2);
        ctx.fillStyle = dotColor;
        ctx.globalAlpha = 0.22;
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      // Lollipop head dot
      ctx.beginPath();
      ctx.arc(dotX, yCenter, hi.isHighlighted ? 7.5 : 6.5, 0, Math.PI * 2);
      ctx.fillStyle = dotColor;
      ctx.fill();
      ctx.strokeStyle = pal.cardBg;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      ctx.fillStyle = hi.isHighlighted ? hi.textColor : pal.inkPrimary;
      ctx.font = '800 13.5px "Montserrat", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(
        `${row.val.toFixed(decimals).replace('.', ',')} ${unit}`,
        chartX + chartW - 26,
        yCenter + 5
      );
      ctx.textAlign = 'left';
    });
  } else if (resolvedChartType === 'vertical_bar') {
    const maxVal = Math.max(...singleYearRows.map((r) => Math.abs(r.val)), 0.01) * 1.14;
    const plotL = chartX + 68;
    const plotR = chartX + chartW - 28;
    const plotT = chartY + 38;
    const plotB = chartY + chartAreaH - 118;
    const plotW = plotR - plotL;
    const plotH = plotB - plotT;

    // Horizontal gridlines
    for (let g = 0; g <= 4; g++) {
      const ratio = g / 4;
      const gy = plotB - ratio * plotH;
      const gVal = ratio * maxVal;
      ctx.save();
      ctx.beginPath();
      if (g > 0) ctx.setLineDash([4, 4]);
      ctx.moveTo(plotL, gy);
      ctx.lineTo(plotR, gy);
      ctx.strokeStyle = pal.gridLine;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = pal.inkMuted;
      ctx.font = '600 11px "Montserrat", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(gVal.toFixed(Math.max(2, decimals)).replace('.', ','), plotL - 10, gy + 4);
    }
    ctx.textAlign = 'left';

    const count = Math.max(1, singleYearRows.length);
    const slotW = plotW / count;
    const barW = Math.min(48, Math.max(16, slotW * 0.58));

    singleYearRows.forEach((row, idx) => {
      const hi = getTriLevelPngStyle(row.code, isDark);
      const barColor =
        row.hex || REGION_COLOR_PALETTE[row.code]?.hex || '#64748B';
      const cx = plotL + slotW * idx + slotW / 2;
      const barH = Math.max(6, (Math.max(0, row.val) / maxVal) * plotH);
      const by = plotB - barH;

      // Subtle vertical highlight lane for 6108, 6100, 0000
      if (hi.isHighlighted) {
        drawRoundedRect(
          ctx,
          cx - slotW * 0.44,
          plotT - 12,
          slotW * 0.88,
          plotH + 14,
          10
        );
        ctx.fillStyle = hi.rowBg;
        ctx.fill();
        ctx.strokeStyle = hi.rowBorder;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      drawRoundedRect(ctx, cx - barW / 2, by, barW, barH, 7);
      ctx.fillStyle = barColor;
      ctx.fill();

      // Value above bar
      ctx.fillStyle = hi.isHighlighted ? hi.textColor : pal.inkPrimary;
      ctx.font = `${hi.isHighlighted ? '800' : '700'} 11.5px "Montserrat", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(row.val.toFixed(decimals).replace('.', ','), cx, by - 8);

      // Angled X-axis region name
      ctx.save();
      ctx.translate(cx, plotB + 14);
      ctx.rotate((-32 * Math.PI) / 180);
      ctx.fillStyle = hi.isHighlighted ? hi.textColor : pal.inkSecondary;
      ctx.font = `${hi.isHighlighted ? '800' : '600'} 11.5px "Montserrat", sans-serif`;
      ctx.textAlign = 'right';
      ctx.fillText(row.shortName.slice(0, 18), 0, 4);
      ctx.restore();
    });
    ctx.textAlign = 'left';
  } else if (resolvedChartType === 'grouped_bar') {
    // Legend row
    let legX = chartX + 24;
    let legRowY = chartY + 28;
    multiSeries.forEach((s) => {
      const hi = getTriLevelPngStyle(s.code, isDark);
      const col = s.hex || REGION_COLOR_PALETTE[s.code]?.hex || '#64748B';
      ctx.font = `${hi.isHighlighted ? '800' : '700'} 11.5px "Montserrat", sans-serif`;
      const itemW = ctx.measureText(s.shortName).width + 34;
      if (legX + itemW > chartX + chartW - 24) {
        legX = chartX + 24;
        legRowY += 24;
      }
      if (hi.isHighlighted) {
        drawRoundedRect(ctx, legX - 4, legRowY - 14, itemW - 6, 20, 6);
        ctx.fillStyle = hi.rowBg;
        ctx.fill();
        ctx.strokeStyle = hi.rowBorder;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(legX + 6, legRowY - 4, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
      ctx.fillStyle = hi.isHighlighted ? hi.textColor : pal.inkSecondary;
      ctx.fillText(s.shortName, legX + 16, legRowY);
      legX += itemW;
    });

    const plotL = chartX + 68;
    const plotR = chartX + chartW - 28;
    const plotT = legRowY + 26;
    const plotB = chartY + chartAreaH - 46;
    const plotW = plotR - plotL;
    const plotH = plotB - plotT;

    const allVals = multiSeries
      .flatMap((s) => s.values)
      .filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));
    const minVal = allVals.length > 0 ? Math.min(0, ...allVals) : 0;
    const maxVal = (allVals.length > 0 ? Math.max(...allVals) : 10) * 1.12;
    const span = maxVal - minVal || 1;

    for (let g = 0; g <= 4; g++) {
      const ratio = g / 4;
      const gy = plotB - ratio * plotH;
      const gVal = minVal + ratio * span;
      ctx.save();
      ctx.beginPath();
      if (g > 0) ctx.setLineDash([4, 4]);
      ctx.moveTo(plotL, gy);
      ctx.lineTo(plotR, gy);
      ctx.strokeStyle = pal.gridLine;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = pal.inkMuted;
      ctx.font = '600 11px "Montserrat", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(gVal.toFixed(Math.max(2, decimals)).replace('.', ','), plotL - 10, gy + 4);
    }
    ctx.textAlign = 'left';

    const yearCount = Math.max(1, multiYears.length);
    const groupW = plotW / yearCount;
    const seriesCount = Math.max(1, multiSeries.length);

    multiYears.forEach((yr, yi) => {
      const gx = plotL + yi * groupW;
      const usableW = Math.max(24, groupW - 22);
      const gap = seriesCount > 8 ? 2 : 4;
      const subW = Math.max(5, Math.min(26, (usableW - gap * (seriesCount - 1)) / seriesCount));
      const totalBarsW = seriesCount * subW + (seriesCount - 1) * gap;
      const startX = gx + (groupW - totalBarsW) / 2;

      multiSeries.forEach((s, ci) => {
        const v = s.values[yi];
        if (typeof v !== 'number' || Number.isNaN(v)) return;
        const hi = getTriLevelPngStyle(s.code, isDark);
        const col = s.hex || REGION_COLOR_PALETTE[s.code]?.hex || '#64748B';
        const barH = Math.max(4, ((v - minVal) / span) * plotH);
        const bx = startX + ci * (subW + gap);
        const by = plotB - barH;

        drawRoundedRect(ctx, bx, by, subW, barH, Math.min(5, subW / 3));
        ctx.fillStyle = col;
        ctx.globalAlpha = hi.isHighlighted ? 1 : 0.76;
        ctx.fill();
        ctx.globalAlpha = 1;

        if (hi.isHighlighted) {
          ctx.strokeStyle = pal.cardBg;
          ctx.lineWidth = 1.6;
          ctx.stroke();
          if (seriesCount <= 6) {
            ctx.fillStyle = hi.textColor;
            ctx.font = '800 9.5px "Montserrat", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(v.toFixed(decimals).replace('.', ','), bx + subW / 2, by - 5);
          }
        }
      });

      ctx.fillStyle = pal.inkPrimary;
      ctx.font = '800 12px "Montserrat", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(yr, gx + groupW / 2, plotB + 26);
    });
    ctx.textAlign = 'left';
  } else {
    // MULTI-YEAR LINE COMPARISON (with tri-level emphasis + de-overlapped labels)
    let legX = chartX + 24;
    let legRowY = chartY + 28;
    multiSeries.forEach((s) => {
      const hi = getTriLevelPngStyle(s.code, isDark);
      const col = s.hex || REGION_COLOR_PALETTE[s.code]?.hex || '#64748B';
      ctx.font = `${hi.isHighlighted ? '800' : '700'} 11.5px "Montserrat", sans-serif`;
      const itemW = ctx.measureText(s.shortName).width + 34;
      if (legX + itemW > chartX + chartW - 24) {
        legX = chartX + 24;
        legRowY += 24;
      }
      if (hi.isHighlighted) {
        drawRoundedRect(ctx, legX - 4, legRowY - 14, itemW - 6, 20, 6);
        ctx.fillStyle = hi.rowBg;
        ctx.fill();
        ctx.strokeStyle = hi.rowBorder;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(legX + 6, legRowY - 4, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
      ctx.fillStyle = hi.isHighlighted ? hi.textColor : pal.inkSecondary;
      ctx.fillText(s.shortName, legX + 16, legRowY);
      legX += itemW;
    });

    const plotL = chartX + 66;
    const plotR = chartX + chartW - 235;
    const plotT = legRowY + 26;
    const plotB = chartY + chartAreaH - 46;
    const plotW = plotR - plotL;
    const plotH = plotB - plotT;

    const allVals = multiSeries
      .flatMap((s) => s.values)
      .filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));
    const minVal = allVals.length > 0 ? Math.min(...allVals) : 0;
    const maxVal = allVals.length > 0 ? Math.max(...allVals) : 1;
    const span = maxVal - minVal || 1;
    const yMin = minVal - span * 0.14;
    const yMax = maxVal + span * 0.16;

    for (let g = 0; g <= 4; g++) {
      const gy = plotT + (g / 4) * plotH;
      const gVal = yMax - (g / 4) * (yMax - yMin);
      ctx.strokeStyle = pal.gridLine;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(plotL, gy);
      ctx.lineTo(plotR, gy);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = pal.inkMuted;
      ctx.font = '600 11px "Montserrat", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(gVal.toFixed(Math.max(2, decimals)).replace('.', ','), plotL - 10, gy + 4);
      ctx.textAlign = 'left';
    }

    multiYears.forEach((yr, idx) => {
      const xPos =
        multiYears.length > 1
          ? plotL + (idx / (multiYears.length - 1)) * plotW
          : plotL + plotW / 2;
      ctx.fillStyle = pal.inkMuted;
      ctx.font = '700 12px "Montserrat", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(yr, xPos, plotB + 26);
    });
    ctx.textAlign = 'left';

    const priorityRank = (code: string) =>
      code === '6108' ? 3 : code === '6100' ? 2 : code === '0000' ? 1 : 0;
    const ordered = [...multiSeries].sort(
      (a, b) => priorityRank(a.code) - priorityRank(b.code)
    );

    const endLabels: {
      code: string;
      x: number;
      rawY: number;
      y: number;
      text: string;
      col: string;
      hi: TriLevelPngStyle;
    }[] = [];

    ordered.forEach((s) => {
      const hi = getTriLevelPngStyle(s.code, isDark);
      const col = s.hex || REGION_COLOR_PALETTE[s.code]?.hex || '#64748B';
      const pts: { x: number; y: number; v: number }[] = [];
      s.values.forEach((v, idx) => {
        if (typeof v !== 'number' || Number.isNaN(v)) return;
        pts.push({
          x:
            multiYears.length > 1
              ? plotL + (idx / (multiYears.length - 1)) * plotW
              : plotL + plotW / 2,
          y: plotB - ((v - yMin) / (yMax - yMin)) * plotH,
          v,
        });
      });

      if (pts.length === 0) return;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i];
        const p1 = pts[i + 1];
        const dx = p1.x - p0.x;
        ctx.bezierCurveTo(p0.x + dx / 3, p0.y, p0.x + (2 * dx) / 3, p1.y, p1.x, p1.y);
      }
      ctx.strokeStyle = col;
      ctx.lineWidth = s.code === '6108' ? 4 : hi.isHighlighted ? 3.2 : 2;
      if (s.code === '0000') ctx.setLineDash([7, 4]);
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.setLineDash([]);

      pts.forEach((pt, idx) => {
        const isLast = idx === pts.length - 1;
        ctx.beginPath();
        ctx.arc(
          pt.x,
          pt.y,
          isLast ? (hi.isHighlighted ? 5.6 : 4.2) : hi.isHighlighted ? 3.8 : 2.8,
          0,
          Math.PI * 2
        );
        ctx.fillStyle = isLast ? col : pal.cardBg;
        ctx.fill();
        ctx.strokeStyle = isLast ? pal.cardBg : col;
        ctx.lineWidth = hi.isHighlighted ? 2.4 : 1.8;
        ctx.stroke();
      });
      ctx.restore();

      const lastPt = pts[pts.length - 1];
      endLabels.push({
        code: s.code,
        x: lastPt.x,
        rawY: lastPt.y,
        y: lastPt.y,
        text: `${s.shortName} · ${lastPt.v.toFixed(decimals).replace('.', ',')}`,
        col,
        hi,
      });
    });

    // De-overlap right-hand labels
    endLabels.sort((a, b) => a.rawY - b.rawY);
    const minGap = 20;
    for (let i = 1; i < endLabels.length; i++) {
      if (endLabels[i].y - endLabels[i - 1].y < minGap) {
        endLabels[i].y = endLabels[i - 1].y + minGap;
      }
    }
    for (let i = endLabels.length - 1; i >= 0; i--) {
      if (endLabels[i].y > plotB - 4) endLabels[i].y = plotB - 4;
      if (i > 0 && endLabels[i].y - endLabels[i - 1].y < minGap) {
        endLabels[i - 1].y = endLabels[i].y - minGap;
      }
    }

    endLabels.forEach((lbl) => {
      const lx = plotR + 14;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(lbl.x + 6, lbl.rawY);
      ctx.lineTo(lx - 4, lbl.y);
      ctx.strokeStyle = lbl.col;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.restore();

      if (lbl.hi.isHighlighted) {
        ctx.font = '800 11px "Montserrat", sans-serif';
        const tw = ctx.measureText(lbl.text).width;
        drawRoundedRect(ctx, lx - 4, lbl.y - 10, Math.min(214, tw + 10), 19, 6);
        ctx.fillStyle = lbl.hi.rowBg;
        ctx.fill();
        ctx.strokeStyle = lbl.hi.rowBorder;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.fillStyle = lbl.hi.isHighlighted ? lbl.hi.textColor : lbl.col;
      ctx.font = `${lbl.hi.isHighlighted ? '800' : '700'} 11px "Montserrat", sans-serif`;
      ctx.fillText(lbl.text, lx, lbl.y + 3.5);
    });
  }

  let nextY = chartY + chartAreaH + 22;

  // Source note box
  drawRoundedRect(ctx, padX, nextY, contentW, 44, 12);
  ctx.fillStyle = pal.subCardBg;
  ctx.fill();
  ctx.strokeStyle = pal.subCardBorder;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = pal.inkSecondary;
  ctx.font = '600 12.5px "Montserrat", sans-serif';
  ctx.fillText(
    `Sumber Rujukan: ${sourceNote || 'BPS Kabupaten Kapuas Hulu & BPS Provinsi Kalimantan Barat'}`,
    padX + 16,
    nextY + 26
  );
  nextY += 56;

  if (aiLayout) {
    drawAiAnalysisSection(ctx, aiLayout, pal, padX, nextY + 12, contentW);
  }

  // Footer
  ctx.fillStyle = pal.inkMuted;
  ctx.font = '600 12px "Montserrat", sans-serif';
  ctx.fillText(`${brandName} · ${subBrand}`, padX, cardY + cardH - 20);
  ctx.textAlign = 'right';
  ctx.fillText(
    isDark ? 'HD Dark Export' : 'HD Light Export',
    cardX + cardW - 44,
    cardY + cardH - 20
  );
  ctx.textAlign = 'left';

  const aiSuffix = aiLayout ? '_Dengan_Analisis_AI' : '';
  const modeSuffix = yearMode === '1Y' ? `_${selectedYear}` : '_MultiTahun';
  const link = document.createElement('a');
  link.download = `Blindspot_Komparasi_${statisticId}_${resolvedChartType}${modeSuffix}${aiSuffix}_${
    isDark ? 'Dark' : 'Light'
  }_HD.png`;
  link.href = canvas.toDataURL('image/png', 1.0);
  link.click();
}

/**
 * High-Resolution (2x HiDPI) Editorial PNG Export for Data Journalism Articles
 * Suitable for WhatsApp, Instagram, and Executive Briefings.
 */
export function downloadArticlePng(params: {
  article: DataJournalismArticle;
  primaryIndicator?: StrategicIndicator | null;
  shareUrl?: string;
  brandName?: string;
  subBrand?: string;
  isDarkMode?: boolean;
}): void {
  const {
    article,
    primaryIndicator,
    shareUrl,
    brandName = 'BLINDSPOT',
    subBrand = "Revealing the facts you didn't see coming.",
  } = params;

  const isDark = resolveIsDark(params.isDarkMode);
  const pal = getExportPalette(isDark);
  const catTheme = CATEGORY_THEME_MAP[article.category];

  const logicalW = 1080;
  const cardX = 36;
  const cardY = 30;
  const cardW = logicalW - 72;
  const padX = cardX + 46;
  const contentW = cardW - 92;

  const mCanvas = document.createElement('canvas');
  const mctx = mCanvas.getContext('2d');
  if (!mctx) return;

  mctx.font = '800 30px "Montserrat", sans-serif';
  const titleLines = splitWrappedLines(mctx, article.title, contentW, 4);

  mctx.font = '500 16px "Montserrat", sans-serif';
  const standfirstLines = splitWrappedLines(mctx, article.standfirst, contentW, 5);

  mctx.font = '700 14.5px "Montserrat", sans-serif';
  const takeawayLines = splitWrappedLines(
    mctx,
    article.key_takeaway || '',
    contentW - 44,
    5
  );

  mctx.font = 'italic 700 16px "Montserrat", sans-serif';
  const pullQuoteLines = article.pull_quote
    ? splitWrappedLines(mctx, `“${article.pull_quote}”`, contentW - 48, 5)
    : [];

  const rawSections = [
    {
      heading: article.body_section_1_heading,
      text: article.body_section_1_text,
    },
    {
      heading: article.body_section_2_heading,
      text: article.body_section_2_text,
    },
  ].filter((s) => (s.heading || '').trim() || (s.text || '').trim());

  const sectionBlocks = rawSections.map((sec) => {
    mctx.font = '800 17px "Montserrat", sans-serif';
    const headingLines = splitWrappedLines(mctx, sec.heading || '', contentW, 2);
    mctx.font = '500 14.5px "Montserrat", sans-serif';
    const paraLines = splitWrappedLines(
      mctx,
      (sec.text || '').replace(/\n+/g, ' '),
      contentW,
      10
    );
    return {
      headingLines,
      paraLines,
      h: headingLines.length * 24 + 8 + paraLines.length * 22 + 20,
    };
  });

  const takeawayBoxH =
    takeawayLines.length > 0 ? 44 + takeawayLines.length * 22 + 16 : 0;
  const chartBoxH =
    primaryIndicator && (primaryIndicator.historical_values || []).length > 1
      ? 230
      : 0;
  const pullQuoteBoxH =
    pullQuoteLines.length > 0 ? 32 + pullQuoteLines.length * 24 + 22 : 0;
  const sectionsTotalH = sectionBlocks.reduce((acc, s) => acc + s.h, 0);

  const headerH =
    96 + titleLines.length * 38 + 14 + standfirstLines.length * 24 + 44;

  const cardH =
    headerH +
    (takeawayBoxH ? takeawayBoxH + 22 : 0) +
    (chartBoxH ? chartBoxH + 24 : 0) +
    sectionsTotalH +
    (pullQuoteBoxH ? pullQuoteBoxH + 22 : 0) +
    118;

  const logicalH = cardH + 60;

  const canvas = document.createElement('canvas');
  canvas.width = logicalW * HD_SCALE;
  canvas.height = logicalH * HD_SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.scale(HD_SCALE, HD_SCALE);

  ctx.fillStyle = pal.backdrop;
  ctx.fillRect(0, 0, logicalW, logicalH);

  drawRoundedRect(ctx, cardX, cardY + 6, cardW, cardH, 28);
  ctx.fillStyle = pal.shadow;
  ctx.fill();

  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 28);
  ctx.fillStyle = pal.cardBg;
  ctx.fill();
  ctx.strokeStyle = pal.cardBorder;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Top Editorial Masthead Stripe
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 28);
  ctx.clip();
  ctx.fillStyle = catTheme.bgHex;
  ctx.fillRect(cardX, cardY, cardW, 10);
  ctx.restore();

  // Top Row: Kicker + BLINDSPOT Brand
  let curY = cardY + 48;
  ctx.fillStyle = isDark ? '#F87171' : catTheme.bgHex;
  ctx.font = '800 12.5px "Montserrat", sans-serif';
  ctx.fillText(article.kicker.toUpperCase(), padX, curY);

  const brandLogoX = logicalW - cardX - 208;
  const brandTextX = drawBlindspotLogo(ctx, brandLogoX, cardY + 26, 26);
  ctx.fillStyle = pal.inkPrimary;
  ctx.font = '800 17px "Montserrat", sans-serif';
  ctx.fillText(brandName, brandTextX, cardY + 45);

  curY += 34;

  // Headline
  ctx.fillStyle = pal.inkPrimary;
  ctx.font = '800 30px "Montserrat", sans-serif';
  curY = drawWrappedLines(ctx, titleLines, padX, curY, 38);

  // Standfirst
  curY += 10;
  ctx.fillStyle = pal.inkSecondary;
  ctx.font = '500 16px "Montserrat", sans-serif';
  curY = drawWrappedLines(ctx, standfirstLines, padX, curY, 24);

  // Author & Date meta bar
  const authorLabel =
    !article.author_name || article.author_name.trim().toLowerCase() === 'fayadh'
      ? 'Fayadh Abiyyi'
      : article.author_name.trim();
  curY += 12;
  ctx.fillStyle = pal.inkMuted;
  ctx.font = '600 12.5px "Montserrat", sans-serif';
  ctx.fillText(
    `${authorLabel} · ${formatIndonesianDate(article.published_date)} · ${article.read_time || '4 menit baca'}`,
    padX,
    curY
  );
  curY += 16;
  ctx.fillStyle = pal.divider;
  ctx.fillRect(padX, curY, contentW, 1.2);
  curY += 24;

  // Key Takeaway Box
  if (takeawayBoxH > 0) {
    drawRoundedRect(ctx, padX, curY, contentW, takeawayBoxH, 16);
    ctx.fillStyle = pal.accentSoftBg;
    ctx.fill();
    ctx.strokeStyle = pal.accentSoftBorder;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#0284C7';
    drawRoundedRect(ctx, padX, curY, 5, takeawayBoxH, 2.5);
    ctx.fill();

    ctx.fillStyle = pal.accentText;
    ctx.font = '800 12px "Montserrat", sans-serif';
    ctx.fillText('INTISARI FAKTA DATA', padX + 22, curY + 26);

    ctx.fillStyle = pal.inkPrimary;
    ctx.font = '700 14.5px "Montserrat", sans-serif';
    drawWrappedLines(ctx, takeawayLines, padX + 22, curY + 48, 22);
    curY += takeawayBoxH + 22;
  }

  // Embedded Primary Indicator Mini Trend Chart
  if (primaryIndicator && chartBoxH > 0) {
    drawRoundedRect(ctx, padX, curY, contentW, chartBoxH, 18);
    ctx.fillStyle = pal.chartBg;
    ctx.fill();
    ctx.strokeStyle = pal.chartBorder;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = pal.inkPrimary;
    ctx.font = '800 15px "Montserrat", sans-serif';
    ctx.fillText(
      `Data Rujukan: ${primaryIndicator.name} (${primaryIndicator.value.replace('.', ',')} ${primaryIndicator.unit})`,
      padX + 22,
      curY + 30
    );

    const vals = primaryIndicator.historical_values;
    const yrs = primaryIndicator.historical_years;
    const minV = Math.min(...vals);
    const maxV = Math.max(...vals);
    const rng = maxV - minV || 1;
    const pL = padX + 34;
    const pR = padX + contentW - 34;
    const pT = curY + 56;
    const pB = curY + chartBoxH - 42;
    const pW = pR - pL;
    const pH = pB - pT;

    const pts = vals.map((v, i) => ({
      x: vals.length > 1 ? pL + (i / (vals.length - 1)) * pW : pL + pW / 2,
      y: pB - ((v - minV) / rng) * pH,
      v,
      yr: yrs[i] || '',
    }));

    // Fill area
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      ctx.bezierCurveTo(
        p0.x + (p1.x - p0.x) * 0.45,
        p0.y,
        p0.x + (p1.x - p0.x) * 0.55,
        p1.y,
        p1.x,
        p1.y
      );
    }
    ctx.lineTo(pts[pts.length - 1].x, pB);
    ctx.lineTo(pts[0].x, pB);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, pT, 0, pB);
    g.addColorStop(0, isDark ? 'rgba(56,189,248,0.28)' : 'rgba(2,132,199,0.2)');
    g.addColorStop(1, 'rgba(2,132,199,0)');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();

    // Line
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      ctx.bezierCurveTo(
        p0.x + (p1.x - p0.x) * 0.45,
        p0.y,
        p0.x + (p1.x - p0.x) * 0.55,
        p1.y,
        p1.x,
        p1.y
      );
    }
    ctx.strokeStyle = isDark ? '#38BDF8' : '#0284C7';
    ctx.lineWidth = 3.2;
    ctx.stroke();

    pts.forEach((pt, i) => {
      const isLast = i === pts.length - 1;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, isLast ? 5.5 : 4, 0, Math.PI * 2);
      ctx.fillStyle = pal.cardBg;
      ctx.fill();
      ctx.strokeStyle = isDark ? '#38BDF8' : '#0284C7';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      ctx.fillStyle = isLast ? pal.accentText : pal.inkSecondary;
      ctx.font = `${isLast ? '800' : '600'} 11.5px "Montserrat", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(pt.v.toFixed(2).replace('.', ','), pt.x, pt.y - 11);
      ctx.fillStyle = pal.inkMuted;
      ctx.font = '600 11px "Montserrat", sans-serif';
      ctx.fillText(pt.yr, pt.x, pB + 22);
    });
    ctx.textAlign = 'left';
    ctx.restore();

    curY += chartBoxH + 24;
  }

  // Editorial Body Sections
  sectionBlocks.forEach((sec) => {
    ctx.fillStyle = pal.inkPrimary;
    ctx.font = '800 17px "Montserrat", sans-serif';
    curY = drawWrappedLines(ctx, sec.headingLines, padX, curY + 14, 24);

    ctx.fillStyle = pal.inkSecondary;
    ctx.font = '500 14.5px "Montserrat", sans-serif';
    curY = drawWrappedLines(ctx, sec.paraLines, padX, curY + 6, 22);
    curY += 16;
  });

  // Pull Quote Box
  if (pullQuoteBoxH > 0) {
    drawRoundedRect(ctx, padX, curY, contentW, pullQuoteBoxH, 16);
    ctx.fillStyle = pal.subCardBg;
    ctx.fill();
    ctx.strokeStyle = pal.subCardBorder;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#B80000';
    drawRoundedRect(ctx, padX, curY, 5, pullQuoteBoxH, 2.5);
    ctx.fill();

    ctx.fillStyle = pal.inkPrimary;
    ctx.font = 'italic 700 16px "Montserrat", sans-serif';
    drawWrappedLines(ctx, pullQuoteLines, padX + 24, curY + 32, 24);
    curY += pullQuoteBoxH + 22;
  }

  // Footer
  ctx.fillStyle = pal.divider;
  ctx.fillRect(padX, cardY + cardH - 72, contentW, 1);

  ctx.fillStyle = pal.inkSecondary;
  ctx.font = '600 12px "Montserrat", sans-serif';
  const cleanSource = (article.source_reference || 'BPS Kabupaten Kapuas Hulu')
    .replace(/\s+/g, ' ')
    .slice(0, 108);
  ctx.fillText(`Sumber: ${cleanSource}`, padX, cardY + cardH - 46);

  ctx.fillStyle = pal.inkMuted;
  ctx.font = '600 11.5px "Montserrat", sans-serif';
  ctx.fillText(
    `${brandName} — ${subBrand}${shareUrl ? ` · ${shareUrl}` : ''}`,
    padX,
    cardY + cardH - 22
  );

  const safeSlug = article.id.replace(/[^a-zA-Z0-9_-]/g, '_');
  const link = document.createElement('a');
  link.download = `Blindspot_Artikel_${safeSlug}_${isDark ? 'Dark' : 'Light'}_HD.png`;
  link.href = canvas.toDataURL('image/png', 1.0);
  link.click();
}

export interface MultiRegionCanvasExportSeries {
  code: string;
  shortName: string;
  fullName: string;
  level: string;
  hex: string;
  isPrimary?: boolean;
  /** Value per year aligned with `years` array (null if unavailable for that year) */
  values: (number | null)[];
}

/**
 * High-Resolution (2x HiDPI) PNG Export for Animasi Tren (1 or 2 Indicators with Dual Y-Axis)
 * Matches publication quality of single Kapuas Hulu card export and supports Light/Dark mode + optional AI Analysis.
 */
export function downloadMultiRegionCanvasPng(params: {
  indicatorTitle: string;
  indicatorShortLabel1?: string;
  unit: string;
  decimals: number;
  directionSemantics: DirectionSemantics;
  lineStyle1?: TrajectoryLineStyle;
  showCovidBoundary?: boolean;
  secondaryMetric?: {
    title: string;
    shortLabel?: string;
    unit: string;
    decimals: number;
    directionSemantics: DirectionSemantics;
    lineStyle: TrajectoryLineStyle;
    series: MultiRegionCanvasExportSeries[];
  } | null;
  years: string[];
  activeYearIdx: number;
  series: MultiRegionCanvasExportSeries[];
  sourceNote: string;
  releaseDate?: string;
  brandName?: string;
  subBrand?: string;
  isDarkMode?: boolean;
  includeAiAnalysis?: boolean;
  aiAnalysis?: AiChartAnalysisResult | null;
}): void {
  const {
    indicatorTitle,
    indicatorShortLabel1,
    unit,
    decimals,
    directionSemantics,
    lineStyle1 = 'solid',
    showCovidBoundary = true,
    secondaryMetric = null,
    years,
    activeYearIdx,
    series,
    sourceNote,
    releaseDate,
    brandName = 'BLINDSPOT',
    subBrand = "Revealing the facts you didn't see coming.",
  } = params;

  const shortTag1 = (indicatorShortLabel1 || 'Ind. 1').trim();
  const shortTag2 = (secondaryMetric?.shortLabel || 'Ind. 2').trim();

  if (years.length === 0 || series.length === 0) return;

  const isDual = Boolean(secondaryMetric && secondaryMetric.series.length > 0);
  const isDark = resolveIsDark(params.isDarkMode);
  const pal = getExportPalette(isDark);
  const ai = params.includeAiAnalysis && params.aiAnalysis ? params.aiAnalysis : null;

  const clampedIdx = Math.max(0, Math.min(activeYearIdx, years.length - 1));
  const activeYear = years[clampedIdx] || years[years.length - 1];
  const visibleYears = years.slice(0, clampedIdx + 1);
  const yearRangeLabel =
    years.length > 1 ? `${years[0]}–${activeYear}` : activeYear;

  const fmtVal1 = (v: number) => v.toFixed(Math.max(2, decimals)).replace('.', ',');
  const fmtVal2 = (v: number) =>
    secondaryMetric
      ? v.toFixed(Math.max(2, secondaryMetric.decimals)).replace('.', ',')
      : '';

  // Build ranked snapshot at activeYear (fallback to latest value <= activeYear)
  const rankedRows = series
    .map((s) => {
      let valAtActive: number | null = s.values[clampedIdx] ?? null;
      let yearUsed = activeYear;
      let prevVal: number | null = null;
      let usedIdx = clampedIdx;
      if (valAtActive === null) {
        for (let i = clampedIdx - 1; i >= 0; i--) {
          if (s.values[i] !== null) {
            valAtActive = s.values[i];
            yearUsed = years[i];
            usedIdx = i;
            break;
          }
        }
      }
      if (valAtActive !== null) {
        for (let i = usedIdx - 1; i >= 0; i--) {
          if (s.values[i] !== null) {
            prevVal = s.values[i];
            break;
          }
        }
      }
      const delta =
        valAtActive !== null && prevVal !== null ? valAtActive - prevVal : null;

      // Secondary indicator value + delta for same region at activeYear
      let secValAtActive: number | null = null;
      let secDelta: number | null = null;
      if (secondaryMetric) {
        const secSeries = secondaryMetric.series.find((ms) => ms.code === s.code);
        if (secSeries) {
          let secUsedIdx = clampedIdx;
          secValAtActive = secSeries.values[clampedIdx] ?? null;
          if (secValAtActive === null) {
            for (let i = clampedIdx - 1; i >= 0; i--) {
              if (secSeries.values[i] !== null) {
                secValAtActive = secSeries.values[i];
                secUsedIdx = i;
                break;
              }
            }
          }
          if (secValAtActive !== null) {
            for (let i = secUsedIdx - 1; i >= 0; i--) {
              if (secSeries.values[i] !== null) {
                secDelta = secValAtActive - (secSeries.values[i] as number);
                break;
              }
            }
          }
        }
      }

      return {
        ...s,
        valAtActive,
        secValAtActive,
        secDelta,
        yearUsed,
        delta,
      };
    })
    .filter((r) => r.valAtActive !== null)
    .sort((a, b) => {
      const av = a.valAtActive as number;
      const bv = b.valAtActive as number;
      return directionSemantics === 'lower_is_better' ? av - bv : bv - av;
    });

  const logicalW = isDual ? 1440 : 1280;
  const cardX = 36;
  const cardY = 28;
  const cardW = logicalW - 72;
  const padX = cardX + 44;
  const contentW = cardW - 88;

  // Measure dynamic heights
  const dualLegendH = isDual ? 42 : 0;
  const legendRows = Math.max(1, Math.ceil(series.length / 4));
  const legendH = legendRows * 30 + 10;
  const chartBoxH = isDual ? 465 : 425;
  const tableCols = rankedRows.length <= 4 ? Math.max(1, rankedRows.length) : 4;
  const tableRowsCount = Math.ceil(Math.min(rankedRows.length, 16) / tableCols);
  const rankCardH = isDual ? 140 : 96;
  const rankGap = 12;
  const rankSectionH =
    tableRowsCount > 0
      ? 36 + tableRowsCount * rankCardH + (tableRowsCount - 1) * rankGap
      : 0;

  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  const aiLayout = ai && mctx ? measureAiAnalysisLayout(mctx, ai, contentW) : null;

  const footerH = 86;
  const logicalH =
    cardY * 2 +
    136 +
    dualLegendH +
    legendH +
    chartBoxH +
    28 +
    rankSectionH +
    (aiLayout ? aiLayout.totalH + 36 : 0) +
    footerH;

  const canvas = document.createElement('canvas');
  canvas.width = logicalW * HD_SCALE;
  canvas.height = logicalH * HD_SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.scale(HD_SCALE, HD_SCALE);

  // Backdrop
  ctx.fillStyle = pal.backdrop;
  ctx.fillRect(0, 0, logicalW, logicalH);

  const cardH = logicalH - cardY * 2;

  // Elevation shadow + main card
  drawRoundedRect(ctx, cardX, cardY + 6, cardW, cardH, 28);
  ctx.fillStyle = pal.shadow;
  ctx.fill();

  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 28);
  ctx.fillStyle = pal.cardBg;
  ctx.fill();
  ctx.strokeStyle = pal.cardBorder;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Top tricolor editorial stripe
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 28);
  ctx.clip();
  ctx.fillStyle = '#0284C7';
  ctx.fillRect(cardX, cardY, cardW * 0.55, 9);
  ctx.fillStyle = '#4F46E5';
  ctx.fillRect(cardX + cardW * 0.55, cardY, cardW * 0.25, 9);
  ctx.fillStyle = '#D97706';
  ctx.fillRect(cardX + cardW * 0.8, cardY, cardW * 0.2, 9);
  ctx.restore();

  // Header & Brand
  ctx.fillStyle = pal.accentText;
  ctx.font = '800 13px "Montserrat", sans-serif';
  ctx.fillText(
    isDual
      ? `LAB ANALISIS DUAL INDIKATOR (DUAL SUMBU Y) · ${series.length} WILAYAH DIPILIH`
      : `LAB ANALISIS LINTAS WILAYAH & LEVEL · ${series.length} WILAYAH DIPILIH`,
    padX,
    cardY + 46
  );

  const brandLogoX = logicalW - cardX - 224;
  const brandTextX = drawBlindspotLogo(ctx, brandLogoX, cardY + 26, 26);
  ctx.fillStyle = pal.inkPrimary;
  ctx.font = '800 17px "Montserrat", sans-serif';
  ctx.fillText(brandName, brandTextX, cardY + 45);

  const combinedTitle = isDual
    ? `${indicatorTitle}  vs  ${secondaryMetric!.title}`
    : indicatorTitle;
  ctx.fillStyle = pal.inkPrimary;
  ctx.font = `800 ${isDual ? '21' : '25'}px "Montserrat", sans-serif`;
  const titleLines = splitWrappedLines(ctx, combinedTitle, contentW - 220, 1);
  ctx.fillText(titleLines[0] || combinedTitle, padX, cardY + 84);

  ctx.fillStyle = pal.inkMuted;
  ctx.font = '600 13px "Montserrat", sans-serif';
  const directionText =
    directionSemantics === 'lower_is_better'
      ? 'Semakin rendah semakin baik'
      : directionSemantics === 'neutral'
      ? 'Netral / angka referensi kontekstual'
      : 'Semakin tinggi semakin baik';
  ctx.fillText(
    isDual
      ? `Rentang ${yearRangeLabel} · Sumbu Kiri: ${indicatorTitle} (${unit}) · Sumbu Kanan: ${secondaryMetric!.title} (${secondaryMetric!.unit})`
      : `Rentang Grafik ${yearRangeLabel} · Tahun Sorotan ${activeYear} · Satuan: ${unit} · ${directionText}`,
    padX,
    cardY + 112
  );

  let curY = cardY + 130;

  // Dual-Indicator Line Style Key Bar
  if (isDual && secondaryMetric) {
    drawRoundedRect(ctx, padX, curY, contentW, 32, 10);
    ctx.fillStyle = pal.subCardBg;
    ctx.fill();
    ctx.strokeStyle = pal.subCardBorder;
    ctx.lineWidth = 1;
    ctx.stroke();

    // Swatch 1
    ctx.save();
    ctx.beginPath();
    ctx.setLineDash(getCanvasLineDash(lineStyle1));
    ctx.moveTo(padX + 16, curY + 16);
    ctx.lineTo(padX + 48, curY + 16);
    ctx.strokeStyle = pal.accentText;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(padX + 32, curY + 16, 4, 0, Math.PI * 2);
    ctx.fillStyle = pal.accentText;
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = pal.inkPrimary;
    ctx.font = '800 12px "Montserrat", sans-serif';
    const label1 = `(${shortTag1}) ${indicatorTitle} · Y Kiri (${unit})`;
    ctx.fillText(
      splitWrappedLines(ctx, label1, contentW * 0.45, 1)[0] || label1,
      padX + 58,
      curY + 20
    );

    // Swatch 2
    const midX = padX + Math.floor(contentW * 0.52);
    ctx.save();
    ctx.beginPath();
    ctx.setLineDash(getCanvasLineDash(secondaryMetric.lineStyle));
    ctx.moveTo(midX, curY + 16);
    ctx.lineTo(midX + 32, curY + 16);
    ctx.strokeStyle = '#D97706';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.setLineDash([]);
    // Diamond marker
    ctx.translate(midX + 16, curY + 16);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#D97706';
    ctx.fillRect(-3.5, -3.5, 7, 7);
    ctx.restore();

    ctx.fillStyle = pal.inkPrimary;
    ctx.font = '800 12px "Montserrat", sans-serif';
    const label2 = `(${shortTag2}) ${secondaryMetric.title} · Y Kanan (${secondaryMetric.unit})`;
    ctx.fillText(
      splitWrappedLines(ctx, label2, contentW * 0.44, 1)[0] || label2,
      midX + 42,
      curY + 20
    );

    curY += dualLegendH;
  }

  // Region Color Legend Row
  const legColW = Math.floor(contentW / 4);
  series.forEach((s, idx) => {
    const row = Math.floor(idx / 4);
    const col = idx % 4;
    const lx = padX + col * legColW;
    const ly = curY + row * 30;

    ctx.beginPath();
    ctx.arc(lx + 7, ly + 9, s.isPrimary ? 6 : 5, 0, Math.PI * 2);
    ctx.fillStyle = s.hex;
    ctx.fill();

    ctx.fillStyle = s.isPrimary ? pal.inkPrimary : pal.inkSecondary;
    ctx.font = `${s.isPrimary ? '800' : '700'} 12.5px "Montserrat", sans-serif`;
    const labelText = `${s.shortName} (${s.level})`;
    ctx.fillText(
      splitWrappedLines(ctx, labelText, legColW - 26, 1)[0] || labelText,
      lx + 20,
      ly + 13
    );
  });

  curY += legendH + 6;

  // Chart Box
  const chartBoxX = padX;
  const chartBoxY = curY;
  const chartBoxW = contentW;

  drawRoundedRect(ctx, chartBoxX, chartBoxY, chartBoxW, chartBoxH, 22);
  ctx.fillStyle = pal.chartBg;
  ctx.fill();
  ctx.strokeStyle = pal.chartBorder;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Compute Y1 range across ALL years of primary series
  const allVals1: number[] = [];
  series.forEach((s) => {
    s.values.forEach((v) => {
      if (typeof v === 'number' && Number.isFinite(v)) allVals1.push(v);
    });
  });
  const rawMin1 = allVals1.length > 0 ? Math.min(...allVals1) : 0;
  const rawMax1 = allVals1.length > 0 ? Math.max(...allVals1) : 10;
  const rawSpan1 = rawMax1 - rawMin1 || 1;
  const minY1 = rawMin1 - rawSpan1 * 0.14;
  const maxY1 = rawMax1 + rawSpan1 * 0.16;
  const spanY1 = maxY1 - minY1 || 1;

  // Compute Y2 range if Dual Indicator active
  let minY2 = 0;
  let maxY2 = 10;
  let spanY2 = 10;
  if (isDual && secondaryMetric) {
    const allVals2: number[] = [];
    secondaryMetric.series.forEach((s) => {
      s.values.forEach((v) => {
        if (typeof v === 'number' && Number.isFinite(v)) allVals2.push(v);
      });
    });
    const rawMin2 = allVals2.length > 0 ? Math.min(...allVals2) : 0;
    const rawMax2 = allVals2.length > 0 ? Math.max(...allVals2) : 10;
    const rawSpan2 = rawMax2 - rawMin2 || 1;
    minY2 = rawMin2 - rawSpan2 * 0.14;
    maxY2 = rawMax2 + rawSpan2 * 0.16;
    spanY2 = maxY2 - minY2 || 1;
  }

  const plotL = chartBoxX + 82;
  const rightAxisWidth = isDual ? 78 : 0;
  const labelLaneW = isDual ? 368 : 295;
  const plotR = chartBoxX + chartBoxW - rightAxisWidth - labelLaneW;
  const plotT = chartBoxY + 52;
  const plotB = chartBoxY + chartBoxH - 54;
  const plotW = plotR - plotL;
  const plotH = plotB - plotT;

  const getX = (idx: number) =>
    years.length > 1 ? plotL + (idx / (years.length - 1)) * plotW : plotL + plotW / 2;
  const getY1 = (val: number) => plotB - ((val - minY1) / spanY1) * plotH;
  const getY2 = (val: number) => plotB - ((val - minY2) / spanY2) * plotH;

  // Axis Unit Headers
  ctx.fillStyle = pal.accentText;
  ctx.font = '800 11px "Montserrat", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(isDual ? `← ${shortTag1} (${unit})` : `← ${unit}`, plotL, plotT - 20);

  if (isDual && secondaryMetric) {
    ctx.fillStyle = '#D97706';
    ctx.font = '800 11px "Montserrat", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${shortTag2} (${secondaryMetric.unit}) →`, plotR + rightAxisWidth - 8, plotT - 20);
    ctx.textAlign = 'left';
  }

  // Horizontal grid lines + Left Y1 ticks (+ Right Y2 ticks if dual)
  [0, 0.25, 0.5, 0.75, 1].forEach((ratio) => {
    const yPos = plotB - ratio * plotH;
    const tickVal1 = minY1 + ratio * spanY1;
    ctx.save();
    ctx.beginPath();
    ctx.setLineDash([4, 4]);
    ctx.moveTo(plotL, yPos);
    ctx.lineTo(plotR, yPos);
    ctx.strokeStyle = pal.gridLine;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = pal.inkMuted;
    ctx.font = '700 11.5px "Montserrat", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(fmtVal1(tickVal1), plotL - 12, yPos + 4);

    if (isDual && secondaryMetric) {
      const tickVal2 = minY2 + ratio * spanY2;
      ctx.fillStyle = isDark ? '#FBBF24' : '#B45309';
      ctx.font = '700 11px "Montserrat", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(fmtVal2(tickVal2), plotR + 10, yPos + 4);
    }
  });
  ctx.textAlign = 'left';

  // Large centered Gapminder-style subtle year watermark
  ctx.save();
  ctx.fillStyle = isDark ? 'rgba(148, 163, 184, 0.085)' : 'rgba(15, 23, 42, 0.06)';
  ctx.font = '800 156px "Montserrat", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(activeYear, plotL + plotW / 2, plotT + plotH / 2);
  ctx.restore();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // Pre-COVID vs COVID-19 / Post-COVID structural break divider
  if (showCovidBoundary && years.length >= 2) {
    const nums = years.map((y) => parseInt(y, 10));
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

    let dividerX: number | null = null;
    let bandStartX = 0;
    let bandEndX = 0;
    let leftLbl = '';
    let rightLbl = '';

    if (lastPreIdx >= 0 && firstCovidIdx >= 0) {
      dividerX = (getX(lastPreIdx) + getX(firstCovidIdx)) / 2;
      bandStartX = dividerX;
      bandEndX =
        lastPandemicIdx >= 0 && firstPostIdx >= 0
          ? (getX(lastPandemicIdx) + getX(firstPostIdx)) / 2
          : lastPandemicIdx >= 0
          ? getX(lastPandemicIdx)
          : dividerX;
      leftLbl = '← PRA-COVID';
      rightLbl = 'COVID-19 & PASCA-COVID →';
    } else if (lastPandemicIdx >= 0 && firstPostIdx >= 0) {
      dividerX = (getX(lastPandemicIdx) + getX(firstPostIdx)) / 2;
      bandStartX = plotL;
      bandEndX = dividerX;
      leftLbl = '← ERA COVID-19';
      rightLbl = 'PASCA-COVID →';
    }

    if (dividerX !== null) {
      ctx.save();
      if (bandEndX > bandStartX + 4) {
        ctx.fillStyle = isDark
          ? 'rgba(244, 63, 94, 0.065)'
          : 'rgba(225, 29, 72, 0.045)';
        ctx.fillRect(bandStartX, plotT, bandEndX - bandStartX, plotH);
      }
      ctx.beginPath();
      ctx.setLineDash([5, 4]);
      ctx.moveTo(dividerX, plotT - 4);
      ctx.lineTo(dividerX, plotB);
      ctx.strokeStyle = isDark
        ? 'rgba(251, 113, 133, 0.65)'
        : 'rgba(225, 29, 72, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.font = '800 9.5px "Montserrat", sans-serif';
      ctx.fillStyle = pal.inkMuted;
      ctx.textAlign = 'right';
      ctx.fillText(leftLbl, dividerX - 8, plotT + 14);
      ctx.fillStyle = isDark ? '#FB7185' : '#E11D48';
      ctx.textAlign = 'left';
      ctx.fillText(rightLbl, dividerX + 8, plotT + 14);
      ctx.restore();
    }
  }

  // Vertical active-year highlight line
  const activeX = getX(clampedIdx);
  ctx.save();
  ctx.beginPath();
  ctx.setLineDash([5, 5]);
  ctx.moveTo(activeX, plotT - 10);
  ctx.lineTo(activeX, plotB);
  ctx.strokeStyle = pal.accentText;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();

  // X-axis year labels
  years.forEach((yr, idx) => {
    const xPos = getX(idx);
    const isAct = idx === clampedIdx;
    const isDimmed = idx > clampedIdx;
    if (isAct) {
      drawRoundedRect(ctx, xPos - 26, plotB + 12, 52, 24, 8);
      ctx.fillStyle = pal.accent;
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 12px "Montserrat", sans-serif';
    } else {
      ctx.fillStyle = isDimmed ? pal.gridLine : pal.inkMuted;
      ctx.font = '700 12px "Montserrat", sans-serif';
    }
    ctx.textAlign = 'center';
    ctx.fillText(yr, xPos, plotB + 28);
  });
  ctx.textAlign = 'left';

  interface EndLabelItem {
    y: number;
    targetY: number;
    x: number;
    label: string;
    hex: string;
    isPrimary: boolean;
    lineStyle: TrajectoryLineStyle;
    isSecondaryMetric: boolean;
  }
  const endLabels: EndLabelItem[] = [];

  // Draw Indikator 2 curves first (behind primary accent fill) if Dual Mode
  if (isDual && secondaryMetric) {
    const ordered2 = [
      ...secondaryMetric.series.filter((s) => !s.isPrimary),
      ...secondaryMetric.series.filter((s) => s.isPrimary),
    ];
    ordered2.forEach((s) => {
      const pts: { x: number; y: number; val: number; idx: number }[] = [];
      for (let i = 0; i <= clampedIdx; i++) {
        const v = s.values[i];
        if (typeof v === 'number' && Number.isFinite(v)) {
          pts.push({ x: getX(i), y: getY2(v), val: v, idx: i });
        }
      }
      if (pts.length === 0) return;

      if (pts.length > 1) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 0; i < pts.length - 1; i++) {
          const p0 = pts[i];
          const p1 = pts[i + 1];
          const dx = p1.x - p0.x;
          ctx.bezierCurveTo(
            p0.x + dx / 3,
            p0.y,
            p0.x + (2 * dx) / 3,
            p1.y,
            p1.x,
            p1.y
          );
        }
        ctx.strokeStyle = s.hex;
        ctx.lineWidth = s.isPrimary ? 3.4 : 2.3;
        ctx.setLineDash(getCanvasLineDash(secondaryMetric.lineStyle));
        ctx.lineCap = 'round';
        ctx.globalAlpha = 0.88;
        ctx.stroke();
        ctx.restore();
      }

      // Diamond markers for Indikator 2
      pts.forEach((pt, pIdx) => {
        const isLast = pIdx === pts.length - 1;
        const size = isLast ? (s.isPrimary ? 5.2 : 4.2) : 3;
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = isLast ? s.hex : pal.cardBg;
        ctx.fillRect(-size, -size, size * 2, size * 2);
        ctx.strokeStyle = isLast ? pal.cardBg : s.hex;
        ctx.lineWidth = isLast ? 2 : 1.6;
        ctx.strokeRect(-size, -size, size * 2, size * 2);
        ctx.restore();
      });

      const lastPt = pts[pts.length - 1];
      endLabels.push({
        y: lastPt.y,
        targetY: lastPt.y,
        x: lastPt.x,
        label: `${s.shortName} (${shortTag2}) · ${fmtVal2(lastPt.val)} ${secondaryMetric.unit}`,
        hex: s.hex,
        isPrimary: Boolean(s.isPrimary),
        lineStyle: secondaryMetric.lineStyle,
        isSecondaryMetric: true,
      });
    });
  }

  // Draw Indikator 1 curves (non-primary first, primary Kapuas Hulu last on top)
  const orderedSeries = [
    ...series.filter((s) => !s.isPrimary),
    ...series.filter((s) => s.isPrimary),
  ];

  orderedSeries.forEach((s) => {
    const pts: { x: number; y: number; val: number; idx: number }[] = [];
    for (let i = 0; i <= clampedIdx; i++) {
      const v = s.values[i];
      if (typeof v === 'number' && Number.isFinite(v)) {
        pts.push({ x: getX(i), y: getY1(v), val: v, idx: i });
      }
    }
    if (pts.length === 0) return;

    // Area under primary region
    if (s.isPrimary && pts.length > 1) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i];
        const p1 = pts[i + 1];
        const dx = p1.x - p0.x;
        ctx.bezierCurveTo(
          p0.x + dx / 3,
          p0.y,
          p0.x + (2 * dx) / 3,
          p1.y,
          p1.x,
          p1.y
        );
      }
      ctx.lineTo(pts[pts.length - 1].x, plotB);
      ctx.lineTo(pts[0].x, plotB);
      ctx.closePath();
      const grad = ctx.createLinearGradient(0, plotT, 0, plotB);
      grad.addColorStop(0, isDark ? 'rgba(56, 189, 248, 0.22)' : 'rgba(2, 132, 199, 0.16)');
      grad.addColorStop(1, 'rgba(2, 132, 199, 0.01)');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.restore();
    }

    // Smooth curve
    if (pts.length > 1) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i];
        const p1 = pts[i + 1];
        const dx = p1.x - p0.x;
        ctx.bezierCurveTo(
          p0.x + dx / 3,
          p0.y,
          p0.x + (2 * dx) / 3,
          p1.y,
          p1.x,
          p1.y
        );
      }
      ctx.strokeStyle = s.hex;
      ctx.lineWidth = s.isPrimary ? 4.2 : 2.8;
      const dash1 = getCanvasLineDash(lineStyle1);
      if (dash1.length > 0) ctx.setLineDash(dash1);
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();
    }

    // Data point circles
    pts.forEach((pt, pIdx) => {
      const isLast = pIdx === pts.length - 1;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, isLast ? (s.isPrimary ? 6.5 : 5.2) : 3.5, 0, Math.PI * 2);
      ctx.fillStyle = isLast ? s.hex : pal.cardBg;
      ctx.fill();
      ctx.strokeStyle = isLast ? pal.cardBg : s.hex;
      ctx.lineWidth = isLast ? 2.4 : 2;
      ctx.stroke();
    });

    const lastPt = pts[pts.length - 1];
    endLabels.push({
      y: lastPt.y,
      targetY: lastPt.y,
      x: lastPt.x,
      label: isDual
        ? `${s.shortName} (${shortTag1}) · ${fmtVal1(lastPt.val)} ${unit}`
        : `${s.shortName} · ${fmtVal1(lastPt.val)}`,
      hex: s.hex,
      isPrimary: Boolean(s.isPrimary),
      lineStyle: lineStyle1,
      isSecondaryMetric: false,
    });
  });

  // De-overlap right-hand end labels neatly
  endLabels.sort((a, b) => a.targetY - b.targetY);
  const minLabelGap = endLabels.length > 12 ? 17 : 20;
  for (let i = 1; i < endLabels.length; i++) {
    if (endLabels[i].y - endLabels[i - 1].y < minLabelGap) {
      endLabels[i].y = endLabels[i - 1].y + minLabelGap;
    }
  }
  const maxAllowedY = plotB - 4;
  for (let i = endLabels.length - 1; i >= 0; i--) {
    if (endLabels[i].y > maxAllowedY) {
      endLabels[i].y = maxAllowedY;
    }
    if (i > 0 && endLabels[i].y - endLabels[i - 1].y < minLabelGap) {
      endLabels[i - 1].y = endLabels[i].y - minLabelGap;
    }
  }

  const labelStartX = plotR + rightAxisWidth + 14;
  endLabels.forEach((lbl) => {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(lbl.x + 7, lbl.targetY);
    ctx.lineTo(labelStartX - 6, lbl.y);
    ctx.strokeStyle = lbl.hex;
    ctx.globalAlpha = 0.32;
    ctx.lineWidth = 1.1;
    if (lbl.isSecondaryMetric) ctx.setLineDash([3, 3]);
    ctx.stroke();
    ctx.restore();

    let textX = labelStartX;
    if (isDual) {
      // Mini line-style swatch matching indicator 1 vs 2
      ctx.save();
      ctx.beginPath();
      ctx.setLineDash(
        lbl.lineStyle === 'dashed'
          ? [5, 3]
          : lbl.lineStyle === 'dotted'
          ? [2, 2.5]
          : lbl.lineStyle === 'dashdot'
          ? [5, 2, 1.5, 2]
          : []
      );
      ctx.moveTo(labelStartX, lbl.y);
      ctx.lineTo(labelStartX + 18, lbl.y);
      ctx.strokeStyle = lbl.hex;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.restore();
      textX = labelStartX + 24;
    }

    ctx.fillStyle = lbl.hex;
    ctx.font = `${lbl.isPrimary ? '800' : '700'} ${isDual ? '11' : '11.5'}px "Montserrat", sans-serif`;
    ctx.fillText(lbl.label, textX, lbl.y + 4);
  });

  curY += chartBoxH + 26;

  // Ranked Comparison Cards at Active Year
  if (rankedRows.length > 0) {
    ctx.fillStyle = pal.inkPrimary;
    ctx.font = '800 14px "Montserrat", sans-serif';
    ctx.fillText(
      `PERINGKAT CAPAIAN WILAYAH DIPILIH (TAHUN ${activeYear}${
        visibleYears.length > 1 ? ` · RENTANG ${yearRangeLabel}` : ''
      })`,
      padX,
      curY + 16
    );
    curY += 32;

    const colW = (contentW - rankGap * (tableCols - 1)) / tableCols;
    rankedRows.slice(0, 16).forEach((row, idx) => {
      const r = Math.floor(idx / tableCols);
      const c = idx % tableCols;
      const rx = padX + c * (colW + rankGap);
      const ry = curY + r * (rankCardH + rankGap);

      drawRoundedRect(ctx, rx, ry, colW, rankCardH, 14);
      ctx.fillStyle = row.isPrimary ? pal.accentSoftBg : pal.subCardBg;
      ctx.fill();
      ctx.strokeStyle = row.isPrimary ? pal.accentSoftBorder : pal.subCardBorder;
      ctx.lineWidth = row.isPrimary ? 1.8 : 1.1;
      ctx.stroke();

      // Left color stripe
      ctx.fillStyle = row.hex;
      drawRoundedRect(ctx, rx + 10, ry + 14, 4, rankCardH - 28, 2);
      ctx.fill();

      ctx.fillStyle = pal.inkMuted;
      ctx.font = '700 10px "Montserrat", sans-serif';
      ctx.fillText(`#${idx + 1} · ${row.level.toUpperCase()}`, rx + 22, ry + 22);

      ctx.fillStyle = pal.inkPrimary;
      ctx.font = '800 12.5px "Montserrat", sans-serif';
      ctx.fillText(
        splitWrappedLines(ctx, row.shortName, colW - 36, 1)[0] || row.shortName,
        rx + 22,
        ry + 40
      );

      // Indicator 1 explicit short label + symmetric value & YoY delta
      ctx.fillStyle = pal.accentText;
      ctx.font = '800 10.5px "Montserrat", sans-serif';
      ctx.fillText(`● ${shortTag1}`, rx + 22, ry + 58);

      ctx.fillStyle = row.isPrimary ? pal.accentText : pal.inkPrimary;
      ctx.font = '800 15.5px "Montserrat", sans-serif';
      const valStr = `${fmtVal1(row.valAtActive as number)} ${unit}`;
      ctx.fillText(
        splitWrappedLines(ctx, valStr, row.delta !== null ? colW - 86 : colW - 36, 1)[0] || valStr,
        rx + 22,
        ry + 78
      );

      if (row.delta !== null) {
        const sign = row.delta > 0 ? '+' : '';
        const dText = `${sign}${fmtVal1(row.delta)}`;
        const connotation = evaluateChangeConnotation(
          row.delta,
          directionSemantics
        );
        ctx.fillStyle = connotation.isNeutral
          ? pal.neutralBadgeText
          : connotation.isFavorable
          ? pal.favText
          : connotation.isUnfavorable
          ? pal.unfavText
          : pal.inkMuted;
        ctx.font = '700 11px "Montserrat", sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(dText, rx + colW - 14, ry + 78);
        ctx.textAlign = 'left';
      }

      // Indicator 2 explicit short label + symmetric value & YoY delta
      if (isDual && secondaryMetric) {
        ctx.fillStyle = pal.divider;
        ctx.fillRect(rx + 22, ry + 88, colW - 36, 1);

        ctx.fillStyle = isDark ? '#FBBF24' : '#B45309';
        ctx.font = '800 10.5px "Montserrat", sans-serif';
        ctx.fillText(`◆ ${shortTag2}`, rx + 22, ry + 104);

        if (row.secValAtActive !== null) {
          ctx.fillStyle = pal.inkPrimary;
          ctx.font = '800 15.5px "Montserrat", sans-serif';
          const secValStr = `${fmtVal2(row.secValAtActive)} ${secondaryMetric.unit}`;
          ctx.fillText(
            splitWrappedLines(ctx, secValStr, colW - 86, 1)[0] || secValStr,
            rx + 22,
            ry + 125
          );

          if (row.secDelta !== null) {
            const sign2 = row.secDelta > 0 ? '+' : '';
            const dText2 = `${sign2}${fmtVal2(row.secDelta)}`;
            const connotation2 = evaluateChangeConnotation(
              row.secDelta,
              secondaryMetric.directionSemantics
            );
            ctx.fillStyle = connotation2.isNeutral
              ? pal.neutralBadgeText
              : connotation2.isFavorable
              ? pal.favText
              : connotation2.isUnfavorable
              ? pal.unfavText
              : pal.inkMuted;
            ctx.font = '700 11px "Montserrat", sans-serif';
            ctx.textAlign = 'right';
            ctx.fillText(dText2, rx + colW - 14, ry + 125);
            ctx.textAlign = 'left';
          }
        } else {
          ctx.fillStyle = pal.inkMuted;
          ctx.font = '600 11px "Montserrat", sans-serif';
          ctx.fillText('Belum tersedia', rx + 22, ry + 124);
        }
      }
    });

    curY += tableRowsCount * rankCardH + (tableRowsCount - 1) * rankGap + 18;
  }

  // Optional AI Analysis Section
  if (ai && aiLayout) {
    drawAiAnalysisSection(ctx, aiLayout, pal, padX, curY + 8, contentW);
  }

  // Footer
  ctx.fillStyle = pal.divider;
  ctx.fillRect(padX, cardY + cardH - 68, contentW, 1);

  ctx.fillStyle = pal.inkSecondary;
  ctx.font = '600 12px "Montserrat", sans-serif';
  const cleanSource = (sourceNote || 'Publikasi Resmi BPS').replace(/\s+/g, ' ').slice(0, 110);
  ctx.fillText(
    `Sumber: ${cleanSource}${releaseDate ? ` · Rilis ${formatIndonesianDate(releaseDate)}` : ''}`,
    padX,
    cardY + cardH - 42
  );

  ctx.fillStyle = pal.inkMuted;
  ctx.font = '600 11.5px "Montserrat", sans-serif';
  ctx.fillText(`${brandName} — ${subBrand}`, padX, cardY + cardH - 18);

  const safeSlug = indicatorTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 38);
  const dualSuffix = isDual ? '_DualIndikator' : '';
  const link = document.createElement('a');
  link.download = `Blindspot_LabAnalisis_${safeSlug}${dualSuffix}_${activeYear}_${
    isDark ? 'Dark' : 'Light'
  }${ai ? '_AI' : ''}_HD.png`;
  link.href = canvas.toDataURL('image/png', 1.0);
  link.click();
}

export function exportIndicatorsToCsv(
  indicators: StrategicIndicator[],
  regionCode: string
): void {
  const headers = [
    'ID Indikator',
    'Kode Wilayah',
    'Nama Wilayah',
    'Kategori Statistik',
    'Nama Indikator',
    'Nilai Capaian',
    'Satuan',
    'Perubahan Nilai',
    'Satuan Perubahan',
    'Perubahan (%)',
    'Periode',
    'Frekuensi',
    'Tahun',
    'Tanggal Pembaruan',
    'Sumber Rujukan Data',
  ];

  const escapeCsv = (val: string) => `"${String(val ?? '').replace(/"/g, '""')}"`;

  const rows = indicators.map((ind) => [
    escapeCsv(ind.id),
    escapeCsv(ind.region_code),
    escapeCsv(ind.region_name),
    escapeCsv(ind.category),
    escapeCsv(ind.name),
    escapeCsv(ind.value),
    escapeCsv(ind.unit),
    escapeCsv(ind.changes_in_point),
    escapeCsv(ind.changes_unit),
    escapeCsv(ind.changes_in_percent),
    escapeCsv(ind.period),
    escapeCsv(ind.periods),
    escapeCsv(ind.year),
    escapeCsv(formatIndonesianDate(ind.release_date)),
    escapeCsv(ind.notes),
  ]);

  const csvContent =
    '\uFEFF' + [headers.map(escapeCsv).join(';'), ...rows.map((r) => r.join(';'))].join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `Blindspot_${regionCode}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
