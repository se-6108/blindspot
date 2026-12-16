import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarRange,
  Check,
  CheckCircle2,
  Database,
  ExternalLink,
  Globe,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  INITIAL_REGIONS,
  MultiRegionMetricDataset,
  REGION_COLOR_PALETTE,
} from '../data/kapuasHulu6108Data';
import { ScrapedStagingItem, StrategicIndicator } from '../types';
import { apiFetch } from '../lib/apiClient';
import { BpsApiExplorerPanel } from './BpsApiExplorerPanel';
import { CustomDropdown, DropdownOption } from './CustomDropdown';

interface AdminScrapeWorkbenchProps {
  isAdmin: boolean;
  indicators: StrategicIndicator[];
  benchmarkMetrics: MultiRegionMetricDataset[];
  initialStatId?: string;
  onApplyUpdates: (
    statisticId: string,
    updatedRegionValues: Record<string, number>,
    updatedRegionDeltas: Record<string, number>,
    sourceNote: string,
    releaseDate: string,
    targetYear: string,
    updatedYearlyByRegion?: Record<string, Record<string, number>>
  ) => Promise<void> | void;
  onResetBenchmarks: () => void;
  onJumpToNewIndicatorScrape: () => void;
}

type AuditFilterTab = 'all' | 'high' | 'warning' | 'unavailable';
type PeriodMode = 'single' | 'range';
const SCRAPE_CUSTOM_KEYWORD_STORAGE_KEY = 'blindspot_scrape_custom_keywords_v1';

