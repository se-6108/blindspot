import { DirectionSemantics } from '../types';

const INDONESIAN_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

/**
 * Formats an ISO date string (YYYY-MM-DD) or existing Indonesian date string
 * into the clean editorial format: "15 September 2026".
 */
export function formatIndonesianDate(rawDate?: string): string {
  if (!rawDate) return '-';
  const trimmed = rawDate.trim();

  // Match YYYY-MM-DD
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmed);
  if (isoMatch) {
    const year = isoMatch[1];
    const monthIndex = parseInt(isoMatch[2], 10) - 1;
    const day = parseInt(isoMatch[3], 10);
    if (monthIndex >= 0 && monthIndex < 12 && day >= 1 && day <= 31) {
      return `${day} ${INDONESIAN_MONTHS[monthIndex]} ${year}`;
    }
  }

  // Match DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/.exec(trimmed);
  if (dmyMatch) {
    const day = parseInt(dmyMatch[1], 10);
    const monthIndex = parseInt(dmyMatch[2], 10) - 1;
    const year = dmyMatch[3];
    if (monthIndex >= 0 && monthIndex < 12 && day >= 1 && day <= 31) {
      return `${day} ${INDONESIAN_MONTHS[monthIndex]} ${year}`;
    }
  }

  // Normalize leading zero in already-written Indonesian dates like "09 Desember 2026" -> "9 Desember 2026"
  const indoTextMatch = /^0(\d)\s+([A-Za-z]+)\s+(\d{4})$/.exec(trimmed);
  if (indoTextMatch) {
    return `${indoTextMatch[1]} ${indoTextMatch[2]} ${indoTextMatch[3]}`;
  }

  return trimmed;
}

/**
 * Evaluates whether a numeric change is favorable (good connotation -> Green),
 * unfavorable (bad connotation -> Red), or neutral/informational (Blue-Slate).
 *
 * Examples:
 * - Kemiskinan / Pengangguran / Gini Ratio (`lower_is_better`):
 *   Turun (deltaNum < 0) -> isFavorable = true (GREEN), Naik (deltaNum > 0) -> isUnfavorable = true (RED)
 * - Pertumbuhan Ekonomi / IPM / UHH (`higher_is_better`):
 *   Naik (deltaNum > 0) -> isFavorable = true (GREEN), Turun (deltaNum < 0) -> isUnfavorable = true (RED)
 * - Garis Kemiskinan / Jumlah Penduduk / Harga Acuan (`neutral`):
 *   Always informational Blue-Slate (`isNeutral = true`, `isFavorable = false`, `isUnfavorable = false`)
 */
export function evaluateChangeConnotation(
  deltaNum: number,
  directionSemantics: DirectionSemantics = 'higher_is_better'
): {
  isUp: boolean;
  isDown: boolean;
  isFavorable: boolean;
  isUnfavorable: boolean;
  isNeutral: boolean;
} {
  const isUp = deltaNum > 0;
  const isDown = deltaNum < 0;

  if (directionSemantics === 'neutral') {
    return {
      isUp,
      isDown,
      isFavorable: false,
      isUnfavorable: false,
      isNeutral: true,
    };
  }

  if (directionSemantics === 'lower_is_better') {
    return {
      isUp,
      isDown,
      isFavorable: isDown,
      isUnfavorable: isUp,
      isNeutral: false,
    };
  }

  return {
    isUp,
    isDown,
    isFavorable: isUp,
    isUnfavorable: isDown,
    isNeutral: false,
  };
}
