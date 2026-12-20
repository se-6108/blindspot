import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  ExternalLink,
  FileText,
  RefreshCw,
  Search,
  Table2,
  X,
} from 'lucide-react';
import { INITIAL_REGIONS } from '../data/kapuasHulu6108Data';
import {
  BpsDecodedSeriesRow,
  BpsPressReleaseItem,
  BpsStrategicIndicatorItem,
  BpsVariableDataResponse,
  BpsVariableItem,
  NewIndicatorScrapeResult,
} from '../types';
import { apiFetch } from '../lib/apiClient';
import { isSupabaseConfigured } from '../lib/supabase';
import { inferSuggestedDirectionSemantics } from '../utils/indicatorValidation';
import { CustomDropdown } from './CustomDropdown';

interface BpsApiExplorerPanelProps {
  defaultDomain?: string;
  defaultTargetYear?: string;
  compact?: boolean;
  onSelectAsNewIndicator?: (result: NewIndicatorScrapeResult) => void;
}

type BpsModelTab = 'var' | 'indicators' | 'pressrelease';

export const BpsApiExplorerPanel: React.FC<BpsApiExplorerPanelProps> = ({
  defaultDomain = '6108',
  defaultTargetYear = '2025',
  compact = false,
  onSelectAsNewIndicator,
}) => {
  const [apiConfigured, setApiConfigured] = useState<boolean | null>(null);
  const [statusError, setStatusError] = useState<string>('');
  const [isCheckingStatus, setIsCheckingStatus] = useState<boolean>(false);
  const [domain, setDomain] = useState<string>(defaultDomain);
  const [modelTab, setModelTab] = useState<BpsModelTab>('var');
  const [keyword, setKeyword] = useState<string>('');
  const [targetYear, setTargetYear] = useState<string>(defaultTargetYear);
  const [page, setPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [varItems, setVarItems] = useState<BpsVariableItem[]>([]);
  const [indItems, setIndItems] = useState<BpsStrategicIndicatorItem[]>([]);
  const [brsItems, setBrsItems] = useState<BpsPressReleaseItem[]>([]);
  const [hasSearched, setHasSearched] = useState<boolean>(false);

  const [isDecodingVar, setIsDecodingVar] = useState<boolean>(false);
  const [decodedTable, setDecodedTable] = useState<BpsVariableDataResponse | null>(null);
  const [selectedTurvar, setSelectedTurvar] = useState<string>('ALL');

  useEffect(() => {
    setDomain(defaultDomain);
  }, [defaultDomain]);

  const checkBpsApiStatus = async () => {
    setIsCheckingStatus(true);
    setStatusError('');
    try {
      const res = await apiFetch('/api/bps/status');
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setApiConfigured(null);
        setStatusError(
          data?.error ||
            `Gagal memeriksa status Web API BPS (HTTP ${res.status}). Pastikan Anda login sebagai Admin dan Edge Function bps-proxy sudah ter-deploy.`
        );
        return;
      }
      setApiConfigured(Boolean(data?.configured));
    } catch {
      setApiConfigured(null);
      const currentOrigin =
        typeof window !== 'undefined' ? window.location.origin : '';
      setStatusError(
        isSupabaseConfigured
          ? `Tidak dapat terhubung ke Edge Function bps-proxy di Supabase dari domain ${currentOrigin} (CORS/jaringan). Pastikan workflow "Deploy Supabase Edge Functions" di GitHub Actions sudah dijalankan ulang dan hijau.`
          : 'Tidak dapat terhubung ke server lokal untuk memeriksa status Web API BPS.'
      );
    } finally {
      setIsCheckingStatus(false);
    }
  };

  useEffect(() => {
    checkBpsApiStatus();
  }, []);

  const regionObj =
    INITIAL_REGIONS.find((r) => r.code === domain) || {
      code: domain,
      name: `Domain BPS ${domain}`,
    };

  const handleBrowse = async (nextPage = 1, nextTab: BpsModelTab = modelTab) => {
    setErrorMsg('');
    setDecodedTable(null);
    setSelectedTurvar('ALL');
    setIsLoading(true);
    setHasSearched(true);
    try {
      const params = new URLSearchParams({
        domain,
        type: nextTab,
        keyword: keyword.trim(),
        page: String(nextPage),
      });
      const res = await apiFetch(`/api/bps/browse?${params.toString()}`);
      const data = await res.json();
      if (!res.ok || !data?.success) {
        if (data?.configured === false) setApiConfigured(false);
        throw new Error(data?.error || 'Gagal memuat katalog Web API BPS.');
      }
      setApiConfigured(true);
      setPage(data.page || 1);
      setTotalPages(data.totalPages || 1);
      if (nextTab === 'var') setVarItems(data.items || []);
      else if (nextTab === 'indicators') setIndItems(data.items || []);
      else setBrsItems(data.items || []);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menghubungi Web API BPS.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDecodeVariable = async (varId: string) => {
    setErrorMsg('');
    setSelectedTurvar('ALL');
    setIsDecodingVar(true);
    try {
      const params = new URLSearchParams({
        domain,
        varId,
        targetYear: targetYear.trim() || '2025',
      });
      const res = await apiFetch(`/api/bps/variable-data?${params.toString()}`);
      const data: BpsVariableDataResponse = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Gagal mendekode isi tabel dinamis BPS.');
      }
      setDecodedTable(data);
      const uniqueTurvars = Array.from(
        new Set((data.rows || []).map((r) => r.turvar_label).filter(Boolean))
      );
      setSelectedTurvar(uniqueTurvars.length > 1 ? uniqueTurvars[0] : 'ALL');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal mendekode tabel dinamis BPS.');
    } finally {
      setIsDecodingVar(false);
    }
  };

  const resolveUnit = (tableUnit: string, turvarLabel: string): string => {
    if (tableUnit && tableUnit.trim() && tableUnit.trim() !== '-') return tableUnit.trim();
    const match = turvarLabel.match(/\(([^)]+)\)/);
    if (match && match[1]) {
      const raw = match[1].trim();
      return raw === '%' ? 'persen' : raw;
    }
    return 'satuan';
  };

  const buildResultFromDecodedRow = (
    table: BpsVariableDataResponse,
    row: BpsDecodedSeriesRow
  ): NewIndicatorScrapeResult => {
    const hasTarget = row.target_year_value !== null;
    const vals = row.values;
    const yrs = row.years;
    const effectiveUnit = resolveUnit(table.unit, row.turvar_label);
    let pt = '0.00';
    let pct = '0.00';
    if (vals.length >= 2) {
      const diff = vals[vals.length - 1] - vals[vals.length - 2];
      pt = diff.toFixed(2);
      if (vals[vals.length - 2] !== 0) {
        pct = ((diff / Math.abs(vals[vals.length - 2])) * 100).toFixed(2);
      }
    }

    const rowTitle =
      row.turvar_label && row.turvar_label !== 'Tidak Ada'
        ? `${row.turvar_label} — ${row.vervar_label}`
        : `${table.title} (${row.vervar_label})`;

    const lowerTitle = `${table.title} ${row.turvar_label}`.toLowerCase();
    const isLowerBetter =
      (lowerTitle.includes('miskin') && !lowerTitle.includes('garis kemiskinan')) ||
      lowerTitle.includes('pengangguran') ||
      lowerTitle.includes('gini') ||
      lowerTitle.includes('inflasi') ||
      lowerTitle.includes('kematian');

    const category =
      lowerTitle.includes('miskin') ||
      lowerTitle.includes('ipm') ||
      lowerTitle.includes('pembangunan manusia') ||
      lowerTitle.includes('pengangguran') ||
      lowerTitle.includes('penduduk') ||
      lowerTitle.includes('sekolah') ||
      lowerTitle.includes('harapan hidup')
        ? 'Statistik Demografi & Sosial'
        : lowerTitle.includes('hutan') ||
          lowerTitle.includes('air') ||
          lowerTitle.includes('lingkungan') ||
          lowerTitle.includes('sanitasi')
        ? 'Statistik Lingkungan Hidup & Multi-Domain'
        : 'Statistik Ekonomi';

    return {
      indicator_name: rowTitle.slice(0, 160),
      region_code: table.domain,
      region_name: regionObj.name,
      target_year: table.target_year,
      scraped_value: hasTarget ? row.target_year_value!.toFixed(2) : null,
      unit: effectiveUnit,
      matched_year: hasTarget ? table.target_year : row.latest_year,
      period: row.target_year_period || 'Tahunan',
      periods: 'Tahunan',
      release_date: `${hasTarget ? table.target_year : row.latest_year || table.target_year}-12-01`,
      category,
      direction_semantics:
        inferSuggestedDirectionSemantics(rowTitle) ||
        (isLowerBetter ? 'lower_is_better' : 'higher_is_better'),
      changes_unit:
        effectiveUnit.includes('%') || effectiveUnit.toLowerCase().includes('persen')
          ? 'persen poin'
          : 'poin',
      changes_in_point: pt,
      changes_in_percent: pct,
      historical_years: yrs.slice(-8),
      historical_values: vals.slice(-8),
      description:
        table.definition ||
        table.note ||
        `Data resmi Web API BPS v1 (Tabel Dinamis #${table.var_id}) untuk ${row.vervar_label}.`,
      hook_headline: `${row.turvar_label || table.title} di ${row.vervar_label} Tercatat ${
        hasTarget ? row.target_year_value : row.latest_value
      } ${effectiveUnit}`.trim(),
      factfulness_myth: '',
      factfulness_reality: '',
      source_reference: `Web API BPS Resmi · Tabel #${table.var_id}: ${table.title} (Domain ${table.domain})`,
      source_url: table.portal_url,
      evidence_snippet: hasTarget
        ? `[Web API BPS v1 · var_id ${table.var_id}] ${table.title}${
            row.turvar_label ? ` [${row.turvar_label}]` : ''
          } — ${row.vervar_label} (${table.target_year}): ${row.target_year_value} ${effectiveUnit}. Tahun tersedia: ${yrs.join(', ')}.`
        : `[Web API BPS v1 · var_id ${table.var_id}] Tahun ${table.target_year} belum tersedia di database BPS. Rilis terakhir ${row.latest_year}: ${row.latest_value} ${effectiveUnit}.`,
      domain_trust: 'official_bps',
      availability_status: hasTarget ? 'available' : 'not_released_yet',
      confidence_score: hasTarget ? 100 : 0,
      confidence_level: hasTarget ? 'high' : 'unavailable',
      warning_message: hasTarget
        ? ''
        : `Data resmi BPS tahun ${table.target_year} belum dirilis pada tabel #${table.var_id}. Rilis terakhir yang tersedia: ${row.latest_year} (${row.latest_value} ${effectiveUnit}).`,
      latest_available_year: row.latest_year,
      latest_available_value: row.latest_value !== null ? row.latest_value.toFixed(2) : '',
      groundingSources: [
        {
          title: `Portal BPS Resmi (${regionObj.name})`,
          url: table.portal_url,
        },
      ],
      scrapedAt: new Date().toISOString(),
    };
  };

  const buildResultFromStrategicIndicator = (
    ind: BpsStrategicIndicatorItem
  ): NewIndicatorScrapeResult => {
    const numVal = parseFloat(ind.value.replace(',', '.'));
    const validNum = !Number.isNaN(numVal);
    const yrMatch = `${ind.period} ${ind.title} ${ind.name}`.match(/\b(20\d{2})\b/);
    const matchedYr = yrMatch ? yrMatch[1] : targetYear;
    const isTargetMatch = matchedYr === targetYear;

    return {
      indicator_name: (ind.title || ind.name).slice(0, 160),
      region_code: ind.domain,
      region_name: regionObj.name,
      target_year: targetYear,
      scraped_value: validNum && isTargetMatch ? numVal.toFixed(2) : validNum ? numVal.toFixed(2) : null,
      unit: ind.unit || 'persen',
      matched_year: matchedYr,
      period: ind.period || 'Tahunan',
      periods: 'Tahunan',
      release_date: `${matchedYr}-12-01`,
      category: 'Statistik Ekonomi',
      direction_semantics: 'higher_is_better',
      changes_unit: 'poin',
      changes_in_point: '0.00',
      changes_in_percent: '0.00',
      historical_years: validNum ? [matchedYr] : [],
      historical_values: validNum ? [Number(numVal.toFixed(2))] : [],
      description: `Indikator Strategis resmi BPS #${ind.indicator_id} (${ind.data_source || regionObj.name}).`,
      hook_headline: `${ind.title}: ${ind.value} ${ind.unit} (${ind.period || matchedYr})`,
      factfulness_myth: '',
      factfulness_reality: '',
      source_reference: `Web API BPS Resmi · Indikator Strategis #${ind.indicator_id}: ${ind.title} (${ind.data_source || regionObj.name})`,
      source_url: ind.portal_url,
      evidence_snippet: `[Web API BPS v1 · Indikator #${ind.indicator_id}] ${ind.title}: ${ind.value} ${ind.unit} (${ind.period || matchedYr}). Sumber: ${ind.data_source || 'BPS'}.`,
      domain_trust: 'official_bps',
      availability_status: validNum ? 'available' : 'not_released_yet',
      confidence_score: validNum ? 100 : 0,
      confidence_level: validNum ? 'high' : 'unavailable',
      warning_message: isTargetMatch
        ? ''
        : `Periode terbaru di Indikator Strategis BPS tercatat ${matchedYr} (bukan ${targetYear}).`,
      latest_available_year: matchedYr,
      latest_available_value: validNum ? numVal.toFixed(2) : '',
      groundingSources: [{ title: `Portal BPS (${regionObj.name})`, url: ind.portal_url }],
      scrapedAt: new Date().toISOString(),
    };
  };

  return (
    <div
      className={`bg-white dark:bg-[#111827] border border-emerald-200 dark:border-emerald-900/70 rounded-2xl ${
        compact ? 'p-4' : 'p-5 sm:p-6'
      } space-y-4`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-neutral-100 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center shrink-0">
            <Database className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
          </div>
          <div>
            <h4 className="text-sm font-extrabold text-[#141414] dark:text-white">
              Katalog Langsung Web API BPS Resmi (v1)
            </h4>
            <p className="text-[11px] text-neutral-500 dark:text-slate-400">
              Telusuri tabel dinamis, indikator strategis, dan BRS langsung dari server resmi{' '}
              <span className="font-mono">webapi.bps.go.id</span> dengan akurasi 100%.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {apiConfigured === true ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-extrabold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Web API BPS Aktif
            </span>
          ) : apiConfigured === false ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-extrabold bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
              <AlertTriangle className="w-3.5 h-3.5" />
              Perlu Secret BPS_API_KEY
            </span>
          ) : statusError ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-extrabold bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
              <AlertTriangle className="w-3.5 h-3.5" />
              Koneksi Edge Function Bermasalah
            </span>
          ) : null}

          <button
            type="button"
            onClick={checkBpsApiStatus}
            disabled={isCheckingStatus}
            title="Periksa ulang koneksi Web API BPS"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold bg-neutral-100 dark:bg-slate-800 hover:bg-neutral-200 dark:hover:bg-slate-700 text-neutral-700 dark:text-slate-200 border border-neutral-200 dark:border-slate-700 transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3 h-3 ${isCheckingStatus ? 'animate-spin' : ''}`} />
            <span>Cek Ulang</span>
          </button>
        </div>
      </div>

      {/* Real connection/CORS error notice */}
      {statusError && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs text-rose-900 dark:text-rose-200 space-y-1">
          <p className="font-extrabold">Gagal terhubung ke layanan Web API BPS</p>
          <p className="leading-relaxed">{statusError}</p>
        </div>
      )}

      {/* Setup notice when BPS_API_KEY is not yet configured */}
      {apiConfigured === false && !statusError && (
        <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-950 dark:text-amber-200 space-y-1">
          <p className="font-extrabold">
            {isSupabaseConfigured
              ? 'Aktifkan koneksi Web API BPS di Supabase Edge Functions → Secrets'
              : 'Mode Pratinjau Lokal — Secret BPS_API_KEY belum tersedia di server lokal'}
          </p>
          <p className="leading-relaxed">
            {isSupabaseConfigured ? (
              <>
                Tambahkan variabel secret bernama <code className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/60 font-mono font-bold">BPS_API_KEY</code> berisi API Key BPS Anda pada <strong>Supabase Dashboard → Edge Functions → Secrets</strong> (tanpa tanda kutip), lalu klik <strong>Cek Ulang</strong>.
              </>
            ) : (
              <>
                Saat ini Anda membuka mode pratinjau lokal tanpa koneksi Supabase. Untuk memakai <code className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/60 font-mono font-bold">BPS_API_KEY</code> yang sudah dipasang di Supabase Secrets, buka halaman <strong>/admin</strong> pada situs live GitHub Pages Anda.
              </>
            )}
          </p>
        </div>
      )}

      {/* Search Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
        <div className="sm:col-span-4">
          <label className="block text-[11px] font-extrabold text-neutral-700 dark:text-slate-300 mb-1">
            Domain Wilayah BPS
          </label>
          <CustomDropdown
            value={domain}
            onChange={(val) => setDomain(val)}
            ariaLabel="Pilih Domain Wilayah BPS"
            className="w-full"
            menuWidthClass="w-full min-w-[260px]"
            options={INITIAL_REGIONS.map((r) => ({
              value: r.code,
              label: `[${r.code}] ${r.name}`,
              sublabel: r.level,
            }))}
          />
        </div>

        <div className="sm:col-span-4">
          <label className="block text-[11px] font-extrabold text-neutral-700 dark:text-slate-300 mb-1">
            Kata Kunci Indikator / Tabel
          </label>
          <input
            type="text"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleBrowse(1, modelTab);
              }
            }}
            placeholder="mis. kemiskinan, IPM, pengangguran, PDRB"
            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-neutral-300 dark:border-slate-700 text-xs text-[#141414] dark:text-white focus:outline-none focus:border-emerald-600"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="block text-[11px] font-extrabold text-neutral-700 dark:text-slate-300 mb-1">
            Cek Tahun
          </label>
          <input
            type="text"
            maxLength={4}
            value={targetYear}
            onChange={(e) => setTargetYear(e.target.value.replace(/[^\d]/g, ''))}
            placeholder="2025"
            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-neutral-300 dark:border-slate-700 text-xs font-mono-tabular font-bold text-[#141414] dark:text-white focus:outline-none focus:border-emerald-600"
          />
        </div>

        <div className="sm:col-span-2">
          <button
            type="button"
            onClick={() => handleBrowse(1, modelTab)}
            disabled={isLoading || apiConfigured === false}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-extrabold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {isLoading ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Search className="w-3.5 h-3.5" />
            )}
            <span>Cari BPS</span>
          </button>
        </div>
      </div>

      {/* Model Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'var', label: 'Tabel Dinamis (var)', icon: Table2 },
            { id: 'indicators', label: 'Indikator Strategis', icon: Database },
            { id: 'pressrelease', label: 'Berita Resmi Statistik (BRS)', icon: FileText },
          ] as { id: BpsModelTab; label: string; icon: React.ComponentType<{ className?: string }> }[]
        ).map((t) => {
          const Icon = t.icon;
          const active = modelTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setModelTab(t.id);
                if (apiConfigured) handleBrowse(1, t.id);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                active
                  ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 border-neutral-900 dark:border-white'
                  : 'bg-neutral-50 dark:bg-slate-900 text-neutral-700 dark:text-slate-300 border-neutral-200 dark:border-slate-700 hover:bg-neutral-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs font-semibold text-rose-800 dark:text-rose-200 flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg('')} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Decoded Dynamic Table Viewer */}
      {(isDecodingVar || decodedTable) && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-slate-900/70 p-4 space-y-3">
          {isDecodingVar ? (
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-800 dark:text-emerald-300">
              <RefreshCw className="w-4 h-4 animate-spin" />
              Mendekode isi tabel dinamis BPS...
            </div>
          ) : decodedTable ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-2 pb-2.5 border-b border-emerald-200/70 dark:border-slate-800">
                <div>
                  <p className="text-[11px] font-mono font-bold text-emerald-800 dark:text-emerald-400">
                    Tabel Dinamis BPS #{decodedTable.var_id} · Domain {decodedTable.domain} ({regionObj.name})
                  </p>
                  <h5 className="text-sm font-extrabold text-[#141414] dark:text-white mt-0.5">
                    {decodedTable.title}
                  </h5>
                  <p className="text-[11px] text-neutral-600 dark:text-slate-400 mt-0.5">
                    Satuan: <span className="font-bold">{decodedTable.unit || '-'}</span> · Tahun tersedia:{' '}
                    <span className="font-mono-tabular font-bold">
                      {decodedTable.available_years.join(', ') || '-'}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDecodedTable(null)}
                  className="p-1.5 rounded-lg text-neutral-500 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {!decodedTable.target_year_available && (
                <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs font-semibold text-amber-900 dark:text-amber-200 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Data resmi tahun <strong>{decodedTable.target_year}</strong> belum tersedia pada tabel BPS ini. Tahun terakhir yang dirilis BPS adalah{' '}
                    <strong>
                      {decodedTable.available_years[decodedTable.available_years.length - 1] || '-'}
                    </strong>
                    .
                  </span>
                </div>
              )}

              {(() => {
                const uniqueTurvars = Array.from(
                  new Set(decodedTable.rows.map((r) => r.turvar_label).filter(Boolean))
                );
                const filteredRows =
                  selectedTurvar === 'ALL'
                    ? decodedTable.rows
                    : decodedTable.rows.filter((r) => r.turvar_label === selectedTurvar);

                return (
                  <>
                    {uniqueTurvars.length > 1 && (
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-extrabold text-neutral-600 dark:text-slate-400">
                          Filter Kolom / Sub-Indikator ({uniqueTurvars.length} kolom):
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {uniqueTurvars.map((tv) => (
                            <button
                              key={tv}
                              type="button"
                              onClick={() => setSelectedTurvar(tv)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                                selectedTurvar === tv
                                  ? 'bg-emerald-700 text-white border-emerald-700'
                                  : 'bg-white dark:bg-slate-900 text-neutral-700 dark:text-slate-300 border-neutral-200 dark:border-slate-700 hover:bg-neutral-50 dark:hover:bg-slate-800'
                              }`}
                            >
                              {tv}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => setSelectedTurvar('ALL')}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                              selectedTurvar === 'ALL'
                                ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 border-neutral-900 dark:border-white'
                                : 'bg-white dark:bg-slate-900 text-neutral-700 dark:text-slate-300 border-neutral-200 dark:border-slate-700 hover:bg-neutral-50 dark:hover:bg-slate-800'
                            }`}
                          >
                            Semua ({decodedTable.rows.length})
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="overflow-x-auto max-h-80 overflow-y-auto rounded-lg border border-neutral-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="sticky top-0 bg-neutral-50 dark:bg-slate-900 border-b border-neutral-200 dark:border-slate-800">
                          <tr className="text-[10px] font-extrabold uppercase tracking-wider text-neutral-500 dark:text-slate-400">
                            <th className="py-2 px-3">{decodedTable.vervar_header || 'Kategori / Wilayah'}</th>
                            <th className="py-2 px-3 text-right">Target {decodedTable.target_year}</th>
                            <th className="py-2 px-3 text-right">Rilis Terakhir</th>
                            <th className="py-2 px-3">Deret Tahun</th>
                            {onSelectAsNewIndicator && <th className="py-2 px-3 text-right">Aksi</th>}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-neutral-100 dark:divide-slate-800">
                          {filteredRows.slice(0, 120).map((row, idx) => (
                            <tr
                              key={`${row.vervar_id}_${row.turvar_id}_${idx}`}
                              className="hover:bg-neutral-50/80 dark:hover:bg-slate-800/40"
                            >
                              <td className="py-2 px-3 font-bold text-[#141414] dark:text-white">
                                {row.vervar_label}
                                {row.turvar_label && selectedTurvar === 'ALL' && (
                                  <span className="block text-[10px] font-normal text-neutral-500 dark:text-slate-400">
                                    {row.turvar_label}
                                  </span>
                                )}
                              </td>
                              <td className="py-2 px-3 text-right font-mono-tabular font-extrabold">
                                {row.target_year_value !== null ? (
                                  <span className="text-emerald-700 dark:text-emerald-400">
                                    {row.target_year_value}
                                  </span>
                                ) : (
                                  <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                                    Belum Rilis
                                  </span>
                                )}
                              </td>
                              <td className="py-2 px-3 text-right font-mono-tabular text-neutral-700 dark:text-slate-300">
                                {row.latest_value !== null ? `${row.latest_value} (${row.latest_year})` : '—'}
                              </td>
                              <td className="py-2 px-3 text-[11px] font-mono-tabular text-neutral-500 dark:text-slate-400">
                                {row.years.slice(-4).map((yr, i) => `${yr}: ${row.values.slice(-4)[i]}`).join(' · ')}
                              </td>
                              {onSelectAsNewIndicator && (
                                <td className="py-2 px-3 text-right">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onSelectAsNewIndicator(buildResultFromDecodedRow(decodedTable, row))
                                    }
                                    className="px-2.5 py-1 rounded-lg text-[11px] font-extrabold text-white bg-[#0284C7] hover:bg-sky-700 transition-colors cursor-pointer whitespace-nowrap"
                                  >
                                    Pakai ke Form
                                  </button>
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                );
              })()}
            </>
          ) : null}
        </div>
      )}

      {/* Results List */}
      {hasSearched && !isLoading && (
        <div className="space-y-2">
          {modelTab === 'var' &&
            (varItems.length === 0 ? (
              <p className="text-xs text-neutral-500 dark:text-slate-400 py-3 text-center">
                Tidak ada tabel dinamis ditemukan untuk kata kunci tersebut pada domain {domain}.
              </p>
            ) : (
              <div className="divide-y divide-neutral-100 dark:divide-slate-800 rounded-xl border border-neutral-200 dark:border-slate-800 overflow-hidden">
                {varItems.map((item) => (
                  <div
                    key={item.var_id}
                    className="p-3 bg-white dark:bg-[#111827] hover:bg-neutral-50 dark:hover:bg-slate-800/40 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-extrabold text-[#141414] dark:text-white leading-snug">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-neutral-500 dark:text-slate-400 mt-0.5">
                        ID #{item.var_id} · {item.sub_name || 'Statistik BPS'} · Satuan:{' '}
                        <span className="font-semibold">{item.unit || '-'}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDecodeVariable(item.var_id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-extrabold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 transition-colors cursor-pointer shrink-0"
                    >
                      <Table2 className="w-3.5 h-3.5" />
                      Buka &amp; Dekode Data
                    </button>
                  </div>
                ))}
              </div>
            ))}

          {modelTab === 'indicators' &&
            (indItems.length === 0 ? (
              <p className="text-xs text-neutral-500 dark:text-slate-400 py-3 text-center">
                Tidak ada indikator strategis ditemukan pada domain {domain}.
              </p>
            ) : (
              <div className="divide-y divide-neutral-100 dark:divide-slate-800 rounded-xl border border-neutral-200 dark:border-slate-800 overflow-hidden">
                {indItems.map((ind) => (
                  <div
                    key={ind.indicator_id}
                    className="p-3 bg-white dark:bg-[#111827] hover:bg-neutral-50 dark:hover:bg-slate-800/40 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-extrabold text-[#141414] dark:text-white">
                        {ind.title || ind.name}
                      </p>
                      <p className="text-[11px] text-neutral-500 dark:text-slate-400 mt-0.5">
                        Nilai:{' '}
                        <span className="font-mono-tabular font-extrabold text-emerald-700 dark:text-emerald-400">
                          {ind.value} {ind.unit}
                        </span>{' '}
                        · Periode: {ind.period || '-'} · Sumber: {ind.data_source || 'BPS'}
                      </p>
                    </div>
                    {onSelectAsNewIndicator && (
                      <button
                        type="button"
                        onClick={() =>
                          onSelectAsNewIndicator(buildResultFromStrategicIndicator(ind))
                        }
                        className="px-3 py-1.5 rounded-lg text-[11px] font-extrabold text-white bg-[#0284C7] hover:bg-sky-700 transition-colors cursor-pointer shrink-0"
                      >
                        Pakai ke Form
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ))}

          {modelTab === 'pressrelease' &&
            (brsItems.length === 0 ? (
              <p className="text-xs text-neutral-500 dark:text-slate-400 py-3 text-center">
                Tidak ada Berita Resmi Statistik ditemukan untuk kata kunci tersebut.
              </p>
            ) : (
              <div className="divide-y divide-neutral-100 dark:divide-slate-800 rounded-xl border border-neutral-200 dark:border-slate-800 overflow-hidden">
                {brsItems.map((brs) => (
                  <div
                    key={brs.brs_id}
                    className="p-3 bg-white dark:bg-[#111827] space-y-1.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="text-xs font-extrabold text-[#141414] dark:text-white flex-1">
                        {brs.title}
                      </p>
                      <span className="text-[10px] font-mono-tabular font-bold text-neutral-500 dark:text-slate-400 shrink-0">
                        Rilis: {brs.rl_date || '-'}
                      </span>
                    </div>
                    {brs.abstract && (
                      <p className="text-[11px] text-neutral-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                        {brs.abstract}
                      </p>
                    )}
                    <a
                      href={brs.pdf_url || brs.portal_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0284C7] dark:text-sky-400 hover:underline"
                    >
                      Buka Dokumen Resmi BPS
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                ))}
              </div>
            ))}

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-[11px] font-bold text-neutral-500 dark:text-slate-400">
              <span>
                Halaman {page} dari {totalPages}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1 || isLoading}
                  onClick={() => handleBrowse(page - 1, modelTab)}
                  className="px-2.5 py-1 rounded-lg border border-neutral-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  Sebelumnya
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages || isLoading}
                  onClick={() => handleBrowse(page + 1, modelTab)}
                  className="px-2.5 py-1 rounded-lg border border-neutral-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  Berikutnya
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
