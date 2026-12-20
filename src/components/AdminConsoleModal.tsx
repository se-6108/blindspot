import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  CheckSquare,
  CloudUpload,
  Copy,
  Database,
  Eye,
  EyeOff,
  Globe,
  Lock,
  LogIn,
  LogOut,
  Mail,
  Maximize2,
  Minimize2,
  Moon,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Square,
  Sun,
  Trash2,
} from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import {
  KALBAR_MULTI_REGION_BENCHMARKS,
  MultiRegionMetricDataset,
  REGION_COLOR_PALETTE,
} from '../data/kapuasHulu6108Data';
import { apiFetch } from '../lib/apiClient';
import {
  getKeepAliveEndpointUrl,
  KeepAlivePingResult,
  pingSupabaseKeepAlive,
} from '../lib/keepAlive';
import { isSupabaseConfigured, SUPABASE_URL } from '../lib/supabase';
import {
  BLUEPRINT_CONSTRAINTS,
  BrandSettingConfig,
  ChangesUnit,
  DataJournalismArticle,
  DirectionSemantics,
  IndicatorCategory,
  NewIndicatorScrapeResult,
  PeriodCadence,
  RegionInfo,
  StrategicIndicator,
} from '../types';
import {
  AlertTriangle,
  ArrowUpDown,
  ClipboardPaste,
} from 'lucide-react';
import { formatIndonesianDate } from '../utils/dateUtils';
import {
  checkUnitValuePlausibility,
  formatCleanNumberString,
  inferSuggestedDirectionSemantics,
  parseExcelSeriesPaste,
  parseLocalizedNumber,
  SeriesRowItem,
  STANDARD_CHANGES_UNITS,
  STANDARD_PRIMARY_UNITS,
} from '../utils/indicatorValidation';
import { AdminScrapeWorkbench } from './AdminScrapeWorkbench';
import { CustomDropdown } from './CustomDropdown';
import { NewIndicatorScrapeBar } from './NewIndicatorScrapeBar';

