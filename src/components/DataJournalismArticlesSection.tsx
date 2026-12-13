import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  FileText,
  Plus,
  Search,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { CATEGORY_THEME_MAP } from '../data/kapuasHulu6108Data';
import {
  DataJournalismArticle,
  IndicatorCategory,
  StrategicIndicator,
} from '../types';
import { formatIndonesianDate } from '../utils/dateUtils';
import { resolveAssetUrl } from '../lib/apiClient';
import { CustomDropdown, DropdownOption } from './CustomDropdown';

interface DataJournalismArticlesSectionProps {
  articles: DataJournalismArticle[];
  indicators: StrategicIndicator[];
  isAdmin: boolean;
  onSelectIndicator: (indicator: StrategicIndicator) => void;
  onOpenAdminArticleEditor: (article: DataJournalismArticle | null) => void;
}

const FAYADH_PORTRAIT_URL = resolveAssetUrl(
  'assets/aistudio/Foto_3x4_b4ec2746.png'
);

function formatAuthorLabel(rawName?: string): string {
  const cleaned = (rawName || '').trim();
  if (!cleaned || cleaned.toLowerCase() === 'fayadh') {
    return 'Fayadh Abiyyi';
  }
  return cleaned;
}

function splitReferenceLines(sourceText: string): string[] {
  const text = (sourceText || '').trim();
  if (!text) return [];
  const lines = text
    .split(/\r?\n+/)
    .map((item) => item.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, '').trim())
    .filter(Boolean);
  if (lines.length > 1) return lines;
  const parts = text
    .split(/\s*;\s+(?=[A-Z0-9])/)
    .map((item) => item.trim())
    .filter(Boolean);
  return parts.length > 1 ? parts : [text];
}

export const FayadhBpsAvatar: React.FC<{ sizeClass?: string }> = ({
  sizeClass = 'w-11 h-11',
}) => {
  const [imgFailed, setImgFailed] = useState<boolean>(false);

  return (
    <div
      className={`${sizeClass} rounded-full overflow-hidden ring-2 ring-[#0284C7]/70 dark:ring-sky-400/70 bg-slate-800 shrink-0 shadow-xs flex items-center justify-center`}
      title="Fayadh Abiyyi · Jurnalis Data BLINDSPOT"
    >
      {!imgFailed ? (
        <img
          src={FAYADH_PORTRAIT_URL}
          alt="Fayadh Abiyyi, Jurnalis Data BLINDSPOT"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover object-top"
        />
      ) : (
        <span className="text-xs font-extrabold tracking-wide text-sky-100 select-none">
          FA
        </span>
      )}
    </div>
  );
};

function buildSmoothCubicPath(pts: { x: number; y: number }[]): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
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
}

const ARTICLES_PER_PAGE = 3;

export const DataJournalismArticlesSection: React.FC<
  DataJournalismArticlesSectionProps
