/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import {
  Calendar,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  MapPin,
  Maximize2,
  Menu,
  Moon,
  Printer,
  Search,
  Sun,
  X,
} from 'lucide-react';
import { AdminConsoleModal } from './components/AdminConsoleModal';
import { CueCardItem } from './components/CueCardItem';
import { CustomDropdown, DropdownOption } from './components/CustomDropdown';
import { DataJournalismArticlesSection } from './components/DataJournalismArticlesSection';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GapminderExplorerSection } from './components/GapminderExplorerSection';
import { IndicatorDetailModal } from './components/IndicatorDetailModal';
import { PresentationModeModal } from './components/PresentationModeModal';
import { RegionalBenchmarkSection } from './components/RegionalBenchmarkSection';
import { RegionalTrajectoryCanvasSection } from './components/RegionalTrajectoryCanvasSection';
import {
  BRAND_PRESETS,
  CATEGORY_THEME_MAP,
  INITIAL_ARTICLES,
  INITIAL_INDICATORS,
  INITIAL_REGIONS,
  KALBAR_MULTI_REGION_BENCHMARKS,
  MultiRegionMetricDataset,
} from './data/kapuasHulu6108Data';
import {
  getArticleIdFromUrl,
  isAdminPath,
  navigateToAdmin,
  navigateToHome,
  syncArticleUrlParam,
} from './lib/router';
import {
  checkIsAdminUser,
  isSupabaseConfigured,
  supabase,
} from './lib/supabase';
import {
  BrandSettingConfig,
  DataJournalismArticle,
  IndicatorCategory,
  PeriodCadence,
  RegionInfo,
  StrategicIndicator,
} from './types';
import {
  downloadCueCardSheetPng,
  downloadSingleCueCardPng,
  exportIndicatorsToCsv,
} from './utils/exportUtils';

const BOOTSTRAPPED_ADMIN_EMAIL = 'lulzec6108@gmail.com';
const PINNED_STORAGE_KEY = 'blindspot_pinned_indicators_v1';
const THEME_STORAGE_KEY = 'blindspot_theme_mode_v1';
const BENCHMARK_STORAGE_KEY = 'blindspot_kalbar16_benchmarks_v1';
const LOCAL_INDICATORS_STORAGE_KEY = 'blindspot_local_indicators_v1';
const LOCAL_DELETED_INDICATORS_KEY = 'blindspot_local_deleted_indicators_v1';
const DELETED_INDICATOR_MARKER = 'deleted';
const BENCHMARK_REGION_THEME = 'benchmark_region';
const DELETED_ARTICLE_MARKER = '__DELETED__';

const DEFAULT_INDICATOR_IDS = new Set(INITIAL_INDICATORS.map((i) => i.id));
const DEFAULT_ARTICLE_IDS = new Set(INITIAL_ARTICLES.map((a) => a.id));

export interface AdminPersistResult {
  ok: boolean;
  savedToCloud: boolean;
  message: string;
}

function mapIndicatorFromDb(row: any): StrategicIndicator {
  return {
    id: row.id,
    statistic_id: row.statistic_id,
    name: row.name,
    category: row.category,
    value: String(row.value ?? ''),
    unit: row.unit,
    is_show: Boolean(row.is_show),
    isPublic: Boolean(row.is_public ?? true),
    description: row.description || '',
    hook_headline: row.hook_headline || '',
    factfulness_myth: row.factfulness_myth || '',
    factfulness_reality: row.factfulness_reality || '',
    direction_semantics: row.direction_semantics || 'higher_is_better',
    changes_unit: row.changes_unit || 'persen',
    changes_in_percent: String(row.changes_in_percent ?? '0'),
    changes_in_point: String(row.changes_in_point ?? '0'),
    period: row.period || '',
    month_num: Number(row.month_num) || 12,
    month: row.month || 'Desember',
    periods: row.periods || 'Tahunan',
    year: String(row.year || ''),
    release_date: row.release_date || '',
    notes: row.notes || '',
    default_theme: row.default_theme || 'clean editorial',
    region_code: row.region_code,
    region_level: row.region_level,
    region_name: row.region_name,
    historical_years: Array.isArray(row.historical_years)
      ? row.historical_years.map(String)
      : [],
    historical_values: Array.isArray(row.historical_values)
      ? row.historical_values.map(Number)
      : [],
    authorUid: row.author_uid || undefined,
  };
}

function mapIndicatorToDb(payload: StrategicIndicator, userId: string) {
  return {
    id: payload.id,
    statistic_id: payload.statistic_id,
    name: payload.name,
    category: payload.category,
    value: payload.value,
    unit: payload.unit,
    is_show: Boolean(payload.is_show),
    is_public: true,
    description: payload.description,
    hook_headline: payload.hook_headline,
    factfulness_myth: payload.factfulness_myth,
    factfulness_reality: payload.factfulness_reality,
    direction_semantics: payload.direction_semantics,
    changes_unit: payload.changes_unit,
    changes_in_percent: payload.changes_in_percent,
    changes_in_point: payload.changes_in_point,
    period: payload.period,
    month_num: Number(payload.month_num) || 12,
    month: payload.month,
    periods: payload.periods,
    year: payload.year,
    release_date: payload.release_date,
    notes: payload.notes,
    default_theme: payload.default_theme,
    region_code: payload.region_code,
    region_level: payload.region_level,
    region_name: payload.region_name,
    historical_years: payload.historical_years,
    historical_values: payload.historical_values,
    author_uid: userId,
  };
}

function mapRegionFromDb(row: any): RegionInfo {
  return {
    code: row.code,
    name: row.name,
    level: row.level,
    capital: row.capital,
    area_km2: row.area_km2,
    population_summary: row.population_summary,
    isPublic: Boolean(row.is_public ?? true),
  };
}

function mapArticleFromDb(row: any): DataJournalismArticle {
  const rawAuthor = String(row.author_name || '').trim();
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    kicker: row.kicker,
    standfirst: row.standfirst,
    key_takeaway: row.key_takeaway,
    body_section_1_heading: row.body_section_1_heading,
    body_section_1_text: row.body_section_1_text,
    pull_quote: row.pull_quote || '',
    body_section_2_heading: row.body_section_2_heading || '',
    body_section_2_text: row.body_section_2_text || '',
    primary_indicator_id: row.primary_indicator_id,
    source_reference: row.source_reference,
    published_date: row.published_date,
    year: row.year,
    read_time: row.read_time,
    author_name:
      !rawAuthor || rawAuthor.toLowerCase() === 'fayadh'
        ? 'Fayadh Abiyyi'
        : rawAuthor,
    is_featured: Boolean(row.is_featured),
    isPublic: Boolean(row.is_public ?? true),
    authorUid: row.author_uid || undefined,
  };
}

function mapArticleToDb(payload: DataJournalismArticle, userId: string) {
  const cleanAuthor =
    !payload.author_name || payload.author_name.trim().toLowerCase() === 'fayadh'
      ? 'Fayadh Abiyyi'
      : payload.author_name.trim();
  return {
    id: payload.id,
    title: payload.title,
    category: payload.category,
    kicker: payload.kicker,
    standfirst: payload.standfirst,
    key_takeaway: payload.key_takeaway,
    body_section_1_heading: payload.body_section_1_heading,
    body_section_1_text: payload.body_section_1_text,
    pull_quote: payload.pull_quote,
    body_section_2_heading: payload.body_section_2_heading,
    body_section_2_text: payload.body_section_2_text,
    primary_indicator_id: payload.primary_indicator_id,
    source_reference: payload.source_reference,
    published_date: payload.published_date,
    year: payload.year,
    read_time: payload.read_time,
    author_name: cleanAuthor,
    is_featured: Boolean(payload.is_featured),
    is_public: true,
    author_uid: userId,
  };
}

const CATEGORY_TAB_LABELS: Record<IndicatorCategory, string> = {
  'Statistik Ekonomi': 'Ekonomi',
  'Statistik Demografi & Sosial': 'Demografi & Sosial',
  'Statistik Lingkungan Hidup & Multi-Domain': 'Lingkungan & Multi-Domain',
};

const PERIOD_OPTIONS: DropdownOption[] = [
  { value: 'ALL', label: 'Semua Periode' },
  { value: 'Tahunan', label: 'Tahunan' },
  { value: 'Triwulanan', label: 'Triwulanan' },
  { value: 'Bulanan', label: 'Bulanan' },
];

type NavViewId = 'cards' | 'trend' | 'benchmark' | 'canvas' | 'articles';

const NAV_ITEMS: { id: NavViewId; label: string }[] = [
  { id: 'cards', label: 'Indikator Utama' },
  { id: 'trend', label: 'Eksplorasi Kapuas Hulu' },
  { id: 'benchmark', label: 'Perbandingan Antar-Wilayah' },
  { id: 'canvas', label: 'Lab Analisis' },
  { id: 'articles', label: 'Artikel Ringan' },
];

/**
 * Custom Analytical Lens / Blindspot Logo Mark
 */
const BlindspotLogoMark: React.FC = () => (
  <svg
    viewBox="0 0 36 36"
    className="w-8 h-8 sm:w-9 sm:h-9 shrink-0"
    aria-hidden="true"
  >
    <rect
      x="1"
      y="1"
      width="34"
      height="34"
      rx="10"
      fill="#141414"
      stroke="#262626"
      strokeWidth="1.5"
    />
    <circle
      cx="17"
      cy="18"
      r="10"
      fill="none"
      stroke="#FFFFFF"
      strokeWidth="2.2"
      strokeDasharray="44 16"
      strokeLinecap="round"
    />
    <circle cx="17" cy="18" r="4.5" fill="#0284C7" />
    <circle
      cx="26"
      cy="10"
      r="3.8"
      fill="#B80000"
      stroke="#141414"
      strokeWidth="1.2"
    />
  </svg>
);