interface AdminConsoleModalProps {
  isOpen: boolean;
  user: User | null;
  isAdmin: boolean;
  authReady?: boolean;
  isDarkMode?: boolean;
  onToggleDarkMode?: () => void;
  indicators: StrategicIndicator[];
  benchmarkMetrics: MultiRegionMetricDataset[];
  regions: RegionInfo[];
  articles: DataJournalismArticle[];
  brandConfig: BrandSettingConfig;
  initialEditIndicator: StrategicIndicator | null;
  initialEditArticle: DataJournalismArticle | null;
  initialTab?: 'indicators' | 'scrape' | 'articles' | 'branding' | 'cloud';
  initialScrapeStatId?: string;
  isSyncingCloud: boolean;
  onClose: () => void;
  onAdminSignIn: (
    email: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onAdminSignOut: () => Promise<void>;
  onRefreshAdminAccess?: () => Promise<boolean>;
  onSaveIndicator: (
    indicator: StrategicIndicator,
    isNew: boolean
  ) => Promise<{ ok: boolean; savedToCloud: boolean; message: string } | void>;
  onDeleteIndicator: (
    indicatorId: string
  ) => Promise<{ ok: boolean; savedToCloud: boolean; message: string } | void>;
  onSaveArticle: (
    article: DataJournalismArticle,
    isNew: boolean
  ) => Promise<void>;
  onDeleteArticle: (articleId: string) => Promise<void>;
  onSaveBrandConfig: (config: BrandSettingConfig) => Promise<void>;
  onSeedKapuasHuluToCloud: () => Promise<void>;
  onApplyScrapedUpdates: (
    statisticId: string,
    updatedRegionValues: Record<string, number>,
    updatedRegionDeltas: Record<string, number>,
    sourceNote: string,
    releaseDate: string,
    targetYear: string,
    updatedYearlyByRegion?: Record<string, Record<string, number>>
  ) => Promise<void> | void;
  onResetBenchmarks: () => void;
}

const EMPTY_INDICATOR_TEMPLATE: StrategicIndicator = {
  id: 'kh_6108_indikator_baru',
  statistic_id: 'stat_6108_custom',
  name: '',
  category: 'Statistik Ekonomi',
  value: '0.00',
  unit: 'persen',
  is_show: true,
  isPublic: true,
  description: '',
  hook_headline: '',
  factfulness_myth: '',
  factfulness_reality: '',
  direction_semantics: 'higher_is_better',
  changes_unit: 'persen poin',
  changes_in_percent: '0.00',
  changes_in_point: '0.00',
  period: 'Januari-Desember',
  month_num: 12,
  month: 'Desember',
  periods: 'Tahunan',
  year: '2025',
  release_date: '2026-09-15',
  notes: 'Publikasi Resmi BPS Kabupaten Kapuas Hulu',
  default_theme: 'clean editorial',
  region_code: '6108',
  region_level: 'Kabupaten',
  region_name: 'Kabupaten Kapuas Hulu',
  historical_years: ['2021', '2022', '2023', '2024', '2025'],
  historical_values: [0, 0, 0, 0, 0],
};

const EMPTY_ARTICLE_TEMPLATE: DataJournalismArticle = {
  id: 'art_jurnalisme_baru',
  title: '',
  category: 'Statistik Ekonomi',
  kicker: 'LAPORAN JURNALISME DATA',
  standfirst: '',
  key_takeaway: '',
  body_section_1_heading: '',
  body_section_1_text: '',
  pull_quote: '',
  body_section_2_heading: '',
  body_section_2_text: '',
  primary_indicator_id: 'kh_6108_pertumbuhan_ekonomi',
  source_reference: 'Publikasi Resmi BPS Kabupaten Kapuas Hulu',
  published_date: '15 September 2026',
  year: '2026',
  read_time: '4 menit baca',
  author_name: 'Fayadh Abiyyi',
  is_featured: false,
  isPublic: true,
};

const INPUT_CLASS =
  'w-full px-4 py-3 text-sm bg-white dark:bg-slate-900 border border-neutral-300 dark:border-slate-700 rounded-xl text-[#141414] dark:text-slate-100 placeholder:text-neutral-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/15 transition-all disabled:bg-neutral-100 dark:disabled:bg-slate-800 disabled:text-neutral-500 dark:disabled:text-slate-500';

const LABEL_CLASS =
  'block text-xs sm:text-[13px] font-extrabold text-neutral-800 dark:text-slate-200 mb-1.5';

export const AdminConsoleModal: React.FC<AdminConsoleModalProps> = ({
  isOpen,
  user,
  isAdmin,
  authReady = true,
  isDarkMode = false,
  onToggleDarkMode,
  indicators,
  benchmarkMetrics,
  regions,
  articles,
  brandConfig,
  initialEditIndicator,
  initialEditArticle,
  initialTab,
  initialScrapeStatId,
  isSyncingCloud,
  onClose,
  onAdminSignIn,
  onAdminSignOut,
  onRefreshAdminAccess,
  onSaveIndicator,
  onDeleteIndicator,
  onSaveArticle,
  onDeleteArticle,
  onSaveBrandConfig,
  onSeedKapuasHuluToCloud,
  onApplyScrapedUpdates,
  onResetBenchmarks,
}) => {
  const [activeTab, setActiveTab] = useState<
    'indicators' | 'scrape' | 'articles' | 'branding' | 'cloud'
  >('indicators');
  const [isWideEditorMode, setIsWideEditorMode] = useState<boolean>(false);
  const [localPreviewUnlocked, setLocalPreviewUnlocked] = useState<boolean>(false);

  // Supabase Email/Password Admin Auth Form State
  const [loginEmail, setLoginEmail] = useState<string>('');
  const [loginPassword, setLoginPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [authErrorMsg, setAuthErrorMsg] = useState<string>('');

  const [formData, setFormData] = useState<StrategicIndicator>(
    EMPTY_INDICATOR_TEMPLATE
  );
  const [isCreatingNew, setIsCreatingNew] = useState<boolean>(true);
  const [seriesRows, setSeriesRows] = useState<SeriesRowItem[]>([
    { year: '2021', value: '4.10' },
    { year: '2022', value: '4.25' },
    { year: '2023', value: '4.40' },
    { year: '2024', value: '4.50' },
    { year: '2025', value: '4.77' },
  ]);
  const [showExcelPaste, setShowExcelPaste] = useState<boolean>(false);
  const [excelPasteText, setExcelPasteText] = useState<string>('');
  const [excelPasteFeedback, setExcelPasteFeedback] = useState<{
    type: 'ok' | 'warn';
    message: string;
  } | null>(null);
  const [isCustomPrimaryUnit, setIsCustomPrimaryUnit] = useState<boolean>(false);
  const [isCustomChangesUnit, setIsCustomChangesUnit] = useState<boolean>(false);

  // Article CRUD State
  const [articleForm, setArticleForm] = useState<DataJournalismArticle>(
    EMPTY_ARTICLE_TEMPLATE
  );
  const [isCreatingNewArticle, setIsCreatingNewArticle] =
    useState<boolean>(true);

  const [brandDraft, setBrandDraft] = useState<BrandSettingConfig>(brandConfig);
  const [validationError, setValidationError] = useState<string>('');
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [indicatorSearch, setIndicatorSearch] = useState<string>('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [indicatorFeedback, setIndicatorFeedback] = useState<{
    type: 'cloud' | 'local' | 'error';
    message: string;
  } | null>(null);

  // Admin AI Organic Article Draft Generator State
  const [draftIndicatorIds, setDraftIndicatorIds] = useState<string[]>([]);
  const [draftFocusTopic, setDraftFocusTopic] = useState<string>('');
  const [isGeneratingDraft, setIsGeneratingDraft] = useState<boolean>(false);
  const [draftStatusMsg, setDraftStatusMsg] = useState<string>('');
  const [draftErrorMsg, setDraftErrorMsg] = useState<string>('');

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthErrorMsg('');
    if (!loginEmail.trim() || !loginPassword) {
      setAuthErrorMsg('Masukkan email dan password Admin terlebih dahulu.');
      return;
    }
    setIsSigningIn(true);
    try {
      const result = await onAdminSignIn(loginEmail.trim(), loginPassword);
      if (result.ok) {
        setLoginPassword('');
        setAuthErrorMsg('');
      } else {
        setAuthErrorMsg(result.error || 'Gagal login Admin.');
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const [isPingingKeepAlive, setIsPingingKeepAlive] = useState(false);
  const [keepAliveResult, setKeepAliveResult] = useState<KeepAlivePingResult | null>(null);
  const [copiedKeepAliveUrl, setCopiedKeepAliveUrl] = useState(false);
  const [copiedAdminSql, setCopiedAdminSql] = useState(false);
  const [isCheckingAdminAccess, setIsCheckingAdminAccess] = useState(false);

  const handleTestKeepAlive = async () => {
    setIsPingingKeepAlive(true);
    try {
      const result = await pingSupabaseKeepAlive();
      setKeepAliveResult(result);
    } finally {
      setIsPingingKeepAlive(false);
    }
  };

  const handleCopyKeepAliveUrl = async () => {
    try {
      await navigator.clipboard.writeText(getKeepAliveEndpointUrl('external-cron'));
      setCopiedKeepAliveUrl(true);
      setTimeout(() => setCopiedKeepAliveUrl(false), 2000);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  const headlineIndicators = useMemo(
    () =>
      indicators.filter((ind) => ind.default_theme !== 'benchmark_region'),
    [indicators]
  );

  useEffect(() => {
    setBrandDraft(brandConfig);
  }, [brandConfig]);

  useEffect(() => {
    if (!isOpen) return;
    if (initialTab) {
      setActiveTab(initialTab);
    }
    if (initialEditIndicator) {
      setActiveTab('indicators');
      setIsCreatingNew(false);
      setFormData(initialEditIndicator);
      setSeriesRows(
        initialEditIndicator.historical_years.map((yr, idx) => ({
          year: yr,
          value:
            initialEditIndicator.historical_values[idx] !== undefined
              ? String(initialEditIndicator.historical_values[idx])
              : '',
        }))
      );
      setIsCustomPrimaryUnit(
        !STANDARD_PRIMARY_UNITS.some((u) => u.value === initialEditIndicator.unit)
      );
      setIsCustomChangesUnit(
        !STANDARD_CHANGES_UNITS.some((u) => u.value === initialEditIndicator.changes_unit)
      );
      setShowExcelPaste(false);
      setExcelPasteFeedback(null);
      setValidationError('');
    } else {
      setIsCreatingNew(true);
      const fresh = {
        ...EMPTY_INDICATOR_TEMPLATE,
        id: `kh_6108_${Date.now().toString().slice(-6)}`,
      };
      setFormData(fresh);
      setSeriesRows(
        fresh.historical_years.map((yr) => ({ year: yr, value: '' }))
      );
      setIsCustomPrimaryUnit(false);
      setIsCustomChangesUnit(false);
      setShowExcelPaste(false);
      setExcelPasteFeedback(null);
    }

    if (initialEditArticle) {
      setActiveTab('articles');
      setIsCreatingNewArticle(false);
      setArticleForm(initialEditArticle);
      setValidationError('');
    } else {
      setIsCreatingNewArticle(true);
      setArticleForm({
        ...EMPTY_ARTICLE_TEMPLATE,
        id: `art_${Date.now().toString().slice(-6)}`,
        primary_indicator_id:
          headlineIndicators[0]?.id ||
          indicators[0]?.id ||
          'kh_6108_pertumbuhan_ekonomi',
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialEditIndicator, initialEditArticle, initialTab, isOpen]);

  if (!isOpen) return null;

  const filteredAdminIndicators = headlineIndicators.filter((ind) => {
    const q = indicatorSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      ind.name.toLowerCase().includes(q) ||
      ind.region_name.toLowerCase().includes(q) ||
      ind.category.toLowerCase().includes(q) ||
      ind.id.toLowerCase().includes(q)
    );
  });

  const buildRowsFromIndicator = (ind: StrategicIndicator): SeriesRowItem[] => {
    const len = Math.max(ind.historical_years.length, 1);
    return Array.from({ length: len }, (_, idx) => ({
      year: ind.historical_years[idx] || ind.year || '',
      value:
        ind.historical_values[idx] !== undefined
          ? formatCleanNumberString(ind.historical_values[idx])
          : '',
    }));
  };

  const syncSeriesRowsToForm = (nextRows: SeriesRowItem[]) => {
    setSeriesRows(nextRows);
    const validPairs = nextRows
      .map((r) => ({
        year: r.year.trim(),
        num: parseLocalizedNumber(r.value),
      }))
      .filter((p) => /^\d{4}$/.test(p.year) && p.num !== null) as {
      year: string;
      num: number;
    }[];
    if (validPairs.length === 0) return;

    const latest = validPairs[validPairs.length - 1];
    const prev = validPairs.length >= 2 ? validPairs[validPairs.length - 2] : null;
    const diffPt = prev ? latest.num - prev.num : 0;
    const diffPct = prev && prev.num !== 0 ? (diffPt / Math.abs(prev.num)) * 100 : 0;

    setFormData((prevForm) => ({
      ...prevForm,
      year: latest.year,
      value: formatCleanNumberString(latest.num),
      changes_in_point: prev ? diffPt.toFixed(2) : '0.00',
      changes_in_percent: prev ? diffPct.toFixed(2) : '0.00',
      historical_years: validPairs.map((p) => p.year),
      historical_values: validPairs.map((p) => p.num),
    }));
  };

  const handleSortSeriesRows = () => {
    const sorted = [...seriesRows].sort((a, b) => {
      const ya = parseInt(a.year, 10);
      const yb = parseInt(b.year, 10);
      if (Number.isNaN(ya) && Number.isNaN(yb)) return 0;
      if (Number.isNaN(ya)) return 1;
      if (Number.isNaN(yb)) return -1;
      return ya - yb;
    });
    syncSeriesRowsToForm(sorted);
  };

  const handleAddSeriesRow = () => {
    const numericYears = seriesRows
      .map((r) => parseInt(r.year, 10))
      .filter((n) => !Number.isNaN(n) && n >= 1990 && n <= 2040);
    const nextYr =
      numericYears.length > 0 ? String(Math.max(...numericYears) + 1) : '2025';
    setSeriesRows((prev) => [...prev, { year: nextYr, value: '' }]);
  };

  const handleImportExcelText = (rawText: string) => {
    const { rows, skippedLines } = parseExcelSeriesPaste(rawText);
    if (rows.length === 0) {
      setExcelPasteFeedback({
        type: 'warn',
        message:
          'Tidak ditemukan pasangan Tahun dan Nilai yang valid. Pastikan format dua kolom seperti "2024\\t589.450" atau "2024; 6,16".',
      });
      return;
    }
    const mergedMap = new Map<string, string>();
    seriesRows.forEach((r) => {
      if (/^\d{4}$/.test(r.year.trim()) && r.value.trim() !== '') {
        mergedMap.set(r.year.trim(), r.value.trim());
      }
    });
    rows.forEach((r) => mergedMap.set(r.year, r.value));
    const mergedRows = Array.from(mergedMap.entries())
      .sort((a, b) => Number(a[0]) - Number(b[0]))
      .slice(-BLUEPRINT_CONSTRAINTS.HISTORICAL_MAX_ITEMS)
      .map(([year, value]) => ({ year, value }));

    syncSeriesRowsToForm(mergedRows);
    setExcelPasteText('');
    setExcelPasteFeedback({
      type: skippedLines.length > 0 ? 'warn' : 'ok',
      message:
        skippedLines.length > 0
          ? `${rows.length} baris berhasil diimpor (${skippedLines.length} baris dilewati karena tidak terbaca).`
          : `${rows.length} baris data deret tahun berhasil diimpor ke tabel.`,
    });
  };

  const handleSelectIndicatorForEdit = (ind: StrategicIndicator) => {
    setIsCreatingNew(false);
    setFormData(ind);
    setSeriesRows(buildRowsFromIndicator(ind));
    setIsCustomPrimaryUnit(!STANDARD_PRIMARY_UNITS.some((u) => u.value === ind.unit));
    setIsCustomChangesUnit(!STANDARD_CHANGES_UNITS.some((u) => u.value === ind.changes_unit));
    setShowExcelPaste(false);
    setExcelPasteFeedback(null);
    setValidationError('');
    setConfirmDeleteId(null);
    setIndicatorFeedback(null);
  };

  const handleStartCreateNew = () => {
    setIsCreatingNew(true);
    const fresh = {
      ...EMPTY_INDICATOR_TEMPLATE,
      id: `kh_6108_${Date.now().toString().slice(-6)}`,
    };
    setFormData(fresh);
    setSeriesRows(fresh.historical_years.map((yr) => ({ year: yr, value: '' })));
    setIsCustomPrimaryUnit(false);
    setIsCustomChangesUnit(false);
    setShowExcelPaste(false);
    setExcelPasteFeedback(null);
    setValidationError('');
    setConfirmDeleteId(null);
    setIndicatorFeedback(null);
  };

  const handleConfirmDeleteIndicator = async (indicatorId: string) => {
    setIsSaving(true);
    setValidationError('');
    try {
      const res = await onDeleteIndicator(indicatorId);
      setConfirmDeleteId(null);
      if (res && !res.ok) {
        setIndicatorFeedback({ type: 'error', message: res.message });
      } else {
        setIndicatorFeedback({
          type: res?.savedToCloud ? 'cloud' : 'local',
          message:
            res?.message ||
            'Indikator berhasil dihapus permanen dan tidak akan muncul lagi saat halaman di-refresh.',
        });
        if (formData.id === indicatorId) {
          setIsCreatingNew(true);
          const fresh = {
            ...EMPTY_INDICATOR_TEMPLATE,
            id: `kh_6108_${Date.now().toString().slice(-6)}`,
          };
          setFormData(fresh);
          setSeriesRows(fresh.historical_years.map((yr) => ({ year: yr, value: '' })));
          setIsCustomPrimaryUnit(false);
          setIsCustomChangesUnit(false);
        }
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleApplyScrapedNewIndicator = (
    res: NewIndicatorScrapeResult,
    useLatestFallback = false
  ) => {
    const slug = res.indicator_name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 42);
    const safeSlug = slug || `ind_${Date.now().toString().slice(-5)}`;
    const chosenVal = useLatestFallback
      ? (res.latest_available_value || '').replace(',', '.')
      : (res.scraped_value || '').replace(',', '.');
    const chosenYear = useLatestFallback
      ? res.latest_available_year || res.matched_year || '2025'
      : res.matched_year || res.target_year || '2025';

    const nextHistYears =
      res.historical_years.length > 0
        ? res.historical_years
        : chosenVal
        ? [chosenYear]
        : ['2025'];
    const parsedChosenNum = parseFloat(chosenVal);
    const nextHistValues =
      res.historical_values.length > 0 &&
      res.historical_values.length === nextHistYears.length
        ? res.historical_values
        : !Number.isNaN(parsedChosenNum)
        ? [parsedChosenNum]
        : [0];

    const nextUnit = res.unit || formData.unit;
    const nextChangesUnit = res.changes_unit || formData.changes_unit;
    setFormData((prev) => ({
      ...prev,
      id: isCreatingNew ? `${res.region_code}_${safeSlug}` : prev.id,
      statistic_id: isCreatingNew ? `stat_${safeSlug}` : prev.statistic_id,
      name: res.indicator_name,
      category: res.category,
      value: chosenVal || prev.value,
      unit: nextUnit,
      direction_semantics: res.direction_semantics,
      changes_unit: nextChangesUnit,
      changes_in_point: res.changes_in_point || '0.00',
      changes_in_percent: res.changes_in_percent || '0.00',
      period: res.period || 'Januari-Desember',
      periods: res.periods || 'Tahunan',
      year: /^\d{4}$/.test(chosenYear) ? chosenYear : '2025',
      release_date: res.release_date || prev.release_date,
      description: res.description || prev.description,
      hook_headline: res.hook_headline || prev.hook_headline,
      factfulness_myth: res.factfulness_myth || prev.factfulness_myth,
      factfulness_reality: res.factfulness_reality || prev.factfulness_reality,
      notes: res.source_reference || prev.notes,
      region_code: res.region_code || prev.region_code,
      region_name: res.region_name || prev.region_name,
      historical_years: nextHistYears,
      historical_values: nextHistValues,
    }));
    setSeriesRows(
      nextHistYears.map((yr, idx) => ({
        year: yr,
        value:
          nextHistValues[idx] !== undefined
            ? formatCleanNumberString(nextHistValues[idx])
            : '',
      }))
    );
    setIsCustomPrimaryUnit(!STANDARD_PRIMARY_UNITS.some((u) => u.value === nextUnit));
    setIsCustomChangesUnit(!STANDARD_CHANGES_UNITS.some((u) => u.value === nextChangesUnit));
    setValidationError('');
  };

  const handleSelectArticleForEdit = (art: DataJournalismArticle) => {
    setIsCreatingNewArticle(false);
    setArticleForm(art);
    setValidationError('');
  };

  const handleStartCreateNewArticle = () => {
    setIsCreatingNewArticle(true);
    setArticleForm({
      ...EMPTY_ARTICLE_TEMPLATE,
      id: `art_${Date.now().toString().slice(-6)}`,
      primary_indicator_id:
        indicators[0]?.id || 'kh_6108_pertumbuhan_ekonomi',
    });
    setValidationError('');
    setDraftStatusMsg('');
    setDraftErrorMsg('');
  };

  const handleToggleDraftIndicator = (indId: string) => {
    setDraftIndicatorIds((prev) =>
      prev.includes(indId) ? prev.filter((id) => id !== indId) : [...prev, indId]
    );
  };

  const handleGenerateAiArticleDraft = async () => {
    setDraftErrorMsg('');
    setDraftStatusMsg('');
    const chosen = headlineIndicators.filter((ind) =>
      draftIndicatorIds.includes(ind.id)
    );
    if (chosen.length === 0) {
      setDraftErrorMsg(
        'Pilih minimal satu indikator di daftar ceklis untuk membuat draf artikel.'
      );
      return;
    }

    setIsGeneratingDraft(true);
    try {
      // Build grounded Kalbar & National comparison context for matched indicators
      const keyCodes = ['6108', '6107', '6110', '6105', '6171', '6100', '0000'];
      const kalbarParts = chosen
        .map((ind) =>
          KALBAR_MULTI_REGION_BENCHMARKS.find(
            (m) => m.statistic_id === ind.statistic_id
          )
        )
        .filter(Boolean)
        .map((m) => {
          const vals = keyCodes
            .filter((c) => m!.regionValues[c] !== undefined)
            .map(
              (c) =>
                `${REGION_COLOR_PALETTE[c]?.shortName || c}: ${m!.regionValues[c]} ${m!.unit}`
            )
            .join(', ');
          return `${m!.title} (${vals})`;
        });

      const res = await apiFetch('/api/ai/generate-article', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          selectedIndicators: chosen.map((ind) => ({
            id: ind.id,
            name: ind.name,
            category: ind.category,
            value: ind.value,
            unit: ind.unit,
            year: ind.year,
            period: ind.period,
            region_name: ind.region_name,
            changes_in_point: ind.changes_in_point,
            changes_in_percent: ind.changes_in_percent,
            notes: ind.notes,
            historical_years: ind.historical_years,
            historical_values: ind.historical_values,
          })),
          focusTopic: draftFocusTopic.trim(),
          kalbarContext: kalbarParts.join(' | '),
        }),
      });

      const data = await res.json();
      if (!res.ok || !data?.success || !data?.draft) {
        throw new Error(
          data?.error ||
            'Gagal membuat draf artikel AI. Silakan coba beberapa saat lagi.'
        );
      }

      const d = data.draft;
      const todayIso = new Date().toISOString().slice(0, 10);
      setArticleForm((prev) => ({
        ...prev,
        title: d.title || prev.title,
        category: (d.category as IndicatorCategory) || chosen[0].category,
        kicker: d.kicker || prev.kicker,
        standfirst: d.standfirst || prev.standfirst,
        key_takeaway: d.key_takeaway || prev.key_takeaway,
        body_section_1_heading:
          d.body_section_1_heading || prev.body_section_1_heading,
        body_section_1_text: d.body_section_1_text || prev.body_section_1_text,
        pull_quote: d.pull_quote || prev.pull_quote,
        body_section_2_heading:
          d.body_section_2_heading || prev.body_section_2_heading,
        body_section_2_text: d.body_section_2_text || prev.body_section_2_text,
        primary_indicator_id: chosen[0].id,
        source_reference: d.source_reference || prev.source_reference,
        read_time: d.read_time || prev.read_time,
        published_date: formatIndonesianDate(todayIso),
        year: todayIso.slice(0, 4),
      }));

      setDraftStatusMsg(
        `Draf artikel dari ${chosen.length} indikator berhasil disusun! Silakan tinjau, sunting, dan kurasi seluruh kolom di bawah sebelum menerbitkannya.`
      );
    } catch (err: any) {
      setDraftErrorMsg(
        err?.message || 'Gagal menghubungi layanan AI untuk menyusun draf.'
      );
    } finally {
      setIsGeneratingDraft(false);
    }
  };

  const handleSubmitIndicator = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError('');

    const validPairs = seriesRows
      .map((r) => ({
        year: r.year.trim(),
        num: parseLocalizedNumber(r.value),
      }))
      .filter((p) => p.year !== '' && p.num !== null) as {
      year: string;
      num: number;
    }[];

    const sortedPairs = validPairs
      .sort((a, b) => Number(a.year) - Number(b.year))
      .slice(-BLUEPRINT_CONSTRAINTS.HISTORICAL_MAX_ITEMS);

    const parsedYears = sortedPairs.map((p) => p.year);
    const parsedValues = sortedPairs.map((p) => p.num);

    if (
      !BLUEPRINT_CONSTRAINTS.ID_PATTERN.test(formData.id) ||
      formData.id.length > BLUEPRINT_CONSTRAINTS.ID_MAX_LENGTH
    ) {
      setValidationError(
        'ID Indikator hanya boleh berisi huruf, angka, garis bawah (_), atau tanda hubung (-).'
      );
      return;
    }

    if (
      formData.name.trim().length < BLUEPRINT_CONSTRAINTS.NAME_MIN_LENGTH ||
      formData.name.trim().length > BLUEPRINT_CONSTRAINTS.NAME_MAX_LENGTH
    ) {
      setValidationError('Nama indikator wajib diisi (2 hingga 160 karakter).');
      return;
    }

    if (!BLUEPRINT_CONSTRAINTS.YEAR_PATTERN.test(formData.year)) {
      setValidationError(
        'Tahun harus terdiri dari 4 digit angka (contoh: 2025).'
      );
      return;
    }

    if (!formData.notes || formData.notes.trim().length < 3) {
      setValidationError(
        'Sumber rujukan data wajib dicantumkan untuk menjamin validitas data.'
      );
      return;
    }

    if (parsedYears.length === 0 || parsedYears.length !== parsedValues.length) {
      setValidationError(
        `Tabel deret waktu wajib berisi minimal 1 pasangan Tahun & Nilai yang valid (maksimal ${BLUEPRINT_CONSTRAINTS.HISTORICAL_MAX_ITEMS} baris).`
      );
      return;
    }

    if (parsedYears.some((y) => !/^\d{4}$/.test(y))) {
      setValidationError(
        'Setiap baris tahun pada tabel deret waktu harus berupa 4 digit angka (contoh: 2024).'
      );
      return;
    }

    let calcPointDelta = formData.changes_in_point;
    let calcPercentDelta = formData.changes_in_percent;
    if (parsedValues.length >= 2) {
      const latestVal = parsedValues[parsedValues.length - 1];
      const prevVal = parsedValues[parsedValues.length - 2];
      const diffPt = latestVal - prevVal;
      calcPointDelta = diffPt.toFixed(2);
      if (prevVal !== 0) {
        calcPercentDelta = ((diffPt / Math.abs(prevVal)) * 100).toFixed(2);
      }
    }

    const matchedRegion = regions.find((r) => r.code === formData.region_code);
    const cleanedMainValueNum = parseLocalizedNumber(formData.value);
    const normalizedMainValue =
      cleanedMainValueNum !== null
        ? formatCleanNumberString(cleanedMainValueNum)
        : formData.value.trim();

    const sanitizedPayload: StrategicIndicator = {
      ...formData,
      id: formData.id.trim(),
      statistic_id: (formData.statistic_id || formData.id).trim(),
      name: formData.name.trim().slice(0, BLUEPRINT_CONSTRAINTS.NAME_MAX_LENGTH),
      value: normalizedMainValue.slice(0, BLUEPRINT_CONSTRAINTS.VALUE_MAX_LENGTH),
      unit: (formData.unit.trim() || 'persen').slice(
        0,
        BLUEPRINT_CONSTRAINTS.UNIT_MAX_LENGTH
      ),
      changes_unit: (formData.changes_unit.trim() || formData.unit.trim() || 'poin').slice(
        0,
        BLUEPRINT_CONSTRAINTS.CHANGES_UNIT_MAX_LENGTH
      ) as ChangesUnit,
      description: formData.description
        .trim()
        .slice(0, BLUEPRINT_CONSTRAINTS.DESCRIPTION_MAX_LENGTH),
      hook_headline: formData.hook_headline
        .trim()
        .slice(0, BLUEPRINT_CONSTRAINTS.HOOK_HEADLINE_MAX_LENGTH),
      factfulness_myth: formData.factfulness_myth
        .trim()
        .slice(0, BLUEPRINT_CONSTRAINTS.FACTFULNESS_MYTH_MAX_LENGTH),
      factfulness_reality: formData.factfulness_reality
        .trim()
        .slice(0, BLUEPRINT_CONSTRAINTS.FACTFULNESS_REALITY_MAX_LENGTH),
      changes_in_point: calcPointDelta.slice(
        0,
        BLUEPRINT_CONSTRAINTS.CHANGES_MAX_LENGTH
      ),
      changes_in_percent: calcPercentDelta.slice(
        0,
        BLUEPRINT_CONSTRAINTS.CHANGES_MAX_LENGTH
      ),
      notes: formData.notes
        .trim()
        .slice(0, BLUEPRINT_CONSTRAINTS.NOTES_MAX_LENGTH),
      region_name: matchedRegion ? matchedRegion.name : formData.region_name,
      region_level: matchedRegion ? matchedRegion.level : formData.region_level,
      historical_years: parsedYears,
      historical_values: parsedValues,
      isPublic: true,
    };

    setIsSaving(true);
    setIndicatorFeedback(null);
    try {
      const res = await onSaveIndicator(sanitizedPayload, isCreatingNew);
      if (res && !res.ok) {
        const isConstraintErr = /direction_semantics|check constraint/i.test(
          res.message || ''
        );
        setIndicatorFeedback({
          type: 'error',
          message: isConstraintErr
            ? `${res.message} — Jika menyimpan arah "Netral", jalankan migrasi SQL supabase/migrations/003_add_neutral_direction_semantics.sql di Supabase SQL Editor terlebih dahulu.`
            : res.message,
        });
      } else {
        setIsCreatingNew(false);
        setFormData(sanitizedPayload);
        setIndicatorFeedback({
          type: res?.savedToCloud ? 'cloud' : 'local',
          message:
            res?.message ||
            'Indikator berhasil disimpan. Data aman saat halaman di-refresh.',
        });
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmitArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError('');

    if (
      !BLUEPRINT_CONSTRAINTS.ID_PATTERN.test(articleForm.id) ||
      articleForm.id.length > BLUEPRINT_CONSTRAINTS.ID_MAX_LENGTH
    ) {
      setValidationError(
        'ID Artikel hanya boleh berisi huruf, angka, garis bawah (_), atau tanda hubung (-).'
      );
      return;
    }

    if (articleForm.title.trim().length < 5) {
      setValidationError('Judul artikel wajib diisi (minimal 5 karakter).');
      return;
    }

    if (articleForm.standfirst.trim().length < 10) {
      setValidationError(
        'Ringkasan pembuka (standfirst) wajib diisi (minimal 10 karakter).'
      );
      return;
    }

    if (articleForm.body_section_1_text.trim().length < 10) {
      setValidationError('Isi pembahasan utama artikel wajib diisi.');
      return;
    }

    if (!BLUEPRINT_CONSTRAINTS.YEAR_PATTERN.test(articleForm.year)) {
      setValidationError('Tahun arsip harus 4 digit angka (contoh: 2026).');
      return;
    }

    const formattedPubDate = formatIndonesianDate(
      articleForm.published_date.trim() || '15 September 2026'
    );

    const sanitizedArticle: DataJournalismArticle = {
      ...articleForm,
      id: articleForm.id.trim(),
      title: articleForm.title
        .trim()
        .slice(0, BLUEPRINT_CONSTRAINTS.ARTICLE_TITLE_MAX_LENGTH),
      kicker: (articleForm.kicker.trim() || 'LAPORAN JURNALISME DATA').slice(
        0,
        80
      ),
      standfirst: articleForm.standfirst
        .trim()
        .slice(0, BLUEPRINT_CONSTRAINTS.ARTICLE_STANDFIRST_MAX_LENGTH),
      key_takeaway: (
        articleForm.key_takeaway.trim() || articleForm.standfirst.trim()
      ).slice(0, BLUEPRINT_CONSTRAINTS.ARTICLE_TAKEAWAY_MAX_LENGTH),
      body_section_1_heading: (
        articleForm.body_section_1_heading.trim() || 'Analisis Utama'
      ).slice(0, BLUEPRINT_CONSTRAINTS.ARTICLE_HEADING_MAX_LENGTH),
      body_section_1_text: articleForm.body_section_1_text
        .trim()
        .slice(0, BLUEPRINT_CONSTRAINTS.ARTICLE_BODY_MAX_LENGTH),
      pull_quote: articleForm.pull_quote
        .trim()
        .slice(0, BLUEPRINT_CONSTRAINTS.ARTICLE_QUOTE_MAX_LENGTH),
      body_section_2_heading: articleForm.body_section_2_heading
        .trim()
        .slice(0, BLUEPRINT_CONSTRAINTS.ARTICLE_HEADING_MAX_LENGTH),
      body_section_2_text: articleForm.body_section_2_text
        .trim()
        .slice(0, BLUEPRINT_CONSTRAINTS.ARTICLE_BODY_MAX_LENGTH),
      source_reference: (
        articleForm.source_reference.trim() ||
        'Publikasi Resmi BPS Kabupaten Kapuas Hulu'
      ).slice(0, BLUEPRINT_CONSTRAINTS.ARTICLE_SOURCE_MAX_LENGTH),
      published_date: formattedPubDate.slice(0, 40),
      read_time: (articleForm.read_time.trim() || '4 menit baca').slice(0, 32),
      author_name: (
        !articleForm.author_name.trim() ||
        articleForm.author_name.trim().toLowerCase() === 'fayadh'
          ? 'Fayadh Abiyyi'
          : articleForm.author_name.trim()
      ).slice(0, 60),
      isPublic: true,
    };

    setIsSaving(true);
    try {
      await onSaveArticle(sanitizedArticle, isCreatingNewArticle);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmitBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await onSaveBrandConfig({
        ...brandDraft,
        brand_name: brandDraft.brand_name
          .trim()
          .slice(0, BLUEPRINT_CONSTRAINTS.BRAND_NAME_MAX_LENGTH),
        sub_brand: brandDraft.sub_brand
          .trim()
          .slice(0, BLUEPRINT_CONSTRAINTS.SUB_BRAND_MAX_LENGTH),
        hero_hook_headline: brandDraft.hero_hook_headline
          .trim()
          .slice(0, BLUEPRINT_CONSTRAINTS.HERO_HOOK_MAX_LENGTH),
        hero_subhook: brandDraft.hero_subhook
          .trim()
          .slice(0, BLUEPRINT_CONSTRAINTS.HERO_SUBHOOK_MAX_LENGTH),
        isPublic: true,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const canAccessWorkspace = isAdmin || (!isSupabaseConfigured && localPreviewUnlocked);

  // =========================================================================
  // FULL-PAGE AUTH CHECK LOADING STATE (/admin)
  // =========================================================================
  if (isSupabaseConfigured && !authReady) {
    return (
      <div className="min-h-screen bg-[#F3F5F8] dark:bg-[#0B0F19] text-[#141414] dark:text-slate-100 flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-md bg-white dark:bg-[#111827] border border-neutral-200 dark:border-slate-800 rounded-2xl p-8 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/60 flex items-center justify-center text-[#0284C7] dark:text-sky-400">
              <RefreshCw className="w-5 h-5 animate-spin" />
            </div>
            <div>
              <h1 className="text-base font-extrabold text-[#141414] dark:text-white">
                Memeriksa Sesi Admin...
              </h1>
              <p className="text-xs text-neutral-500 dark:text-slate-400">
                Menghubungkan ke autentikasi Supabase
              </p>
            </div>
          </div>
          <div className="space-y-2.5 animate-pulse pt-2">
            <div className="h-10 rounded-xl bg-neutral-100 dark:bg-slate-800" />
            <div className="h-10 rounded-xl bg-neutral-100 dark:bg-slate-800" />
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // DEDICATED FULL-PAGE ADMIN LOGIN GATE (/admin)
  // =========================================================================
  if (!canAccessWorkspace) {
    return (
      <div className="min-h-screen bg-[#F3F5F8] dark:bg-[#0B0F19] text-[#141414] dark:text-slate-100 flex flex-col transition-colors duration-200">
        <header className="bg-white dark:bg-[#111827] border-b border-neutral-200 dark:border-slate-800">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-3.5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#0F172A] dark:bg-sky-600 text-white flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5 text-[#38BDF8] dark:text-white" />
              </div>
              <div className="min-w-0">
                <div className="text-sm sm:text-base font-black tracking-wider uppercase text-[#141414] dark:text-white truncate">
                  {brandConfig.brand_name}
                </div>
                <div className="text-[11px] text-neutral-500 dark:text-slate-400 truncate">
                  Portal Login Redaksi &amp; Admin
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {onToggleDarkMode && (
                <button
                  type="button"
                  onClick={onToggleDarkMode}
                  aria-label="Ubah Mode Gelap / Terang"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border border-neutral-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 text-neutral-700 dark:text-slate-200 hover:bg-neutral-100 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {isDarkMode ? (
                    <>
                      <Sun className="w-3.5 h-3.5 text-amber-400" />
                      <span className="hidden sm:inline">Light</span>
                    </>
                  ) : (
                    <>
                      <Moon className="w-3.5 h-3.5 text-slate-700" />
                      <span className="hidden sm:inline">Dark</span>
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border border-neutral-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[#141414] dark:text-slate-100 hover:bg-neutral-100 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Portal Publik</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center px-4 py-10">
          <div className="w-full max-w-md bg-white dark:bg-[#111827] border border-neutral-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
            <div className="h-1.5 w-full bg-[#0284C7]" />
            <div className="p-6 sm:p-8 space-y-6">
              <div className="space-y-1.5">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#0284C7] dark:text-sky-400">
                  Akses Khusus Redaksi
                </p>
                <h1 className="text-xl sm:text-2xl font-extrabold text-[#141414] dark:text-white tracking-tight">
                  Masuk ke Studio Admin
                </h1>
                <p className="text-xs sm:text-sm text-neutral-600 dark:text-slate-400 leading-relaxed">
                  Kelola indikator strategis, verifikasi data BPS, artikel jurnalisme data, dan sinkronisasi database Supabase.
                </p>
              </div>

              {user && !isAdmin ? (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-amber-800 dark:text-amber-300">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>Akun Belum Terdaftar sebagai Admin</span>
                    </div>
                    <p className="text-xs text-amber-900/90 dark:text-amber-200/90 leading-relaxed">
                      Anda masuk sebagai <strong>{user.email}</strong>, namun email ini belum didaftarkan di tabel <code className="font-mono-tabular">public.admins</code> di Supabase. Jalankan perintah SQL singkat ini sekali saja di <strong>Supabase Dashboard → SQL Editor</strong>:
                    </p>
                    <pre className="p-3 rounded-lg bg-[#0F172A] text-sky-200 text-[11px] font-mono-tabular overflow-x-auto leading-relaxed select-all">
{`INSERT INTO public.admins (user_id, email, role)
SELECT id, email, 'admin'
FROM auth.users
WHERE lower(email) = lower('${(user.email || '').replace(/'/g, "''")}')
ON CONFLICT (user_id) DO NOTHING;`}
                    </pre>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={async () => {
                          const sql = `INSERT INTO public.admins (user_id, email, role)\nSELECT id, email, 'admin'\nFROM auth.users\nWHERE lower(email) = lower('${(user.email || '').replace(/'/g, "''")}')\nON CONFLICT (user_id) DO NOTHING;`;
                          try {
                            await navigator.clipboard.writeText(sql);
                            setCopiedAdminSql(true);
                            setTimeout(() => setCopiedAdminSql(false), 2000);
                          } catch {
                            // clipboard blocked
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-200/80 dark:bg-amber-900/70 text-amber-950 dark:text-amber-100 hover:bg-amber-300/80 transition-colors cursor-pointer"
                      >
                        {copiedAdminSql ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>SQL Disalin</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Salin SQL</span>
                          </>
                        )}
                      </button>

                      {onRefreshAdminAccess && (
                        <button
                          type="button"
                          disabled={isCheckingAdminAccess}
                          onClick={async () => {
                            setIsCheckingAdminAccess(true);
                            try {
                              await onRefreshAdminAccess();
                            } finally {
                              setIsCheckingAdminAccess(false);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#0284C7] hover:bg-sky-700 text-white disabled:opacity-60 transition-colors cursor-pointer"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${isCheckingAdminAccess ? 'animate-spin' : ''}`} />
                          <span>{isCheckingAdminAccess ? 'Memeriksa...' : 'Cek Ulang Akses'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <button
                      type="button"
                      onClick={onAdminSignOut}
                      className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-[#141414] dark:bg-slate-800 hover:bg-neutral-800 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Keluar &amp; Ganti Akun</span>
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold text-neutral-700 dark:text-slate-200 bg-neutral-100 dark:bg-slate-800 hover:bg-neutral-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Kembali</span>
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleLoginSubmit} className="space-y-4">
                  {!isSupabaseConfigured && (
                    <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 space-y-2">
                      <p className="font-semibold">
                        Mode Pratinjau Lokal: Variabel <code className="font-mono-tabular">VITE_SUPABASE_URL</code> dan <code className="font-mono-tabular">VITE_SUPABASE_ANON_KEY</code> belum diatur di lingkungan ini.
                      </p>
                      <button
                        type="button"
                        onClick={() => setLocalPreviewUnlocked(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-amber-950 dark:text-amber-100 bg-amber-200/80 dark:bg-amber-900/70 hover:bg-amber-300/80 transition-colors cursor-pointer"
                      >
                        <span>Buka Pratinjau Studio Lokal</span>
                      </button>
                    </div>
                  )}

                  {authErrorMsg && (
                    <div className="flex items-start gap-2 text-xs font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70 px-3.5 py-2.5 rounded-xl">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{authErrorMsg}</span>
                    </div>
                  )}

                  <div>
                    <label htmlFor="admin-login-email" className={LABEL_CLASS}>
                      Email Admin
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-neutral-400 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="admin-login-email"
                        type="email"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="nama@domain.com"
                        autoComplete="username"
                        disabled={!isSupabaseConfigured || isSigningIn}
                        className="w-full pl-10 pr-4 py-3 text-sm bg-white dark:bg-slate-900 border border-neutral-300 dark:border-slate-700 rounded-xl text-[#141414] dark:text-slate-100 placeholder:text-neutral-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/15 transition-all disabled:opacity-60"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="admin-login-password" className={LABEL_CLASS}>
                      Kata Sandi
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-neutral-400 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="admin-login-password"
                        type={showPassword ? 'text' : 'password'}
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Masukkan password akun Supabase"
                        autoComplete="current-password"
                        disabled={!isSupabaseConfigured || isSigningIn}
                        className="w-full pl-10 pr-10 py-3 text-sm bg-white dark:bg-slate-900 border border-neutral-300 dark:border-slate-700 rounded-xl text-[#141414] dark:text-slate-100 placeholder:text-neutral-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/15 transition-all disabled:opacity-60"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 dark:hover:text-slate-200 cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={!isSupabaseConfigured || isSigningIn}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-extrabold text-white bg-[#0284C7] hover:bg-sky-700 rounded-xl disabled:opacity-50 transition-colors cursor-pointer shadow-xs"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>{isSigningIn ? 'Memverifikasi Akun...' : 'Masuk ke Studio Admin'}</span>
                  </button>
                </form>
              )}
            </div>
          </div>
        </main>
      </div>
    );
  }

  // =========================================================================
  // FULL-PAGE SPACIOUS ADMIN WORKSPACE (/admin — NO POPUP MODAL)
  // =========================================================================
  return (
    <div className="min-h-screen bg-[#F3F5F8] dark:bg-[#0B1120] text-[#141414] dark:text-slate-100 flex flex-col transition-colors duration-200">
      {/* Sticky Top Header + Navigation Tabs */}
      <header className="sticky top-0 z-40 shadow-xs">
        <div className="h-1 w-full bg-[#0284C7]" />
        <div className="bg-[#0F172A] text-white border-b border-slate-800">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <ShieldCheck className="w-6 h-6 text-[#38BDF8] shrink-0" />
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-slate-400 font-semibold">
                  <span className="uppercase tracking-wider">{brandConfig.brand_name}</span>
                  <span>/</span>
                  <span className="text-sky-300">Studio Redaksi Admin</span>
                </div>
                <h1 className="text-sm sm:text-base font-extrabold text-white truncate">
                  Kelola Indikator, Scraper BPS &amp; Jurnalisme Data
                </h1>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {user?.email && (
                <span className="hidden xl:inline-block text-xs font-medium text-slate-300 pr-2 border-r border-slate-700">
                  {user.email}
                </span>
              )}

              {(activeTab === 'indicators' || activeTab === 'articles') && (
                <button
                  type="button"
                  onClick={() => setIsWideEditorMode((prev) => !prev)}
                  title={
                    isWideEditorMode
                      ? 'Tampilkan daftar di samping'
                      : 'Perluas area penulisan menjadi layar penuh'
                  }
                  className="hidden lg:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {isWideEditorMode ? (
                    <>
                      <Minimize2 className="w-3.5 h-3.5" />
                      <span>Tampilkan Daftar</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 className="w-3.5 h-3.5" />
                      <span>Mode Fokus Editor</span>
                    </>
                  )}
                </button>
              )}

              {onToggleDarkMode && (
                <button
                  type="button"
                  onClick={onToggleDarkMode}
                  aria-label="Ubah Mode Gelap / Terang"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {isDarkMode ? (
                    <Sun className="w-3.5 h-3.5 text-amber-400" />
                  ) : (
                    <Moon className="w-3.5 h-3.5 text-slate-300" />
                  )}
                  <span className="hidden sm:inline">{isDarkMode ? 'Light' : 'Dark'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 transition-colors cursor-pointer whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Portal Publik</span>
              </button>

              {user ? (
                <button
                  type="button"
                  onClick={onAdminSignOut}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-rose-600/90 hover:bg-rose-600 text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Keluar</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setLocalPreviewUnlocked(false)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-600/90 hover:bg-amber-600 text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Kunci Pratinjau</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Clean Horizontal Navigation Tabs */}
        <div className="bg-white dark:bg-[#111827] border-b border-neutral-200 dark:border-slate-800">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-8 flex items-center gap-6 overflow-x-auto">
            <button
              type="button"
              onClick={() => {
                setActiveTab('indicators');
                setValidationError('');
              }}
              className={`py-3.5 text-xs sm:text-sm font-extrabold border-b-[3px] transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'indicators'
                  ? 'border-[#0284C7] text-[#141414] dark:text-white'
                  : 'border-transparent text-neutral-500 dark:text-slate-400 hover:text-[#141414] dark:hover:text-white'
              }`}
            >
              Kelola Indikator ({headlineIndicators.length})
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('scrape');
                setValidationError('');
              }}
              className={`py-3.5 text-xs sm:text-sm font-extrabold border-b-[3px] transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-2 ${
                activeTab === 'scrape'
                  ? 'border-[#0284C7] text-[#141414] dark:text-white'
                  : 'border-transparent text-neutral-500 dark:text-slate-400 hover:text-[#141414] dark:hover:text-white'
              }`}
            >
              <Globe className="w-4 h-4 text-[#0284C7] dark:text-sky-400" />
              <span>Scrape &amp; Verifikasi Data</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('articles');
                setValidationError('');
              }}
              className={`py-3.5 text-xs sm:text-sm font-extrabold border-b-[3px] transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-2 ${
                activeTab === 'articles'
                  ? 'border-[#B80000] text-[#141414] dark:text-white'
                  : 'border-transparent text-neutral-500 dark:text-slate-400 hover:text-[#141414] dark:hover:text-white'
              }`}
            >
              <BookOpen className="w-4 h-4 text-[#B80000] dark:text-rose-400" />
              <span>Studio Penulisan Artikel ({articles.length})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('branding');
                setValidationError('');
              }}
              className={`py-3.5 text-xs sm:text-sm font-extrabold border-b-[3px] transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'branding'
                  ? 'border-[#0284C7] text-[#141414] dark:text-white'
                  : 'border-transparent text-neutral-500 dark:text-slate-400 hover:text-[#141414] dark:hover:text-white'
              }`}
            >
              Brand &amp; Tagline
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('cloud');
                setValidationError('');
              }}
              className={`py-3.5 text-xs sm:text-sm font-extrabold border-b-[3px] transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'cloud'
                  ? 'border-[#0284C7] text-[#141414] dark:text-white'
                  : 'border-transparent text-neutral-500 dark:text-slate-400 hover:text-[#141414] dark:hover:text-white'
              }`}
            >
              Sinkronisasi Supabase
            </button>
          </div>
        </div>
      </header>

      {/* Spacious Full-Window Content Viewport */}
      <main className="max-w-[1440px] w-full mx-auto px-4 sm:px-8 py-6 sm:py-8 flex-1">
          {/* =================================================================
              TAB 1: KELOLA INDIKATOR (Spacious, Comfortable Form Fields)
             ================================================================= */}
          {activeTab === 'indicators' && (
            <div className="space-y-5">
              {/* Compact Plain-Language Workflow Guide: CRUD + Scrape BPS */}
              <div className="bg-white dark:bg-[#111827] border border-sky-200/90 dark:border-sky-900/70 rounded-2xl p-4 sm:p-5 shadow-xs">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-sky-50/70 dark:bg-sky-950/40 border border-sky-200/70 dark:border-sky-900/60">
                    <div className="font-extrabold text-[#0284C7] dark:text-sky-300 mb-1">
                      1. Tambah Indikator
                    </div>
                    <p className="text-neutral-600 dark:text-slate-300 leading-relaxed">
                      Klik <strong>Indikator Baru</strong>, isi formulir (atau tarik otomatis via Scrape Cepat di bawah), lalu klik <strong>Simpan ke Supabase</strong>.
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-neutral-50 dark:bg-slate-900 border border-neutral-200/80 dark:border-slate-800">
                    <div className="font-extrabold text-[#141414] dark:text-white mb-1">
                      2. Edit Indikator
                    </div>
                    <p className="text-neutral-600 dark:text-slate-300 leading-relaxed">
                      Klik nama indikator di daftar kiri, ubah angka atau deret tahunnya, lalu klik <strong>Simpan Perubahan</strong>. Data langsung permanen walau di-refresh.
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-900/60">
                    <div className="font-extrabold text-rose-700 dark:text-rose-300 mb-1">
                      3. Hapus Indikator
                    </div>
                    <p className="text-neutral-600 dark:text-slate-300 leading-relaxed">
                      Pilih indikator lalu klik <strong>Hapus Indikator</strong> &amp; konfirmasi. Indikator bawaan maupun buatan sendiri terhapus permanen di database.
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/60">
                    <div className="font-extrabold text-emerald-700 dark:text-emerald-300 mb-1">
                      4. Mekanisme Hasil Scrape
                    </div>
                    <p className="text-neutral-600 dark:text-slate-300 leading-relaxed">
                      Scrape Cepat di sini <em>mengisi form dulu</em> (klik Simpan agar masuk database). Scrape Lintas Wilayah di tab <strong>Scrape &amp; Verifikasi</strong> langsung menyimpan ke Supabase saat klik Terapkan.
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Sticky Sidebar Directory (3 cols, hidden when Wide Editor Mode is active) */}
              {!isWideEditorMode && (
                <div className="lg:col-span-4 xl:col-span-3 lg:sticky lg:top-[128px] bg-white dark:bg-[#111827] border border-neutral-200/95 dark:border-slate-800 rounded-2xl overflow-hidden flex flex-col max-h-[calc(100vh-156px)] shadow-xs">
                  <div className="p-4 bg-[#F8FAFC] dark:bg-slate-900 border-b border-neutral-200 dark:border-slate-800 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs sm:text-sm font-extrabold text-[#141414] dark:text-white">
                        Daftar Indikator ({filteredAdminIndicators.length})
                      </span>
                      <button
                        type="button"
                        onClick={handleStartCreateNew}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-white bg-[#0284C7] rounded-xl hover:bg-sky-700 transition-colors cursor-pointer shadow-2xs shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Indikator Baru</span>
                      </button>
                    </div>
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={indicatorSearch}
                        onChange={(e) => setIndicatorSearch(e.target.value)}
                        placeholder="Cari nama indikator atau wilayah..."
                        className="w-full pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-slate-800 border border-neutral-200 dark:border-slate-700 rounded-xl text-[#141414] dark:text-slate-100 placeholder:text-neutral-400 focus:outline-none focus:border-[#0284C7]"
                      />
                    </div>
                  </div>
                  <div className="divide-y divide-neutral-200/70 dark:divide-slate-800 overflow-y-auto flex-1">
                    {filteredAdminIndicators.map((ind) => (
                      <button
                        key={ind.id}
                        type="button"
                        onClick={() => handleSelectIndicatorForEdit(ind)}
                        className={`w-full text-left p-3.5 text-xs transition-colors cursor-pointer ${
                          !isCreatingNew && formData.id === ind.id
                            ? 'bg-sky-50/90 dark:bg-sky-950/50 ring-1 ring-inset ring-sky-200 dark:ring-sky-800'
                            : 'hover:bg-neutral-50 dark:hover:bg-slate-800/70 text-neutral-700 dark:text-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[11px] text-neutral-500 dark:text-slate-400 font-mono-tabular mb-1 gap-2">
                          <span className="truncate">{ind.region_name}</span>
                          <span className="font-bold text-[#0284C7] dark:text-sky-400 shrink-0">
                            {ind.value.replace('.', ',')} {ind.unit}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <div className="font-extrabold text-sm text-[#141414] dark:text-white leading-snug">
                            {ind.name}
                          </div>
                          {!ind.is_show && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 shrink-0">
                              Sembunyi
                            </span>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Right Spacious Indicator Form */}
              <form
                onSubmit={handleSubmitIndicator}
                className={`${
                  isWideEditorMode
                    ? 'lg:col-span-12'
                    : 'lg:col-span-8 xl:col-span-9'
                } space-y-6`}
              >
                {/* Form Header Card */}
                <div className="bg-white dark:bg-[#111827] border border-neutral-200/95 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#0284C7] dark:text-sky-400">
                      {isCreatingNew
                        ? 'FORMULIR INDIKATOR BARU'
                        : 'MODE EDIT INDIKATOR'}
                    </span>
                    <h3 className="text-lg sm:text-xl font-extrabold text-[#141414] dark:text-white mt-0.5">
                      {isCreatingNew
                        ? 'Tambah Indikator Strategis Baru'
                        : formData.name}
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {isWideEditorMode && (
                      <button
                        type="button"
                        onClick={handleStartCreateNew}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#0284C7] dark:text-sky-300 bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 rounded-xl hover:bg-sky-100 dark:hover:bg-sky-900/60 transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Buat Baru</span>
                      </button>
                    )}
                    {!isCreatingNew && isAdmin && (
                      confirmDeleteId === formData.id ? (
                        <div className="inline-flex items-center gap-2 bg-rose-50 dark:bg-rose-950/70 border border-rose-300 dark:border-rose-700 rounded-xl px-3 py-1.5">
                          <span className="text-xs font-bold text-rose-700 dark:text-rose-200">
                            Yakin hapus permanen?
                          </span>
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => handleConfirmDeleteIndicator(formData.id)}
                            className="px-2.5 py-1 text-xs font-extrabold text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer disabled:opacity-50"
                          >
                            Ya, Hapus
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1 text-xs font-bold text-neutral-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-neutral-200 dark:border-slate-700 rounded-lg cursor-pointer"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(formData.id)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-xl hover:bg-rose-100 dark:hover:bg-rose-900/50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                          <span>Hapus Indikator</span>
                        </button>
                      )
                    )}
                  </div>
                </div>

                {indicatorFeedback && (
                  <div
                    className={`p-4 rounded-2xl border text-xs sm:text-sm font-bold flex items-center gap-2.5 ${
                      indicatorFeedback.type === 'cloud'
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                        : indicatorFeedback.type === 'local'
                        ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-200'
                        : 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-200'
                    }`}
                  >
                    {indicatorFeedback.type === 'error' ? (
                      <AlertCircle className="w-4 h-4 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    )}
                    <span>{indicatorFeedback.message}</span>
                  </div>
                )}

                {validationError && (
                  <div className="p-4 bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 rounded-2xl text-sm text-rose-700 dark:text-rose-200 font-bold">
                    {validationError}
                  </div>
                )}

                {/* Automatic BPS Scrape Bar for New or Existing Indicator */}
                <NewIndicatorScrapeBar
                  indicatorName={formData.name}
                  regionCode={formData.region_code}
                  regions={regions}
                  onIndicatorNameChange={(nextName) =>
                    setFormData((prev) => ({ ...prev, name: nextName }))
                  }
                  onApplyResultToForm={handleApplyScrapedNewIndicator}
                />

                {/* Section 1: Identitas & Klasifikasi Indikator */}
                <div className="bg-white dark:bg-[#111827] border border-neutral-200/95 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs space-y-5">
                  <div className="border-b border-neutral-100 dark:border-slate-800 pb-3">
                    <h4 className="text-sm font-extrabold text-[#141414] dark:text-white">
                      1. Identitas &amp; Klasifikasi Indikator
                    </h4>
                    <p className="text-xs text-neutral-500 dark:text-slate-400">
                      Tentukan nama indikator, wilayah cakupan, dan kategori statistik.
                    </p>
                  </div>

                  <div>
                    <label className={LABEL_CLASS}>
                      Nama Indikator Strategis
                    </label>
                    <input
                      type="text"
                      value={formData.name}
                      onChange={(e) =>
                        setFormData({ ...formData, name: e.target.value })
                      }
                      placeholder="Contoh: Persentase Penduduk Miskin (P0)"
                      className={`${INPUT_CLASS} font-bold text-base`}
                      required
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className={LABEL_CLASS}>
                        Wilayah (Kabupaten / Provinsi / Nasional)
                      </label>
                      <CustomDropdown
                        value={formData.region_code}
                        onChange={(val) =>
                          setFormData({
                            ...formData,
                            region_code: val,
                          })
                        }
                        ariaLabel="Pilih Wilayah"
                        className="w-full"
                        menuWidthClass="w-full min-w-[260px]"
                        options={regions.map((r) => ({
                          value: r.code,
                          label: `${r.name} (${r.code})`,
                          sublabel: r.level,
                        }))}
                      />
                    </div>

                    <div>
                      <label className={LABEL_CLASS}>Kategori Statistik</label>
                      <CustomDropdown
                        value={formData.category}
                        onChange={(val) =>
                          setFormData({
                            ...formData,
                            category: val as IndicatorCategory,
                          })
                        }
                        ariaLabel="Pilih Kategori Statistik"
                        className="w-full"
                        menuWidthClass="w-full min-w-[260px]"
                        options={[
                          { value: 'Statistik Ekonomi', label: 'Statistik Ekonomi' },
                          {
                            value: 'Statistik Demografi & Sosial',
                            label: 'Statistik Demografi & Sosial',
                          },
                          {
                            value: 'Statistik Lingkungan Hidup & Multi-Domain',
                            label: 'Statistik Lingkungan Hidup & Multi-Domain',
                          },
                        ]}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className={LABEL_CLASS}>
                        ID Dokumen (Unik di Database)
                      </label>
                      <input
                        type="text"
                        value={formData.id}
                        disabled={!isCreatingNew}
                        onChange={(e) =>
                          setFormData({ ...formData, id: e.target.value })
                        }
                        className={`${INPUT_CLASS} font-mono-tabular`}
                        required
                      />
                    </div>

                    <div>
                      <label className={LABEL_CLASS}>
                        Arah Interpretasi Kinerja
                      </label>
                      <CustomDropdown
                        value={formData.direction_semantics}
                        onChange={(val) =>
                          setFormData({
                            ...formData,
                            direction_semantics: val as DirectionSemantics,
                          })
                        }
                        ariaLabel="Pilih Arah Interpretasi Kinerja"
                        className="w-full"
                        menuWidthClass="w-full min-w-[280px]"
                        options={[
                          {
                            value: 'higher_is_better',
                            label: 'Semakin Tinggi Semakin Baik (IPM, PDRB, UHH)',
                          },
                          {
                            value: 'lower_is_better',
                            label: 'Semakin Rendah Semakin Baik (Kemiskinan, TPT, Gini)',
                          },
                          {
                            value: 'neutral',
                            label: 'Netral / Angka Referensi (Garis Kemiskinan, Populasi, Harga)',
                          },
                        ]}
                      />
                      {(() => {
                        const suggested = inferSuggestedDirectionSemantics(formData.name);
                        if (!suggested || suggested === formData.direction_semantics) {
                          return null;
                        }
                        const labelText =
                          suggested === 'neutral'
                            ? 'Netral / Referensi'
                            : 'Semakin rendah semakin baik';
                        return (
                          <button
                            type="button"
                            onClick={() =>
                              setFormData((prev) => ({
                                ...prev,
                                direction_semantics: suggested,
                              }))
                            }
                            className="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-sky-50 dark:bg-slate-800 text-slate-700 dark:text-sky-200 border border-sky-200 dark:border-slate-600 hover:bg-sky-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                          >
                            <span>
                              Saran otomatis untuk indikator ini: {labelText} (Klik untuk pakai)
                            </span>
                          </button>
                        );
                      })()}
                    </div>
                  </div>
                </div>

                {/* Section 2: Nilai Capaian, Satuan, & Tanggal Pembaruan */}
                <div className="bg-white dark:bg-[#111827] border border-neutral-200/95 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs space-y-5">
                  <div className="border-b border-neutral-100 dark:border-slate-800 pb-3">
                    <h4 className="text-sm font-extrabold text-[#141414] dark:text-white">
                      2. Capaian Utama, Satuan, &amp; Tanggal Pembaruan Data
                    </h4>
                    <p className="text-xs text-neutral-500 dark:text-slate-400">
                      Capaian utama dan selisih perubahan tersinkronisasi otomatis dari baris terbaru tabel deret waktu, dan Anda dapat memilih satuan standar atau menambahkan satuan kustom.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className={LABEL_CLASS}>
                        Nilai Capaian Utama (otomatis dari tahun terbaru)
                      </label>
                      <input
                        type="text"
                        value={formData.value}
                        onChange={(e) =>
                          setFormData({ ...formData, value: e.target.value })
                        }
                        className={`${INPUT_CLASS} font-mono-tabular font-extrabold text-base`}
                        required
                      />
                    </div>

                    <div>
                      <label className={LABEL_CLASS}>
                        Satuan Utama Indikator
                      </label>
                      <CustomDropdown
                        value={
                          isCustomPrimaryUnit
                            ? '__custom__'
                            : STANDARD_PRIMARY_UNITS.some((u) => u.value === formData.unit)
                            ? formData.unit
                            : '__custom__'
                        }
                        onChange={(val) => {
                          if (val === '__custom__') {
                            setIsCustomPrimaryUnit(true);
                          } else {
                            setIsCustomPrimaryUnit(false);
                            setFormData({ ...formData, unit: val });
                          }
                        }}
                        ariaLabel="Pilih Satuan Utama Indikator"
                        className="w-full"
                        menuWidthClass="w-full min-w-[220px]"
                        options={[
                          ...STANDARD_PRIMARY_UNITS,
                          { value: '__custom__', label: 'Satuan Kustom...' },
                        ]}
                      />
                      {(isCustomPrimaryUnit ||
                        !STANDARD_PRIMARY_UNITS.some((u) => u.value === formData.unit)) && (
                        <input
                          type="text"
                          value={formData.unit}
                          maxLength={BLUEPRINT_CONSTRAINTS.UNIT_MAX_LENGTH}
                          onChange={(e) =>
                            setFormData({ ...formData, unit: e.target.value })
                          }
                          placeholder="Tulis satuan kustom, mis. kg/kapita atau kWh/bulan"
                          className={`${INPUT_CLASS} mt-2`}
                          required
                        />
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className={LABEL_CLASS}>
                        Satuan Perubahan (Delta)
                      </label>
                      <CustomDropdown
                        value={
                          isCustomChangesUnit
                            ? '__custom__'
                            : STANDARD_CHANGES_UNITS.some((u) => u.value === formData.changes_unit)
                            ? formData.changes_unit
                            : '__custom__'
                        }
                        onChange={(val) => {
                          if (val === '__custom__') {
                            setIsCustomChangesUnit(true);
                          } else {
                            setIsCustomChangesUnit(false);
                            setFormData({
                              ...formData,
                              changes_unit: val as ChangesUnit,
                            });
                          }
                        }}
                        ariaLabel="Pilih Satuan Perubahan"
                        className="w-full"
                        menuWidthClass="w-full min-w-[220px]"
                        options={[
                          ...STANDARD_CHANGES_UNITS,
                          { value: '__custom__', label: 'Satuan Kustom...' },
                        ]}
                      />
                      {(isCustomChangesUnit ||
                        !STANDARD_CHANGES_UNITS.some((u) => u.value === formData.changes_unit)) && (
                        <input
                          type="text"
                          value={formData.changes_unit}
                          maxLength={BLUEPRINT_CONSTRAINTS.CHANGES_UNIT_MAX_LENGTH}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              changes_unit: e.target.value as ChangesUnit,
                            })
                          }
                          placeholder="Tulis satuan perubahan kustom, mis. kg/kapita"
                          className={`${INPUT_CLASS} mt-2`}
                        />
                      )}
                    </div>

                    <div>
                      <label className={LABEL_CLASS}>
                        Tanggal Pembaruan Data (Tampil:{' '}
                        <span className="text-[#0284C7]">
                          {formatIndonesianDate(formData.release_date)}
                        </span>
                        )
                      </label>
                      <input
                        type="date"
                        value={formData.release_date}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            release_date: e.target.value,
                          })
                        }
                        className={`${INPUT_CLASS} font-mono-tabular`}
                        required
                      />
                    </div>
                  </div>

                  {/* Soft non-blocking plausibility warnings for unit-value pairing */}
                  {(() => {
                    const rowNums = seriesRows
                      .map((r) => parseLocalizedNumber(r.value))
                      .filter((n): n is number => n !== null);
                    const mainNum = parseLocalizedNumber(formData.value);
                    const checkVals =
                      rowNums.length > 0 ? rowNums : mainNum !== null ? [mainNum] : [];
                    const warnings = checkUnitValuePlausibility(
                      formData.unit,
                      checkVals,
                      formData.name
                    );
                    if (warnings.length === 0) return null;
                    return (
                      <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-800 space-y-1.5">
                        <div className="flex items-center gap-2 text-xs font-extrabold text-amber-900 dark:text-amber-200">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <span>Peringatan Cek Kewajaran Satuan &amp; Nilai (Tetap Bisa Disimpan)</span>
                        </div>
                        <ul className="list-disc pl-5 space-y-0.5 text-xs text-amber-800 dark:text-amber-200/90">
                          {warnings.map((w, idx) => (
                            <li key={idx}>{w}</li>
                          ))}
                        </ul>
                      </div>
                    );
                  })()}
                </div>

                {/* Section 3: Periode & Tabel Deret Waktu Historis + Tempel Excel */}
                <div className="bg-white dark:bg-[#111827] border border-neutral-200/95 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-neutral-100 dark:border-slate-800 pb-3">
                    <div>
                      <h4 className="text-sm font-extrabold text-[#141414] dark:text-white">
                        3. Periode &amp; Tabel Deret Waktu Historis (Grafik Tren)
                      </h4>
                      <p className="text-xs text-neutral-500 dark:text-slate-400">
                        Isi pasangan Tahun &amp; Nilai langsung di tabel, atau tempel dua kolom langsung dari Excel / Google Sheets (format koma Indonesia maupun titik otomatis dikenali).
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className={LABEL_CLASS}>Label Periode</label>
                      <input
                        type="text"
                        value={formData.period}
                        onChange={(e) =>
                          setFormData({ ...formData, period: e.target.value })
                        }
                        placeholder="Maret / Januari-Desember"
                        className={INPUT_CLASS}
                        required
                      />
                    </div>

                    <div>
                      <label className={LABEL_CLASS}>Tahun Data</label>
                      <input
                        type="text"
                        value={formData.year}
                        onChange={(e) =>
                          setFormData({ ...formData, year: e.target.value })
                        }
                        maxLength={4}
                        className={`${INPUT_CLASS} font-mono-tabular`}
                        required
                      />
                    </div>

                    <div>
                      <label className={LABEL_CLASS}>Frekuensi Rilis</label>
                      <CustomDropdown
                        value={formData.periods}
                        onChange={(val) =>
                          setFormData({
                            ...formData,
                            periods: val as PeriodCadence,
                          })
                        }
                        ariaLabel="Pilih Frekuensi Rilis"
                        className="w-full"
                        menuWidthClass="w-full min-w-[180px]"
                        options={[
                          { value: 'Tahunan', label: 'Tahunan' },
                          { value: 'Semesteran', label: 'Semesteran' },
                          { value: 'Triwulanan', label: 'Triwulanan' },
                          { value: 'Bulanan', label: 'Bulanan' },
                        ]}
                      />
                    </div>
                  </div>

                  {/* Table Toolbar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleAddSeriesRow}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-[#0284C7] hover:bg-sky-700 transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Tambah Tahun</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowExcelPaste((prev) => !prev);
                          setExcelPasteFeedback(null);
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                          showExcelPaste
                            ? 'bg-slate-800 text-white border-slate-800 dark:bg-sky-600 dark:border-sky-600'
                            : 'bg-neutral-50 dark:bg-slate-800 text-neutral-700 dark:text-slate-200 border-neutral-300 dark:border-slate-700 hover:bg-neutral-100 dark:hover:bg-slate-700'
                        }`}
                      >
                        <ClipboardPaste className="w-3.5 h-3.5" />
                        <span>Tempel dari Excel</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleSortSeriesRows}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-neutral-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-neutral-300 dark:border-slate-700 hover:bg-neutral-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                      >
                        <ArrowUpDown className="w-3.5 h-3.5" />
                        <span>Urutkan Tahun</span>
                      </button>
                    </div>
                    <span className="text-[11px] font-mono-tabular font-semibold text-neutral-500 dark:text-slate-400">
                      {seriesRows.length}/{BLUEPRINT_CONSTRAINTS.HISTORICAL_MAX_ITEMS} baris
                    </span>
                  </div>

                  {/* Collapsible Excel Paste Box */}
                  {showExcelPaste && (
                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/90 border border-neutral-200 dark:border-slate-700 space-y-2.5">
                      <label className="block text-xs font-extrabold text-neutral-800 dark:text-slate-200">
                        Tempel 2 Kolom dari Excel / Sheets (Tahun &amp; Nilai)
                      </label>
                      <textarea
                        rows={4}
                        value={excelPasteText}
                        onChange={(e) => setExcelPasteText(e.target.value)}
                        placeholder={`Contoh:\n2021\t512.400\n2022\t538.900\n2023\t564.120\n2024\t589.450`}
                        className={`${INPUT_CLASS} font-mono-tabular text-xs leading-relaxed`}
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleImportExcelText(excelPasteText)}
                          className="px-3.5 py-2 rounded-lg text-xs font-extrabold text-white bg-emerald-600 hover:bg-emerald-700 transition-colors cursor-pointer"
                        >
                          Impor ke Tabel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowExcelPaste(false);
                            setExcelPasteText('');
                            setExcelPasteFeedback(null);
                          }}
                          className="px-3 py-2 rounded-lg text-xs font-bold text-neutral-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-neutral-300 dark:border-slate-700 cursor-pointer"
                        >
                          Tutup
                        </button>
                      </div>
                    </div>
                  )}

                  {excelPasteFeedback && (
                    <div
                      className={`p-2.5 rounded-lg text-xs font-bold border ${
                        excelPasteFeedback.type === 'ok'
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                          : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200'
                      }`}
                    >
                      {excelPasteFeedback.message}
                    </div>
                  )}

                  {/* Interactive Time-Series Table */}
                  <div
                    className="overflow-x-auto rounded-xl border border-neutral-200 dark:border-slate-700"
                    onPaste={(e) => {
                      const pasted = e.clipboardData?.getData('text') || '';
                      if (pasted.includes('\n') || pasted.includes('\t')) {
                        e.preventDefault();
                        handleImportExcelText(pasted);
                      }
                    }}
                  >
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-[#F8FAFC] dark:bg-slate-800/80 border-b border-neutral-200 dark:border-slate-700 text-neutral-600 dark:text-slate-300">
                          <th className="px-3 py-2.5 text-left font-extrabold w-28">
                            Tahun
                          </th>
                          <th className="px-3 py-2.5 text-left font-extrabold">
                            Nilai ({formData.unit || 'satuan'})
                          </th>
                          <th className="px-3 py-2.5 text-right font-extrabold w-36">
                            Selisih YoY
                          </th>
                          <th className="px-3 py-2.5 text-center font-extrabold w-16">
                            Aksi
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-200/80 dark:divide-slate-800">
                        {seriesRows.map((row, idx) => {
                          const currNum = parseLocalizedNumber(row.value);
                          const prevNum =
                            idx > 0 ? parseLocalizedNumber(seriesRows[idx - 1].value) : null;
                          const delta =
                            currNum !== null && prevNum !== null
                              ? currNum - prevNum
                              : null;
                          return (
                            <tr
                              key={idx}
                              className="bg-white dark:bg-slate-900/60 hover:bg-neutral-50/70 dark:hover:bg-slate-800/40"
                            >
                              <td className="px-3 py-2">
                                <input
                                  type="text"
                                  maxLength={4}
                                  value={row.year}
                                  placeholder="2025"
                                  onChange={(e) => {
                                    const val = e.target.value.replace(/[^\d]/g, '');
                                    const next = seriesRows.map((r, i) =>
                                      i === idx ? { ...r, year: val } : r
                                    );
                                    syncSeriesRowsToForm(next);
                                  }}
                                  className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-neutral-300 dark:border-slate-700 font-mono-tabular font-bold text-[#141414] dark:text-slate-100 focus:outline-none focus:border-[#0284C7]"
                                />
                              </td>
                              <td className="px-3 py-2">
                                <input
                                  type="text"
                                  value={row.value}
                                  placeholder="Contoh: 589.450 atau 6,16"
                                  onChange={(e) => {
                                    const next = seriesRows.map((r, i) =>
                                      i === idx ? { ...r, value: e.target.value } : r
                                    );
                                    syncSeriesRowsToForm(next);
                                  }}
                                  className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-neutral-300 dark:border-slate-700 font-mono-tabular font-bold text-[#141414] dark:text-slate-100 focus:outline-none focus:border-[#0284C7]"
                                />
                              </td>
                              <td className="px-3 py-2 text-right font-mono-tabular font-bold text-neutral-600 dark:text-slate-300 whitespace-nowrap">
                                {delta !== null ? (
                                  <span
                                    className={
                                      formData.direction_semantics === 'neutral'
                                        ? 'text-slate-700 dark:text-sky-300'
                                        : ''
                                    }
                                  >
                                    {delta > 0 ? '+' : ''}
                                    {delta.toLocaleString('id-ID', {
                                      maximumFractionDigits: 2,
                                    })}
                                  </span>
                                ) : (
                                  <span className="text-neutral-400 dark:text-slate-600">
                                    —
                                  </span>
                                )}
                              </td>
                              <td className="px-3 py-2 text-center">
                                <button
                                  type="button"
                                  disabled={seriesRows.length <= 1}
                                  onClick={() => {
                                    const next = seriesRows.filter((_, i) => i !== idx);
                                    syncSeriesRowsToForm(next);
                                  }}
                                  aria-label={`Hapus baris tahun ${row.year}`}
                                  className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 disabled:opacity-30 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Section 4: Sumber Rujukan Resmi & Definisi Indikator */}
                <div className="bg-white dark:bg-[#111827] border border-neutral-200/95 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs space-y-5">
                  <div className="border-b border-neutral-100 dark:border-slate-800 pb-3">
                    <h4 className="text-sm font-extrabold text-[#141414] dark:text-white">
                      4. Sumber Rujukan Resmi, Definisi &amp; Narasi Indikator
                    </h4>
                    <p className="text-xs text-neutral-500 dark:text-slate-400">
                      Definisi SIRUSA dan narasi kunci dapat terisi otomatis melalui tombol Tarik Data + SIRUSA di atas dan tetap bebas disunting.
                    </p>
                  </div>

                  <div>
                    <label className={LABEL_CLASS}>
                      Sumber Rujukan Data Resmi (Wajib Dicantumkan)
                    </label>
                    <input
                      type="text"
                      value={formData.notes}
                      onChange={(e) =>
                        setFormData({ ...formData, notes: e.target.value })
                      }
                      placeholder="Contoh: BRS Profil Kemiskinan Kabupaten Kapuas Hulu Maret 2025 (Susenas BPS)"
                      className={INPUT_CLASS}
                      required
                    />
                  </div>

                  <div>
                    <label className={LABEL_CLASS}>
                      Temuan Kunci / Ringkasan Sorotan (Ditampilkan di Mode Presentasi)
                    </label>
                    <textarea
                      rows={2}
                      value={formData.hook_headline}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          hook_headline: e.target.value,
                        })
                      }
                      placeholder="Ringkasan singkat satu kalimat mengenai makna capaian indikator ini..."
                      className={`${INPUT_CLASS} leading-relaxed`}
                    />
                  </div>

                  <div>
                    <label className={LABEL_CLASS}>
                      Definisi &amp; Metodologi Indikator (SIRUSA BPS)
                    </label>
                    <textarea
                      rows={3}
                      value={formData.description}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          description: e.target.value,
                        })
                      }
                      placeholder="Jelaskan konsep, definisi operasional, dan metode penghitungan indikator..."
                      className={`${INPUT_CLASS} leading-relaxed`}
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className={LABEL_CLASS}>
                        Anggapan Umum / Mitos (Opsional)
                      </label>
                      <textarea
                        rows={2}
                        value={formData.factfulness_myth}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            factfulness_myth: e.target.value,
                          })
                        }
                        placeholder="Anggapan keliru yang sering beredar di masyarakat..."
                        className={`${INPUT_CLASS} leading-relaxed`}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>
                        Fakta Statistik / Realitas BPS (Opsional)
                      </label>
                      <textarea
                        rows={2}
                        value={formData.factfulness_reality}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            factfulness_reality: e.target.value,
                          })
                        }
                        placeholder="Penjelasan faktual sesuai metodologi BPS..."
                        className={`${INPUT_CLASS} leading-relaxed`}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-neutral-100 dark:border-slate-800">
                    <label className="inline-flex items-center gap-2.5 text-sm font-bold text-neutral-700 dark:text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.is_show}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            is_show: e.target.checked,
                          })
                        }
                        className="w-4 h-4 accent-[#0284C7]"
                      />
                      <span>Tampilkan Indikator Ini di Grid Utama</span>
                    </label>

                    <button
                      type="submit"
                      disabled={!isAdmin || isSaving}
                      className="inline-flex items-center gap-2 px-6 py-3 text-sm font-extrabold text-white bg-[#0284C7] rounded-xl hover:bg-sky-700 disabled:opacity-50 transition-colors cursor-pointer shadow-sm"
                    >
                      <Save className="w-4 h-4" />
                      <span>
                        {isSaving
                          ? 'Menyimpan ke Supabase...'
                          : isCreatingNew
                          ? 'Simpan Indikator Baru ke Supabase'
                          : 'Simpan Perubahan ke Supabase'}
                      </span>
                    </button>
                  </div>
                </div>
              </form>
              </div>
            </div>
          )}

          {/* =================================================================
              TAB 2: STUDIO PENULISAN ARTIKEL JURNALISME DATA (Spacious Editorial CMS)
             ================================================================= */}
          {activeTab === 'articles' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Sticky Article Directory (Hidden when Wide Editor Mode is toggled) */}
              {!isWideEditorMode && (
                <div className="lg:col-span-4 xl:col-span-3 lg:sticky lg:top-[128px] bg-white dark:bg-[#111827] border border-neutral-200/95 dark:border-slate-800 rounded-2xl overflow-hidden flex flex-col max-h-[calc(100vh-156px)] shadow-xs">
                  <div className="p-4 bg-[#F8FAFC] dark:bg-slate-900 border-b border-neutral-200 dark:border-slate-800 flex items-center justify-between">
                    <span className="text-xs sm:text-sm font-extrabold text-[#141414] dark:text-white">
                      Arsip Artikel ({articles.length})
                    </span>
                    <button
                      type="button"
                      onClick={handleStartCreateNewArticle}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-white bg-[#B80000] rounded-xl hover:bg-red-800 transition-colors cursor-pointer shadow-2xs"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tulis Baru</span>
                    </button>
                  </div>
                  <div className="divide-y divide-neutral-200/70 dark:divide-slate-800 overflow-y-auto flex-1">
                    {articles.map((art) => (
                      <button
                        key={art.id}
                        type="button"
                        onClick={() => handleSelectArticleForEdit(art)}
                        className={`w-full text-left p-3.5 text-xs transition-colors cursor-pointer ${
                          !isCreatingNewArticle && articleForm.id === art.id
                            ? 'bg-red-50/80 dark:bg-rose-950/40 ring-1 ring-inset ring-rose-200 dark:ring-rose-800'
                            : 'hover:bg-neutral-50 dark:hover:bg-slate-800/70 text-neutral-700 dark:text-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[11px] text-neutral-500 dark:text-slate-400 mb-1">
                          <span>{formatIndonesianDate(art.published_date)}</span>
                          {art.is_featured && (
                            <span className="text-[#0284C7] dark:text-sky-300 font-extrabold bg-sky-100 dark:bg-sky-950 px-2 py-0.5 rounded-md text-[10px]">
                              Sorotan
                            </span>
                          )}
                        </div>
                        <div className="font-extrabold text-sm text-[#141414] dark:text-white line-clamp-2 leading-snug">
                          {art.title}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Right Spacious Article Writing Studio */}
              <form
                onSubmit={handleSubmitArticle}
                className={`${
                  isWideEditorMode
                    ? 'lg:col-span-12'
                    : 'lg:col-span-8 xl:col-span-9'
                } space-y-6`}
              >
                {/* Studio Top Header */}
                <div className="bg-white dark:bg-[#111827] border border-neutral-200/95 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#B80000] dark:text-rose-400">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>
                        {isCreatingNewArticle
                          ? 'STUDIO PENULISAN ARTIKEL BARU'
                          : 'EDITOR REDAKSI ARTIKEL'}
                      </span>
                    </span>
                    <h3 className="text-lg sm:text-xl font-extrabold text-[#141414] dark:text-white mt-0.5">
                      {isCreatingNewArticle
                        ? 'Tulis Artikel Jurnalisme Data Baru'
                        : articleForm.title}
                    </h3>
                  </div>

                  <div className="flex items-center gap-2.5">
                    {isWideEditorMode && (
                      <button
                        type="button"
                        onClick={handleStartCreateNewArticle}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#B80000] dark:text-rose-300 bg-red-50 dark:bg-rose-950/50 border border-red-200 dark:border-rose-800 rounded-xl hover:bg-red-100 dark:hover:bg-rose-900/50 transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Artikel Baru</span>
                      </button>
                    )}
                    {!isCreatingNewArticle && isAdmin && (
                      <button
                        type="button"
                        onClick={() => onDeleteArticle(articleForm.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-xl hover:bg-rose-100 dark:hover:bg-rose-900/50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>Hapus Artikel</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* AI Organic Multi-Indicator Article Draft Generator */}
                <div className="bg-white dark:bg-[#111827] border border-sky-200 dark:border-sky-900/70 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-neutral-100 dark:border-slate-800">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#0284C7] dark:text-sky-400">
                        <Sparkles className="w-4 h-4 shrink-0" />
                        <span>Susun Draf Artikel Organik Berbasis Indikator (AI)</span>
                      </div>
                      <p className="text-xs text-neutral-500 dark:text-slate-400 mt-0.5">
                        Pilih beberapa indikator dan sudut pandang liputan. Draf otomatis mengisi formulir di bawah agar dapat Anda sunting dan kurasi penuh.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 text-xs font-bold">
                      <button
                        type="button"
                        onClick={() =>
                          setDraftIndicatorIds(
                            headlineIndicators.slice(0, 3).map((i) => i.id)
                          )
                        }
                        className="px-2.5 py-1 rounded-lg bg-neutral-100 dark:bg-slate-800 text-neutral-700 dark:text-slate-200 hover:bg-neutral-200 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        Pilih 3 Utama
                      </button>
                      <button
                        type="button"
                        onClick={() => setDraftIndicatorIds([])}
                        className="px-2.5 py-1 rounded-lg bg-neutral-100 dark:bg-slate-800 text-neutral-600 dark:text-slate-400 hover:bg-neutral-200 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        Kosongkan
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-extrabold text-neutral-700 dark:text-slate-200 mb-2">
                      Ceklis Indikator Sumber Data ({draftIndicatorIds.length} dipilih):
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-44 overflow-y-auto pr-1">
                      {headlineIndicators.map((ind) => {
                        const isChecked = draftIndicatorIds.includes(ind.id);
                        return (
                          <button
                            key={ind.id}
                            type="button"
                            onClick={() => handleToggleDraftIndicator(ind.id)}
                            className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-left text-xs font-bold transition-colors cursor-pointer ${
                              isChecked
                                ? 'bg-sky-50 dark:bg-sky-950/60 border-[#0284C7] text-[#141414] dark:text-white'
                                : 'bg-[#F8FAFC] dark:bg-slate-900 border-neutral-200 dark:border-slate-700 text-neutral-600 dark:text-slate-400 hover:text-[#141414] dark:hover:text-slate-200'
                            }`}
                          >
                            {isChecked ? (
                              <CheckSquare className="w-4 h-4 text-[#0284C7] dark:text-sky-400 shrink-0" />
                            ) : (
                              <Square className="w-4 h-4 text-neutral-300 dark:text-slate-600 shrink-0" />
                            )}
                            <span className="truncate">
                              {ind.name} ({ind.value.replace('.', ',')} {ind.unit})
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                    <div className="flex-1">
                      <label className={LABEL_CLASS}>
                        Fokus Topik / Sudut Pandang Liputan (Opsional)
                      </label>
                      <input
                        type="text"
                        value={draftFocusTopic}
                        onChange={(e) => setDraftFocusTopic(e.target.value)}
                        placeholder="Contoh: Dampak ketahanan pangan dan perikanan sungai terhadap penurunan kemiskinan Kapuas Hulu"
                        className={INPUT_CLASS}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleGenerateAiArticleDraft}
                      disabled={isGeneratingDraft || draftIndicatorIds.length === 0}
                      className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-xs sm:text-sm font-extrabold text-white bg-[#0284C7] hover:bg-sky-700 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-xs"
                    >
                      {isGeneratingDraft ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>Menyusun Draf...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-4 h-4" />
                          <span>Buat Draft Artikel AI</span>
                        </>
                      )}
                    </button>
                  </div>

                  {draftErrorMsg && (
                    <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-700 dark:text-rose-200">
                      {draftErrorMsg}
                    </div>
                  )}

                  {draftStatusMsg && (
                    <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-800 dark:text-emerald-200 flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <span>{draftStatusMsg}</span>
                    </div>
                  )}
                </div>

                {validationError && (
                  <div className="p-4 bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 rounded-2xl text-sm text-rose-700 dark:text-rose-200 font-bold">
                    {validationError}
                  </div>
                )}

                {/* Card 1: Judul Utama & Klasifikasi Rubrik */}
                <div className="bg-white dark:bg-[#111827] border border-neutral-200/95 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs space-y-5">
                  <div className="border-b border-neutral-100 dark:border-slate-800 pb-3">
                    <h4 className="text-sm font-extrabold text-[#141414] dark:text-white">
                      1. Judul Utama &amp; Identitas Rubrik
                    </h4>
                    <p className="text-xs text-neutral-500 dark:text-slate-400">
                      Gunakan judul tajam bergaya jurnalisme investigasi data yang informatif.
                    </p>
                  </div>

                  <div>
                    <label className={LABEL_CLASS}>
                      Judul Utama Artikel
                    </label>
                    <input
                      type="text"
                      value={articleForm.title}
                      onChange={(e) =>
                        setArticleForm({
                          ...articleForm,
                          title: e.target.value,
                        })
                      }
                      placeholder="Contoh: Mengapa Distribusi Kesejahteraan di Kapuas Hulu Lebih Merata Dibanding Rata-Rata Nasional?"
                      className={`${INPUT_CLASS} font-extrabold text-base sm:text-lg py-3.5`}
                      required
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className={LABEL_CLASS}>Kategori Topik</label>
                      <CustomDropdown
                        value={articleForm.category}
                        onChange={(val) =>
                          setArticleForm({
                            ...articleForm,
                            category: val as IndicatorCategory,
                          })
                        }
                        ariaLabel="Pilih Kategori Topik Artikel"
                        className="w-full"
                        menuWidthClass="w-full min-w-[240px]"
                        options={[
                          { value: 'Statistik Ekonomi', label: 'Statistik Ekonomi' },
                          {
                            value: 'Statistik Demografi & Sosial',
                            label: 'Statistik Demografi & Sosial',
                          },
                          {
                            value: 'Statistik Lingkungan Hidup & Multi-Domain',
                            label: 'Statistik Lingkungan Hidup & Multi-Domain',
                          },
                        ]}
                      />
                    </div>

                    <div>
                      <label className={LABEL_CLASS}>
                        Label Rubrik (Kicker)
                      </label>
                      <input
                        type="text"
                        value={articleForm.kicker}
                        onChange={(e) =>
                          setArticleForm({
                            ...articleForm,
                            kicker: e.target.value,
                          })
                        }
                        placeholder="ANALISIS DEMOGRAFI & KEMISKINAN"
                        className={INPUT_CLASS}
                        required
                      />
                    </div>

                    <div>
                      <label className={LABEL_CLASS}>ID Dokumen Artikel</label>
                      <input
                        type="text"
                        value={articleForm.id}
                        disabled={!isCreatingNewArticle}
                        onChange={(e) =>
                          setArticleForm({ ...articleForm, id: e.target.value })
                        }
                        className={`${INPUT_CLASS} font-mono-tabular`}
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div>
                      <label className={LABEL_CLASS}>Nama Penulis</label>
                      <input
                        type="text"
                        value={articleForm.author_name}
                        onChange={(e) =>
                          setArticleForm({
                            ...articleForm,
                            author_name: e.target.value,
                          })
                        }
                        className={INPUT_CLASS}
                        required
                      />
                    </div>

                    <div>
                      <label className={LABEL_CLASS}>
                        Tanggal Terbit (Contoh: 15 September 2026)
                      </label>
                      <input
                        type="text"
                        value={articleForm.published_date}
                        onChange={(e) =>
                          setArticleForm({
                            ...articleForm,
                            published_date: e.target.value,
                          })
                        }
                        placeholder="15 September 2026"
                        className={INPUT_CLASS}
                        required
                      />
                    </div>

                    <div>
                      <label className={LABEL_CLASS}>Tahun Arsip</label>
                      <input
                        type="text"
                        maxLength={4}
                        value={articleForm.year}
                        onChange={(e) =>
                          setArticleForm({
                            ...articleForm,
                            year: e.target.value,
                          })
                        }
                        className={`${INPUT_CLASS} font-mono-tabular`}
                        required
                      />
                    </div>

                    <div>
                      <label className={LABEL_CLASS}>Estimasi Waktu Baca</label>
                      <input
                        type="text"
                        value={articleForm.read_time}
                        onChange={(e) =>
                          setArticleForm({
                            ...articleForm,
                            read_time: e.target.value,
                          })
                        }
                        placeholder="4 menit baca"
                        className={INPUT_CLASS}
                        required
                      />
                    </div>
                  </div>
                </div>

                {/* Card 2: Standfirst & Intisari Fakta Data */}
                <div className="bg-white dark:bg-[#111827] border border-neutral-200/95 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs space-y-5">
                  <div className="border-b border-neutral-100 dark:border-slate-800 pb-3">
                    <h4 className="text-sm font-extrabold text-[#141414] dark:text-white">
                      2. Ringkasan Pembuka (Standfirst) &amp; Intisari Fakta Data
                    </h4>
                    <p className="text-xs text-neutral-500 dark:text-slate-400">
                      Paragraf pengantar di bawah judul utama serta kotak sorotan fakta angka kunci.
                    </p>
                  </div>

                  <div>
                    <label className={LABEL_CLASS}>
                      Ringkasan Pembuka (Standfirst / Lead Paragraph)
                    </label>
                    <textarea
                      rows={3}
                      value={articleForm.standfirst}
                      onChange={(e) =>
                        setArticleForm({
                          ...articleForm,
                          standfirst: e.target.value,
                        })
                      }
                      placeholder="Tulis pengantar tajam yang merangkum tesis utama dan anomali/temuan data yang dibahas..."
                      className={`${INPUT_CLASS} leading-relaxed text-[15px]`}
                      required
                    />
                  </div>

                  <div>
                    <label className={LABEL_CLASS}>
                      Intisari Fakta Data (Ditampilkan di Kotak Sorotan Biru)
                    </label>
                    <textarea
                      rows={3}
                      value={articleForm.key_takeaway}
                      onChange={(e) =>
                        setArticleForm({
                          ...articleForm,
                          key_takeaway: e.target.value,
                        })
                      }
                      placeholder="Contoh: Persentase penduduk miskin Kapuas Hulu turun ke 6,16% pada Maret 2025, lebih rendah dibanding rata-rata Kalimantan Barat (6,25%) dan Nasional (8,57%)."
                      className={`${INPUT_CLASS} leading-relaxed`}
                      required
                    />
                  </div>
                </div>

                {/* Card 3: Ruang Penulisan Narasi Mendalam (Bagian 1, Kutipan, Grafik, Bagian 2) */}
                <div className="bg-white dark:bg-[#111827] border border-neutral-200/95 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs space-y-6">
                  <div className="border-b border-neutral-100 dark:border-slate-800 pb-3">
                    <h4 className="text-sm font-extrabold text-[#141414] dark:text-white">
                      3. Ruang Penulisan Narasi &amp; Pembahasan Data
                    </h4>
                    <p className="text-xs text-neutral-500 dark:text-slate-400">
                      Pisahkan antar paragraf dengan satu baris kosong (Enter 2x) agar tampil rapi saat diterbitkan.
                    </p>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <label className={LABEL_CLASS}>
                        Sub-Judul Pembahasan Bagian 1
                      </label>
                      <input
                        type="text"
                        value={articleForm.body_section_1_heading}
                        onChange={(e) =>
                          setArticleForm({
                            ...articleForm,
                            body_section_1_heading: e.target.value,
                          })
                        }
                        placeholder="Contoh: Membedah Struktur Ekonomi Hulu Sungai dan Perbatasan"
                        className={`${INPUT_CLASS} font-bold`}
                        required
                      />
                    </div>

                    <div>
                      <label className={LABEL_CLASS}>
                        Isi Pembahasan Bagian 1 (Area Tulis Luas)
                      </label>
                      <textarea
                        rows={8}
                        value={articleForm.body_section_1_text}
                        onChange={(e) =>
                          setArticleForm({
                            ...articleForm,
                            body_section_1_text: e.target.value,
                          })
                        }
                        placeholder="Tulis analisis mendalam bagian pertama di sini. Gunakan angka-angka statistik untuk memperkuat argumen..."
                        className={`${INPUT_CLASS} min-h-[200px] text-[15px] leading-[1.75]`}
                        required
                      />
                    </div>
                  </div>

                  {/* Pull Quote & Embedded Indicator Selector */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5 p-4 rounded-2xl bg-[#F8FAFC] dark:bg-slate-900 border border-neutral-200/80 dark:border-slate-800">
                    <div>
                      <label className={LABEL_CLASS}>
                        Indikator Statistik yang Disematkan sebagai Grafik Interaktif
                      </label>
                      <CustomDropdown
                        value={articleForm.primary_indicator_id}
                        onChange={(val) =>
                          setArticleForm({
                            ...articleForm,
                            primary_indicator_id: val,
                          })
                        }
                        ariaLabel="Pilih Indikator Statistik untuk Artikel"
                        className="w-full"
                        menuWidthClass="w-full min-w-[280px]"
                        options={headlineIndicators.map((ind) => ({
                          value: ind.id,
                          label: ind.name,
                          sublabel: `${ind.region_name} · ${ind.value} ${ind.unit}`,
                        }))}
                      />
                      <p className="text-[11px] text-neutral-500 dark:text-slate-400 mt-1.5">
                        Grafik tren indikator ini akan otomatis muncul di tengah artikel.
                      </p>
                    </div>

                    <div>
                      <label className={LABEL_CLASS}>
                        Kutipan Sorotan (Pull Quote)
                      </label>
                      <textarea
                        rows={3}
                        value={articleForm.pull_quote}
                        onChange={(e) =>
                          setArticleForm({
                            ...articleForm,
                            pull_quote: e.target.value,
                          })
                        }
                        placeholder="Kalimat kutipan penting yang akan diberi bingkai kutipan..."
                        className={`${INPUT_CLASS} italic`}
                      />
                    </div>
                  </div>

                  {/* Section 2 */}
                  <div className="space-y-4 pt-2 border-t border-neutral-100 dark:border-slate-800">
                    <div>
                      <label className={LABEL_CLASS}>
                        Sub-Judul Pembahasan Bagian 2 (Opsional)
                      </label>
                      <input
                        type="text"
                        value={articleForm.body_section_2_heading}
                        onChange={(e) =>
                          setArticleForm({
                            ...articleForm,
                            body_section_2_heading: e.target.value,
                          })
                        }
                        placeholder="Contoh: Implikasi Kebijakan dan Proyeksi ke Depan"
                        className={`${INPUT_CLASS} font-bold`}
                      />
                    </div>

                    <div>
                      <label className={LABEL_CLASS}>
                        Isi Pembahasan Bagian 2 (Area Tulis Luas)
                      </label>
                      <textarea
                        rows={7}
                        value={articleForm.body_section_2_text}
                        onChange={(e) =>
                          setArticleForm({
                            ...articleForm,
                            body_section_2_text: e.target.value,
                          })
                        }
                        placeholder="Tulis pembahasan lanjutan, kesimpulan analitis, atau rekomendasi berbasis data..."
                        className={`${INPUT_CLASS} min-h-[170px] text-[15px] leading-[1.75]`}
                      />
                    </div>
                  </div>
                </div>

                {/* Card 4: Sumber Rujukan Resmi & Referensi Akademik */}
                <div className="bg-white dark:bg-[#111827] border border-neutral-200/95 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-xs space-y-5">
                  <div>
                    <label className={LABEL_CLASS}>
                      Sumber Data Resmi &amp; Referensi Kredibel / Jurnal Akademik (Wajib Dicantumkan)
                    </label>
                    <textarea
                      rows={5}
                      value={articleForm.source_reference}
                      onChange={(e) =>
                        setArticleForm({
                          ...articleForm,
                          source_reference: e.target.value,
                        })
                      }
                      placeholder="Cantumkan publikasi resmi BPS, laporan lembaga riset (World Bank, UNDP, SMERU, Bappenas), dan jurnal akademik relevan. Pisahkan tiap rujukan dengan baris baru (Enter)."
                      className={`${INPUT_CLASS} leading-relaxed text-[13px]`}
                      required
                    />
                    <p className="text-[11px] text-neutral-500 dark:text-slate-400 mt-1.5">
                      Gunakan satu baris per rujukan agar tampil rapi sebagai daftar bernomor di bagian sumber artikel.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-neutral-100 dark:border-slate-800">
                    <label className="inline-flex items-center gap-2.5 text-sm font-bold text-neutral-700 dark:text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={articleForm.is_featured}
                        onChange={(e) =>
                          setArticleForm({
                            ...articleForm,
                            is_featured: e.target.checked,
                          })
                        }
                        className="w-4 h-4 accent-[#B80000]"
                      />
                      <span>Jadikan Artikel Sorotan Utama (Featured Story)</span>
                    </label>

                    <button
                      type="submit"
                      disabled={!isAdmin || isSaving}
                      className="inline-flex items-center gap-2 px-6 py-3 text-sm font-extrabold text-white bg-[#B80000] rounded-xl hover:bg-red-800 disabled:opacity-50 transition-colors cursor-pointer shadow-sm"
                    >
                      <Save className="w-4 h-4" />
                      <span>
                        {isSaving
                          ? 'Menyimpan...'
                          : 'Terbitkan Artikel ke Cloud'}
                      </span>
                    </button>
                  </div>
                </div>
              </form>
            </div>
          )}

          {/* =================================================================
              TAB 2: SCRAPE & VERIFIKASI DATA BPS (ADMIN-ONLY WORKBENCH)
             ================================================================= */}
          {activeTab === 'scrape' && (
            <AdminScrapeWorkbench
              isAdmin={isAdmin}
              indicators={indicators}
              benchmarkMetrics={benchmarkMetrics}
              initialStatId={initialScrapeStatId}
              onApplyUpdates={onApplyScrapedUpdates}
              onResetBenchmarks={onResetBenchmarks}
              onJumpToNewIndicatorScrape={() => {
                handleStartCreateNew();
                setActiveTab('indicators');
              }}
            />
          )}

          {/* =================================================================
              TAB 3: BRANDING
             ================================================================= */}
          {activeTab === 'branding' && (
            <form
              onSubmit={handleSubmitBrand}
              className="max-w-3xl mx-auto space-y-5 bg-white dark:bg-[#111827] border border-neutral-200/95 dark:border-slate-800 rounded-2xl p-6 shadow-xs"
            >
              <div className="border-b border-neutral-100 dark:border-slate-800 pb-3">
                <h3 className="text-base font-extrabold text-[#141414] dark:text-white">
                  Pengaturan Identitas Brand &amp; Tagline
                </h3>
                <p className="text-xs text-neutral-500 dark:text-slate-400">
                  Sesuaikan nama brand utama di header dan tagline italic di bawahnya.
                </p>
              </div>

              <div>
                <label className={LABEL_CLASS}>Nama Brand Utama</label>
                <input
                  type="text"
                  value={brandDraft.brand_name}
                  onChange={(e) =>
                    setBrandDraft({
                      ...brandDraft,
                      brand_name: e.target.value,
                    })
                  }
                  className={`${INPUT_CLASS} font-extrabold text-base`}
                  required
                />
              </div>

              <div>
                <label className={LABEL_CLASS}>
                  Tagline (Tampil Italic di Bawah Header)
                </label>
                <input
                  type="text"
                  value={brandDraft.sub_brand}
                  onChange={(e) =>
                    setBrandDraft({
                      ...brandDraft,
                      sub_brand: e.target.value,
                    })
                  }
                  className={`${INPUT_CLASS} italic`}
                  required
                />
              </div>

              <div className="flex justify-end pt-3">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-extrabold text-white bg-[#141414] dark:bg-sky-600 rounded-xl hover:bg-neutral-800 dark:hover:bg-sky-500 transition-colors cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>Simpan Brand &amp; Tagline</span>
                </button>
              </div>
            </form>
          )}

          {/* =================================================================
              TAB 4: SUPABASE CLOUD SYNC & STATUS
             ================================================================= */}
          {activeTab === 'cloud' && (
            <div className="max-w-3xl mx-auto space-y-5">
              <div className="bg-white dark:bg-[#111827] border border-neutral-200/95 dark:border-slate-800 rounded-2xl p-6 space-y-5 shadow-xs">
                <div className="flex items-start gap-4">
                  <Database className="w-7 h-7 text-[#0284C7] dark:text-sky-400 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-base font-extrabold text-[#141414] dark:text-white">
                      Sinkronisasi Dataset &amp; Artikel Kapuas Hulu (6108) ke Supabase PostgreSQL
                    </h3>
                    <p className="text-xs sm:text-sm text-neutral-600 dark:text-slate-300 mt-1 leading-relaxed">
                      Unggah seluruh dataset indikator strategis (Kabupaten Kapuas Hulu, Provinsi Kalimantan Barat, dan Nasional), metadata wilayah, branding, serta artikel jurnalisme data awal ke tabel PostgreSQL Supabase Anda.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-slate-900 border border-neutral-200/80 dark:border-slate-800">
                    <div className="text-neutral-500 dark:text-slate-400 font-semibold mb-1">
                      Status Koneksi Supabase
                    </div>
                    <div className="font-extrabold text-[#141414] dark:text-white">
                      {isSupabaseConfigured
                        ? 'Terhubung ke Supabase'
                        : 'Belum Dikonfigurasi (Mode Lokal)'}
                    </div>
                    {isSupabaseConfigured && (
                      <div className="text-[11px] font-mono-tabular text-neutral-500 dark:text-slate-400 truncate mt-1">
                        {SUPABASE_URL}
                      </div>
                    )}
                  </div>

                  <div className="p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-slate-900 border border-neutral-200/80 dark:border-slate-800">
                    <div className="text-neutral-500 dark:text-slate-400 font-semibold mb-1">
                      Sesi Admin Aktif
                    </div>
                    <div className="font-extrabold text-[#141414] dark:text-white truncate">
                      {user?.email || 'Belum login'}
                    </div>
                    <div className="text-[11px] text-neutral-500 dark:text-slate-400 mt-1">
                      {isAdmin
                        ? 'Hak tulis RLS PostgreSQL aktif'
                        : 'Login Email & Password Admin diperlukan untuk sinkronisasi'}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!isSupabaseConfigured || !isAdmin || isSyncingCloud}
                  onClick={onSeedKapuasHuluToCloud}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-extrabold text-white bg-[#0284C7] rounded-xl hover:bg-sky-700 disabled:opacity-50 transition-colors cursor-pointer shadow-sm"
                >
                  <CloudUpload className="w-4 h-4" />
                  <span>
                    {isSyncingCloud
                      ? 'Menyinkronkan ke Supabase...'
                      : 'Sinkronkan Dataset & Artikel ke Supabase'}
                  </span>
                </button>
              </div>

              {/* Modul Anti-Sleep Database (Keep-Alive) */}
              <div className="bg-white dark:bg-[#111827] border border-neutral-200/95 dark:border-slate-800 rounded-2xl p-6 space-y-4 shadow-xs">
                <div className="flex items-start gap-3.5">
                  <Activity className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="text-sm sm:text-base font-extrabold text-[#141414] dark:text-white">
                      Modul Anti-Sleep Database (Keep-Alive Otomatis)
                    </h4>
                    <p className="text-xs sm:text-sm text-neutral-600 dark:text-slate-300 mt-1 leading-relaxed">
                      Supabase Free Tier menjeda database jika tidak ada aktivitas selama 7 hari. Workflow GitHub Actions (<span className="font-mono text-[11px]">supabase-keepalive.yml</span>) sudah dijadwalkan melakukan ping ringan setiap <strong>3 hari sekali</strong> ke Edge Function <span className="font-mono text-[11px]">keep-alive</span> dan PostgREST.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={isPingingKeepAlive}
                    onClick={handleTestKeepAlive}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-xl transition-colors cursor-pointer"
                  >
                    <RefreshCw className={`w-4 h-4 ${isPingingKeepAlive ? 'animate-spin' : ''}`} />
                    <span>
                      {isPingingKeepAlive
                        ? 'Menguji Koneksi...'
                        : 'Uji Ping Database Sekarang'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyKeepAliveUrl}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-bold text-[#141414] dark:text-slate-200 bg-neutral-100 dark:bg-slate-800 hover:bg-neutral-200 dark:hover:bg-slate-700 rounded-xl transition-colors cursor-pointer"
                  >
                    {copiedKeepAliveUrl ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        <span>URL Keep-Alive Disalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>Salin URL Endpoint Cron</span>
                      </>
                    )}
                  </button>
                </div>

                {keepAliveResult && (
                  <div
                    className={`p-3.5 rounded-xl border text-xs space-y-1 ${
                      keepAliveResult.ok
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/60 text-emerald-900 dark:text-emerald-200'
                        : 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/60 text-rose-900 dark:text-rose-200'
                    }`}
                  >
                    <div className="font-bold flex flex-wrap items-center justify-between gap-2">
                      <span>{keepAliveResult.message}</span>
                      <span className="font-mono-tabular text-[11px] opacity-80">
                        {keepAliveResult.latencyMs} ms
                      </span>
                    </div>
                    {(keepAliveResult.pingCount !== undefined || keepAliveResult.lastPingAt) && (
                      <div className="text-[11px] opacity-85 flex flex-wrap gap-3">
                        {keepAliveResult.pingCount !== undefined && (
                          <span>Total heartbeat tercatat: {keepAliveResult.pingCount}x</span>
                        )}
                        {keepAliveResult.lastPingAt && (
                          <span>
                            Ping terakhir: {new Date(keepAliveResult.lastPingAt).toLocaleString('id-ID')}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
      </main>
    </div>
  );
};