> = ({
  articles,
  indicators,
  isAdmin,
  onSelectIndicator,
  onOpenAdminArticleEditor,
}) => {
  const [selectedArticleId, setSelectedArticleId] = useState<string>(
    articles[0]?.id || ''
  );
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<
    'ALL' | IndicatorCategory
  >('ALL');
  const [selectedYear, setSelectedYear] = useState<string>('ALL');
  const [currentPage, setCurrentPage] = useState<number>(1);

  const featuredArticle = useMemo(
    () => articles.find((a) => a.is_featured) || articles[0],
    [articles]
  );

  const archiveYears: DropdownOption[] = useMemo(() => {
    const uniqueYears = Array.from(
      new Set(articles.map((a) => a.year).filter(Boolean))
    ).sort((a, b) => b.localeCompare(a));
    return [
      { value: 'ALL', label: 'Semua Tahun Arsip' },
      ...uniqueYears.map((yr) => ({ value: yr, label: `Arsip Tahun ${yr}` })),
    ];
  }, [articles]);

  const filteredArticles = useMemo(() => {
    return articles.filter((art) => {
      if (selectedCategory !== 'ALL' && art.category !== selectedCategory) {
        return false;
      }
      if (selectedYear !== 'ALL' && art.year !== selectedYear) {
        return false;
      }
      if (searchQuery.trim() !== '') {
        const q = searchQuery.toLowerCase();
        const matchTitle = art.title.toLowerCase().includes(q);
        const matchStandfirst = art.standfirst.toLowerCase().includes(q);
        const matchKicker = art.kicker.toLowerCase().includes(q);
        if (!matchTitle && !matchStandfirst && !matchKicker) return false;
      }
      return true;
    });
  }, [articles, selectedCategory, selectedYear, searchQuery]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredArticles.length / ARTICLES_PER_PAGE)
  );
  const safePage = Math.min(currentPage, totalPages);
  const paginatedArticles = filteredArticles.slice(
    (safePage - 1) * ARTICLES_PER_PAGE,
    safePage * ARTICLES_PER_PAGE
  );

  const activeArticle =
    articles.find((a) => a.id === selectedArticleId) ||
    filteredArticles[0] ||
    articles[0];

  if (!activeArticle) return null;

  const embeddedIndicator =
    indicators.find((i) => i.id === activeArticle.primary_indicator_id) ||
    indicators[0];

  const catTheme = CATEGORY_THEME_MAP[activeArticle.category];

  // Build Embedded SVG Trend Chart for the Article's Primary Indicator
  const svgW = 600;
  const svgH = 190;
  const padL = 48;
  const padR = 28;
  const padT = 32;
  const padB = 34;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const vals = embeddedIndicator ? embeddedIndicator.historical_values : [];
  const yrs = embeddedIndicator ? embeddedIndicator.historical_years : [];
  const minV = vals.length > 0 ? Math.min(...vals) : 0;
  const maxV = vals.length > 0 ? Math.max(...vals) : 1;
  const spanV = maxV - minV || 1;

  const chartPts = vals.map((v, idx) => ({
    x:
      vals.length > 1
        ? padL + (idx / (vals.length - 1)) * plotW
        : padL + plotW / 2,
    y: padT + plotH - ((v - minV) / spanV) * plotH,
    val: v,
    year: yrs[idx] || String(idx + 1),
  }));
  const smoothCurve = buildSmoothCubicPath(chartPts);
  const areaBaseY = padT + plotH;
  const areaPath =
    chartPts.length > 1
      ? `${smoothCurve} L ${chartPts[chartPts.length - 1].x.toFixed(1)} ${areaBaseY} L ${chartPts[0].x.toFixed(1)} ${areaBaseY} Z`
      : '';

  return (
    <section className="space-y-6">
      {/* =====================================================================
          1. ARCHIVE CONTROL BAR & FEATURED STORY BANNER
         ===================================================================== */}
      <div className="bg-white dark:bg-[#111827] border border-neutral-200/95 dark:border-slate-800 rounded-3xl p-5 shadow-[0_4px_0_0_rgba(15,23,42,0.05),0_10px_24px_-6px_rgba(15,23,42,0.06)] space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-neutral-200/80 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <span className="inline-block w-2.5 h-6 rounded-full bg-[#B80000] shrink-0" />
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-[#141414] dark:text-white">
                Ruang Redaksi &amp; Arsip Jurnalisme Data ({articles.length} Artikel)
              </h2>
              <p className="text-xs text-neutral-500 dark:text-slate-400">
                Analisis mendalam berbasis fakta statistik dan fenomena pembangunan daerah
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {featuredArticle && (
              <button
                type="button"
                onClick={() => setSelectedArticleId(featuredArticle.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  activeArticle.id === featuredArticle.id
                    ? 'bg-sky-50 dark:bg-sky-950/70 text-[#0284C7] dark:text-sky-300 border border-sky-300 dark:border-sky-700'
                    : 'bg-neutral-100 dark:bg-slate-800 text-neutral-700 dark:text-slate-200 hover:bg-neutral-200 dark:hover:bg-slate-700'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-[#0284C7] dark:text-sky-400" />
                <span>Sorotan Utama</span>
              </button>
            )}

            {isAdmin && (
              <button
                type="button"
                onClick={() => onOpenAdminArticleEditor(null)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-[#141414] dark:bg-sky-600 hover:bg-neutral-800 dark:hover:bg-sky-500 transition-colors cursor-pointer shadow-2xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tulis Artikel Baru</span>
              </button>
            )}
          </div>
        </div>

        {/* Filter & Search Row for Article Archive */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Category Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('ALL');
                setCurrentPage(1);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                selectedCategory === 'ALL'
                  ? 'bg-[#141414] dark:bg-sky-600 text-white'
                  : 'bg-neutral-100 dark:bg-slate-800 text-neutral-600 dark:text-slate-300 hover:bg-neutral-200 dark:hover:bg-slate-700'
              }`}
            >
              Semua Topik ({articles.length})
            </button>
            {(
              [
                'Statistik Ekonomi',
                'Statistik Demografi & Sosial',
                'Statistik Lingkungan Hidup & Multi-Domain',
              ] as IndicatorCategory[]
            ).map((cat) => {
              const isSel = selectedCategory === cat;
              const theme = CATEGORY_THEME_MAP[cat];
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(cat);
                    setCurrentPage(1);
                  }}
                  style={
                    isSel
                      ? { backgroundColor: theme.bgHex, color: '#ffffff' }
                      : undefined
                  }
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                    isSel
                      ? ''
                      : 'bg-neutral-100 dark:bg-slate-800 text-neutral-600 dark:text-slate-300 hover:bg-neutral-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {theme.shortLabel}
                </button>
              );
            })}
          </div>

          {/* Archive Year Dropdown + Search Input */}
          <div className="flex flex-wrap items-center gap-2">
            <CustomDropdown
              value={selectedYear}
              options={archiveYears}
              onChange={(val) => {
                setSelectedYear(val);
                setCurrentPage(1);
              }}
              menuWidthClass="min-w-[190px]"
            />

            <div className="relative flex-1 sm:flex-initial">
              <Search className="w-3.5 h-3.5 text-neutral-400 dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Cari judul atau topik artikel..."
                className="w-full sm:w-56 pl-8 pr-3 py-2 text-xs font-medium bg-[#F8FAFC] dark:bg-slate-900 border border-neutral-200/90 dark:border-slate-700 rounded-xl text-[#141414] dark:text-slate-100 placeholder:text-neutral-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-[#0284C7]"
              />
            </div>
          </div>
        </div>

        {/* Paginated Article Cards Grid */}
        {paginatedArticles.length === 0 ? (
          <div className="p-6 text-center bg-neutral-50 dark:bg-slate-900 rounded-2xl border border-neutral-200/80 dark:border-slate-800 text-xs font-semibold text-neutral-500 dark:text-slate-400">
            Tidak ada artikel yang cocok dengan filter pencarian Anda.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
            {paginatedArticles.map((art) => {
              const isSelected = art.id === activeArticle.id;
              const artTheme = CATEGORY_THEME_MAP[art.category];
              return (
                <button
                  key={art.id}
                  type="button"
                  onClick={() => setSelectedArticleId(art.id)}
                  className={`text-left p-4 rounded-2xl border transition-all duration-200 cursor-pointer flex flex-col justify-between gap-3 ${
                    isSelected
                      ? 'bg-sky-50/50 dark:bg-sky-950/40 border-[#0284C7] ring-2 ring-[#0284C7]/15 shadow-[0_4px_0_0_rgba(2,132,199,0.2)] -translate-y-0.5'
                      : 'bg-[#FAFAFA] dark:bg-slate-900/70 hover:bg-white dark:hover:bg-slate-800/80 border-neutral-200/90 dark:border-slate-800 hover:border-neutral-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span
                        className="text-[10px] font-extrabold uppercase tracking-wider dark:brightness-125"
                        style={{ color: artTheme.bgHex }}
                      >
                        {art.kicker}
                      </span>
                      {art.is_featured && (
                        <span className="px-2 py-0.5 rounded-md bg-sky-100 dark:bg-sky-950 text-[#0284C7] dark:text-sky-300 text-[9px] font-extrabold uppercase">
                          Sorotan
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-extrabold text-[#141414] dark:text-white leading-snug line-clamp-2">
                      {art.title}
                    </h3>
                  </div>

                  <div className="flex items-center justify-between text-[11px] font-semibold text-neutral-500 dark:text-slate-400 pt-2 border-t border-neutral-200/60 dark:border-slate-800">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {formatIndonesianDate(art.published_date)}
                    </span>
                    <span
                      className={
                        isSelected
                          ? 'text-[#0284C7] dark:text-sky-400 font-extrabold'
                          : 'text-neutral-600 dark:text-slate-300'
                      }
                    >
                      {isSelected ? 'Sedang Dibaca' : 'Baca →'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Archive Pagination Controls */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between pt-2 border-t border-neutral-100 dark:border-slate-800 text-xs">
            <span className="text-neutral-500 dark:text-slate-400 font-medium">
              Menampilkan halaman{' '}
              <strong className="text-[#141414] dark:text-white">{safePage}</strong> dari{' '}
              <strong className="text-[#141414] dark:text-white">{totalPages}</strong> (
              {filteredArticles.length} artikel)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-neutral-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-neutral-50 dark:hover:bg-slate-700 disabled:opacity-40 font-bold text-neutral-700 dark:text-slate-200 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Sebelumnya</span>
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() =>
                  setCurrentPage((p) => Math.min(totalPages, p + 1))
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-neutral-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-neutral-50 dark:hover:bg-slate-700 disabled:opacity-40 font-bold text-neutral-700 dark:text-slate-200 cursor-pointer"
              >
                <span>Berikutnya</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* =====================================================================
          2. MAIN EDITORIAL LONGFORM READER (Full Light & Dark Mode Contrast)
         ===================================================================== */}
      <article className="bg-white dark:bg-[#111827] border border-neutral-200/95 dark:border-slate-800 rounded-3xl p-6 sm:p-10 lg:p-12 shadow-[0_4px_0_0_rgba(15,23,42,0.05),0_14px_32px_-8px_rgba(15,23,42,0.08)]">
        <div className="max-w-3xl mx-auto space-y-8">
          {/* Article Masthead Header */}
          <header className="space-y-4 pb-6 border-b border-neutral-200/80 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-neutral-100 dark:bg-slate-800 text-[11px] font-extrabold tracking-wider uppercase">
                <BookOpen
                  className="w-3.5 h-3.5 dark:brightness-125"
                  style={{ color: catTheme.bgHex }}
                />
                <span className="dark:brightness-125" style={{ color: catTheme.bgHex }}>
                  {activeArticle.kicker}
                </span>
              </div>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => onOpenAdminArticleEditor(activeArticle)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-[#0284C7] dark:text-sky-300 bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 dark:hover:bg-sky-900/60 border border-sky-200 dark:border-sky-800 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit Artikel Ini</span>
                </button>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-[34px] font-extrabold text-[#141414] dark:text-white tracking-tight leading-[1.24]">
              {activeArticle.title}
            </h1>

            <p className="text-base sm:text-lg text-neutral-600 dark:text-slate-300 font-medium leading-relaxed">
              {activeArticle.standfirst}
            </p>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs text-neutral-500 dark:text-slate-400">
              <div className="flex items-center gap-3">
                <FayadhBpsAvatar sizeClass="w-12 h-12" />
                <div>
                  <div className="font-extrabold text-sm text-[#141414] dark:text-white">
                    {formatAuthorLabel(activeArticle.author_name)}
                  </div>
                  <div className="text-[11px] font-medium text-neutral-500 dark:text-slate-400">
                    {formatIndonesianDate(activeArticle.published_date)} ·{' '}
                    {activeArticle.read_time}
                  </div>
                </div>
              </div>
            </div>
          </header>

          {/* Key Fact / Data Summary Callout Box */}
          <div className="p-5 rounded-2xl bg-[#F8FAFC] dark:bg-slate-900/90 border border-neutral-200/70 dark:border-slate-800 border-l-4 border-l-[#0284C7] space-y-1.5">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#0284C7] dark:text-sky-400">
              Intisari Fakta Data
            </div>
            <p className="text-sm font-semibold text-neutral-800 dark:text-slate-200 leading-relaxed">
              {activeArticle.key_takeaway}
            </p>
          </div>

          {/* Section 1 Narrative */}
          <div className="space-y-4">
            <h2 className="text-lg sm:text-xl font-extrabold text-[#141414] dark:text-white tracking-tight">
              {activeArticle.body_section_1_heading}
            </h2>
            {activeArticle.body_section_1_text
              .split('\n\n')
              .filter(Boolean)
              .map((p, idx) => (
                <p
                  key={idx}
                  className="text-[15.5px] sm:text-[16.5px] text-neutral-800 dark:text-slate-200 leading-[1.82] font-normal"
                >
                  {p}
                </p>
              ))}

            {activeArticle.pull_quote && (
              <blockquote className="my-6 pl-5 border-l-4 border-[#0284C7] italic text-base sm:text-lg font-bold text-neutral-900 dark:text-white leading-relaxed bg-sky-50/50 dark:bg-sky-950/35 py-4 pr-4 rounded-r-2xl">
                “{activeArticle.pull_quote}”
              </blockquote>
            )}
          </div>

          {/* Embedded Interactive Data Chart for Primary Indicator */}
          {embeddedIndicator && (
            <div
              onClick={() => onSelectIndicator(embeddedIndicator)}
              className="p-6 rounded-2xl bg-gradient-to-b from-[#F8FAFC] to-white dark:from-[#0F172A] dark:to-[#111827] border border-neutral-200/90 dark:border-slate-800 hover:border-[#0284C7] dark:hover:border-sky-500 transition-all cursor-pointer shadow-xs space-y-4 group"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-[#0284C7] dark:text-sky-400" />
                  <h3 className="text-xs sm:text-sm font-extrabold text-[#141414] dark:text-white group-hover:text-[#0284C7] dark:group-hover:text-sky-400">
                    Grafik Data Terkait: {embeddedIndicator.name} (
                    {embeddedIndicator.region_name})
                  </h3>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0284C7] dark:text-sky-400">
                  <span>Klik untuk perbesar grafik</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </span>
              </div>

              <svg
                viewBox={`0 0 ${svgW} ${svgH}`}
                className="w-full h-auto overflow-visible"
                role="img"
                aria-label={`Tren ${embeddedIndicator.name}`}
              >
                <defs>
                  <linearGradient
                    id="articleEmbedGrad"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="0%" stopColor="#0284C7" stopOpacity="0.22" />
                    <stop
                      offset="100%"
                      stopColor="#0284C7"
                      stopOpacity="0.01"
                    />
                  </linearGradient>
                </defs>

                {[0, 0.5, 1].map((ratio) => {
                  const yPos = padT + plotH - ratio * plotH;
                  const labelVal = minV + ratio * spanV;
                  return (
                    <g key={ratio}>
                      <line
                        x1={padL}
                        y1={yPos}
                        x2={svgW - padR}
                        y2={yPos}
                        stroke="#94A3B8"
                        strokeOpacity="0.3"
                        strokeDasharray={ratio === 0 ? undefined : '4 4'}
                        strokeWidth="1"
                      />
                      <text
                        x={padL - 10}
                        y={yPos + 4}
                        textAnchor="end"
                        className="fill-neutral-500 dark:fill-slate-400 text-[10.5px] font-mono-tabular"
                      >
                        {labelVal.toFixed(1).replace('.', ',')}
                      </text>
                    </g>
                  );
                })}

                {areaPath && (
                  <path d={areaPath} fill="url(#articleEmbedGrad)" />
                )}
                {smoothCurve && (
                  <path
                    d={smoothCurve}
                    fill="none"
                    stroke="#0284C7"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                )}

                {chartPts.map((pt, i) => {
                  const isLast = i === chartPts.length - 1;
                  return (
                    <g key={pt.year}>
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isLast ? 5.5 : 4}
                        fill="#ffffff"
                        stroke="#0284C7"
                        strokeWidth={isLast ? 3 : 2}
                      />
                      <text
                        x={pt.x}
                        y={pt.y - 10}
                        textAnchor="middle"
                        className={`text-[10px] font-mono-tabular ${
                          isLast
                            ? 'fill-[#0284C7] dark:fill-sky-400 font-extrabold'
                            : 'fill-neutral-700 dark:fill-slate-200 font-bold'
                        }`}
                      >
                        {pt.val.toString().replace('.', ',')}
                      </text>
                      <text
                        x={pt.x}
                        y={areaBaseY + 20}
                        textAnchor="middle"
                        className="fill-neutral-500 dark:fill-slate-400 text-[10px] font-mono-tabular font-medium"
                      >
                        {pt.year}
                      </text>
                    </g>
                  );
                })}
              </svg>

              <div className="pt-2 border-t border-neutral-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-500 dark:text-slate-400">
                <span>
                  Capaian terbaru:{' '}
                  <strong className="text-[#141414] dark:text-white">
                    {embeddedIndicator.value.replace('.', ',')}{' '}
                    {embeddedIndicator.unit}
                  </strong>{' '}
                  ({embeddedIndicator.period} {embeddedIndicator.year})
                </span>
                <span>
                  Diperbarui:{' '}
                  {formatIndonesianDate(embeddedIndicator.release_date)}
                </span>
              </div>
            </div>
          )}

          {/* Section 2 Narrative */}
          {activeArticle.body_section_2_heading && (
            <div className="space-y-4">
              <h2 className="text-lg sm:text-xl font-extrabold text-[#141414] dark:text-white tracking-tight">
                {activeArticle.body_section_2_heading}
              </h2>
              {activeArticle.body_section_2_text
                .split('\n\n')
                .filter(Boolean)
                .map((p, idx) => (
                  <p
                    key={idx}
                    className="text-[15.5px] sm:text-[16.5px] text-neutral-800 dark:text-slate-200 leading-[1.82] font-normal"
                  >
                    {p}
                  </p>
                ))}
            </div>
          )}

          <footer className="pt-6 border-t border-neutral-200/80 dark:border-slate-800">
            <div className="p-4 sm:p-5 rounded-2xl bg-neutral-50 dark:bg-slate-900 border border-neutral-200/90 dark:border-slate-800 flex items-start gap-3 text-xs">
              <FileText className="w-4 h-4 text-[#0284C7] dark:text-sky-400 shrink-0 mt-0.5" />
              <div className="space-y-2 min-w-0 flex-1">
                <div className="font-extrabold text-[#141414] dark:text-white">
                  Sumber Data Resmi &amp; Referensi Kredibel:
                </div>
                {(() => {
                  const refList = splitReferenceLines(
                    activeArticle.source_reference
                  );
                  if (refList.length <= 1) {
                    return (
                      <div className="text-neutral-600 dark:text-slate-300 leading-relaxed">
                        {activeArticle.source_reference}
                      </div>
                    );
                  }
                  return (
                    <ol className="space-y-1.5 list-decimal list-inside text-neutral-600 dark:text-slate-300 leading-relaxed">
                      {refList.map((entry, idx) => {
                        const match = entry.match(/https?:\/\/[^\s)]+/);
                        if (!match) {
                          return (
                            <li key={idx} className="break-words">
                              {entry}
                            </li>
                          );
                        }
                        const href = match[0].replace(/[.,;]+$/, '');
                        const prefix = entry.slice(0, match.index);
                        const suffix = entry.slice(
                          (match.index || 0) + href.length
                        );
                        return (
                          <li key={idx} className="break-words">
                            {prefix}
                            <a
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#0284C7] dark:text-sky-400 hover:underline font-semibold"
                            >
                              {href}
                            </a>
                            {suffix}
                          </li>
                        );
                      })}
                    </ol>
                  );
                })()}
              </div>
            </div>
          </footer>
        </div>
      </article>
    </section>
  );
};
