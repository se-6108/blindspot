export type IndicatorCategory =
  | 'Statistik Ekonomi'
  | 'Statistik Demografi & Sosial'
  | 'Statistik Lingkungan Hidup & Multi-Domain';

export type DirectionSemantics =
  | 'higher_is_better'
  | 'lower_is_better'
  | 'neutral';
export type ChangesUnit =
  | 'persen'
  | 'poin'
  | 'persen poin'
  | 'tahun'
  | 'jiwa'
  | 'ribu jiwa'
  | 'ribu ton'
  | 'juta Rupiah'
  | 'triliun Rupiah'
  | 'Rp/kapita/bulan'
  | (string & {});
export type PeriodCadence = 'Tahunan' | 'Semesteran' | 'Triwulanan' | 'Bulanan';
export type RegionLevel = 'Nasional' | 'Provinsi' | 'Kabupaten' | 'Kota';

// Validation constraints synchronized with supabase/migrations/001_init_schema.sql
export const BLUEPRINT_CONSTRAINTS = {
  ID_MAX_LENGTH: 128,
  ID_PATTERN: /^[a-zA-Z0-9_\-]+$/,
  NAME_MIN_LENGTH: 2,
  NAME_MAX_LENGTH: 160,
  CATEGORY_MAX_LENGTH: 80,
  VALUE_MAX_LENGTH: 40,
  UNIT_MAX_LENGTH: 50,
  DESCRIPTION_MAX_LENGTH: 1200,
  HOOK_HEADLINE_MAX_LENGTH: 280,
  FACTFULNESS_MYTH_MAX_LENGTH: 320,
  FACTFULNESS_REALITY_MAX_LENGTH: 420,
  CHANGES_MAX_LENGTH: 32,
  CHANGES_UNIT_MAX_LENGTH: 40,
  PERIOD_MAX_LENGTH: 60,
  YEAR_PATTERN: /^[0-9]{4}$/,
  REGION_CODE_MIN_LENGTH: 4,
  REGION_CODE_MAX_LENGTH: 16,
  REGION_CODE_PATTERN: /^[0-9]+$/,
  NOTES_MAX_LENGTH: 500,
  HISTORICAL_MAX_ITEMS: 25,
  BRAND_NAME_MAX_LENGTH: 48,
  SUB_BRAND_MAX_LENGTH: 120,
  HERO_HOOK_MAX_LENGTH: 220,
  HERO_SUBHOOK_MAX_LENGTH: 420,
  ARTICLE_TITLE_MAX_LENGTH: 200,
  ARTICLE_STANDFIRST_MAX_LENGTH: 400,
  ARTICLE_TAKEAWAY_MAX_LENGTH: 450,
  ARTICLE_HEADING_MAX_LENGTH: 160,
  ARTICLE_BODY_MAX_LENGTH: 4000,
  ARTICLE_QUOTE_MAX_LENGTH: 400,
  ARTICLE_SOURCE_MAX_LENGTH: 1500,
} as const;

export interface StrategicIndicator {
  id: string;
  statistic_id: string;
  name: string;
  category: IndicatorCategory;
  value: string;
  unit: string;
  is_show: boolean;
  isPublic: boolean;
  description: string;
  hook_headline: string;
  factfulness_myth: string;
  factfulness_reality: string;
  direction_semantics: DirectionSemantics;
  changes_unit: ChangesUnit;
  changes_in_percent: string;
  changes_in_point: string;
  period: string;
  month_num: number;
  month: string;
  periods: PeriodCadence;
  year: string;
  release_date: string;
  notes: string;
  default_theme: 'filled main' | 'clean editorial' | 'benchmark_region';
  region_code: string;
  region_level: RegionLevel;
  region_name: string;
  historical_years: string[];
  historical_values: number[];
  authorUid?: string;
}

export interface RegionInfo {
  code: string;
  name: string;
  level: RegionLevel;
  capital: string;
  area_km2: string;
  population_summary: string;
  isPublic: boolean;
}

export interface BrandSettingConfig {
  preset_id: string;
  brand_name: string;
  sub_brand: string;
  hero_hook_headline: string;
  hero_subhook: string;
  isPublic: boolean;
}