function highlightNumberInSnippet(snippet: string, valueStr: string): React.ReactNode {
  if (!snippet) return <span className="italic text-neutral-400">Tidak ada cuplikan teks.</span>;
  const cleanVal = valueStr.trim();
  if (!cleanVal) return snippet;

  const commaVal = cleanVal.replace('.', ',');
  const dotVal = cleanVal.replace(',', '.');
  const patterns = Array.from(new Set([cleanVal, commaVal, dotVal]))
    .filter(Boolean)
    .map((v) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

  if (patterns.length === 0) return snippet;
  const regex = new RegExp(`(${patterns.join('|')})`, 'g');
  const parts = snippet.split(regex);

  return parts.map((part, i) =>
    part === cleanVal || part === commaVal || part === dotVal ? (
      <mark
        key={i}
        className="px-1 py-0.5 rounded bg-sky-100 dark:bg-sky-900/80 text-sky-900 dark:text-sky-100 font-mono-tabular font-extrabold"
      >
        {part}
      </mark>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    )
  );
}

function buildYearList(mode: PeriodMode, singleYr: string, startYr: string, endYr: string): string[] {
  if (mode === 'single') {
    const clean = singleYr.trim();
    return /^\d{4}$/.test(clean) ? [clean] : ['2026'];
  }
  const s = parseInt(startYr, 10);
  const e = parseInt(endYr, 10);
  if (Number.isNaN(s) || Number.isNaN(e) || s < 2000 || e < 2000) {
    return ['2022', '2023', '2024', '2025', '2026'];
  }
  const lo = Math.min(s, e);
  const hi = Math.max(s, e);
  const years: string[] = [];
  for (let y = lo; y <= hi && years.length < 15; y++) {
    years.push(String(y));
  }
  return years.length > 0 ? years : ['2026'];
}

export const AdminScrapeWorkbench: React.FC<AdminScrapeWorkbenchProps> = ({
  isAdmin,
  indicators,
  benchmarkMetrics,
  initialStatId,
  onApplyUpdates,
  onResetBenchmarks,
  onJumpToNewIndicatorScrape,
}) => {
  // Build unified list of scrapeable targets strictly synchronized with active DB indicators
  const scrapeTargets = useMemo(() => {
    const benchmarkByStatId = new Map(
      benchmarkMetrics.map((m) => [m.statistic_id, m])
    );
    const headlineIndicators = indicators.filter(
      (ind) => ind.default_theme !== 'benchmark_region'
    );
    const activeStatIds = new Set(headlineIndicators.map((ind) => ind.statistic_id));
    const seen = new Set<string>();
    const list: {
      statistic_id: string;
      title: string;
      unit: string;
      decimals: number;
      releaseDate: string;
      sourceNote: string;
      latestYear: string;
      regionValues: Record<string, number>;
      regionYoYDelta: Record<string, number>;
      regionYearlyValues: Record<string, Record<string, number>>;
      dbRegionCodes: string[];
      isMultiRegion: boolean;
    }[] = [];

    // 1. Prioritize active indicators that also have multi-region benchmark matrices
    benchmarkMetrics.forEach((m) => {
      if (activeStatIds.size > 0 && !activeStatIds.has(m.statistic_id)) return;
      seen.add(m.statistic_id);
      const nextVals = { ...m.regionValues };
      const nextDeltas = { ...m.regionYoYDelta };
      const baseYear = m.latestYear || '2025';
      const prevYrNum = parseInt(baseYear, 10) - 1;
      const byRegionYearly: Record<string, Record<string, number>> = {};

      Object.entries(m.regionValues).forEach(([regCode, val]) => {
        if (!byRegionYearly[regCode]) byRegionYearly[regCode] = {};
        byRegionYearly[regCode][baseYear] = val;
        const d = m.regionYoYDelta[regCode];
        if (typeof d === 'number' && Number.isFinite(d) && prevYrNum >= 2000) {
          byRegionYearly[regCode][String(prevYrNum)] = Number(
            (val - d).toFixed(m.decimals)
          );
        }
      });

      if (m.regionYearlyValues) {
        Object.entries(m.regionYearlyValues).forEach(([yr, regMap]) => {
          if (!/^\d{4}$/.test(yr)) return;
          Object.entries(regMap || {}).forEach(([regCode, val]) => {
            if (typeof val !== 'number' || Number.isNaN(val)) return;
            if (!byRegionYearly[regCode]) byRegionYearly[regCode] = {};
            byRegionYearly[regCode][yr] = val;
          });
        });
      }

      let newestDetectedYear = baseYear;
      const dbCodes = new Set<string>();
      indicators.forEach((ind) => {
        if (ind.statistic_id === m.statistic_id) {
          dbCodes.add(ind.region_code);
          if (!byRegionYearly[ind.region_code]) byRegionYearly[ind.region_code] = {};
          for (let i = 0; i < ind.historical_years.length; i++) {
            const hy = String(ind.historical_years[i] || '').trim();
            const hv = Number(ind.historical_values[i]);
            if (/^\d{4}$/.test(hy) && Number.isFinite(hv)) {
              byRegionYearly[ind.region_code][hy] = hv;
              if (hy > newestDetectedYear) newestDetectedYear = hy;
            }
          }
          const pv = parseFloat(ind.value);
          if (!Number.isNaN(pv)) {
            nextVals[ind.region_code] = pv;
            if (/^\d{4}$/.test(ind.year)) {
              byRegionYearly[ind.region_code][ind.year] = pv;
              if (ind.year > newestDetectedYear) newestDetectedYear = ind.year;
            }
          }
          const pd = parseFloat(ind.changes_in_point);
          if (!Number.isNaN(pd)) nextDeltas[ind.region_code] = pd;
        }
      });

      list.push({
        statistic_id: m.statistic_id,
        title: m.title,
        unit: m.unit,
        decimals: m.decimals,
        releaseDate: m.releaseDate,
        sourceNote: m.sourceNote,
        latestYear: newestDetectedYear,
        regionValues: nextVals,
        regionYoYDelta: nextDeltas,
        regionYearlyValues: byRegionYearly,
        dbRegionCodes: Array.from(dbCodes),
        isMultiRegion: true,
      });
    });

    // 2. Include ALL remaining active headline indicators from database (so dropdown matches Kelola Indikator 100%)
    headlineIndicators.forEach((ind) => {
      if (seen.has(ind.statistic_id)) return;
      seen.add(ind.statistic_id);
      const matchingInds = indicators.filter((i) => i.statistic_id === ind.statistic_id);
      const regVals: Record<string, number> = {};
      const regDeltas: Record<string, number> = {};
      const byRegionYearly: Record<string, Record<string, number>> = {};
      const dbCodes = new Set<string>();
      let newestYr = ind.year || '2025';

      // Prefer Kapuas Hulu (6108) record as primary display title if available
      const primaryRecord =
        matchingInds.find((m) => m.region_code === '6108') || matchingInds[0] || ind;

      matchingInds.forEach((mi) => {
        dbCodes.add(mi.region_code);
        const val = parseFloat(mi.value);
        const delta = parseFloat(mi.changes_in_point);
        if (!Number.isNaN(val)) regVals[mi.region_code] = val;
        if (!Number.isNaN(delta)) regDeltas[mi.region_code] = delta;
        if (!byRegionYearly[mi.region_code]) byRegionYearly[mi.region_code] = {};
        for (let i = 0; i < mi.historical_years.length; i++) {
          const hy = String(mi.historical_years[i] || '').trim();
          const hv = Number(mi.historical_values[i]);
          if (/^\d{4}$/.test(hy) && Number.isFinite(hv)) {
            byRegionYearly[mi.region_code][hy] = hv;
            if (hy > newestYr) newestYr = hy;
          }
        }
        if (/^\d{4}$/.test(mi.year) && !Number.isNaN(val)) {
          byRegionYearly[mi.region_code][mi.year] = val;
          if (mi.year > newestYr) newestYr = mi.year;
        }
      });

      const bm = benchmarkByStatId.get(ind.statistic_id);
      list.push({
        statistic_id: ind.statistic_id,
        title: primaryRecord.name,
        unit: primaryRecord.unit,
        decimals: bm?.decimals ?? 2,
        releaseDate: primaryRecord.release_date,
        sourceNote: primaryRecord.notes,
        latestYear: newestYr,
        regionValues: regVals,
        regionYoYDelta: regDeltas,
        regionYearlyValues: byRegionYearly,
        dbRegionCodes: Array.from(dbCodes),
        isMultiRegion: dbCodes.size > 1,
      });
    });

    return list;
  }, [benchmarkMetrics, indicators]);

  const indicatorSelectOptions: DropdownOption[] = useMemo(
    () =>
      scrapeTargets.map((t) => {
        const levels: string[] = [];
        if (t.dbRegionCodes.includes('6108')) levels.push('Kapuas Hulu');
        if (t.dbRegionCodes.includes('6100')) levels.push('Kalbar');
        if (t.dbRegionCodes.includes('0000')) levels.push('Nasional');
        const extraCount = Object.keys(t.regionYearlyValues).filter(
          (c) => !['6108', '6100', '0000'].includes(c)
        ).length;
        const levelSummary =
          levels.length > 0
            ? `Di DB: ${levels.join(' · ')}${
                extraCount > 0 ? ` + ${extraCount} Kab/Kota` : ''
              }`
            : 'Belum ada di DB';
        return {
          value: t.statistic_id,
          label: `${t.title} (${t.unit})`,
          sublabel: levelSummary,
        };
      }),
    [scrapeTargets]
  );

  const scopeOptions: DropdownOption[] = useMemo(
    () => [
      {
        value: 'core3',
        label: '3 Level Utama (KH, Kalbar, RI)',
        sublabel: 'Kab. Kapuas Hulu (6108), Prov. Kalbar (6100), Nasional (0000)',
      },
      {
        value: 'kalbar16',
        label: 'Semua 16 Wilayah',
        sublabel: '14 Kab/Kota Kalbar + Provinsi + Nasional',
      },
    ],
    []
  );

  const [selectedStatId, setSelectedStatId] = useState<string>(
    initialStatId || scrapeTargets[0]?.statistic_id || 'stat_sos_kemiskinan_persen'
  );
  const [periodMode, setPeriodMode] = useState<PeriodMode>('range');
  const [targetYear, setTargetYear] = useState<string>('2026');
  const [startYear, setStartYear] = useState<string>('2022');
  const [endYear, setEndYear] = useState<string>('2026');
  const [customKeywordsByStatId, setCustomKeywordsByStatId] = useState<
    Record<string, string>
  >(() => {
    try {
      const raw = window.localStorage.getItem(SCRAPE_CUSTOM_KEYWORD_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return {};
  });
  const [scopeMode, setScopeMode] = useState<'core3' | 'kalbar16'>('core3');
  const [isScraping, setIsScraping] = useState<boolean>(false);
  const [scrapeStageLabel, setScrapeStageLabel] = useState<string>('');
  const [scrapeSummary, setScrapeSummary] = useState<string>('');
  const [globalWarning, setGlobalWarning] = useState<string>('');
  const [scrapeError, setScrapeError] = useState<string>('');
  const [groundingLinks, setGroundingLinks] = useState<
    { title: string; url: string }[]
  >([]);
  const [stagingRows, setStagingRows] = useState<ScrapedStagingItem[]>([]);
  const [auditFilter, setAuditFilter] = useState<AuditFilterTab>('all');
  const [yearFilter, setYearFilter] = useState<string>('ALL');
  const [hasScrapedOnce, setHasScrapedOnce] = useState<boolean>(false);
  const [showBpsExplorer, setShowBpsExplorer] = useState<boolean>(false);
  const [isApplying, setIsApplying] = useState<boolean>(false);
  const [commitSuccessMsg, setCommitSuccessMsg] = useState<string>('');

  useEffect(() => {
    if (initialStatId) {
      setSelectedStatId(initialStatId);
    }
  }, [initialStatId]);

  const activeTarget = useMemo(
    () =>
      scrapeTargets.find((t) => t.statistic_id === selectedStatId) ||
      scrapeTargets[0],
    [scrapeTargets, selectedStatId]
  );

  const activeStatKey = activeTarget?.statistic_id || selectedStatId;
  const customQuery = customKeywordsByStatId[activeStatKey] ?? '';

  const setCustomQuery = (nextVal: string) => {
    setCustomKeywordsByStatId((prev) => {
      const next = { ...prev };
      if (nextVal.trim() === '' && nextVal === '') {
        delete next[activeStatKey];
      } else {
        next[activeStatKey] = nextVal;
      }
      try {
        window.localStorage.setItem(
          SCRAPE_CUSTOM_KEYWORD_STORAGE_KEY,
          JSON.stringify(next)
        );
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const effectiveYears = useMemo(
    () => buildYearList(periodMode, targetYear, startYear, endYear),
    [periodMode, targetYear, startYear, endYear]
  );

  const periodRangeLabel = useMemo(() => {
    if (effectiveYears.length === 1) return effectiveYears[0];
    return `${effectiveYears[0]}–${effectiveYears[effectiveYears.length - 1]}`;
  }, [effectiveYears]);

  // Load accurate per-year baseline preview whenever indicator, scope, or selected years change
  const loadBaselinePreview = (
    target = activeTarget,
    mode = scopeMode,
    years = effectiveYears
  ) => {
    if (!target) return;
    const regionPool =
      mode === 'core3'
        ? INITIAL_REGIONS.filter((r) => ['6108', '6100', '0000'].includes(r.code))
        : INITIAL_REGIONS;

    const rows: ScrapedStagingItem[] = [];
    regionPool.forEach((reg) => {
      const regYearlyMap = target.regionYearlyValues[reg.code] || {};
      years.forEach((yr) => {
        const val = regYearlyMap[yr];
        const prevYrVal = regYearlyMap[String(parseInt(yr, 10) - 1)];
        const valStr = val !== undefined ? val.toFixed(target.decimals) : '';
        const deltaStr =
          val !== undefined && prevYrVal !== undefined
            ? (val - prevYrVal).toFixed(target.decimals)
            : '0.00';

        rows.push({
          id: `${target.statistic_id}_${reg.code}_${yr}`,
          region_code: reg.code,
          region_name: reg.name,
          statistic_id: target.statistic_id,
          indicator_name: target.title,
          previous_value: valStr,
          value: valStr,
          unit: target.unit,
          year: yr,
          matched_year: valStr ? yr : '',
          period: 'Tahunan',
          changes_in_point: deltaStr,
          changes_in_percent: '0.00',
          release_date: target.releaseDate,
          source_reference: target.sourceNote,
          source_url: 'https://kapuashulukab.bps.go.id',
          evidence_snippet: valStr
            ? `Tersimpan di database untuk tahun ${yr}. Klik "Scrape BPS" untuk mengecek pembaruan resmi BPS, atau ubah angka langsung di kolom Nilai Scrape.`
            : `Belum ada data tahun ${yr} di database untuk wilayah ini. Klik "Scrape BPS" untuk mengambil nilai resmi BPS tahun ${yr}.`,
          domain_trust: 'none',
          availability_status: 'available',
          confidence_score: 0,
          confidence_level: 'low',
          anomaly_flag: false,
          warning_message: '',
          verification_note: valStr
            ? `Data tersimpan di DB (Tahun ${yr})`
            : `Tahun ${yr} belum tersimpan di DB`,
          selected: false,
        });
      });
    });

    setStagingRows(rows);
    setHasScrapedOnce(false);
    setYearFilter('ALL');
    setGlobalWarning('');
    setScrapeSummary('');
    setScrapeError('');
    setCommitSuccessMsg('');
  };

  useEffect(() => {
    loadBaselinePreview(activeTarget, scopeMode, effectiveYears);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedStatId, scopeMode, periodMode, targetYear, startYear, endYear]);

  const handleRunBpsScraper = async () => {
    if (!activeTarget) return;
    setIsScraping(true);
    setScrapeError('');
    setGlobalWarning('');
    setCommitSuccessMsg('');
    setScrapeStageLabel(
      effectiveYears.length > 1
        ? `Mengambil seri tahun ${periodRangeLabel} dari Web API Resmi BPS...`
        : `Mencari publikasi resmi BPS untuk tahun ${periodRangeLabel}...`
    );

    const regionPool =
      scopeMode === 'core3'
        ? INITIAL_REGIONS.filter((r) => ['6108', '6100', '0000'].includes(r.code))
        : INITIAL_REGIONS;

    try {
      const latestSelectedYear = effectiveYears[effectiveYears.length - 1] || '2026';
      const targetRegions = regionPool.map((r) => {
        const yearlyMap = activeTarget.regionYearlyValues[r.code] || {};
        const curVal = yearlyMap[latestSelectedYear] ?? activeTarget.regionValues[r.code];
        const prevYrVal = yearlyMap[String(parseInt(latestSelectedYear, 10) - 1)];
        return {
          code: r.code,
          name: r.name,
          currentValue: curVal !== undefined ? curVal : null,
          previousValue: prevYrVal !== undefined ? prevYrVal : null,
          yearlyValues: yearlyMap,
        };
      });

      const timer = window.setTimeout(() => {
        setScrapeStageLabel('Mengaudit kesesuaian per tahun & skor keyakinan tiap baris...');
      }, 2800);

      const res = await apiFetch('/api/ai/scrape-data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          statisticId: activeTarget.statistic_id,
          indicatorName: activeTarget.title,
          unit: activeTarget.unit,
          targetYear: latestSelectedYear,
          targetYears: effectiveYears,
          regions: targetRegions,
          customQuery: customQuery.trim(),
        }),
      });
      window.clearTimeout(timer);

      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Gagal menjalankan Scraper BPS.');
      }

      const mappedRows: ScrapedStagingItem[] = (data.items || []).map((item: any) => {
        const rowYr = String(item.year || latestSelectedYear);
        return {
          id: `${activeTarget.statistic_id}_${item.region_code}_${rowYr}`,
          region_code: String(item.region_code),
          region_name: String(item.region_name),
          statistic_id: activeTarget.statistic_id,
          indicator_name: activeTarget.title,
          previous_value: String(item.previous_value ?? ''),
          value: String(item.value ?? ''),
          unit: String(item.unit || activeTarget.unit),
          year: rowYr,
          matched_year: String(item.matched_year || ''),
          period: String(item.period || 'Tahunan'),
          changes_in_point: String(item.changes_in_point || '0.00'),
          changes_in_percent: String(item.changes_in_percent || '0.00'),
          release_date: String(item.release_date || activeTarget.releaseDate),
          source_reference: String(item.source_reference || activeTarget.sourceNote),
          source_url: String(item.source_url || 'https://kapuashulukab.bps.go.id'),
          evidence_snippet: String(item.evidence_snippet || ''),
          domain_trust: item.domain_trust || 'none',
          availability_status: item.availability_status || 'unverified',
          confidence_score: Number(item.confidence_score) || 0,
          confidence_level: item.confidence_level || 'low',
          anomaly_flag: Boolean(item.anomaly_flag),
          warning_message: String(item.warning_message || ''),
          latest_available_year: item.latest_available_year || '',
          latest_available_value: item.latest_available_value || '',
          manually_corrected: false,
          verification_note: String(item.verification_note || ''),
          selected: Boolean(item.selected),
        };
      });

      setStagingRows(mappedRows);
      setHasScrapedOnce(true);
      setScrapeSummary(data.scrapeSummary || '');
      setGlobalWarning(data.globalWarning || '');
      setGroundingLinks(Array.isArray(data.groundingSources) ? data.groundingSources : []);
      setAuditFilter('all');
      setYearFilter('ALL');
    } catch (err: any) {
      setScrapeError(
        err?.message || 'Terjadi kendala saat menghubungi mesin scrape BPS.'
      );
    } finally {
      setIsScraping(false);
      setScrapeStageLabel('');
    }
  };

  const handleEditRowValue = (rowId: string, nextValue: string) => {
    setStagingRows((prev) =>
      prev.map((row) => {
        if (row.id !== rowId) return row;
        const parsedNew = parseFloat(nextValue.replace(',', '.'));
        const parsedPrev = parseFloat(row.previous_value.replace(',', '.'));
        let nextDelta = row.changes_in_point;
        let nextPct = row.changes_in_percent;
        if (!Number.isNaN(parsedNew) && !Number.isNaN(parsedPrev)) {
          const diff = parsedNew - parsedPrev;
          nextDelta = diff.toFixed(2);
          if (parsedPrev !== 0) {
            nextPct = ((diff / Math.abs(parsedPrev)) * 100).toFixed(2);
          }
        }
        return {
          ...row,
          value: nextValue,
          changes_in_point: nextDelta,
          changes_in_percent: nextPct,
          manually_corrected: true,
          selected: !Number.isNaN(parsedNew),
        };
      })
    );
  };

  const handleUpdateField = (
    rowId: string,
    field: keyof ScrapedStagingItem,
    val: string | boolean
  ) => {
    setStagingRows((prev) =>
      prev.map((r) => (r.id === rowId ? { ...r, [field]: val } : r))
    );
  };

  const distinctRowYears = useMemo(() => {
    const yrs = Array.from(new Set(stagingRows.map((r) => r.year))).sort();
    return yrs;
  }, [stagingRows]);

  const counts = useMemo(() => {
    const high = stagingRows.filter(
      (r) => r.confidence_level === 'high' && !r.anomaly_flag
    ).length;
    const warning = stagingRows.filter(
      (r) =>
        r.availability_status !== 'not_released_yet' &&
        (r.confidence_level === 'medium' ||
          r.confidence_level === 'low' ||
          r.anomaly_flag)
    ).length;
    const unavailable = stagingRows.filter(
      (r) => r.availability_status === 'not_released_yet'
    ).length;
    return { total: stagingRows.length, high, warning, unavailable };
  }, [stagingRows]);

  const visibleRows = useMemo(() => {
    let rows = stagingRows;
    if (yearFilter !== 'ALL') {
      rows = rows.filter((r) => r.year === yearFilter);
    }
    if (!hasScrapedOnce || auditFilter === 'all') return rows;
    if (auditFilter === 'high') {
      return rows.filter((r) => r.confidence_level === 'high' && !r.anomaly_flag);
    }
    if (auditFilter === 'warning') {
      return rows.filter(
        (r) =>
          r.availability_status !== 'not_released_yet' &&
          (r.confidence_level === 'medium' ||
            r.confidence_level === 'low' ||
            r.anomaly_flag)
      );
    }
    return rows.filter((r) => r.availability_status === 'not_released_yet');
  }, [stagingRows, auditFilter, yearFilter, hasScrapedOnce]);

  const selectedRows = useMemo(
    () =>
      stagingRows.filter(
        (r) =>
          r.selected &&
          r.value.trim() !== '' &&
          !Number.isNaN(parseFloat(r.value.replace(',', '.')))
      ),
    [stagingRows]
  );

  const handleBulkSelect = (mode: 'verified' | 'visible' | 'none') => {
    const visibleIds = new Set(visibleRows.map((r) => r.id));
    setStagingRows((prev) =>
      prev.map((row) => {
        if (mode === 'none') return { ...row, selected: false };
        const hasNumber =
          row.value.trim() !== '' &&
          !Number.isNaN(parseFloat(row.value.replace(',', '.')));
        if (!hasNumber) return { ...row, selected: false };
        if (mode === 'verified') {
          return {
            ...row,
            selected:
              row.availability_status === 'available' &&
              row.confidence_level === 'high' &&
              !row.anomaly_flag,
          };
        }
        // 'visible' selects all valid rows in current year/status filter
        if (visibleIds.has(row.id)) {
          return { ...row, selected: true };
        }
        return row;
      })
    );
  };

  const handleCommitSelected = async () => {
    if (!activeTarget || selectedRows.length === 0) return;
    setIsApplying(true);
    setCommitSuccessMsg('');
    try {
      const updatedYearlyByRegion: Record<string, Record<string, number>> = {};
      const updatedValues: Record<string, number> = {};
      const updatedDeltas: Record<string, number> = {};
      const latestYearByRegion: Record<string, string> = {};
      let latestSource = activeTarget.sourceNote;
      let latestRelease = activeTarget.releaseDate;
      let maxSelectedYear = effectiveYears[effectiveYears.length - 1] || '2026';

      selectedRows.forEach((row) => {
        const nv = parseFloat(row.value.replace(',', '.'));
        const nd = parseFloat(row.changes_in_point.replace(',', '.'));
        if (Number.isNaN(nv)) return;

        if (!updatedYearlyByRegion[row.region_code]) {
          updatedYearlyByRegion[row.region_code] = {};
        }
        updatedYearlyByRegion[row.region_code][row.year] = nv;

        if (
          !latestYearByRegion[row.region_code] ||
          row.year >= latestYearByRegion[row.region_code]
        ) {
          latestYearByRegion[row.region_code] = row.year;
          updatedValues[row.region_code] = nv;
          if (!Number.isNaN(nd)) updatedDeltas[row.region_code] = nd;
        }
        if (row.year > maxSelectedYear) maxSelectedYear = row.year;
        if (row.source_reference) latestSource = row.source_reference;
        if (row.release_date) latestRelease = row.release_date;
      });

      const affectedYears = Array.from(new Set(selectedRows.map((r) => r.year))).sort();
      const affectedRegions = new Set(selectedRows.map((r) => r.region_code)).size;

      await onApplyUpdates(
        activeTarget.statistic_id,
        updatedValues,
        updatedDeltas,
        latestSource,
        latestRelease,
        maxSelectedYear,
        updatedYearlyByRegion
      );

      setCommitSuccessMsg(
        `${selectedRows.length} data (${affectedRegions} wilayah × tahun ${affectedYears.join(', ')}) berhasil disimpan per tahun ke database & disinkronkan ke grafik.`
      );
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Workbench Header & Controls */}
      <div className="bg-white dark:bg-[#111827] border border-neutral-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-neutral-200/80 dark:border-slate-800">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-[#141414] dark:text-white">
              Pusat Scrape &amp; Verifikasi Per-Tahun Resmi BPS
            </h3>
            <p className="text-xs text-neutral-500 dark:text-slate-400 mt-0.5">
              Setiap tahun tersimpan terpisah di database. Anda dapat scrape satu tahun tertentu atau rentang multi-tahun (mis. 2022–2026), membandingkan persis dengan nilai DB tahun yang sama, lalu memilih tahun mana saja yang ingin diperbarui.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowBpsExplorer((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold border transition-colors cursor-pointer whitespace-nowrap ${
                showBpsExplorer
                  ? 'text-white bg-emerald-700 border-emerald-700 hover:bg-emerald-800'
                  : 'text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/50'
              }`}
            >
              <Database className="w-3.5 h-3.5" />
              <span>{showBpsExplorer ? 'Tutup Katalog Web API BPS' : 'Katalog Web API BPS'}</span>
            </button>

            <button
              type="button"
              onClick={onJumpToNewIndicatorScrape}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold text-[#0284C7] dark:text-sky-300 bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 hover:bg-sky-100 dark:hover:bg-sky-900/60 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Indikator Baru</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onResetBenchmarks();
                setCommitSuccessMsg(
                  'Matriks perbandingan 16 wilayah dikembalikan ke angka baseline resmi BPS.'
                );
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-neutral-600 dark:text-slate-300 bg-neutral-100 dark:bg-slate-800 hover:bg-neutral-200 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Baseline</span>
            </button>
          </div>
        </div>

        {showBpsExplorer && (
          <BpsApiExplorerPanel
            defaultDomain="6108"
            defaultTargetYear={effectiveYears[effectiveYears.length - 1] || '2026'}
          />
        )}

        {/* Scrape Parameter Inputs (Non-sticky, clean rounded dropdowns matching active DB indicators) */}
        <div className="space-y-3.5">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
            <div className="md:col-span-5">
              <label className="block text-xs font-extrabold text-neutral-800 dark:text-slate-200 mb-1.5">
                Pilih Indikator ({scrapeTargets.length} aktif di DB)
              </label>
              <CustomDropdown
                value={activeTarget?.statistic_id || selectedStatId}
                options={indicatorSelectOptions}
                onChange={(val) => setSelectedStatId(val)}
                ariaLabel="Pilih Indikator untuk Scrape BPS"
                icon={<Database className="w-3.5 h-3.5 text-[#0284C7]" />}
                className="w-full"
                menuWidthClass="w-full min-w-[300px]"
              />
            </div>

            <div className="md:col-span-4">
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-extrabold text-neutral-800 dark:text-slate-200 flex items-center gap-1">
                  <CalendarRange className="w-3.5 h-3.5 text-[#0284C7]" />
                  <span>Periode Tahun</span>
                </label>
                <div className="inline-flex rounded-lg bg-neutral-100 dark:bg-slate-800 p-0.5 text-[10px] font-extrabold">
                  <button
                    type="button"
                    onClick={() => setPeriodMode('single')}
                    className={`px-2 py-0.5 rounded-md cursor-pointer transition-colors ${
                      periodMode === 'single'
                        ? 'bg-white dark:bg-slate-900 text-[#0284C7] shadow-2xs'
                        : 'text-neutral-500 dark:text-slate-400'
                    }`}
                  >
                    1 Tahun
                  </button>
                  <button
                    type="button"
                    onClick={() => setPeriodMode('range')}
                    className={`px-2 py-0.5 rounded-md cursor-pointer transition-colors ${
                      periodMode === 'range'
                        ? 'bg-white dark:bg-slate-900 text-[#0284C7] shadow-2xs'
                        : 'text-neutral-500 dark:text-slate-400'
                    }`}
                  >
                    Multi-Tahun
                  </button>
                </div>
              </div>

              {periodMode === 'single' ? (
                <input
                  type="text"
                  maxLength={4}
                  value={targetYear}
                  onChange={(e) => setTargetYear(e.target.value.replace(/[^\d]/g, ''))}
                  placeholder="2026"
                  className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-neutral-300 dark:border-slate-700 text-xs sm:text-sm font-mono-tabular font-extrabold text-[#141414] dark:text-white focus:outline-none focus:border-[#0284C7]"
                />
              ) : (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    maxLength={4}
                    value={startYear}
                    onChange={(e) => setStartYear(e.target.value.replace(/[^\d]/g, ''))}
                    placeholder="2022"
                    className="w-full px-2.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-neutral-300 dark:border-slate-700 text-xs sm:text-sm font-mono-tabular font-extrabold text-[#141414] dark:text-white text-center focus:outline-none focus:border-[#0284C7]"
                  />
                  <span className="text-xs font-bold text-neutral-400">s/d</span>
                  <input
                    type="text"
                    maxLength={4}
                    value={endYear}
                    onChange={(e) => setEndYear(e.target.value.replace(/[^\d]/g, ''))}
                    placeholder="2026"
                    className="w-full px-2.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-neutral-300 dark:border-slate-700 text-xs sm:text-sm font-mono-tabular font-extrabold text-[#141414] dark:text-white text-center focus:outline-none focus:border-[#0284C7]"
                  />
                </div>
              )}
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-extrabold text-neutral-800 dark:text-slate-200 mb-1.5">
                Cakupan Wilayah
              </label>
              <CustomDropdown
                value={scopeMode}
                options={scopeOptions}
                onChange={(val) => setScopeMode(val as 'core3' | 'kalbar16')}
                ariaLabel="Pilih Cakupan Wilayah Scrape"
                className="w-full"
                menuWidthClass="w-full min-w-[260px]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-start">
            <div className="md:col-span-9 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-extrabold text-neutral-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-[#0284C7]" />
                  <span>Kata Kunci Kustom Pencarian BPS (Web API &amp; Situs BPS)</span>
                </label>
                {customQuery.trim() && (
                  <button
                    type="button"
                    onClick={() => setCustomQuery('')}
                    className="text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                  >
                    Reset ke nama DB
                  </button>
                )}
              </div>
              <input
                type="text"
                value={customQuery}
                onChange={(e) => setCustomQuery(e.target.value)}
                placeholder={`Opsional — isi jika istilah di Web API/situs BPS berbeda dari "${activeTarget?.title || 'nama DB'}", mis. Garis Kemiskinan`}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-neutral-300 dark:border-slate-700 text-xs sm:text-sm font-semibold text-[#141414] dark:text-white focus:outline-none focus:border-[#0284C7]"
              />
              <p className="text-[11px] text-neutral-500 dark:text-slate-400">
                {customQuery.trim() ? (
                  <>
                    Aktif memprioritaskan kata kunci{' '}
                    <strong className="text-[#0284C7] dark:text-sky-400">
                      &ldquo;{customQuery.trim()}&rdquo;
                    </strong>{' '}
                    untuk Web API BPS &amp; situs bps.go.id (tersimpan otomatis per indikator).
                  </>
                ) : (
                  <>
                    Kosong = memakai istilah default DB:{' '}
                    <strong className="text-neutral-700 dark:text-slate-200">
                      &ldquo;{activeTarget?.title || ''}&rdquo;
                    </strong>
                    . Isi kolom ini bila judul tabel di Web API atau situs BPS berbeda.
                  </>
                )}
              </p>
            </div>

            <div className="md:col-span-3 md:pt-5">
              <button
                type="button"
                onClick={handleRunBpsScraper}
                disabled={isScraping}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold text-white bg-[#0284C7] hover:bg-sky-700 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
              >
                {isScraping ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Memeriksa...</span>
                  </>
                ) : (
                  <>
                    <Search className="w-4 h-4" />
                    <span>Scrape {periodRangeLabel}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Quick Year & Range Presets */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-neutral-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-1.5">
            <span>Preset cepat:</span>
            {(
              [
                { label: '2022–2026', mode: 'range', start: '2022', end: '2026' },
                { label: '2021–2025', mode: 'range', start: '2021', end: '2025' },
                { label: '2024–2026', mode: 'range', start: '2024', end: '2026' },
                { label: '2026 saja', mode: 'single', yr: '2026' },
                { label: '2025 saja', mode: 'single', yr: '2025' },
                { label: '2024 saja', mode: 'single', yr: '2024' },
              ] as const
            ).map((preset) => {
              const isActive =
                preset.mode === 'single'
                  ? periodMode === 'single' && targetYear === preset.yr
                  : periodMode === 'range' &&
                    startYear === preset.start &&
                    endYear === preset.end;

              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    if (preset.mode === 'single') {
                      setPeriodMode('single');
                      setTargetYear(preset.yr);
                    } else {
                      setPeriodMode('range');
                      setStartYear(preset.start);
                      setEndYear(preset.end);
                    }
                  }}
                  className={`px-2.5 py-1 rounded-lg font-mono-tabular font-bold transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#141414] dark:bg-sky-600 text-white'
                      : 'bg-neutral-100 dark:bg-slate-800 text-neutral-700 dark:text-slate-300 hover:bg-neutral-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
          {isScraping && scrapeStageLabel && (
            <span className="font-semibold text-[#0284C7] dark:text-sky-400">
              {scrapeStageLabel}
            </span>
          )}
        </div>

        {/* Live Data Availability & Leveling Status Strip for Selected Indicator */}
        {activeTarget && (
          <div className="rounded-xl bg-[#F8FAFC] dark:bg-slate-900/90 border border-neutral-200/90 dark:border-slate-800 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-neutral-600 dark:text-slate-300">
                Status Ketersediaan Level di Database — {activeTarget.title}
              </span>
              <span className="text-[11px] text-neutral-500 dark:text-slate-400">
                Level yang belum ada di DB akan <strong>otomatis dibuatkan kartu &amp; disimpan ke Supabase</strong> saat Anda klik Terapkan.
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
              {(
                [
                  { code: '6108', label: 'Kab. Kapuas Hulu (6108)', level: 'Kabupaten' },
                  { code: '6100', label: 'Prov. Kalbar (6100)', level: 'Provinsi' },
                  { code: '0000', label: 'Nasional (0000)', level: 'Nasional' },
                ] as const
              ).map((lvl) => {
                const inDb = activeTarget.dbRegionCodes.includes(lvl.code);
                const yrs = Object.keys(
                  activeTarget.regionYearlyValues[lvl.code] || {}
                ).sort();
                const yearSpan =
                  yrs.length > 1
                    ? `${yrs[0]}–${yrs[yrs.length - 1]}`
                    : yrs[0] || '';
                return (
                  <div
                    key={lvl.code}
                    className={`rounded-xl px-3 py-2 border flex items-center justify-between gap-2 ${
                      inDb
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/80'
                        : 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/80'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-extrabold text-[#141414] dark:text-white truncate">
                        {lvl.label}
                      </div>
                      <div
                        className={`text-[11px] font-semibold ${
                          inDb
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : 'text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {inDb
                          ? `Ada di DB (${yearSpan || 'Aktif'}) → Update`
                          : 'Belum ada → Otomatis dibuat'}
                      </div>
                    </div>
                  </div>
                );
              })}

              {(() => {
                const dbOtherCount = activeTarget.dbRegionCodes.filter(
                  (c) => !['6108', '6100', '0000'].includes(c)
                ).length;
                const chartOtherCount = Object.keys(
                  activeTarget.regionYearlyValues
                ).filter((c) => !['6108', '6100', '0000'].includes(c)).length;
                return (
                  <div
                    className={`rounded-xl px-3 py-2 border ${
                      dbOtherCount > 0
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/80'
                        : 'bg-white dark:bg-[#111827] border-neutral-200 dark:border-slate-700'
                    }`}
                  >
                    <div className="font-extrabold text-[#141414] dark:text-white">
                      13 Kab/Kota Kalbar Lainnya
                    </div>
                    <div
                      className={`text-[11px] font-semibold ${
                        dbOtherCount > 0
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : 'text-neutral-500 dark:text-slate-400'
                      }`}
                    >
                      {dbOtherCount}/13 permanen di Supabase DB · {chartOtherCount}/13 di grafik
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        )}
      </div>

      {/* Prominent Global Warning Banner (Unreleased Year or Low Confidence) */}
      {globalWarning && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs sm:text-sm">
            <div className="font-extrabold text-amber-950 dark:text-amber-200">
              Peringatan Ketersediaan &amp; Akurasi Data ({periodRangeLabel})
            </div>
            <p className="text-amber-900 dark:text-amber-200/90 leading-relaxed">
              {globalWarning}
            </p>
          </div>
        </div>
      )}

      {scrapeError && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-xs sm:text-sm font-bold text-rose-800 dark:text-rose-200">
          {scrapeError}
        </div>
      )}

      {commitSuccessMsg && (
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 flex items-center gap-2.5 text-xs sm:text-sm font-bold text-emerald-800 dark:text-emerald-200">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{commitSuccessMsg}</span>
        </div>
      )}

      {/* Verification Summary & Filter Bar */}
      <div className="bg-white dark:bg-[#111827] border border-neutral-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 bg-[#F8FAFC] dark:bg-slate-900 border-b border-neutral-200 dark:border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-neutral-600 dark:text-slate-300">
              {scrapeSummary ? (
                <span className="font-semibold text-[#141414] dark:text-white">
                  {scrapeSummary}
                </span>
              ) : (
                <span>
                  Menampilkan data tersimpan per tahun untuk{' '}
                  <strong>{activeTarget?.title}</strong> periode{' '}
                  <strong className="font-mono-tabular">{periodRangeLabel}</strong>. Klik{' '}
                  <strong>Scrape {periodRangeLabel}</strong> untuk mencocokkan dengan Web API BPS.
                </span>
              )}
            </div>

            {hasScrapedOnce && (
              <div className="flex flex-wrap items-center gap-1 p-1 bg-neutral-200/70 dark:bg-slate-800 rounded-xl text-xs font-bold">
                {(
                  [
                    { id: 'all', label: `Semua (${counts.total})` },
                    { id: 'high', label: `Tinggi >=90% (${counts.high})` },
                    { id: 'warning', label: `Perlu Cek (${counts.warning})` },
                    { id: 'unavailable', label: `Belum Rilis (${counts.unavailable})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setAuditFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      auditFilter === tab.id
                        ? 'bg-white dark:bg-slate-900 text-[#141414] dark:text-white shadow-2xs'
                        : 'text-neutral-600 dark:text-slate-400 hover:text-[#141414] dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Year Filter Bar + Quick Bulk Select Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {distinctRowYears.length > 1 ? (
              <div className="flex flex-wrap items-center gap-1 text-[11px] font-bold">
                <span className="text-neutral-500 dark:text-slate-400 mr-1">
                  Filter Tahun:
                </span>
                <button
                  type="button"
                  onClick={() => setYearFilter('ALL')}
                  className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                    yearFilter === 'ALL'
                      ? 'bg-[#0284C7] text-white'
                      : 'bg-white dark:bg-slate-800 border border-neutral-200 dark:border-slate-700 text-neutral-600 dark:text-slate-300'
                  }`}
                >
                  Semua ({distinctRowYears.length} thn)
                </button>
                {distinctRowYears.map((yr) => (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => setYearFilter(yr)}
                    className={`px-2.5 py-1 rounded-lg font-mono-tabular cursor-pointer transition-colors ${
                      yearFilter === yr
                        ? 'bg-[#0284C7] text-white'
                        : 'bg-white dark:bg-slate-800 border border-neutral-200 dark:border-slate-700 text-neutral-600 dark:text-slate-300'
                    }`}
                  >
                    {yr}
                  </button>
                ))}
              </div>
            ) : (
              <span className="text-[11px] text-neutral-500 dark:text-slate-400">
                Kolom <strong>Di DB</strong> menampilkan nilai persis pada tahun yang dipilih agar tidak tertukar dengan tahun lain.
              </span>
            )}

            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
              {hasScrapedOnce && (
                <button
                  type="button"
                  onClick={() => handleBulkSelect('verified')}
                  className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 cursor-pointer"
                >
                  Pilih Terverifikasi &gt;=90%
                </button>
              )}
              <button
                type="button"
                onClick={() => handleBulkSelect('visible')}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 text-neutral-700 dark:text-slate-200 border border-neutral-200 dark:border-slate-700 hover:border-[#0284C7] cursor-pointer"
              >
                Pilih Tampilan Ini
              </button>
              <button
                type="button"
                onClick={() => handleBulkSelect('none')}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 text-neutral-500 dark:text-slate-400 border border-neutral-200 dark:border-slate-700 hover:text-neutral-800 cursor-pointer"
              >
                Batal Pilih
              </button>
            </div>
          </div>

          {groundingLinks.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-neutral-500 dark:text-slate-400">
              <span>Sumber terkonfirmasi:</span>
              {groundingLinks.slice(0, 3).map((link, idx) => (
                <a
                  key={idx}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#0284C7] dark:text-sky-400 font-bold hover:underline"
                >
                  <Globe className="w-3 h-3 shrink-0" />
                  <span className="truncate max-w-[180px]">{link.title}</span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
              ))}
            </div>
          )}
        </div>

        {/* Audit Comparison Table (Per Region × Per Year) */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-neutral-100/80 dark:bg-slate-800/80 border-b border-neutral-200 dark:border-slate-700 text-[11px] font-extrabold text-neutral-600 dark:text-slate-300">
                <th className="py-3 pl-4 pr-2 w-10 text-center">Pilih</th>
                <th className="py-3 px-3">Wilayah</th>
                <th className="py-3 px-2 text-center">Tahun</th>
                <th className="py-3 px-3 text-right">Di DB (Thn tsb)</th>
                <th className="py-3 px-3">Nilai Scrape</th>
                <th className="py-3 px-3 text-right">YoY / Selisih</th>
                <th className="py-3 px-3">Status &amp; Akurasi</th>
                <th className="py-3 pl-3 pr-4 min-w-[260px]">Bukti Kutipan &amp; Sumber BPS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200/70 dark:divide-slate-800">
              {visibleRows.map((row) => {
                const pal = REGION_COLOR_PALETTE[row.region_code];
                const isUnavailable =
                  hasScrapedOnce && row.availability_status === 'not_released_yet';
                const isLow =
                  hasScrapedOnce &&
                  !isUnavailable &&
                  (row.confidence_level === 'low' || row.anomaly_flag);
                const isMedium =
                  hasScrapedOnce &&
                  !isUnavailable &&
                  !isLow &&
                  row.confidence_level === 'medium';
                const isHigh =
                  hasScrapedOnce &&
                  !isUnavailable &&
                  !row.anomaly_flag &&
                  row.confidence_level === 'high';

                const parsedDb = parseFloat(row.previous_value.replace(',', '.'));
                const parsedNew = parseFloat(row.value.replace(',', '.'));
                const isChangedFromDb =
                  hasScrapedOnce &&
                  !Number.isNaN(parsedNew) &&
                  (Number.isNaN(parsedDb) || Math.abs(parsedNew - parsedDb) > 0.0001);

                return (
                  <tr
                    key={row.id}
                    className={`align-top transition-colors ${
                      isUnavailable
                        ? 'bg-rose-50/40 dark:bg-rose-950/15'
                        : isLow
                        ? 'bg-amber-50/40 dark:bg-amber-950/15'
                        : 'odd:bg-white even:bg-neutral-50/50 dark:odd:bg-[#111827] dark:even:bg-slate-900/40'
                    }`}
                  >
                    <td className="py-3 pl-4 pr-2 text-center">
                      <input
                        type="checkbox"
                        checked={row.selected}
                        disabled={row.value.trim() === ''}
                        onChange={(e) =>
                          handleUpdateField(row.id, 'selected', e.target.checked)
                        }
                        title={
                          row.value.trim() === ''
                            ? 'Isi angka terlebih dahulu sebelum mencentang'
                            : `Centang untuk memperbarui data ${row.region_name} tahun ${row.year}`
                        }
                        className="accent-[#0284C7] cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed mt-1"
                      />
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="font-extrabold text-[#141414] dark:text-white flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: pal?.hex || '#0284C7' }}
                        />
                        <span>{row.region_name}</span>
                      </div>
                      <div className="flex items-center gap-1.5 mt-1 pl-4">
                        <span className="text-[10px] font-mono-tabular text-neutral-400 dark:text-slate-500">
                          {row.region_code}
                        </span>
                        {row.region_code === '6108' ? (
                          <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-sky-50 dark:bg-sky-950/60 text-[#0284C7] dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                            Kartu Utama DB + Semua Grafik
                          </span>
                        ) : row.region_code === '6100' || row.region_code === '0000' ? (
                          <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                            DB Pembanding + Semua Grafik
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                            DB Pembanding (Supabase) + Grafik
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-3 px-2 text-center whitespace-nowrap">
                      <span className="inline-block px-2 py-0.5 rounded-md bg-neutral-100 dark:bg-slate-800 border border-neutral-200 dark:border-slate-700 font-mono-tabular font-extrabold text-xs text-[#141414] dark:text-white">
                        {row.year}
                      </span>
                    </td>

                    <td className="py-3 px-3 text-right font-mono-tabular text-neutral-600 dark:text-slate-400 whitespace-nowrap">
                      {row.previous_value ? (
                        <span>
                          {row.previous_value.replace('.', ',')} {row.unit}
                        </span>
                      ) : (
                        <span className="italic text-[11px] text-neutral-400 dark:text-slate-500">
                          Belum ada
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={row.value}
                          onChange={(e) => handleEditRowValue(row.id, e.target.value)}
                          placeholder={isUnavailable ? 'Belum rilis' : '0.00'}
                          className={`w-24 px-2.5 py-1.5 rounded-lg border font-mono-tabular font-extrabold text-xs focus:outline-none focus:border-[#0284C7] ${
                            isUnavailable
                              ? 'bg-white dark:bg-slate-900 border-rose-300 dark:border-rose-800 text-[#141414] dark:text-white placeholder:text-rose-400'
                              : isHigh
                              ? 'bg-emerald-50/60 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-[#141414] dark:text-white'
                              : 'bg-white dark:bg-slate-900 border-neutral-300 dark:border-slate-700 text-[#141414] dark:text-white'
                          }`}
                        />
                        <span className="text-[11px] text-neutral-500 dark:text-slate-400">
                          {row.unit}
                        </span>
                      </div>
                      {isChangedFromDb && (
                        <div className="text-[10px] font-bold text-[#0284C7] dark:text-sky-400 mt-1">
                          {row.previous_value
                            ? 'Akan mengganti nilai DB tahun ini'
                            : 'Tahun baru ditambahkan ke DB'}
                        </div>
                      )}
                      {isUnavailable &&
                        row.latest_available_year &&
                        row.latest_available_value && (
                          <div className="text-[11px] text-neutral-500 dark:text-slate-400 mt-1 font-mono-tabular">
                            Rilis terakhir ({row.latest_available_year}):{' '}
                            <strong>{row.latest_available_value}</strong>
                          </div>
                        )}
                    </td>

                    <td className="py-3 px-3 text-right font-mono-tabular font-bold text-neutral-700 dark:text-slate-300 whitespace-nowrap">
                      {row.value.trim() !== '' ? (
                        <span>
                          {parseFloat(row.changes_in_point) > 0 ? '+' : ''}
                          {row.changes_in_point.replace('.', ',')}
                        </span>
                      ) : (
                        <span className="text-neutral-400">-</span>
                      )}
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      {!hasScrapedOnce ? (
                        <span className="text-neutral-500 dark:text-slate-400 font-semibold">
                          {row.previous_value ? 'Tersimpan di DB' : 'Kosong di DB'}
                        </span>
                      ) : row.manually_corrected ? (
                        <div className="inline-flex items-center gap-1.5 text-sky-700 dark:text-sky-300 font-extrabold">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Dikoreksi Admin</span>
                        </div>
                      ) : isUnavailable ? (
                        <div className="inline-flex items-center gap-1.5 text-rose-700 dark:text-rose-300 font-extrabold">
                          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                          <span>Belum Dirilis ({row.year})</span>
                        </div>
                      ) : isHigh ? (
                        <div className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 font-extrabold font-mono-tabular">
                          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                          <span>Tinggi · {row.confidence_score}%</span>
                        </div>
                      ) : isMedium ? (
                        <div className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-300 font-extrabold font-mono-tabular">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>Sedang · {row.confidence_score}%</span>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1.5 text-rose-700 dark:text-rose-300 font-extrabold font-mono-tabular">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {row.anomaly_flag ? 'Anomali' : 'Rendah'} ·{' '}
                            {row.confidence_score}%
                          </span>
                        </div>
                      )}

                      {hasScrapedOnce && (
                        <div className="text-[11px] text-neutral-500 dark:text-slate-400 mt-0.5">
                          {row.domain_trust === 'official_bps'
                            ? 'Web API / Domain Resmi BPS'
                            : row.domain_trust === 'official_gov'
                            ? 'Domain Pemerintah (.go.id)'
                            : row.domain_trust === 'secondary'
                            ? 'Portal Sekunder'
                            : 'Tanpa domain terkonfirmasi'}
                        </div>
                      )}
                    </td>

                    <td className="py-3 pl-3 pr-4 space-y-1.5">
                      <p className="text-neutral-700 dark:text-slate-300 leading-relaxed">
                        {highlightNumberInSnippet(row.evidence_snippet, row.value)}
                      </p>

                      {row.warning_message && (
                        <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                          Peringatan: {row.warning_message}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-neutral-500 dark:text-slate-400">
                        <span className="truncate max-w-[220px]">
                          {row.source_reference}
                        </span>
                        <span aria-hidden="true">·</span>
                        <a
                          href={row.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-bold text-[#0284C7] dark:text-sky-400 hover:underline whitespace-nowrap"
                        >
                          <span>Buka Sumber</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {visibleRows.length === 0 && (
                <tr>
                  <td
                    colSpan={8}
                    className="py-8 text-center text-neutral-500 dark:text-slate-400"
                  >
                    Tidak ada baris data pada filter tahun/status ini.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Commit Footer */}
        <div className="px-5 py-4 bg-[#F8FAFC] dark:bg-slate-900 border-t border-neutral-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-neutral-600 dark:text-slate-300">
            {!isAdmin ? (
              <span className="font-bold text-rose-700 dark:text-rose-300">
                Masuk sebagai Admin terverifikasi di atas untuk menyimpan hasil verifikasi per tahun ke database Supabase.
              </span>
            ) : (
              <span>
                <strong>{selectedRows.length}</strong> dari {stagingRows.length} baris (wilayah × tahun) terpilih siap diperbarui ke seri historis &amp; grafik.
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={!isAdmin || isApplying || selectedRows.length === 0}
            onClick={handleCommitSelected}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>
              {isApplying
                ? 'Menyimpan ke Cloud...'
                : `Simpan ${selectedRows.length} Data Terpilih`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
