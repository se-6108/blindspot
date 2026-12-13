import { CATEGORY_THEME_MAP } from '../data/kapuasHulu6108Data';
import {
  AiChartAnalysisResult,
  BrandSettingConfig,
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
    neutralBadgeBg: '#F1F5F9',
    neutralBadgeBorder: '#CBD5E1',
    neutralBadgeText: '#475569',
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
  const years = indicator.historical_years;
  const values = indicator.historical_values;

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
    `TREN HISTORIS (${years[0]}–${years[years.length - 1]})`,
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

  const minVal = values.length > 0 ? Math.min(...values) : 0;
  const maxVal = values.length > 0 ? Math.max(...values) : 1;
  const valRange = maxVal - minVal || 1;

  [0, 0.5, 1].forEach((ratio) => {
    const yPos = plotB - ratio * plotH;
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
    ctx.fillText(labelVal.toFixed(1).replace('.', ','), plotL - 14, yPos + 4);
    ctx.textAlign = 'left';
  });

  const pts = values.map((val, idx) => ({
    x:
      values.length > 1
        ? plotL + (idx / (values.length - 1)) * plotW
        : plotL + plotW / 2,
    y: plotB - ((val - minVal) / valRange) * plotH,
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

  const minIdx = values.indexOf(minVal);
  const maxIdx = values.indexOf(maxVal);

  pts.forEach((pt, idx) => {
    const isLast = idx === pts.length - 1;
    const isFirst = idx === 0;
    const isKeyExtrema = idx === minIdx || idx === maxIdx;
    const shouldShowLabel = pts.length <= 7 || isFirst || isLast || isKeyExtrema;
    const valLabel = pt.val.toString().replace('.', ',');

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

    if (shouldShowLabel) {
      const pillW = Math.max(58, ctx.measureText(valLabel).width + 24);
      const pillH = 24;
      drawRoundedRect(ctx, pt.x - pillW / 2, pt.y - 38, pillW, pillH, 7);
      ctx.fillStyle = isLast ? '#0284C7' : pal.pillBg;
      ctx.fill();
      ctx.strokeStyle = isLast ? '#0284C7' : pal.pillBorder;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = isLast ? '#FFFFFF' : pal.pillText;
      ctx.font = `${isLast ? '800' : '700'} 12.5px "Montserrat", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(valLabel, pt.x, pt.y - 22);
    }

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

/**
 * High-Resolution (2x HiDPI) PNG Export for Eksplorasi Tren (Dual-Axis Time-Series Correlation Canvas)
 * Matches active Light / Dark mode automatically.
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

  const logicalW = 1240;
  const logicalH = 860;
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
  const cardW = logicalW - 72;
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
    ctx.fillText(valLeft.toFixed(1).replace('.', ','), plotL - 14, yPos + 4);

    ctx.fillStyle = pal.teal;
    ctx.textAlign = 'left';
    ctx.fillText(valRight.toFixed(1).replace('.', ','), plotR + 14, yPos + 4);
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

  ptsA.forEach((ptA, idx) => {
    const ptB = ptsB[Math.min(idx, ptsB.length - 1)];
    const isSelected = idx === selectedIdx;
    const showPill =
      ptsA.length <= 7 || idx === 0 || idx === ptsA.length - 1 || isSelected;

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

    if (showPill) {
      const pillW = 58;
      const pillH = 22;
      const verticalDist = ptB ? Math.abs(ptA.y - ptB.y) : 999;
      const aIsHigher = ptB ? ptA.y <= ptB.y : true;
      let labelAY = ptA.y - 30;
      let labelBY = ptB ? ptB.y - 30 : 0;
      if (ptB && verticalDist <= 34) {
        if (aIsHigher) {
          labelAY = ptA.y - 30;
          labelBY = Math.min(plotB - pillH - 4, ptB.y + 10);
        } else {
          labelBY = ptB.y - 30;
          labelAY = Math.min(plotB - pillH - 4, ptA.y + 10);
        }
      }

      drawRoundedRect(ctx, ptA.x - pillW / 2, labelAY, pillW, pillH, 7);
      ctx.fillStyle = isSelected ? '#0284C7' : pal.pillBg;
      ctx.fill();
      ctx.strokeStyle = pal.accentText;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = isSelected ? '#FFFFFF' : pal.accentText;
      ctx.font = '800 12px "Montserrat", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(ptA.val.toString().replace('.', ','), ptA.x, labelAY + 15);

      if (ptB) {
        drawRoundedRect(ctx, ptB.x - pillW / 2, labelBY, pillW, pillH, 7);
        ctx.fillStyle = isSelected ? pal.teal : pal.pillBg;
        ctx.fill();
        ctx.strokeStyle = pal.teal;
        ctx.lineWidth = 1.4;
        ctx.stroke();

        ctx.fillStyle = isSelected ? '#FFFFFF' : pal.teal;
        ctx.font = '800 12px "Montserrat", sans-serif';
        ctx.fillText(ptB.val.toString().replace('.', ','), ptB.x, labelBY + 15);
      }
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
    `${curA ? curA.val.toString().replace('.', ',') : '-'} ${primaryInd.unit}`,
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
    `${curB ? curB.val.toString().replace('.', ',') : '-'} ${secondaryInd.unit}`,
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

  // Footer
  ctx.fillStyle = pal.inkMuted;
  ctx.font = '600 12px "Montserrat", sans-serif';
  ctx.fillText(
    `${brandName} · ${subBrand} · Sumber: ${primaryInd.notes || 'BPS'}`,
    padX,
    cardY + cardH - 20
  );

  const link = document.createElement('a');
  link.download = `Blindspot_Korelasi_${primaryInd.id}_vs_${secondaryInd.id}_${isDark ? 'Dark' : 'Light'}_HD.png`;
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

  const items = indicators.slice(0, 12);
  const cols = 3;
  const rows = Math.max(1, Math.ceil(items.length / cols));
  const cardW = 420;
  const cardH = 236;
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

    // Editorial Left-Accent Value (No Legacy Yellow Pill)
    const valStr = ind.value.replace('.', ',');
    ctx.fillStyle = isDark ? '#38BDF8' : '#0284C7';
    drawRoundedRect(ctx, x + 22, y + 108, 3.5, 40, 1.8);
    ctx.fill();

    ctx.fillStyle = pal.inkPrimary;
    ctx.font = '800 38px "Montserrat", sans-serif';
    const vW = ctx.measureText(valStr).width;
    ctx.fillText(valStr, x + 36, y + 142);

    ctx.fillStyle = pal.inkMuted;
    ctx.font = '600 13px "Montserrat", sans-serif';
    ctx.fillText(ind.unit, x + 36 + vW + 10, y + 140);

    ctx.fillStyle = pal.divider;
    ctx.fillRect(x + 22, y + 166, cardW - 44, 1);

    const primaryDeltaString =
      ind.changes_unit === 'persen'
        ? ind.changes_in_percent
        : ind.changes_in_point;
    const changeNum = parseFloat(primaryDeltaString);
    const { isUp, isDown, isFavorable, isUnfavorable } =
      evaluateChangeConnotation(changeNum, ind.direction_semantics);
    const arrow = isUp ? '▲' : isDown ? '▼' : '•';
    const primaryDelta = `${changeNum > 0 ? '+' : ''}${primaryDeltaString.replace('.', ',')} ${ind.changes_unit}`;

    ctx.fillStyle = isFavorable
      ? pal.favText
      : isUnfavorable
      ? pal.unfavText
      : pal.inkMuted;
    ctx.font = '800 13px "Montserrat", sans-serif';
    ctx.fillText(`${arrow} ${primaryDelta}`, x + 22, y + 190);

    ctx.fillStyle = pal.inkMuted;
    ctx.font = '600 11.5px "Montserrat", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${ind.period} ${ind.year}`, x + cardW - 22, y + 190);
    ctx.textAlign = 'left';

    ctx.fillStyle = pal.inkMuted;
    ctx.font = '500 10.5px "Montserrat", sans-serif';
    ctx.fillText(
      `Diperbarui: ${formatIndonesianDate(ind.release_date)} · ${(ind.notes || 'BPS').slice(0, 34)}`,
      x + 22,
      y + 216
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
