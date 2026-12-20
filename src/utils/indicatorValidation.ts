import { DirectionSemantics } from '../types';

export interface SeriesRowItem {
  year: string;
  value: string;
}

export const STANDARD_PRIMARY_UNITS: { value: string; label: string }[] = [
  { value: 'persen', label: 'persen (%)' },
  { value: 'poin', label: 'poin' },
  { value: 'tahun', label: 'tahun' },
  { value: 'jiwa', label: 'jiwa' },
  { value: 'ribu jiwa', label: 'ribu jiwa' },
  { value: 'ribu ton', label: 'ribu ton' },
  { value: 'ton', label: 'ton' },
  { value: 'Rp/kapita/bulan', label: 'Rp/kapita/bulan' },
  { value: 'Rupiah', label: 'Rupiah' },
  { value: 'ribu Rupiah', label: 'ribu Rupiah' },
  { value: 'juta Rupiah', label: 'juta Rupiah' },
  { value: 'miliar Rupiah', label: 'miliar Rupiah' },
  { value: 'triliun Rupiah', label: 'triliun Rupiah' },
  { value: 'indeks', label: 'indeks' },
  { value: 'hektar', label: 'hektar' },
  { value: 'km', label: 'km' },
  { value: 'unit', label: 'unit' },
];

export const STANDARD_CHANGES_UNITS: { value: string; label: string }[] = [
  { value: 'persen poin', label: 'persen poin' },
  { value: 'poin', label: 'poin' },
  { value: 'persen', label: 'persen (%)' },
  { value: 'tahun', label: 'tahun' },
  { value: 'jiwa', label: 'jiwa' },
  { value: 'ribu jiwa', label: 'ribu jiwa' },
  { value: 'ribu ton', label: 'ribu ton' },
  { value: 'Rp/kapita/bulan', label: 'Rp/kapita/bulan' },
  { value: 'Rupiah', label: 'Rupiah' },
  { value: 'ribu Rupiah', label: 'ribu Rupiah' },
  { value: 'juta Rupiah', label: 'juta Rupiah' },
  { value: 'triliun Rupiah', label: 'triliun Rupiah' },
];

/**
 * Parses a localized numeric token (supports Indonesian "589.450,25" or "6,16",
 * international "589,450.25" or "6.16", currency prefix "Rp", and percent sign "%").
 */