export interface DataJournalismArticle {
  id: string;
  title: string;
  category: IndicatorCategory;
  kicker: string;
  standfirst: string;
  key_takeaway: string;
  body_section_1_heading: string;
  body_section_1_text: string;
  pull_quote: string;
  body_section_2_heading: string;
  body_section_2_text: string;
  primary_indicator_id: string;
  source_reference: string;
  published_date: string;
  year: string;
  read_time: string;
  author_name: string;
  is_featured: boolean;
  isPublic: boolean;
  authorUid?: string;
}

export interface CustomIndicatorGroup {
  id: string;
  name: string;
  description: string;
  indicatorIds: string[];
  createdAt: string;
}

export type ScrapeConfidenceLevel = 'high' | 'medium' | 'low' | 'unavailable';
export type ScrapeAvailabilityStatus =
  | 'available'
  | 'not_released_yet'
  | 'unverified';
export type ScrapeDomainTrust = 'official_bps' | 'official_gov' | 'secondary' | 'none';

export interface ScrapedStagingItem {
  id: string;
  region_code: string;
  region_name: string;
  statistic_id: string;
  indicator_name: string;
  previous_value: string;
  value: string;
  unit: string;
  year: string;
  matched_year: string;
  period: string;
  changes_in_point: string;
  changes_in_percent: string;
  release_date: string;
  source_reference: string;
  source_url: string;
  evidence_snippet: string;
  domain_trust: ScrapeDomainTrust;
  availability_status: ScrapeAvailabilityStatus;
  confidence_score: number;
  confidence_level: ScrapeConfidenceLevel;
  anomaly_flag: boolean;
  warning_message: string;
  latest_available_year?: string;
  latest_available_value?: string;
  manually_corrected?: boolean;
  verification_note: string;
  selected: boolean;
}

export interface NewIndicatorScrapeResult {
  indicator_name: string;
  region_code: string;
  region_name: string;
  target_year: string;
  scraped_value: string | null;
  unit: string;
  matched_year: string;
  period: string;
  periods: PeriodCadence;
  release_date: string;
  category: IndicatorCategory;
  direction_semantics: DirectionSemantics;
  changes_unit: ChangesUnit;
  changes_in_point: string;
  changes_in_percent: string;
  historical_years: string[];
  historical_values: number[];
  description: string;
  hook_headline: string;
  factfulness_myth: string;
  factfulness_reality: string;
  source_reference: string;
  source_url: string;
  sirusa_url?: string;
  evidence_snippet: string;
  domain_trust: ScrapeDomainTrust;
  availability_status: ScrapeAvailabilityStatus;
  confidence_score: number;
  confidence_level: ScrapeConfidenceLevel;
  warning_message: string;
  latest_available_year?: string;
  latest_available_value?: string;
  groundingSources: { title: string; url: string }[];
  scrapedAt: string;
}

export interface AiRecommendationItem {
  title: string;
  action: string;
  impactTarget: string;
}

export interface AiChartAnalysisResult {
  headline: string;
  executiveSummaryParagraph: string;
  roslingFactfulness: string;
  feynmanAnalogy: string;
  mckinseyRecommendations: AiRecommendationItem[];
  referenceCitations: string[];
  groundingSources: { title: string; url: string }[];
  generatedAt: string;
}

export interface BpsStrategicIndicatorItem {
  indicator_id: string;
  title: string;
  name: string;
  data_source: string;
  value: string;
  unit: string;
  period: string;
  category: string;
  var_id?: string;
  domain: string;
  portal_url: string;
}

export interface BpsVariableItem {
  var_id: string;
  title: string;
  sub_name: string;
  unit: string;
  def: string;
  notes: string;
  vertical: string;
  domain: string;
  portal_url: string;
}

export interface BpsPressReleaseItem {
  brs_id: string;
  title: string;
  abstract: string;
  rl_date: string;
  pdf_url: string;
  domain: string;
  portal_url: string;
}

export interface BpsDecodedSeriesRow {
  vervar_id: string;
  vervar_label: string;
  turvar_id: string;
  turvar_label: string;
  years: string[];
  values: number[];
  latest_year: string;
  latest_value: number | null;
  target_year_value: number | null;
  target_year_period: string;
}

export interface BpsVariableDataResponse {
  success: boolean;
  domain: string;
  var_id: string;
  title: string;
  unit: string;
  subject: string;
  definition: string;
  note: string;
  vervar_header: string;
  available_years: string[];
  target_year: string;
  target_year_available: boolean;
  portal_url: string;
  rows: BpsDecodedSeriesRow[];
  error?: string;
}