function BlindspotDashboard() {
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [user, setUser] = useState<User | null>(null);
  const [hasAdminDoc, setHasAdminDoc] = useState<boolean>(false);

  // Point 9: Dark & Light Mode Toggle (persisted in localStorage)
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(THEME_STORAGE_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isDarkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(
        THEME_STORAGE_KEY,
        isDarkMode ? 'dark' : 'light'
      );
    } catch {
      // ignore storage error
    }
  }, [isDarkMode]);

  const [indicators, setIndicators] = useState<StrategicIndicator[]>(() => {
    if (!isSupabaseConfigured) {
      try {
        const raw = window.localStorage.getItem(LOCAL_INDICATORS_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      } catch {
        // ignore storage error
      }
    }
    return INITIAL_INDICATORS;
  });
  const [benchmarkMetrics, setBenchmarkMetrics] = useState<
    MultiRegionMetricDataset[]
  >(() => {
    try {
      const saved = window.localStorage.getItem(BENCHMARK_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage error
    }
    return KALBAR_MULTI_REGION_BENCHMARKS;
  });
  const [deletedIds, setDeletedIds] = useState<Record<string, boolean>>(() => {
    if (!isSupabaseConfigured) {
      try {
        const raw = window.localStorage.getItem(LOCAL_DELETED_INDICATORS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') return parsed;
        }
      } catch {
        // ignore storage error
      }
    }
    return {};
  });
  const [articles, setArticles] =
    useState<DataJournalismArticle[]>(INITIAL_ARTICLES);
  const [deletedArticleIds, setDeletedArticleIds] = useState<
    Record<string, boolean>
  >({});
  const [regions, setRegions] = useState<RegionInfo[]>(INITIAL_REGIONS);
  const [brandConfig, setBrandConfig] = useState<BrandSettingConfig>(
    BRAND_PRESETS[0]
  );
  const [isLoadingCloud, setIsLoadingCloud] = useState<boolean>(true);
  const [isSyncingCloud, setIsSyncingCloud] = useState<boolean>(false);

  // Navigation & Mobile Sidebar Drawer State (auto-open articles when ?artikel= deep link is present)
  const [deepLinkedArticleId, setDeepLinkedArticleId] = useState<string | null>(
    () => getArticleIdFromUrl()
  );
  const [activeView, setActiveView] = useState<NavViewId>(() =>
    getArticleIdFromUrl() ? 'articles' : 'cards'
  );
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] =
    useState<boolean>(false);

  useEffect(() => {
    if (activeView !== 'articles') {
      syncArticleUrlParam(null);
    }
  }, [activeView]);

  // Pinned Priority Indicators persisted in localStorage
  const [pinnedIds, setPinnedIds] = useState<string[]>(() => {
    try {
      const saved = window.localStorage.getItem(PINNED_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore storage error
    }
    return ['kh_6108_pertumbuhan_ekonomi', 'kh_6108_kemiskinan'];
  });

  const handleTogglePin = (indicatorId: string) => {
    setPinnedIds((prev) => {
      const isAlreadyPinned = prev.includes(indicatorId);
      const next = isAlreadyPinned
        ? prev.filter((id) => id !== indicatorId)
        : [indicatorId, ...prev];
      try {
        window.localStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage error
      }
      showToast(
        isAlreadyPinned
          ? 'Pin indikator dilepas.'
          : 'Indikator dipin ke urutan prioritas teratas.'
      );
      return next;
    });
  };

  // Filters
  const [selectedRegionCode, setSelectedRegionCode] = useState<string>('6108');
  const [selectedCategory, setSelectedCategory] = useState<
    'ALL' | IndicatorCategory
  >('ALL');
  const [selectedPeriodType, setSelectedPeriodType] = useState<
    'ALL' | PeriodCadence
  >('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Full-Page /admin Route, Modals & Toast
  const [isAdminPage, setIsAdminPage] = useState<boolean>(() => isAdminPath());
  const [activeDetailIndicator, setActiveDetailIndicator] =
    useState<StrategicIndicator | null>(null);
  const [adminInitialTab, setAdminInitialTab] = useState<
    'indicators' | 'scrape' | 'articles' | 'branding' | 'cloud'
  >('indicators');
  const [adminInitialScrapeStatId, setAdminInitialScrapeStatId] = useState<
    string | undefined
  >(undefined);
  const [editingIndicator, setEditingIndicator] =
    useState<StrategicIndicator | null>(null);
  const [editingArticle, setEditingArticle] =
    useState<DataJournalismArticle | null>(null);
  const [isPresentationModeOpen, setIsPresentationModeOpen] =
    useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    const syncRoute = () => {
      setIsAdminPage(isAdminPath());
      const artId = getArticleIdFromUrl();
      if (artId && !isAdminPath()) {
        setDeepLinkedArticleId(artId);
        setActiveView('articles');
      }
    };
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  useEffect(() => {
    const brandTitle = brandConfig.brand_name || 'BLINDSPOT';
    const tagline =
      brandConfig.sub_brand || "Revealing the facts you didn't see coming.";
    document.title = isAdminPage
      ? `Studio Admin | ${brandTitle}`
      : `${brandTitle} — ${tagline}`;
  }, [brandConfig.brand_name, brandConfig.sub_brand, isAdminPage]);

  const openAdminWorkspace = (
    tab: 'indicators' | 'scrape' | 'articles' | 'branding' | 'cloud',
    options?: {
      indicator?: StrategicIndicator | null;
      article?: DataJournalismArticle | null;
      scrapeStatId?: string;
    }
  ) => {
    setEditingIndicator(options?.indicator ?? null);
    setEditingArticle(options?.article ?? null);
    setAdminInitialScrapeStatId(options?.scrapeStatId);
    setAdminInitialTab(tab);
    setActiveDetailIndicator(null);
    setIsMobileSidebarOpen(false);
    setIsAdminPage(true);
    navigateToAdmin();
  };

  const closeAdminWorkspace = () => {
    setEditingIndicator(null);
    setEditingArticle(null);
    setAdminInitialScrapeStatId(undefined);
    setIsAdminPage(false);
    navigateToHome();
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3000);
  };

  const isAdmin = Boolean(
    user &&
      (hasAdminDoc ||
        (user.email || '').toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase())
  );

  useEffect(() => {
    if (!supabase || !isSupabaseConfigured) {
      setAuthReady(true);
      return;
    }

    let isMounted = true;

    const syncUserAdminState = async (currentUser: User | null) => {
      if (!isMounted) return;
      setUser(currentUser);
      if (currentUser) {
        const verified = await checkIsAdminUser(currentUser.id);
        if (isMounted) setHasAdminDoc(verified);
      } else {
        setHasAdminDoc(false);
      }
      if (isMounted) setAuthReady(true);
    };

    supabase.auth
      .getSession()
      .then(({ data }) => syncUserAdminState(data.session?.user ?? null))
      .catch(() => {
        if (isMounted) setAuthReady(true);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      syncUserAdminState(session?.user ?? null);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!authReady) return;

    async function loadCloudData() {
      if (!supabase || !isSupabaseConfigured) {
        setIsLoadingCloud(false);
        return;
      }

      setIsLoadingCloud(true);
      try {
        const [brandRes, regionsRes, indicatorsRes, articlesRes] =
          await Promise.all([
            supabase
              .from('brand_settings')
              .select('*')
              .eq('id', 'brand')
              .eq('is_public', true)
              .maybeSingle(),
            supabase
              .from('regions')
              .select('*')
              .eq('is_public', true)
              .limit(40),
            supabase
              .from('indicators')
              .select('*')
              .eq('is_public', true)
              .limit(1000),
            supabase
              .from('articles')
              .select('*')
              .eq('is_public', true)
              .order('year', { ascending: false })
              .limit(100),
          ]);

        if (brandRes.data) {
          const bData = brandRes.data;
          if (
            bData.brand_name &&
            String(bData.brand_name).toUpperCase() !== 'FAKTA HULU 6108' &&
            String(bData.brand_name).toUpperCase() !== 'GAPMINDER'
          ) {
            setBrandConfig({
              preset_id: bData.preset_id || 'blindspot_bbc',
              brand_name: bData.brand_name,
              sub_brand: bData.sub_brand,
              hero_hook_headline: bData.hero_hook_headline,
              hero_subhook: bData.hero_subhook,
              isPublic: true,
            });
          }
        }

        if (Array.isArray(regionsRes.data) && regionsRes.data.length > 0) {
          const cloudRegionsMap = new Map<string, RegionInfo>();
          INITIAL_REGIONS.forEach((r) => cloudRegionsMap.set(r.code, r));
          regionsRes.data.forEach((row) => {
            const rData = mapRegionFromDb(row);
            if (
              (rData.level as string) !== 'Kecamatan' &&
              !rData.code.startsWith('6108.')
            ) {
              cloudRegionsMap.set(rData.code, rData);
            }
          });
          setRegions(Array.from(cloudRegionsMap.values()));
        }

        if (Array.isArray(indicatorsRes.data) && indicatorsRes.data.length > 0) {
          const mergedMap = new Map<string, StrategicIndicator>();
          INITIAL_INDICATORS.forEach((ind) => mergedMap.set(ind.id, ind));
          const cloudDeleted: Record<string, boolean> = {};
          indicatorsRes.data.forEach((row) => {
            const data = mapIndicatorFromDb(row);
            if (
              (data.region_level as string) === 'Kecamatan' ||
              data.region_code.startsWith('6108.')
            ) {
              return;
            }
            if (String(data.default_theme) === DELETED_INDICATOR_MARKER) {
              cloudDeleted[data.id] = true;
              mergedMap.delete(data.id);
              return;
            }
            mergedMap.set(data.id, data);
          });
          setDeletedIds(cloudDeleted);
          setIndicators(Array.from(mergedMap.values()));
        }

        if (Array.isArray(articlesRes.data) && articlesRes.data.length > 0) {
          const mergedArticles = new Map<string, DataJournalismArticle>();
          INITIAL_ARTICLES.forEach((a) => mergedArticles.set(a.id, a));
          const cloudDeletedArticles: Record<string, boolean> = {};
          articlesRes.data.forEach((row) => {
            const aData = mapArticleFromDb(row);
            if (aData.kicker === DELETED_ARTICLE_MARKER) {
              cloudDeletedArticles[aData.id] = true;
              mergedArticles.delete(aData.id);
              return;
            }
            mergedArticles.set(aData.id, aData);
          });
          setDeletedArticleIds(cloudDeletedArticles);
          setArticles(Array.from(mergedArticles.values()));
        }
      } catch (error) {
        console.warn('Menggunakan dataset bawaan Kapuas Hulu:', error);
      } finally {
        setIsLoadingCloud(false);
      }
    }

    loadCloudData();
  }, [authReady]);

  const activeRegion = useMemo(
    () =>
      regions.find((r) => r.code === selectedRegionCode) ||
      INITIAL_REGIONS[0],
    [regions, selectedRegionCode]
  );

  // Headline indicators (excludes hidden benchmark-only regional comparison rows)
  const headlineIndicators = useMemo(
    () =>
      indicators.filter(
        (ind) =>
          !deletedIds[ind.id] &&
          ind.default_theme !== BENCHMARK_REGION_THEME
      ),
    [indicators, deletedIds]
  );

  // Track statistic_ids whose primary Kapuas Hulu (6108) indicator was deleted
  // or that have no active visible headline indicator remaining
  const deletedHeadlineStatIds = useMemo(() => {
    const deletedStats = new Set<string>();
    INITIAL_INDICATORS.forEach((initInd) => {
      if (
        initInd.region_code === '6108' &&
        initInd.default_theme !== BENCHMARK_REGION_THEME &&
        deletedIds[initInd.id]
      ) {
        deletedStats.add(initInd.statistic_id);
      }
    });
    return deletedStats;
  }, [deletedIds]);

  const activeHeadlineIndicators = useMemo(
    () =>
      headlineIndicators.filter(
        (ind) =>
          ind.is_show && !deletedHeadlineStatIds.has(ind.statistic_id)
      ),
    [headlineIndicators, deletedHeadlineStatIds]
  );

  const activeHeadlineStatIdSet = useMemo(
    () => new Set(activeHeadlineIndicators.map((ind) => ind.statistic_id)),
    [activeHeadlineIndicators]
  );

  const activeBenchmarkMetrics = useMemo(
    () =>
      benchmarkMetrics.filter(
        (m) =>
          !deletedHeadlineStatIds.has(m.statistic_id) &&
          activeHeadlineStatIdSet.has(m.statistic_id)
      ),
    [benchmarkMetrics, deletedHeadlineStatIds, activeHeadlineStatIdSet]
  );

  const activeIndicatorsForCharts = useMemo(
    () =>
      indicators.filter(
        (ind) =>
          !deletedIds[ind.id] &&
          !deletedHeadlineStatIds.has(ind.statistic_id) &&
          (ind.default_theme === BENCHMARK_REGION_THEME || ind.is_show)
      ),
    [indicators, deletedIds, deletedHeadlineStatIds]
  );

  // Region dropdown options for the main indicator filter bar (Kapuas Hulu, Kalbar, Nasional, Semua)
  const regionDropdownOptions: DropdownOption[] = useMemo(() => {
    const codesWithDirectCards = new Set(
      headlineIndicators
        .filter((ind) => ind.is_show)
        .map((ind) => ind.region_code)
    );
    const relevantRegions = regions.filter((r) =>
      codesWithDirectCards.has(r.code)
    );
    return [
      ...relevantRegions.map((r) => ({
        value: r.code,
        label: r.name,
        sublabel: r.population_summary,
      })),
      {
        value: 'ALL',
        label: 'Semua Wilayah',
        sublabel: 'Tampilkan seluruh wilayah & pembanding',
      },
    ];
  }, [regions, headlineIndicators]);

  const filteredIndicators = useMemo(() => {
    const matching = indicators.filter((ind) => {
      if (deletedIds[ind.id]) return false;
      if (!ind.is_show) return false;
      if (
        selectedRegionCode !== 'ALL' &&
        ind.region_code !== selectedRegionCode
      ) {
        return false;
      }
      if (
        selectedCategory !== 'ALL' &&
        ind.category !== selectedCategory
      ) {
        return false;
      }
      if (
        selectedPeriodType !== 'ALL' &&
        ind.periods !== selectedPeriodType
      ) {
        return false;
      }
      if (searchQuery.trim() !== '') {
        const q = searchQuery.toLowerCase();
        const matchName = ind.name.toLowerCase().includes(q);
        const matchCat = ind.category.toLowerCase().includes(q);
        const matchSource = (ind.notes || '').toLowerCase().includes(q);
        if (!matchName && !matchCat && !matchSource) return false;
      }
      return true;
    });

    return [...matching].sort((a, b) => {
      const aPinned = pinnedIds.includes(a.id);
      const bPinned = pinnedIds.includes(b.id);
      if (aPinned && !bPinned) return -1;
      if (!aPinned && bPinned) return 1;
      return 0;
    });
  }, [
    indicators,
    deletedIds,
    selectedRegionCode,
    selectedCategory,
    selectedPeriodType,
    searchQuery,
    pinnedIds,
  ]);

  const visibleArticles = useMemo(() => {
    return articles.filter((a) => !deletedArticleIds[a.id]);
  }, [articles, deletedArticleIds]);

  const categoryCounts = useMemo(() => {
    const regionItems = indicators.filter(
      (ind) =>
        !deletedIds[ind.id] &&
        ind.is_show &&
        (selectedRegionCode === 'ALL' || ind.region_code === selectedRegionCode)
    );
    return {
      ALL: regionItems.length,
      'Statistik Ekonomi': regionItems.filter(
        (i) => i.category === 'Statistik Ekonomi'
      ).length,
      'Statistik Demografi & Sosial': regionItems.filter(
        (i) => i.category === 'Statistik Demografi & Sosial'
      ).length,
      'Statistik Lingkungan Hidup & Multi-Domain': regionItems.filter(
        (i) => i.category === 'Statistik Lingkungan Hidup & Multi-Domain'
      ).length,
    };
  }, [indicators, deletedIds, selectedRegionCode]);

  const handleAdminSignIn = async (
    email: string,
    password: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!supabase || !isSupabaseConfigured) {
      return {
        ok: false,
        error:
          'Supabase belum dikonfigurasi. Tambahkan VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY terlebih dahulu.',
      };
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error || !data.user) {
      return {
        ok: false,
        error:
          error?.message === 'Invalid login credentials'
            ? 'Email atau password Admin salah. Periksa kembali kredensial Supabase Auth Anda.'
            : error?.message || 'Gagal masuk ke Supabase Auth.',
      };
    }

    const verifiedAdmin =
      (await checkIsAdminUser(data.user.id)) ||
      (data.user.email || '').toLowerCase() ===
        BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

    setHasAdminDoc(verifiedAdmin);
    if (!verifiedAdmin) {
      showToast('Berhasil masuk (Mode Pengamat — akun belum terdaftar di tabel admins).');
    } else {
      showToast('Berhasil masuk sebagai Admin Supabase.');
    }
    return { ok: true };
  };

  const handleAdminSignOut = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setUser(null);
    setHasAdminDoc(false);
    showToast('Keluar dari sesi Admin.');
  };

  const handleRefreshAdminAccess = async (): Promise<boolean> => {
    if (!user) return false;
    const verified = await checkIsAdminUser(user.id);
    setHasAdminDoc(verified);
    if (verified) {
      showToast('Akses Admin Supabase terverifikasi! Selamat datang di Studio Admin.');
    } else {
      showToast('Akun belum ditemukan di tabel public.admins. Pastikan SQL sudah dijalankan di Supabase.');
    }
    return verified;
  };

  const handleSaveIndicator = async (
    payload: StrategicIndicator,
    isNew: boolean
  ): Promise<AdminPersistResult> => {
    const cleanPayload: StrategicIndicator = {
      ...payload,
      default_theme:
        String(payload.default_theme) === DELETED_INDICATOR_MARKER
          ? 'clean editorial'
          : payload.default_theme || 'clean editorial',
      isPublic: true,
    };

    // If Supabase is configured, verify write to Supabase FIRST so failures are never silently masked!
    if (supabase && isSupabaseConfigured) {
      if (!user || !isAdmin) {
        const msg =
          'Anda belum masuk sebagai Admin Supabase terverifikasi. Perubahan tidak dapat disimpan ke database.';
        showToast(msg);
        return { ok: false, savedToCloud: false, message: msg };
      }

      try {
        const { error } = await supabase
          .from('indicators')
          .upsert(mapIndicatorToDb(cleanPayload, user.id), {
            onConflict: 'id',
          });

        if (error) throw error;

        setIndicators((prev) => {
          const exists = prev.some((i) => i.id === cleanPayload.id);
          if (exists) {
            return prev.map((i) =>
              i.id === cleanPayload.id ? cleanPayload : i
            );
          }
          return [cleanPayload, ...prev];
        });
        if (
          activeDetailIndicator &&
          activeDetailIndicator.id === cleanPayload.id
        ) {
          setActiveDetailIndicator(cleanPayload);
        }
        setDeletedIds((prev) => {
          const copy = { ...prev };
          delete copy[cleanPayload.id];
          return copy;
        });

        const successMsg = isNew
          ? `Indikator "${cleanPayload.name}" tersimpan permanen di Supabase.`
          : `Perubahan "${cleanPayload.name}" tersimpan permanen di Supabase.`;
        showToast(successMsg);
        return { ok: true, savedToCloud: true, message: successMsg };
      } catch (error: any) {
        console.error('Supabase indicator save error:', error);
        const rawErr = String(error?.message || '');
        const friendlyErr = rawErr.toLowerCase().includes('row-level security')
          ? 'Ditolak RLS Supabase: pastikan email Anda terdaftar di tabel public.admins pada Supabase SQL Editor.'
          : `Gagal menyimpan ke Supabase: ${rawErr || 'periksa format data & koneksi.'}`;
        showToast(friendlyErr);
        return { ok: false, savedToCloud: false, message: friendlyErr };
      }
    }

    // Local preview fallback (when Supabase env vars are absent): persist to localStorage so refresh keeps edits
    setIndicators((prev) => {
      const exists = prev.some((i) => i.id === cleanPayload.id);
      const next = exists
        ? prev.map((i) => (i.id === cleanPayload.id ? cleanPayload : i))
        : [cleanPayload, ...prev];
      try {
        window.localStorage.setItem(
          LOCAL_INDICATORS_STORAGE_KEY,
          JSON.stringify(next)
        );
      } catch {
        // ignore storage error
      }
      return next;
    });
    if (
      activeDetailIndicator &&
      activeDetailIndicator.id === cleanPayload.id
    ) {
      setActiveDetailIndicator(cleanPayload);
    }
    const localMsg = isNew
      ? `Indikator "${cleanPayload.name}" disimpan di penyimpanan browser (mode lokal).`
      : `Perubahan "${cleanPayload.name}" disimpan di penyimpanan browser (mode lokal).`;
    showToast(localMsg);
    return { ok: true, savedToCloud: false, message: localMsg };
  };

  // Apply verified staging updates (single-year or multi-year) from Admin BPS Scraper to benchmark charts + ALL 16 regions in Supabase DB
  const handleApplyScrapedUpdatesToMainIndicators = async (
    statisticId: string,
    updatedRegionValues: Record<string, number>,
    updatedRegionDeltas: Record<string, number>,
    sourceNote: string,
    releaseDate: string,
    targetYear: string,
    updatedYearlyByRegion?: Record<string, Record<string, number>>
  ) => {
    // Normalize per-region yearly updates map: region_code -> { year -> value }
    const yearlyUpdatesByRegion: Record<string, Record<string, number>> = {};
    if (updatedYearlyByRegion && Object.keys(updatedYearlyByRegion).length > 0) {
      Object.entries(updatedYearlyByRegion).forEach(([regCode, yearMap]) => {
        const cleanMap: Record<string, number> = {};
        Object.entries(yearMap || {}).forEach(([yr, val]) => {
          if (
            /^\d{4}$/.test(yr) &&
            typeof val === 'number' &&
            Number.isFinite(val)
          ) {
            cleanMap[yr] = val;
          }
        });
        if (Object.keys(cleanMap).length > 0) {
          yearlyUpdatesByRegion[regCode] = cleanMap;
        }
      });
    } else {
      const safeYr = /^\d{4}$/.test(targetYear) ? targetYear : '2025';
      Object.entries(updatedRegionValues).forEach(([regCode, val]) => {
        if (typeof val === 'number' && Number.isFinite(val)) {
          yearlyUpdatesByRegion[regCode] = { [safeYr]: val };
        }
      });
    }

    const baseTemplateInd =
      indicators.find(
        (i) => i.statistic_id === statisticId && i.region_code === '6108'
      ) ||
      indicators.find(
        (i) =>
          i.statistic_id === statisticId &&
          i.default_theme !== BENCHMARK_REGION_THEME
      ) ||
      indicators.find((i) => i.statistic_id === statisticId);

    // Pre-build complete existing baseline yearly map per region from benchmarkMetrics (preserving BOTH baseYear AND implied baseYear-1!)
    const existingBenchmarkMetric = benchmarkMetrics.find(
      (m) => m.statistic_id === statisticId
    );
    const baselineYearlyByRegion: Record<string, Record<string, number>> = {};
    if (existingBenchmarkMetric) {
      const baseYear = existingBenchmarkMetric.latestYear || '2025';
      const prevYrNum = parseInt(baseYear, 10) - 1;
      Object.entries(existingBenchmarkMetric.regionValues).forEach(
        ([regCode, val]) => {
          if (typeof val !== 'number' || !Number.isFinite(val)) return;
          if (!baselineYearlyByRegion[regCode]) {
            baselineYearlyByRegion[regCode] = {};
          }
          baselineYearlyByRegion[regCode][baseYear] = val;
          const d = existingBenchmarkMetric.regionYoYDelta[regCode];
          if (typeof d === 'number' && Number.isFinite(d) && prevYrNum >= 2000) {
            baselineYearlyByRegion[regCode][String(prevYrNum)] = Number(
              (val - d).toFixed(existingBenchmarkMetric.decimals)
            );
          }
        }
      );
      if (existingBenchmarkMetric.regionYearlyValues) {
        Object.entries(existingBenchmarkMetric.regionYearlyValues).forEach(
          ([yr, regMap]) => {
            if (!/^\d{4}$/.test(yr)) return;
            Object.entries(regMap || {}).forEach(([regCode, val]) => {
              if (typeof val !== 'number' || !Number.isFinite(val)) return;
              if (!baselineYearlyByRegion[regCode]) {
                baselineYearlyByRegion[regCode] = {};
              }
              baselineYearlyByRegion[regCode][yr] = val;
            });
          }
        );
      }
    }

    // Also layer any existing Supabase DB indicators for this statisticId so NO historical year is ever lost!
    indicators
      .filter((i) => i.statistic_id === statisticId)
      .forEach((indRow) => {
        if (!baselineYearlyByRegion[indRow.region_code]) {
          baselineYearlyByRegion[indRow.region_code] = {};
        }
        for (let i = 0; i < indRow.historical_years.length; i++) {
          const cleanYr = String(indRow.historical_years[i] || '').trim();
          const val = Number(indRow.historical_values[i]);
          if (/^\d{4}$/.test(cleanYr) && Number.isFinite(val)) {
            baselineYearlyByRegion[indRow.region_code][cleanYr] = val;
          }
        }
        const headVal = parseFloat(indRow.value);
        if (
          /^\d{4}$/.test(indRow.year) &&
          !Number.isNaN(headVal) &&
          baselineYearlyByRegion[indRow.region_code][indRow.year] === undefined
        ) {
          baselineYearlyByRegion[indRow.region_code][indRow.year] = headVal;
        }
      });

    // 1. Update (or auto-register) multi-region benchmark matrix & persist locally WITHOUT truncating prior years
    setBenchmarkMetrics((prev) => {
      let foundExisting = false;
      const updatedList = prev.map((m) => {
        if (m.statistic_id !== statisticId) return m;
        foundExisting = true;

        const baseYear = m.latestYear || '2025';
        const nextYearly: Record<string, Record<string, number>> = {};

        // Seed ALL preserved years from baselineYearlyByRegion (includes regionYearlyValues + baseYear + baseYear-1 + DB rows)
        Object.entries(baselineYearlyByRegion).forEach(([regCode, yearMap]) => {
          Object.entries(yearMap).forEach(([yr, val]) => {
            if (!nextYearly[yr]) nextYearly[yr] = {};
            nextYearly[yr][regCode] = val;
          });
        });

        // Overlay newly scraped (region_code, year, value) cleanly to its exact year bucket
        Object.entries(yearlyUpdatesByRegion).forEach(([regCode, yearMap]) => {
          Object.entries(yearMap).forEach(([yr, val]) => {
            if (!nextYearly[yr]) nextYearly[yr] = {};
            nextYearly[yr][regCode] = val;
          });
        });

        const allSortedYears = Object.keys(nextYearly)
          .filter((y) => /^\d{4}$/.test(y))
          .sort();
        const newestYear = allSortedYears[allSortedYears.length - 1] || baseYear;

        const nextRegionValues = { ...m.regionValues };
        const nextRegionDeltas = { ...m.regionYoYDelta };

        const allRegCodes = new Set<string>([
          ...Object.keys(nextRegionValues),
          ...Object.keys(baselineYearlyByRegion),
          ...Object.keys(yearlyUpdatesByRegion),
        ]);
        allRegCodes.forEach((regCode) => {
          const regYears = allSortedYears.filter(
            (yr) => typeof nextYearly[yr]?.[regCode] === 'number'
          );
          if (regYears.length > 0) {
            const latestRegYr = regYears[regYears.length - 1];
            const latestVal = nextYearly[latestRegYr][regCode];
            nextRegionValues[regCode] = latestVal;
            if (regYears.length >= 2) {
              const prevRegYr = regYears[regYears.length - 2];
              const prevVal = nextYearly[prevRegYr][regCode];
              nextRegionDeltas[regCode] = Number(
                (latestVal - prevVal).toFixed(m.decimals)
              );
            } else if (updatedRegionDeltas[regCode] !== undefined) {
              nextRegionDeltas[regCode] = updatedRegionDeltas[regCode];
            }
          }
        });

        return {
          ...m,
          latestYear: newestYear,
          sourceNote: sourceNote || m.sourceNote,
          releaseDate: releaseDate || m.releaseDate,
          regionValues: nextRegionValues,
          regionYoYDelta: nextRegionDeltas,
          regionYearlyValues: nextYearly,
        };
      });

      const next = [...updatedList];
      if (!foundExisting && baseTemplateInd) {
        const nextYearly: Record<string, Record<string, number>> = {};

        Object.entries(baselineYearlyByRegion).forEach(([regCode, yearMap]) => {
          Object.entries(yearMap).forEach(([yr, val]) => {
            if (!nextYearly[yr]) nextYearly[yr] = {};
            nextYearly[yr][regCode] = val;
          });
        });

        Object.entries(yearlyUpdatesByRegion).forEach(([regCode, yearMap]) => {
          Object.entries(yearMap).forEach(([yr, val]) => {
            if (!nextYearly[yr]) nextYearly[yr] = {};
            nextYearly[yr][regCode] = val;
          });
        });

        const allSortedYears = Object.keys(nextYearly)
          .filter((y) => /^\d{4}$/.test(y))
          .sort();
        const newestYear =
          allSortedYears[allSortedYears.length - 1] || targetYear || '2025';
        const nextRegionValues: Record<string, number> = {};
        const nextRegionDeltas: Record<string, number> = {};

        const allRegCodes = new Set<string>([
          ...Object.keys(baselineYearlyByRegion),
          ...Object.keys(yearlyUpdatesByRegion),
        ]);

        let maxVal = 0;
        allRegCodes.forEach((regCode) => {
          const regYears = allSortedYears.filter(
            (yr) => typeof nextYearly[yr]?.[regCode] === 'number'
          );
          if (regYears.length > 0) {
            const latestRegYr = regYears[regYears.length - 1];
            const latestVal = nextYearly[latestRegYr][regCode];
            nextRegionValues[regCode] = latestVal;
            if (Math.abs(latestVal) > maxVal) maxVal = Math.abs(latestVal);
            if (regYears.length >= 2) {
              const prevRegYr = regYears[regYears.length - 2];
              const prevVal = nextYearly[prevRegYr][regCode];
              nextRegionDeltas[regCode] = Number((latestVal - prevVal).toFixed(2));
            } else if (updatedRegionDeltas[regCode] !== undefined) {
              nextRegionDeltas[regCode] = updatedRegionDeltas[regCode];
            }
          }
        });

        const dirSem: 'higher_is_better' | 'lower_is_better' | 'neutral' =
          baseTemplateInd.direction_semantics === 'lower_is_better'
            ? 'lower_is_better'
            : baseTemplateInd.direction_semantics === 'neutral'
            ? 'neutral'
            : 'higher_is_better';

        next.push({
          statistic_id: statisticId,
          title: baseTemplateInd.name,
          unit: baseTemplateInd.unit || '',
          decimals: 2,
          maxScale: Math.max(10, Math.ceil(maxVal * 1.25)),
          direction_semantics: dirSem,
          sourceNote: sourceNote || baseTemplateInd.notes || 'BPS Resmi',
          releaseDate:
            releaseDate || baseTemplateInd.release_date || `${newestYear}-12-01`,
          latestYear: newestYear,
          regionValues: nextRegionValues,
          regionYoYDelta: nextRegionDeltas,
          regionYearlyValues: nextYearly,
        });
      }

      try {
        window.localStorage.setItem(BENCHMARK_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage error
      }
      return next;
    });

    // 2. Build merged StrategicIndicator rows for ALL updated regions (Core 3 + ALL 13 other Kab/Kota Kalbar!)
    //    so EVERY region's complete multi-year series persists permanently in Supabase without truncation!
    const matchedToPersist: Array<{
      ind: StrategicIndicator;
      isNew: boolean;
      isCore: boolean;
    }> = [];
    const existingRegionCodesForStat = new Set<string>();
    const CORE_LEVEL_SET = new Set(['6108', '6100', '0000']);

    const nextIndicators = indicators.map((ind) => {
      if (ind.statistic_id !== statisticId) return ind;
      existingRegionCodesForStat.add(ind.region_code);
      const regYearUpdates = yearlyUpdatesByRegion[ind.region_code];
      if (!regYearUpdates || Object.keys(regYearUpdates).length === 0) return ind;

      // Strictly additive merge: baseline -> existing DB history -> new scraped years
      const historyMap = new Map<string, number>();
      const baseRegMap = baselineYearlyByRegion[ind.region_code] || {};
      Object.entries(baseRegMap).forEach(([yr, vl]) => {
        if (/^\d{4}$/.test(yr) && Number.isFinite(vl)) {
          historyMap.set(yr, Number(vl.toFixed(2)));
        }
      });
      for (let i = 0; i < ind.historical_years.length; i++) {
        const yr = String(ind.historical_years[i] || '').trim();
        const vl = Number(ind.historical_values[i]);
        if (/^\d{4}$/.test(yr) && Number.isFinite(vl)) {
          historyMap.set(yr, vl);
        }
      }
      const curHeadVal = parseFloat(ind.value);
      if (
        /^\d{4}$/.test(ind.year) &&
        !Number.isNaN(curHeadVal) &&
        !historyMap.has(ind.year)
      ) {
        historyMap.set(ind.year, curHeadVal);
      }

      Object.entries(regYearUpdates).forEach(([yr, val]) => {
        historyMap.set(yr, Number(val.toFixed(2)));
      });

      // Keep up to 25 years (matches PostgreSQL schema limit <= 30 without truncating multi-year series!)
      const sortedEntries = Array.from(historyMap.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .slice(-25);

      const nextHistYears = sortedEntries.map(([yr]) => yr);
      const nextHistValues = sortedEntries.map(([, val]) => val);

      const latestYr = nextHistYears[nextHistYears.length - 1] || ind.year;
      const latestVal = nextHistValues[nextHistValues.length - 1];
      const prevVal =
        nextHistValues.length >= 2
          ? nextHistValues[nextHistValues.length - 2]
          : null;

      let nextDeltaPt = ind.changes_in_point;
      let nextDeltaPct = ind.changes_in_percent;
      if (prevVal !== null) {
        const diff = latestVal - prevVal;
        nextDeltaPt = diff.toFixed(2);
        if (prevVal !== 0) {
          nextDeltaPct = ((diff / Math.abs(prevVal)) * 100).toFixed(2);
        } else {
          nextDeltaPct = '0.00';
        }
      } else if (updatedRegionDeltas[ind.region_code] !== undefined) {
        nextDeltaPt = updatedRegionDeltas[ind.region_code].toFixed(2);
      }

      const updatedInd: StrategicIndicator = {
        ...ind,
        value: latestVal.toFixed(2).slice(0, 32),
        year: latestYr,
        changes_in_point: String(nextDeltaPt).slice(0, 22),
        changes_in_percent: String(nextDeltaPct).slice(0, 22),
        notes: (sourceNote || ind.notes || '').slice(0, 750),
        release_date:
          latestYr === targetYear && releaseDate
            ? releaseDate.slice(0, 38)
            : `${latestYr}-12-01`,
        historical_years: nextHistYears,
        historical_values: nextHistValues,
        isPublic: true,
      };
      matchedToPersist.push({
        ind: updatedInd,
        isNew: false,
        isCore: CORE_LEVEL_SET.has(ind.region_code),
      });
      return updatedInd;
    });

    // Auto-create durable Supabase rows for ANY missing region in yearlyUpdatesByRegion
    // (both Core 3 levels AND all 13 other Kabupaten/Kota se-Kalimantan Barat!)
    if (baseTemplateInd) {
      const cleanSlug = statisticId
        .replace(/^stat_/, '')
        .replace(/[^a-zA-Z0-9_]/g, '_')
        .slice(0, 80);

      Object.keys(yearlyUpdatesByRegion).forEach((regCode) => {
        if (!/^\d{4}$/.test(regCode)) return;
        if (existingRegionCodesForStat.has(regCode)) return;
        const regYearUpdates = yearlyUpdatesByRegion[regCode];
        if (!regYearUpdates || Object.keys(regYearUpdates).length === 0) return;

        // Seed existing baseline years first so partial re-scrapes NEVER drop prior years!
        const historyMap = new Map<string, number>();
        const baseRegMap = baselineYearlyByRegion[regCode] || {};
        Object.entries(baseRegMap).forEach(([yr, vl]) => {
          if (/^\d{4}$/.test(yr) && Number.isFinite(vl)) {
            historyMap.set(yr, Number(vl.toFixed(2)));
          }
        });
        Object.entries(regYearUpdates).forEach(([yr, val]) => {
          if (/^\d{4}$/.test(yr) && Number.isFinite(val)) {
            historyMap.set(yr, Number(val.toFixed(2)));
          }
        });

        const sortedEntries = Array.from(historyMap.entries())
          .sort((a, b) => a[0].localeCompare(b[0]))
          .slice(-25);

        if (sortedEntries.length === 0) return;

        const nextHistYears = sortedEntries.map(([yr]) => yr);
        const nextHistValues = sortedEntries.map(([, val]) => val);
        const latestYr = nextHistYears[nextHistYears.length - 1];
        const latestVal = nextHistValues[nextHistValues.length - 1];
        const prevVal =
          nextHistValues.length >= 2
            ? nextHistValues[nextHistValues.length - 2]
            : null;

        let nextDeltaPt = '0.00';
        let nextDeltaPct = '0.00';
        if (prevVal !== null) {
          const diff = latestVal - prevVal;
          nextDeltaPt = diff.toFixed(2);
          nextDeltaPct =
            prevVal !== 0
              ? ((diff / Math.abs(prevVal)) * 100).toFixed(2)
              : '0.00';
        } else if (updatedRegionDeltas[regCode] !== undefined) {
          nextDeltaPt = updatedRegionDeltas[regCode].toFixed(2);
        }

        const isCoreLevel = CORE_LEVEL_SET.has(regCode);
        const regMeta = INITIAL_REGIONS.find((r) => r.code === regCode);
        // Deterministic ID guarantees re-scraping ALWAYS updates the exact same row (zero duplicates!)
        const deterministicId = `${isCoreLevel ? 'ind' : 'bench'}_${regCode}_${cleanSlug}`.slice(
          0,
          120
        );

        const newRegionInd: StrategicIndicator = {
          ...baseTemplateInd,
          id: deterministicId,
          statistic_id: statisticId.slice(0, 80),
          name: (baseTemplateInd.name || statisticId).slice(0, 175),
          unit: (baseTemplateInd.unit || '-').slice(0, 58),
          region_code: regCode,
          region_level:
            regMeta?.level ||
            (regCode === '0000'
              ? 'Nasional'
              : regCode === '6100'
              ? 'Provinsi'
              : 'Kabupaten'),
          region_name: (
            regMeta?.name ||
            (regCode === '0000'
              ? 'Nasional (Indonesia)'
              : regCode === '6100'
              ? 'Provinsi Kalimantan Barat'
              : `Wilayah ${regCode}`)
          ).slice(0, 98),
          value: latestVal.toFixed(2).slice(0, 32),
          year: latestYr,
          changes_in_point: nextDeltaPt.slice(0, 22),
          changes_in_percent: nextDeltaPct.slice(0, 22),
          notes: (sourceNote || baseTemplateInd.notes || '').slice(0, 750),
          description: (baseTemplateInd.description || '').slice(0, 1150),
          hook_headline: (baseTemplateInd.hook_headline || '').slice(0, 250),
          factfulness_myth: (baseTemplateInd.factfulness_myth || '').slice(0, 390),
          factfulness_reality: (baseTemplateInd.factfulness_reality || '').slice(0, 490),
          release_date:
            latestYr === targetYear && releaseDate
              ? releaseDate.slice(0, 38)
              : `${latestYr}-12-01`,
          historical_years: nextHistYears,
          historical_values: nextHistValues,
          is_show: isCoreLevel,
          isPublic: true,
          default_theme: isCoreLevel ? 'clean editorial' : BENCHMARK_REGION_THEME,
        };

        nextIndicators.push(newRegionInd);
        matchedToPersist.push({
          ind: newRegionInd,
          isNew: true,
          isCore: isCoreLevel,
        });
      });
    }

    // 3. Persist ALL updated/created regions atomically to Supabase in a single batched upsert
    if (supabase && isSupabaseConfigured && matchedToPersist.length > 0) {
      if (!user || !isAdmin) {
        showToast(
          'Anda belum masuk sebagai Admin Supabase terverifikasi. Data hanya diperbarui sementara di browser.'
        );
        setIndicators(nextIndicators);
        return;
      }

      try {
        const dbRows = matchedToPersist.map(({ ind }) =>
          mapIndicatorToDb(ind, user.id)
        );
        const { error } = await supabase
          .from('indicators')
          .upsert(dbRows, { onConflict: 'id' });

        if (error) throw error;

        setIndicators(nextIndicators);
        const coreCount = matchedToPersist.filter((m) => m.isCore).length;
        const otherKabCount = matchedToPersist.length - coreCount;
        const parts: string[] = [];
        if (coreCount > 0) parts.push(`${coreCount} level utama`);
        if (otherKabCount > 0) parts.push(`${otherKabCount} Kab/Kota Kalbar`);
        showToast(
          `Seri historis utuh tersimpan permanen ke Supabase (${parts.join(' + ')}) & grafik diperbarui.`
        );
      } catch (error: any) {
        console.error('Supabase batch scrape save error:', error);
        const rawErr = String(error?.message || '');
        showToast(
          rawErr.toLowerCase().includes('row-level security')
            ? 'Ditolak RLS Supabase: pastikan akun Admin terdaftar di tabel public.admins.'
            : `Gagal menyimpan seri scrape ke Supabase: ${rawErr || 'periksa format data & koneksi.'}`
        );
      }
      return;
    }

    // Local preview fallback (when Supabase env vars are absent)
    setIndicators(nextIndicators);
    try {
      window.localStorage.setItem(
        LOCAL_INDICATORS_STORAGE_KEY,
        JSON.stringify(nextIndicators)
      );
    } catch {
      // ignore storage error
    }
    showToast(
      `Matriks perbandingan & Lab Analisis diperbarui (${matchedToPersist.length} wilayah, mode lokal).`
    );
  };

  const handleResetDefaultBenchmarks = () => {
    setBenchmarkMetrics(KALBAR_MULTI_REGION_BENCHMARKS);
    try {
      window.localStorage.removeItem(BENCHMARK_STORAGE_KEY);
    } catch {
      // ignore
    }
    showToast('Matriks perbandingan wilayah dikembalikan ke baseline resmi BPS.');
  };

  const handleDeleteIndicator = async (
    indicatorId: string
  ): Promise<AdminPersistResult> => {
    const targetInd =
      indicators.find((i) => i.id === indicatorId) ||
      INITIAL_INDICATORS.find((i) => i.id === indicatorId);

    if (supabase && isSupabaseConfigured) {
      if (!user || !isAdmin) {
        const msg = 'Hanya Admin Supabase terverifikasi yang dapat menghapus indikator.';
        showToast(msg);
        return { ok: false, savedToCloud: false, message: msg };
      }

      try {
        if (DEFAULT_INDICATOR_IDS.has(indicatorId) && targetInd) {
          // Built-in indicator: persist soft-delete tombstone in Supabase so INITIAL_INDICATORS NEVER resurrects it on refresh!
          const dbRow = {
            ...mapIndicatorToDb(targetInd, user.id),
            is_show: false,
            is_public: true,
            default_theme: DELETED_INDICATOR_MARKER,
          };
          const { error } = await supabase
            .from('indicators')
            .upsert(dbRow, {
              onConflict: 'id',
            });
          if (error) throw error;
        } else {
          // Custom admin-created indicator: hard delete row from Supabase
          const { error } = await supabase
            .from('indicators')
            .delete()
            .eq('id', indicatorId);
          if (error) throw error;
        }

        setDeletedIds((prev) => ({ ...prev, [indicatorId]: true }));
        setIndicators((prev) => prev.filter((i) => i.id !== indicatorId));
        const msg = `Indikator "${targetInd?.name || indicatorId}" dihapus permanen dari Supabase.`;
        showToast(msg);
        return { ok: true, savedToCloud: true, message: msg };
      } catch (error: any) {
        console.error('Supabase indicator delete error:', error);
        const msg = `Gagal menghapus indikator: ${error?.message || 'akses ditolak RLS.'}`;
        showToast(msg);
        return { ok: false, savedToCloud: false, message: msg };
      }
    }

    // Local preview fallback
    setDeletedIds((prev) => {
      const next = { ...prev, [indicatorId]: true };
      try {
        window.localStorage.setItem(
          LOCAL_DELETED_INDICATORS_KEY,
          JSON.stringify(next)
        );
      } catch {
        // ignore
      }
      return next;
    });
    setIndicators((prev) => {
      const next = prev.filter((i) => i.id !== indicatorId);
      try {
        window.localStorage.setItem(
          LOCAL_INDICATORS_STORAGE_KEY,
          JSON.stringify(next)
        );
      } catch {
        // ignore
      }
      return next;
    });
    const localMsg = `Indikator "${targetInd?.name || indicatorId}" dihapus (mode lokal).`;
    showToast(localMsg);
    return { ok: true, savedToCloud: false, message: localMsg };
  };

  const handleSaveArticle = async (
    payload: DataJournalismArticle,
    isNew: boolean
  ) => {
    if (!user || !isAdmin) return;
    try {
      if (supabase && isSupabaseConfigured) {
        const { error } = await supabase
          .from('articles')
          .upsert(mapArticleToDb(payload, user.id), { onConflict: 'id' });
        if (error) throw error;
      }

      setArticles((prev) => {
        const exists = prev.some((a) => a.id === payload.id);
        if (exists) {
          return prev.map((a) => (a.id === payload.id ? payload : a));
        }
        return [payload, ...prev];
      });
      setDeletedArticleIds((prev) => {
        const copy = { ...prev };
        delete copy[payload.id];
        return copy;
      });

      showToast(
        isNew
          ? `Artikel "${payload.title}" berhasil diterbitkan ke Supabase.`
          : `Artikel "${payload.title}" berhasil diperbarui di Supabase.`
      );
    } catch (error: any) {
      console.error('Supabase article save error:', error);
      showToast(`Gagal menyimpan artikel: ${error?.message || 'periksa kebijakan RLS.'}`);
    }
  };

  const handleDeleteArticle = async (articleId: string) => {
    if (!user || !isAdmin) return;
    const targetArt =
      articles.find((a) => a.id === articleId) ||
      INITIAL_ARTICLES.find((a) => a.id === articleId);
    try {
      if (supabase && isSupabaseConfigured) {
        if (DEFAULT_ARTICLE_IDS.has(articleId) && targetArt) {
          const tombstone: DataJournalismArticle = {
            ...targetArt,
            kicker: DELETED_ARTICLE_MARKER,
            is_featured: false,
            isPublic: true,
          };
          const { error } = await supabase
            .from('articles')
            .upsert(mapArticleToDb(tombstone, user.id), { onConflict: 'id' });
          if (error) throw error;
        } else {
          const { error } = await supabase
            .from('articles')
            .delete()
            .eq('id', articleId);
          if (error) throw error;
        }
      }
      setDeletedArticleIds((prev) => ({ ...prev, [articleId]: true }));
      setArticles((prev) => prev.filter((a) => a.id !== articleId));
      showToast('Artikel dihapus permanen.');
    } catch (error: any) {
      console.error('Supabase article delete error:', error);
      showToast(`Gagal menghapus artikel: ${error?.message || 'akses ditolak.'}`);
    }
  };

  const handleSaveBrandConfig = async (newBrand: BrandSettingConfig) => {
    setBrandConfig(newBrand);
    if (!supabase || !isSupabaseConfigured || !user || !isAdmin) {
      showToast(`Brand diubah ke "${newBrand.brand_name}".`);
      return;
    }

    try {
      const { error } = await supabase.from('brand_settings').upsert(
        {
          id: 'brand',
          preset_id: newBrand.preset_id,
          brand_name: newBrand.brand_name,
          sub_brand: newBrand.sub_brand,
          hero_hook_headline: newBrand.hero_hook_headline,
          hero_subhook: newBrand.hero_subhook,
          is_public: true,
          author_uid: user.id,
        },
        { onConflict: 'id' }
      );
      if (error) throw error;
      showToast('Brand & Slogan berhasil disimpan ke Supabase.');
    } catch (error: any) {
      console.error('Supabase brand save error:', error);
      showToast(`Gagal menyimpan brand: ${error?.message || 'akses ditolak.'}`);
    }
  };

  const handleSeedKapuasHuluToCloud = async () => {
    if (!supabase || !isSupabaseConfigured || !user || !isAdmin) return;
    setIsSyncingCloud(true);
    try {
      const regionRows = INITIAL_REGIONS.map((reg) => ({
        code: reg.code,
        name: reg.name,
        level: reg.level,
        capital: reg.capital,
        area_km2: reg.area_km2,
        population_summary: reg.population_summary,
        is_public: true,
        author_uid: user.id,
      }));
      const { error: regErr } = await supabase
        .from('regions')
        .upsert(regionRows, { onConflict: 'code' });
      if (regErr) throw regErr;

      const indicatorRows = INITIAL_INDICATORS.map((ind) =>
        mapIndicatorToDb(ind, user.id)
      );
      const { error: indErr } = await supabase
        .from('indicators')
        .upsert(indicatorRows, { onConflict: 'id' });
      if (indErr) throw indErr;

      const articleRows = INITIAL_ARTICLES.map((art) =>
        mapArticleToDb(art, user.id)
      );
      const { error: artErr } = await supabase
        .from('articles')
        .upsert(articleRows, { onConflict: 'id' });
      if (artErr) throw artErr;

      const { error: brandErr } = await supabase.from('brand_settings').upsert(
        {
          id: 'brand',
          preset_id: brandConfig.preset_id,
          brand_name: brandConfig.brand_name,
          sub_brand: brandConfig.sub_brand,
          hero_hook_headline: brandConfig.hero_hook_headline,
          hero_subhook: brandConfig.hero_subhook,
          is_public: true,
          author_uid: user.id,
        },
        { onConflict: 'id' }
      );
      if (brandErr) throw brandErr;

      setDeletedIds({});
      setDeletedArticleIds({});
      setIndicators(INITIAL_INDICATORS);
      setArticles(INITIAL_ARTICLES);
      showToast('Seluruh dataset, wilayah & artikel berhasil disinkronkan ke Supabase!');
    } catch (error: any) {
      console.error('Supabase seed error:', error);
      showToast(
        `Gagal sinkronisasi ke Supabase: ${error?.message || 'pastikan akun terdaftar di tabel admins.'}`
      );
    } finally {
      setIsSyncingCloud(false);
    }
  };

  if (isAdminPage) {
    return (
      <>
        <AdminConsoleModal
          isOpen={true}
          user={user}
          isAdmin={isAdmin}
          authReady={authReady}
          isDarkMode={isDarkMode}
          onToggleDarkMode={() => setIsDarkMode((prev) => !prev)}
          indicators={indicators}
          benchmarkMetrics={activeBenchmarkMetrics}
          articles={visibleArticles}
          regions={regions}
          brandConfig={brandConfig}
          initialEditIndicator={editingIndicator}
          initialEditArticle={editingArticle}
          initialTab={adminInitialTab}
          initialScrapeStatId={adminInitialScrapeStatId}
          isSyncingCloud={isSyncingCloud}
          onClose={closeAdminWorkspace}
          onAdminSignIn={handleAdminSignIn}
          onAdminSignOut={handleAdminSignOut}
          onRefreshAdminAccess={handleRefreshAdminAccess}
          onSaveIndicator={handleSaveIndicator}
          onDeleteIndicator={handleDeleteIndicator}
          onSaveArticle={handleSaveArticle}
          onDeleteArticle={handleDeleteArticle}
          onSaveBrandConfig={handleSaveBrandConfig}
          onSeedKapuasHuluToCloud={handleSeedKapuasHuluToCloud}
          onApplyScrapedUpdates={handleApplyScrapedUpdatesToMainIndicators}
          onResetBenchmarks={handleResetDefaultBenchmarks}
        />

        {toastMessage && (
          <div className="fixed bottom-4 right-4 z-50 bg-[#141414] dark:bg-sky-600 text-white px-4 py-2.5 rounded-xl shadow-lg flex items-center gap-2 text-xs font-bold no-print">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 dark:text-white shrink-0" />
            <span>{toastMessage}</span>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#F3F5F8] dark:bg-[#0B0F19] text-[#141414] dark:text-slate-100 flex flex-col transition-colors duration-200">
      {/* =====================================================================
          BLINDSPOT MASTHEAD + DARK/LIGHT MODE TOGGLE + CLEAN NAVIGATION SUB-BAR
         ===================================================================== */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-[#111827]/95 backdrop-blur-md border-b border-neutral-200/90 dark:border-slate-800 no-print shadow-[0_2px_14px_-4px_rgba(15,23,42,0.07)]">
        {/* Top Brand Row */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          {/* Left: Hamburger Button (Mobile) + BLINDSPOT Logo & Italic Tagline */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(true)}
              aria-label="Buka menu navigasi"
              className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-xl border border-neutral-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 hover:bg-neutral-100 dark:hover:bg-slate-700 text-[#141414] dark:text-white transition-colors cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>

            <a
              href="#top"
              onClick={(e) => {
                e.preventDefault();
                setActiveView('cards');
              }}
              className="flex items-center gap-3 group"
            >
              <BlindspotLogoMark />
              <div className="flex flex-col">
                <div className="flex items-center gap-2">
                  <span className="text-lg sm:text-xl font-black tracking-wider text-[#141414] dark:text-white group-hover:text-[#0284C7] dark:group-hover:text-sky-400 transition-colors uppercase">
                    {brandConfig.brand_name}
                  </span>
                  <span className="hidden sm:inline-block w-1.5 h-1.5 rounded-full bg-[#B80000]" />
                </div>
                <span className="text-[11px] sm:text-xs italic font-medium text-neutral-600 dark:text-slate-400 tracking-wide">
                  {brandConfig.sub_brand}
                </span>
              </div>
            </a>
          </div>

          {/* Right: Dark/Light Mode Switch + Presentation Mode (Admin button removed from public UI; accessible via /admin) */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsDarkMode((prev) => !prev)}
              title={
                isDarkMode
                  ? 'Beralih ke Mode Terang (Light Mode)'
                  : 'Beralih ke Mode Gelap (Dark Mode)'
              }
              aria-label="Ubah Mode Gelap / Terang"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border border-neutral-200/90 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 text-neutral-700 dark:text-slate-200 hover:bg-neutral-100 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap"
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

            <button
              type="button"
              onClick={() => setIsPresentationModeOpen(true)}
              title="Buka Mode Presentasi Layar Penuh untuk Rapat"
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#0284C7] dark:text-sky-300 bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100/80 dark:hover:bg-sky-900/70 border border-sky-200/90 dark:border-sky-800 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Mode Presentasi</span>
            </button>
          </div>
        </div>

        {/* Point 10: Clean Navigation Sub-Bar Directly Below Header WITHOUT the unwanted right-side notification/text */}
        <div className="hidden md:block bg-[#F8FAFC] dark:bg-[#0F172A] border-t border-neutral-200/80 dark:border-slate-800">
          <div className="max-w-7xl mx-auto px-6 flex items-center">
            <nav
              aria-label="Menu Utama"
              className="flex items-center gap-1 text-xs sm:text-sm font-bold text-neutral-600 dark:text-slate-400"
            >
              {NAV_ITEMS.map((item) => {
                const isActive = activeView === item.id;
                const activeBorderColor =
                  item.id === 'articles'
                    ? 'border-[#B80000] text-[#141414] dark:text-white bg-white dark:bg-[#111827]'
                    : 'border-[#0284C7] text-[#141414] dark:text-white bg-white dark:bg-[#111827]';
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveView(item.id)}
                    className={`px-4 py-2.5 border-b-[3px] transition-all cursor-pointer whitespace-nowrap ${
                      isActive
                        ? activeBorderColor
                        : 'border-transparent hover:text-[#141414] dark:hover:text-white hover:bg-white/60 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    {item.label}
                    {item.id === 'articles' && (
                      <span className="ml-1.5 px-1.5 py-0.5 text-[10px] font-extrabold rounded-full bg-red-50 dark:bg-red-950/70 text-[#B80000] dark:text-red-300">
                        {visibleArticles.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      </header>

      {/* =====================================================================
          RESPONSIVE MOBILE SLIDE-OVER SIDEBAR DRAWER
         ===================================================================== */}
      {isMobileSidebarOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Menu Navigasi Mobile"
        >
          <div
            className="fixed inset-0 bg-neutral-950/60 backdrop-blur-xs transition-opacity"
            onClick={() => setIsMobileSidebarOpen(false)}
          />

          <div className="relative w-72 max-w-[82vw] bg-white dark:bg-[#111827] h-full shadow-2xl flex flex-col justify-between z-10">
            <div>
              <div className="p-4 border-b border-neutral-200 dark:border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <BlindspotLogoMark />
                  <div>
                    <div className="text-base font-black tracking-wider text-[#141414] dark:text-white">
                      {brandConfig.brand_name}
                    </div>
                    <div className="text-[10px] italic text-neutral-500 dark:text-slate-400">
                      {brandConfig.sub_brand}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsMobileSidebarOpen(false)}
                  aria-label="Tutup menu"
                  className="p-2 rounded-xl text-neutral-500 dark:text-slate-400 hover:text-[#141414] dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-3 space-y-1">
                <div className="px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-neutral-400 dark:text-slate-500">
                  MENU NAVIGASI
                </div>
                {NAV_ITEMS.map((item) => {
                  const isActive = activeView === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveView(item.id);
                        setIsMobileSidebarOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#141414] dark:bg-sky-600 text-white'
                          : 'text-neutral-700 dark:text-slate-300 hover:bg-neutral-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span>{item.label}</span>
                      {item.id === 'articles' && (
                        <span
                          className={`px-2 py-0.5 text-[10px] font-extrabold rounded-full ${
                            isActive
                              ? 'bg-[#B80000] text-white'
                              : 'bg-neutral-100 dark:bg-slate-800 text-neutral-700 dark:text-slate-300'
                          }`}
                        >
                          {visibleArticles.length}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-4 border-t border-neutral-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-900">
              <button
                type="button"
                onClick={() => {
                  setIsMobileSidebarOpen(false);
                  setIsPresentationModeOpen(true);
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-[#0284C7] dark:text-sky-300 bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 border border-sky-200 dark:border-sky-800 cursor-pointer"
              >
                <Maximize2 className="w-4 h-4" />
                <span>Mode Presentasi Rapat</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          STICKY FILTER BAR (ONLY ON INDIKATOR UTAMA TAB — prevents misleading exports on other tabs)
         ===================================================================== */}
      {activeView === 'cards' && (
        <div className="sticky top-[62px] md:top-[106px] z-30 px-4 sm:px-6 pt-3 pb-1 no-print">
          <div className="max-w-7xl mx-auto">
            <div className="bg-white/95 dark:bg-[#111827]/95 backdrop-blur-md border border-neutral-200/95 dark:border-slate-800 rounded-2xl p-3 sm:p-3.5 shadow-[0_4px_0_0_rgba(15,23,42,0.05),0_12px_24px_-8px_rgba(15,23,42,0.09)] space-y-2.5">
              {/* ROW 1: Segmented Category Tabs + Export Action Group */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 pb-2.5 border-b border-neutral-100 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedCategory('ALL')}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                      selectedCategory === 'ALL'
                        ? 'bg-[#141414] dark:bg-sky-600 text-white shadow-[0_2px_0_0_rgba(0,0,0,0.25)]'
                        : 'text-neutral-600 dark:text-slate-300 hover:text-[#141414] dark:hover:text-white hover:bg-neutral-100/80 dark:hover:bg-slate-800'
                    }`}
                  >
                    Semua ({categoryCounts.ALL})
                  </button>

                  {(
                    [
                      'Statistik Ekonomi',
                      'Statistik Demografi & Sosial',
                      'Statistik Lingkungan Hidup & Multi-Domain',
                    ] as IndicatorCategory[]
                  ).map((cat) => {
                    const theme = CATEGORY_THEME_MAP[cat];
                    const isSelected = selectedCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setSelectedCategory(cat)}
                        style={
                          isSelected
                            ? { backgroundColor: theme.bgHex, color: '#ffffff' }
                            : undefined
                        }
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                          isSelected
                            ? 'shadow-[0_2px_0_0_rgba(15,23,42,0.2)]'
                            : 'text-neutral-600 dark:text-slate-300 hover:text-[#141414] dark:hover:text-white hover:bg-neutral-100/80 dark:hover:bg-slate-800'
                        }`}
                      >
                        {CATEGORY_TAB_LABELS[cat]} ({categoryCounts[cat]})
                      </button>
                    );
                  })}
                </div>

                {/* Unified Export Action Group for Indikator Utama */}
                <div className="inline-flex items-center bg-[#F8FAFC] dark:bg-slate-800 p-1 rounded-xl border border-neutral-200/90 dark:border-slate-700 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      downloadCueCardSheetPng(
                        filteredIndicators,
                        activeRegion,
                        brandConfig,
                        isDarkMode
                      );
                      showToast('Lembar Indikator PNG HD diunduh.');
                    }}
                    title="Unduh Lembar Kartu Indikator Utama (PNG)"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#141414] dark:text-slate-100 hover:bg-white dark:hover:bg-slate-700 hover:shadow-2xs rounded-lg transition-all cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5 text-[#0284C7]" />
                    <span>PNG</span>
                  </button>

                  <span
                    className="w-px h-4 bg-neutral-200 dark:bg-slate-700"
                    aria-hidden="true"
                  />

                  <button
                    type="button"
                    onClick={() => {
                      exportIndicatorsToCsv(
                        filteredIndicators,
                        activeRegion.code
                      );
                      showToast('Data Indikator CSV diunduh.');
                    }}
                    title="Unduh CSV / Excel"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#141414] dark:text-slate-100 hover:bg-white dark:hover:bg-slate-700 hover:shadow-2xs rounded-lg transition-all cursor-pointer whitespace-nowrap"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-[#0D9488]" />
                    <span>CSV</span>
                  </button>

                  <span
                    className="w-px h-4 bg-neutral-200 dark:bg-slate-700"
                    aria-hidden="true"
                  />

                  <button
                    type="button"
                    onClick={() => window.print()}
                    title="Cetak PDF"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#141414] dark:text-slate-100 hover:bg-white dark:hover:bg-slate-700 hover:shadow-2xs rounded-lg transition-all cursor-pointer whitespace-nowrap"
                  >
                    <Printer className="w-3.5 h-3.5 text-neutral-600 dark:text-slate-300" />
                    <span className="hidden sm:inline">Cetak</span>
                  </button>
                </div>
              </div>

              {/* ROW 2: Tightly Aligned Region Dropdown, Period Dropdown, & Search Input */}
              <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
                <div className="w-full md:w-[270px] shrink-0">
                  <CustomDropdown
                    value={selectedRegionCode}
                    options={regionDropdownOptions}
                    onChange={(val) => setSelectedRegionCode(val)}
                    ariaLabel="Pilih Wilayah"
                    icon={<MapPin className="w-3.5 h-3.5 text-[#0284C7]" />}
                    className="w-full"
                    menuWidthClass="w-full min-w-[260px]"
                  />
                </div>

                <div className="w-full md:w-[195px] shrink-0">
                  <CustomDropdown
                    value={selectedPeriodType}
                    options={PERIOD_OPTIONS}
                    onChange={(val) =>
                      setSelectedPeriodType(val as 'ALL' | PeriodCadence)
                    }
                    ariaLabel="Pilih Frekuensi"
                    icon={
                      <Calendar className="w-3.5 h-3.5 text-neutral-500 dark:text-slate-400" />
                    }
                    className="w-full"
                    menuWidthClass="w-full min-w-[190px]"
                  />
                </div>

                <div className="flex-1 min-w-0 relative">
                  <Search className="w-3.5 h-3.5 text-neutral-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari nama indikator, kategori, atau sumber data..."
                    className="w-full pl-9 pr-3.5 py-2 text-xs font-medium bg-[#F8FAFC] dark:bg-slate-800 hover:bg-white dark:hover:bg-slate-800 focus:bg-white dark:focus:bg-slate-800 border border-neutral-200/90 dark:border-slate-700 rounded-xl text-[#141414] dark:text-slate-100 placeholder:text-neutral-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#0284C7] transition-colors shadow-[0_2px_0_0_rgba(15,23,42,0.04)]"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MAIN VIEWPORT
         ===================================================================== */}
      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 flex-1">
        {activeView === 'cards' && (
          <>
            {isLoadingCloud && indicators.length === 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                  <div
                    key={n}
                    className="h-52 bg-neutral-200 dark:bg-slate-800 rounded-2xl animate-pulse"
                  />
                ))}
              </div>
            ) : filteredIndicators.length === 0 ? (
              <div className="bg-white dark:bg-[#111827] border border-neutral-200/90 dark:border-slate-800 rounded-2xl p-8 text-center space-y-3 shadow-xs">
                <p className="text-sm font-bold text-[#141414] dark:text-white">
                  Indikator tidak ditemukan untuk filter saat ini.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedRegionCode('6108');
                    setSelectedCategory('ALL');
                    setSelectedPeriodType('ALL');
                    setSearchQuery('');
                  }}
                  className="px-4 py-2 text-xs font-bold text-white bg-[#141414] dark:bg-sky-600 hover:bg-neutral-800 rounded-xl cursor-pointer transition-colors"
                >
                  Reset Filter
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                {filteredIndicators.map((ind) => (
                  <CueCardItem
                    key={ind.id}
                    indicator={ind}
                    isAdmin={isAdmin}
                    isPinned={pinnedIds.includes(ind.id)}
                    onTogglePin={handleTogglePin}
                    onSelectDetail={(item) => setActiveDetailIndicator(item)}
                    onEditIndicator={(item) => {
                      openAdminWorkspace('indicators', { indicator: item });
                    }}
                  />
                ))}
              </div>
            )}
          </>
        )}

        {activeView === 'trend' && (
          <GapminderExplorerSection
            indicators={activeHeadlineIndicators}
            brandName={brandConfig.brand_name}
            subBrand={brandConfig.sub_brand}
            isDarkMode={isDarkMode}
            onShowToast={showToast}
            onSelectIndicator={(ind) => setActiveDetailIndicator(ind)}
          />
        )}

        {activeView === 'benchmark' && (
          <RegionalBenchmarkSection
            indicators={activeIndicatorsForCharts}
            benchmarkMetrics={activeBenchmarkMetrics}
            brandName={brandConfig.brand_name}
            subBrand={brandConfig.sub_brand}
            isDarkMode={isDarkMode}
            isAdmin={isAdmin}
            onShowToast={showToast}
            onSelectIndicator={(ind) => setActiveDetailIndicator(ind)}
            onOpenAdminScraper={(statId) => {
              openAdminWorkspace('scrape', { scrapeStatId: statId });
            }}
          />
        )}

        {activeView === 'canvas' && (
          <RegionalTrajectoryCanvasSection
            indicators={activeIndicatorsForCharts}
            benchmarkMetrics={activeBenchmarkMetrics}
            brandName={brandConfig.brand_name}
            subBrand={brandConfig.sub_brand}
            isDarkMode={isDarkMode}
            onShowToast={showToast}
          />
        )}

        {activeView === 'articles' && (
          <DataJournalismArticlesSection
            articles={visibleArticles}
            indicators={activeHeadlineIndicators}
            brandName={brandConfig.brand_name}
            subBrand={brandConfig.sub_brand}
            isDarkMode={isDarkMode}
            isAdmin={isAdmin}
            initialArticleId={deepLinkedArticleId}
            onShowToast={showToast}
            onSelectIndicator={(ind) => setActiveDetailIndicator(ind)}
            onOpenAdminArticleEditor={(article) => {
              if (!isAdmin) return;
              openAdminWorkspace('articles', { article: article || null });
            }}
          />
        )}
      </main>

      {/* =====================================================================
          CLEAN EDITORIAL FOOTER
         ===================================================================== */}
      <footer className="bg-white dark:bg-[#111827] border-t border-neutral-200/90 dark:border-slate-800 px-6 py-4 mt-8 no-print">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-neutral-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-block w-2 h-2 rounded-full bg-[#B80000]" />
            <strong className="text-[#141414] dark:text-white uppercase tracking-wider">
              {brandConfig.brand_name}
            </strong>
            <span className="text-neutral-300 dark:text-slate-700">|</span>
            <span className="italic text-neutral-600 dark:text-slate-400">
              {brandConfig.sub_brand}
            </span>
          </div>
          <div className="text-neutral-500 dark:text-slate-400 font-medium">
            Jurnalisme Data & Indikator Strategis Kabupaten Kapuas Hulu (6108)
          </div>
        </div>
      </footer>

      {/* Detail Popup Modal */}
      <IndicatorDetailModal
        indicator={activeDetailIndicator}
        brandName={brandConfig.brand_name}
        isAdmin={isAdmin}
        onClose={() => setActiveDetailIndicator(null)}
        onDownloadPng={(ind, options) => {
          downloadSingleCueCardPng(ind, brandConfig.brand_name, {
            isDarkMode,
            includeAiAnalysis: options?.includeAiAnalysis,
            aiAnalysis: options?.aiAnalysis,
            customYears: options?.customYears,
            customValues: options?.customValues,
          });
          showToast(
            options?.includeAiAnalysis && options?.aiAnalysis
              ? `PNG HD + Analisis AI diunduh: ${ind.name}`
              : `PNG HD diunduh: ${ind.name}`
          );
        }}
        onEditIndicator={(ind) => {
          openAdminWorkspace('indicators', { indicator: ind });
        }}
      />

      {/* Fullscreen Presentation Mode Modal with Custom Indicator Grouping */}
      <PresentationModeModal
        isOpen={isPresentationModeOpen}
        indicators={
          filteredIndicators.length > 0
            ? filteredIndicators
            : INITIAL_INDICATORS
        }
        pinnedIds={pinnedIds}
        brandName={brandConfig.brand_name}
        tagline={brandConfig.sub_brand}
        onClose={() => setIsPresentationModeOpen(false)}
        onDownloadPng={(ind) => {
          downloadSingleCueCardPng(ind, brandConfig.brand_name, {
            isDarkMode,
          });
          showToast(`PNG HD Slide diunduh: ${ind.name}`);
        }}
      />

      {toastMessage && (
        <div className="fixed bottom-4 right-4 z-50 bg-[#141414] dark:bg-sky-600 text-white px-4 py-2.5 rounded-xl shadow-lg flex items-center gap-2 text-xs font-bold no-print">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 dark:text-white shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BlindspotDashboard />
    </ErrorBoundary>
  );
}