export function parseLocalizedNumber(raw: string): number | null {
  if (!raw) return null;
  let cleaned = raw
    .trim()
    .replace(/^(rp\.?|idr)\s*/i, '')
    .replace(/%$/g, '')
    .replace(/\s+/g, '');

  if (!cleaned || cleaned === '-' || cleaned === '—' || cleaned.toLowerCase() === 'na') {
    return null;
  }

  const hasDot = cleaned.includes('.');
  const hasComma = cleaned.includes(',');

  if (hasDot && hasComma) {
    const lastDot = cleaned.lastIndexOf('.');
    const lastComma = cleaned.lastIndexOf(',');
    if (lastComma > lastDot) {
      // Indonesian style: 1.234.567,89
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      // English style: 1,234,567.89
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (hasComma && !hasDot) {
    const commaCount = (cleaned.match(/,/g) || []).length;
    if (commaCount > 1) {
      cleaned = cleaned.replace(/,/g, '');
    } else {
      const parts = cleaned.split(',');
      // Treat single comma as decimal separator unless exactly 3 digits and looks like thousands (e.g. 589,450)
      if (parts[1].length === 3 && parts[0].replace('-', '').length >= 1 && Number(parts[0]) !== 0) {
        cleaned = `${parts[0]}.${parts[1]}`;
        // Ambiguous: fallback to decimal comma for typical BPS stats unless > 3 digits
        // Wait: "589,450" in Indonesian is 589.45; in English Excel it's 589450.
        // Safer: treat comma followed by 1-2 or 4+ digits as decimal; 3 digits in Indonesian BPS format is usually decimal (e.g. Gini 0,295) OR thousands.
        if (parts[0].replace('-', '').length >= 3 && !/^0/.test(parts[0].replace('-', ''))) {
          // e.g. 589,450 -> likely Rupiah thousands? Keep decimal if small, thousands if >= 100
          cleaned = parts[0] + parts[1];
        } else {
          cleaned = `${parts[0]}.${parts[1]}`;
        }
      } else {
        cleaned = cleaned.replace(',', '.');
      }
    }
  } else if (hasDot && !hasComma) {
    const dotCount = (cleaned.match(/\./g) || []).length;
    if (dotCount > 1) {
      // Indonesian thousands separator: 1.234.567
      cleaned = cleaned.replace(/\./g, '');
    } else {
      const parts = cleaned.split('.');
      // e.g. 589.450 (Rupiah thousands in BPS Indonesia) -> 589450
      if (
        parts[1].length === 3 &&
        parts[0].replace('-', '').length >= 3 &&
        !/^0/.test(parts[0].replace('-', ''))
      ) {
        cleaned = parts[0] + parts[1];
      }
    }
  }

  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

/**
 * Formats a parsed number cleanly for storage in historical_values and value strings
 * while preserving integer Rupiah or up to 4 meaningful decimal digits.
 */
export function formatCleanNumberString(num: number): string {
  if (!Number.isFinite(num)) return '';
  if (Math.abs(num) >= 1000 && Number.isInteger(num)) {
    return String(num);
  }
  const rounded = Number(num.toFixed(4));
  if (Number.isInteger(rounded)) return String(rounded);
  // Keep at least 2 decimals for compact decimal ratios like 6.16 or 0.295
  const rawStr = String(rounded);
  const decPart = rawStr.split('.')[1] || '';
  if (decPart.length === 1) return rounded.toFixed(2);
  return rawStr;
}

/**
 * Smartly parses pasted Excel/Google Sheets 2-column text into { year, value } rows.
 * Supports tab-delimited, semicolon-delimited, comma-delimited, or multi-space columns.
 * Automatically ignores header lines like "Tahun\tNilai".
 */
export function parseExcelSeriesPaste(rawText: string): {
  rows: SeriesRowItem[];
  skippedLines: string[];
} {
  const lines = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const rowMap = new Map<string, string>();
  const skippedLines: string[] = [];

  for (const line of lines) {
    let parts: string[] = [];
    if (line.includes('\t')) {
      parts = line.split('\t').map((p) => p.trim()).filter(Boolean);
    } else if (line.includes(';')) {
      parts = line.split(';').map((p) => p.trim()).filter(Boolean);
    } else if (/\s{2,}/.test(line)) {
      parts = line.split(/\s{2,}/).map((p) => p.trim()).filter(Boolean);
    } else if (/^\d{4}\s+[-+\d.,%Rp\s]+$/i.test(line)) {
      const m = /^(\d{4})\s+(.+)$/.exec(line);
      if (m) parts = [m[1], m[2].trim()];
    } else if (line.includes(',')) {
      const firstComma = line.indexOf(',');
      const left = line.slice(0, firstComma).trim();
      const right = line.slice(firstComma + 1).trim();
      if (/^\d{4}$/.test(left)) {
        parts = [left, right];
      }
    }

    if (parts.length < 2) {
      // Ignore obvious header rows silently
      if (!/(tahun|year|periode|nilai|value|angka)/i.test(line)) {
        skippedLines.push(line);
      }
      continue;
    }

    const yearMatch = /\b((?:19|20)\d{2})\b/.exec(parts[0]);
    const valCandidate = parts[1];
    const parsedNum = parseLocalizedNumber(valCandidate);

    if (!yearMatch || parsedNum === null) {
      if (!/(tahun|year|periode|nilai|value|angka)/i.test(line)) {
        skippedLines.push(line);
      }
      continue;
    }

    rowMap.set(yearMatch[1], formatCleanNumberString(parsedNum));
  }

  const rows: SeriesRowItem[] = Array.from(rowMap.entries())
    .sort((a, b) => Number(a[0]) - Number(b[0]))
    .map(([year, value]) => ({ year, value }));

  return { rows, skippedLines };
}

/**
 * Infers whether an indicator typically has a neutral/contextual interpretation
 * (such as Garis Kemiskinan, Jumlah Penduduk, Kepadatan, Upah Minimum, dll.).
 */
export function inferSuggestedDirectionSemantics(
  indicatorName: string
): DirectionSemantics | null {
  const lower = indicatorName.toLowerCase();
  if (
    /garis kemiskinan|jumlah penduduk|kepadatan penduduk|rasio jenis kelamin|sex ratio|angka beban ketergantungan|dependency ratio|upah minimum|umk|ump|harga|kurs|nilai tukar|penduduk usia kerja|angkatan kerja|luas wilayah|pengeluaran makanan|pengeluaran bukan makanan/i.test(
      lower
    )
  ) {
    return 'neutral';
  }
  if (
    /kemiskinan|pengangguran|tpt|gini|ketimpangan|inflasi|stunting|kematian|putus sekolah|buta huruf|p1|p2|kedalaman kemiskinan|keparahan kemiskinan/i.test(
      lower
    )
  ) {
    return 'lower_is_better';
  }
  return null;
}

/**
 * Evaluates plausibility of custom/standard unit paired with entered numeric values.
 * Returns non-blocking warning messages so admins can double-check suspicious inputs
 * without blocking legitimate BPS edge cases.
 */
export function checkUnitValuePlausibility(
  unit: string,
  values: number[],
  indicatorName = ''
): string[] {
  const warnings: string[] = [];
  const trimmedUnit = unit.trim();
  const unitLower = trimmedUnit.toLowerCase();
  const nameLower = indicatorName.toLowerCase();

  if (!trimmedUnit) {
    return warnings;
  }

  // Unit formatting checks
  if (/^\d+$/.test(trimmedUnit)) {
    warnings.push(
      `Satuan "${trimmedUnit}" hanya berisi angka. Pastikan mencantumkan nama satuan (mis. persen, Rupiah, jiwa, indeks).`
    );
  }
  if (/<[^>]+>/.test(trimmedUnit)) {
    warnings.push('Satuan tidak boleh mengandung tag HTML.');
  }
  if (trimmedUnit.length > 36) {
    warnings.push(
      'Teks satuan cukup panjang (lebih dari 36 karakter), pertimbangkan bentuk singkat agar label grafik tetap rapi.'
    );
  }

  const validNums = values.filter((v) => typeof v === 'number' && Number.isFinite(v));
  if (validNums.length === 0) {
    return warnings;
  }

  const maxAbs = Math.max(...validNums.map((v) => Math.abs(v)));
  const maxVal = Math.max(...validNums);
  const minVal = Math.min(...validNums);

  const isGrowthOrInflation =
    /pertumbuhan|laju|inflasi|deflasi|perubahan|delta|yoy/i.test(nameLower);

  // Percent checks
  if (unitLower === 'persen' || unitLower === '%' || unitLower === 'persen (%)') {
    if (maxAbs > 100 && !isGrowthOrInflation) {
      warnings.push(
        `Nilai mencapai ${maxVal.toLocaleString('id-ID')} pada satuan "${trimmedUnit}". Untuk persentase non-pertumbuhan, angka lazimnya berada di rentang 0–100.`
      );
    }
    if (minVal < 0 && !isGrowthOrInflation) {
      warnings.push(
        `Terdapat nilai negatif (${minVal.toLocaleString('id-ID')}) pada satuan "${trimmedUnit}". Pastikan memang indikator laju/pertumbuhan atau koreksi tanda minus.`
      );
    }
  }

  // Gini / Index ratio checks
  if (/gini|rasio|ratio/.test(nameLower) && unitLower === 'poin' && maxVal > 1) {
    warnings.push(
      `Rasio Gini/ketimpangan biasanya berada di rentang 0–1. Cek apakah nilai ${maxVal.toLocaleString('id-ID')} salah koma desimal.`
    );
  }

  // IPM / UHH / Age checks
  if (/ipm|indeks pembangunan manusia/.test(nameLower) && (maxVal > 100 || minVal < 20)) {
    warnings.push(
      `Nilai IPM umumnya berada pada skala 40–100 poin. Periksa kembali angka ${minVal.toLocaleString('id-ID')}–${maxVal.toLocaleString('id-ID')}.`
    );
  }
  if (/harapan hidup|uhh|lama sekolah|rls|hls/.test(nameLower) && (maxVal > 100 || minVal < 0)) {
    warnings.push(
      `Satuan "${trimmedUnit}" untuk indikator usia/lama sekolah lazimnya berada di rentang 0–100 tahun.`
    );
  }

  // Population / Count checks
  if (/^(jiwa|ribu jiwa|orang|unit|hektar|ton|ribu ton)$/.test(unitLower) && minVal < 0) {
    warnings.push(
      `Satuan jumlah "${trimmedUnit}" bernilai negatif (${minVal.toLocaleString('id-ID')}). Pastikan tidak ada salah ketik tanda minus.`
    );
  }

  // Rupiah scale sanity checks
  if (/rp\/kapita\/bulan|rupiah\/kapita\/bulan/.test(unitLower) && maxVal > 0 && maxVal < 10000) {
    warnings.push(
      `Nilai "${maxVal.toLocaleString('id-ID')} ${trimmedUnit}" tampak terlalu kecil untuk Rupiah per kapita/bulan (biasanya ratusan ribu Rupiah). Cek apakah data dalam satuan "ribu Rupiah".`
    );
  }
  if (/triliun/.test(unitLower) && maxVal > 100000) {
    warnings.push(
      `Nilai ${maxVal.toLocaleString('id-ID')} sangat besar untuk satuan "${trimmedUnit}". Pastikan tidak tertukar dengan satuan miliar atau juta Rupiah.`
    );
  }
  if (/garis kemiskinan/.test(nameLower) && unitLower === 'rupiah' && maxVal > 0 && maxVal < 50000) {
    warnings.push(
      `Garis Kemiskinan biasanya berkisar ratusan ribu Rupiah per kapita per bulan (mis. 500.000–800.000). Pastikan satuannya benar.`
    );
  }

  return warnings;
}

export function getDirectionSemanticsLabel(
  direction: DirectionSemantics | undefined
): string {
  if (direction === 'lower_is_better') return 'Semakin rendah semakin baik';
  if (direction === 'neutral') return 'Netral (angka referensi / kontekstual)';
  return 'Semakin tinggi semakin baik';
}
