import {
  clampString,
  DEFAULT_OFFICIAL_SOURCES,
  extractJsonFromText,
  GroundingSourceLink,
  isSafeHttpsEndpoint,
  runSmartAiCascade,
  sanitizeEditorialCopy,
} from '../_shared/aiCascade.ts';
import { requireAdmin } from '../_shared/auth.ts';
import { getBpsPortalInfo, queryOfficialBpsWebApi } from '../_shared/bpsWebApi.ts';
import { handleCorsPreflight, jsonResponse } from '../_shared/cors.ts';

type DomainTrust = 'official_bps' | 'official_gov' | 'secondary' | 'none';
type AvailabilityStatus = 'available' | 'not_released_yet' | 'unverified';
type ConfidenceLevel = 'high' | 'medium' | 'low' | 'unavailable';

interface RetrievedEvidence {
  index: number;
  title: string;
  url: string;
  snippet: string;
  domainTrust: DomainTrust;
  host: string;
}

function decodeHtmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)));
}

function stripHtmlTags(raw: string): string {
  return decodeHtmlEntities(
    raw
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

function classifyDomainTrust(rawUrl: string): { trust: DomainTrust; host: string } {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    if (host === 'bps.go.id' || host.endsWith('.bps.go.id')) {
      return { trust: 'official_bps', host };
    }
    if (host.endsWith('.go.id')) {
      return { trust: 'official_gov', host };
    }
    return { trust: 'secondary', host };
  } catch {
    return { trust: 'none', host: '' };
  }
}

function parseNumericToken(val: unknown): number | null {
  if (val === null || val === undefined) return null;
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  const raw = String(val).trim();
  if (!raw || raw.toLowerCase() === 'null' || raw.toLowerCase() === 'n/a' || raw === '-') {
    return null;
  }
  const cleaned = raw
    .replace(/[^\d.,\-]/g, '')
    .replace(/\.(?=\d{3}(?:[.,]|$))/g, '')
    .replace(',', '.');
  const parsed = parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

function hasVerbatimNumberInText(num: number, text: string): boolean {
  if (!text) return false;
  const normalized = text.replace(/\s+/g, ' ');
  const fixed2 = num.toFixed(2);
  const fixed1 = num.toFixed(1);
  const rawStr = String(num);
  const variants = new Set<string>([
    rawStr,
    rawStr.replace('.', ','),
    fixed2,
    fixed2.replace('.', ','),
    fixed1,
    fixed1.replace('.', ','),
    fixed2.replace(/\.00$/, ''),
    fixed2.replace(/0$/, ''),
    fixed2.replace(/0$/, '').replace('.', ','),
  ]);

  for (const v of variants) {
    if (!v) continue;
    const escaped = v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rx = new RegExp(`(?<!\\d)${escaped}(?!\\d)`);
    if (rx.test(normalized)) return true;
  }
  return false;
}

function buildAuditMetrics(params: {
  scrapedValNum: number | null;
  previousValNum: number | null;
  targetYear: string;
  matchedYear: string;
  aiStatus: string;
  evidenceSnippet: string;
  matchedSource: RetrievedEvidence | null;
  latestAvailableYear?: string;
  latestAvailableValue?: string;
}): {
  availability_status: AvailabilityStatus;
  confidence_score: number;
  confidence_level: ConfidenceLevel;
  anomaly_flag: boolean;
  warning_message: string;
  selected: boolean;
} {
  const {
    scrapedValNum,
    previousValNum,
    targetYear,
    matchedYear,
    aiStatus,
    evidenceSnippet,
    matchedSource,
    latestAvailableYear,
    latestAvailableValue,
  } = params;

  const targetYrNum = parseInt(targetYear, 10) || 2025;
  const matchedYrNum = parseInt(matchedYear, 10) || 0;
  const sourceCorpus = `${matchedSource?.title || ''} ${matchedSource?.snippet || ''} ${evidenceSnippet || ''}`;
  const targetYearPresentInSource = sourceCorpus.includes(targetYear);
  const warnings: string[] = [];

  if (
    scrapedValNum === null ||
    aiStatus === 'not_released_yet' ||
    (matchedYrNum > 0 && matchedYrNum !== targetYrNum)
  ) {
    const refSuffix =
      latestAvailableYear && latestAvailableValue
        ? ` Data resmi terakhir yang terdeteksi: tahun ${latestAvailableYear} (${latestAvailableValue}).`
        : latestAvailableYear
        ? ` Tahun rilis terakhir yang terdeteksi: ${latestAvailableYear}.`
        : '';
    return {
      availability_status: 'not_released_yet',
      confidence_score: 0,
      confidence_level: 'unavailable',
      anomaly_flag: false,
      warning_message: `Data resmi BPS tahun ${targetYear} belum tersedia atau belum dirilis pada publikasi publik BPS.${refSuffix}`,
      selected: false,
    };
  }

  if (targetYrNum >= 2026 && (!matchedSource || !targetYearPresentInSource)) {
    return {
      availability_status: 'not_released_yet',
      confidence_score: 0,
      confidence_level: 'unavailable',
      anomaly_flag: false,
      warning_message: `Publikasi resmi BPS untuk tahun ${targetYear} tidak ditemukan pada sumber web aktif.`,
      selected: false,
    };
  }

  let score = 0;
  const verbatimInSource =
    matchedSource !== null &&
    (hasVerbatimNumberInText(scrapedValNum, matchedSource.snippet) ||
      hasVerbatimNumberInText(scrapedValNum, matchedSource.title));
  const verbatimInSnippet = hasVerbatimNumberInText(scrapedValNum, evidenceSnippet);

  if (verbatimInSource) score += 40;
  else if (verbatimInSnippet && matchedSource) {
    score += 20;
    warnings.push('Angka tidak muncul persis di indeks cuplikan awal situs; verifikasi manual via tautan sumber.');
  } else {
    warnings.push('Angka tidak terverifikasi secara verbatim pada teks hasil pencarian BPS.');
  }

  const trust: DomainTrust = matchedSource?.domainTrust || 'none';
  if (trust === 'official_bps') score += 35;
  else if (trust === 'official_gov') {
    score += 22;
    warnings.push('Sumber berasal dari domain pemerintah (.go.id) non-BPS; konfirmasi dengan rilis BPS.');
  } else if (trust === 'secondary') {
    score += 10;
    warnings.push('Sumber berasal dari portal non-BPS; wajib cocokkan dengan publikasi resmi BPS.');
  } else {
    warnings.push('Tidak ada tautan sumber resmi BPS yang terkonfirmasi.');
  }

  if (targetYearPresentInSource) score += 15;
  else warnings.push(`Tahun ${targetYear} tidak tertulis tegas pada cuplikan sumber.`);

  let anomalyFlag = false;
  if (previousValNum !== null && previousValNum !== 0) {
    const relDiff = Math.abs(scrapedValNum - previousValNum) / Math.abs(previousValNum);
    if (relDiff > 0.3) {
      anomalyFlag = true;
      score -= 20;
      warnings.push(`Peringatan Anomali: selisih ${Math.round(relDiff * 100)}% dibanding baseline (${previousValNum}).`);
    } else {
      score += 10;
    }
  } else if (verbatimInSource) {
    score += 10;
  }

  if (!verbatimInSource) score = Math.min(score, 58);
  score = Math.max(0, Math.min(100, Math.round(score)));

  const confidenceLevel: ConfidenceLevel = score >= 90 ? 'high' : score >= 70 ? 'medium' : 'low';
  const availabilityStatus: AvailabilityStatus =
    confidenceLevel === 'low' && !verbatimInSource ? 'unverified' : 'available';

  return {
    availability_status: availabilityStatus,
    confidence_score: score,
    confidence_level: confidenceLevel,
    anomaly_flag: anomalyFlag,
    warning_message: warnings.join(' '),
    selected: availabilityStatus === 'available' && confidenceLevel === 'high' && !anomalyFlag,
  };
}

async function searchGoogleNewsIdRss(queryText: string): Promise<Omit<RetrievedEvidence, 'index'>[]> {
  const rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(
    queryText
  )}&hl=id&gl=ID&ceid=ID:id`;
  try {
    const resp = await fetch(rssUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; BLINDSPOT-DataJournalism/1.0)',
        'Accept-Language': 'id-ID,id;q=0.9',
      },
      signal: AbortSignal.timeout(7500),
    });
    if (!resp.ok) return [];
    const xml = (await resp.text()).slice(0, 300000);
    const items = xml.split(/<item>/i).slice(1, 10);
    const results: Omit<RetrievedEvidence, 'index'>[] = [];

    for (const item of items) {
      const titleMatch = item.match(/<title>([\s\S]*?)<\/title>/i);
      const linkMatch = item.match(/<link>([\s\S]*?)<\/link>/i);
      const descMatch = item.match(/<description>([\s\S]*?)<\/description>/i);
      const pubDateMatch = item.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);
      const sourceMatch = item.match(/<source(?:\s+url="([^"]+)")?[^>]*>([\s\S]*?)<\/source>/i);

      const rawTitle = titleMatch ? stripHtmlTags(titleMatch[1].replace(/<!\[CDATA\[|\]\]>/g, '')) : '';
      const rawLink = linkMatch ? decodeHtmlEntities(linkMatch[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim()) : '';
      const rawDesc = descMatch ? stripHtmlTags(descMatch[1].replace(/<!\[CDATA\[|\]\]>/g, '')) : '';
      const pubDate = pubDateMatch ? pubDateMatch[1].trim() : '';
      const sourceUrl = sourceMatch?.[1] ? decodeHtmlEntities(sourceMatch[1].trim()) : '';
      const sourceLabel = sourceMatch?.[2] ? stripHtmlTags(sourceMatch[2].replace(/<!\[CDATA\[|\]\]>/g, '')) : '';

      if (!rawLink || !isSafeHttpsEndpoint(rawLink)) continue;
      const trustUrl = sourceUrl && isSafeHttpsEndpoint(sourceUrl) ? sourceUrl : rawLink;
      const { trust, host } = classifyDomainTrust(trustUrl);
      const snippetParts = [rawTitle, rawDesc, sourceLabel ? `Sumber: ${sourceLabel}` : '', pubDate]
        .filter(Boolean)
        .join(' — ');

      results.push({
        title: clampString(rawTitle || sourceLabel || 'Berita Statistik', 220),
        url: rawLink,
        snippet: clampString(snippetParts, 580),
        domainTrust: trust,
        host: host || sourceLabel || 'news.google.com',
      });
    }
    return results;
  } catch {
    return [];
  }
}

async function searchWithGroqBrowserSearch(
  indicatorName: string,
  regionFocus: string,
  targetYear: string,
  customQuery = ''
): Promise<Omit<RetrievedEvidence, 'index'>[]> {
  const groqKey = Deno.env.get('GROQ_API_KEY')?.trim();
  if (!groqKey || groqKey === 'MY_GROQ_API_KEY') return [];

  const coreIndicator = indicatorName.replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
  const effectiveKeyword = customQuery.trim() || coreIndicator;
  const queryPrompt = `Cari ANGKA STATISTIK RESMI BPS menggunakan browser_search untuk:
- Kata kunci pencarian utama BPS (PRIORITAS): ${effectiveKeyword}
- Nama indikator target: ${coreIndicator} (${indicatorName})
- Wilayah: ${regionFocus}
- Tahun target: ${targetYear}

Kembalikan HANYA JSON valid:
{
  "sources": [
    {
      "title": "Judul resmi BRS / halaman BPS / berita",
      "url": "https://...",
      "snippet": "Kutipan kalimat verbatim berisi nama wilayah, tahun, dan ANGKA EKSAK (maks 450 karakter)"
    }
  ]
}`;

  try {
    const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${groqKey}`,
      },
      body: JSON.stringify({
        model: 'openai/gpt-oss-120b',
        messages: [{ role: 'user', content: queryPrompt }],
        tools: [{ type: 'browser_search' }],
        reasoning_effort: 'low',
        max_completion_tokens: 4000,
        temperature: 0.1,
      }),
      signal: AbortSignal.timeout(20000),
    });

    if (!resp.ok) return [];
    const data: any = await resp.json();
    const contentText = typeof data?.choices?.[0]?.message?.content === 'string'
      ? data.choices[0].message.content
      : '';
    if (!contentText.trim()) return [];
    const parsed = extractJsonFromText(contentText);
    if (!Array.isArray(parsed?.sources)) return [];

    const results: Omit<RetrievedEvidence, 'index'>[] = [];
    for (const s of parsed.sources.slice(0, 8)) {
      const rawUrl = typeof s?.url === 'string' ? s.url.trim() : '';
      if (!rawUrl || !isSafeHttpsEndpoint(rawUrl)) continue;
      const { trust, host } = classifyDomainTrust(rawUrl);
      results.push({
        title: clampString(s?.title || host, 220),
        url: rawUrl,
        snippet: clampString(String(s?.snippet || '').replace(/\s+/g, ' '), 600),
        domainTrust: trust,
        host,
      });
    }
    return results;
  } catch {
    return [];
  }
}

function isAllowedSirusaHost(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'sirusa.web.bps.go.id' || host === 'sirusa.bps.go.id';
  } catch {
    return false;
  }
}

function extractCleanHtmlText(html: string): string {
  const withoutNoise = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<header[\s\S]*?<\/header>/gi, ' ');
  return stripHtmlTags(withoutNoise).replace(/\s+/g, ' ').trim();
}

function inferDirectionSemanticsFallback(
  indicatorName: string
): 'higher_is_better' | 'lower_is_better' | 'neutral' {
  const name = indicatorName.toLowerCase();
  if (
    /garis kemiskinan|jumlah penduduk|kepadatan penduduk|rasio jenis kelamin|sex ratio|upah minimum|umk|ump|luas wilayah|jumlah rumah tangga|jumlah desa|jumlah kecamatan|rata-rata pengeluaran|biaya hidup|jumlah angkatan kerja|penduduk usia kerja|harga eceran/i.test(
      name
    )
  ) {
    return 'neutral';
  }
  if (
    /miskin|kemiskinan|pengangguran|tpt|gini|ketimpangan|stunting|kematian|akb|aki|buta huruf|putus sekolah|inflasi|kriminalitas|bencana|p0|p1|p2|kedalaman|keparahan|morbiditas|keluhan kesehatan/i.test(
      name
    )
  ) {
    return 'lower_is_better';
  }
  return 'higher_is_better';
}

async function fetchSirusaMetadataEvidence(
  indicatorName: string,
  customQuery = ''
): Promise<{
  url: string;
  title: string;
  snippet: string;
  definition: string;
} | null> {
  const cleanInd = indicatorName.replace(/[^\w\s()\-.,%]/g, ' ').trim();
  const coreInd = cleanInd.replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim() || cleanInd;
  const term = customQuery.replace(/[^\w\s()\-.,]/g, ' ').trim() || coreInd;
  if (term.length < 2) return null;

  const groqKey = Deno.env.get('GROQ_API_KEY')?.trim();
  let topUrl = '';
  let topTitle = '';
  let topSnippet = '';

  if (groqKey && groqKey !== 'MY_GROQ_API_KEY') {
    try {
      const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${groqKey}`,
        },
        body: JSON.stringify({
          model: 'openai/gpt-oss-120b',
          messages: [
            {
              role: 'user',
              content: `Cari halaman Metadata Indikator resmi di sirusa.web.bps.go.id atau sirusa.bps.go.id untuk indikator "${term}". Kembalikan HANYA JSON valid: {"url":"https://sirusa...","title":"...","definition":"definisi resmi singkat"}`,
            },
          ],
          tools: [{ type: 'browser_search' }],
          reasoning_effort: 'low',
          max_completion_tokens: 1800,
          temperature: 0.1,
        }),
        signal: AbortSignal.timeout(12000),
      });
      if (resp.ok) {
        const data: any = await resp.json();
        const content = typeof data?.choices?.[0]?.message?.content === 'string'
          ? data.choices[0].message.content
          : '';
        const parsed = content ? extractJsonFromText(content) : null;
        if (parsed?.url && isAllowedSirusaHost(String(parsed.url))) {
          topUrl = String(parsed.url);
          topTitle = clampString(parsed.title || `Metadata SIRUSA BPS — ${indicatorName}`, 220);
          topSnippet = clampString(parsed.definition || '', 700);
        }
      }
    } catch {
      // Ignore search failure
    }
  }

  if (!topUrl) return null;

  let fetchedDefinition = '';
  try {
    const resp = await fetch(topUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept-Language': 'id-ID,id;q=0.9,en;q=0.8',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(5500),
    });
    if (resp.ok && isAllowedSirusaHost(resp.url || topUrl)) {
      const html = (await resp.text()).slice(0, 260000);
      const text = extractCleanHtmlText(html);
      if (text.length > 40) {
        const matchIdx = text.search(/Definisi\s*[:\-]|Konsep\s*[:\-]|Deskripsi\s*[:\-]|Interpretasi\s*[:\-]/i);
        const sliceStart = matchIdx >= 0 ? matchIdx : 0;
        fetchedDefinition = clampString(text.slice(sliceStart, sliceStart + 900), 900);
      }
    }
  } catch {
    // Fallback to snippet
  }

  const bestSnippet = clampString(fetchedDefinition || topSnippet, 900);
  if (!bestSnippet) return null;

  return {
    url: topUrl,
    title: topTitle || `Metadata SIRUSA BPS — ${indicatorName}`,
    snippet: bestSnippet,
    definition: clampString(fetchedDefinition || topSnippet, 550),
  };
}

async function fetchLiveBpsEvidence(
  indicatorName: string,
  regionFocus: string,
  targetYear: string,
  customQuery = '',
  regionNames: string[] = []
): Promise<RetrievedEvidence[]> {
  const cleanInd = indicatorName.replace(/[^\w\s()\-.,%]/g, ' ').trim();
  const coreInd = cleanInd.replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim() || cleanInd;
  const cleanReg = regionFocus.replace(/[^\w\s()\-.,]/g, ' ').trim();
  const cleanCustom = customQuery.replace(/[^\w\s()\-.,]/g, ' ').trim();
  const primarySearchTerm = cleanCustom || coreInd;

  const normalizeRegionForSearch = (name: string) =>
    name.replace(/^(Kabupaten|Kota|Provinsi)\s+/i, '').replace(/[^\w\s\-]/g, ' ').trim();

  const rssRegionTargets = Array.from(
    new Set((regionNames.length > 0 ? regionNames : [cleanReg]).map(normalizeRegionForSearch).filter(Boolean))
  ).slice(0, 3);

  const [groqResults, ...rssBatches] = await Promise.all([
    searchWithGroqBrowserSearch(cleanInd, cleanReg, targetYear, cleanCustom),
    ...rssRegionTargets.map((reg) =>
      searchGoogleNewsIdRss(`${primarySearchTerm} ${reg} BPS ${targetYear}`.trim())
    ),
  ]);

  const byUrl = new Map<string, Omit<RetrievedEvidence, 'index'>>();
  for (const batch of [groqResults, ...rssBatches]) {
    for (const item of batch) {
      if (!byUrl.has(item.url)) {
        byUrl.set(item.url, { ...item });
      }
    }
  }

  return Array.from(byUrl.values())
    .slice(0, 14)
    .map((it, idx) => ({ index: idx + 1, ...it }));
}

async function handleBulkScrapeData(body: any, corsHeaders: Record<string, string>): Promise<Response> {
  const statisticId = clampString(body?.statisticId, 64);
  const indicatorName = clampString(body?.indicatorName, 200);
  const unit = clampString(body?.unit, 64);
  const rawTargetYear = clampString(body?.targetYear, 16) || '2025';
  const rawTargetYears: string[] = Array.isArray(body?.targetYears)
    ? body.targetYears.map((y: unknown) => clampString(y, 8))
    : [rawTargetYear];

  const targetYears = Array.from(
    new Set(
      rawTargetYears.filter((y) => {
        if (!/^\d{4}$/.test(y)) return false;
        const n = parseInt(y, 10);
        return n >= 2005 && n <= 2035;
      })
    )
  )
    .sort()
    .slice(-15);

  const effectiveYears = targetYears.length > 0 ? targetYears : ['2025'];
  const primaryTargetYear = effectiveYears[effectiveYears.length - 1];
  const regions = Array.isArray(body?.regions) ? body.regions.slice(0, 20) : [];
  const customQuery = clampString(body?.customQuery, 200);

  if (!indicatorName || regions.length === 0) {
    return jsonResponse(
      { success: false, error: 'Nama indikator dan daftar wilayah wajib diisi untuk menjalankan scrape.' },
      400,
      corsHeaders
    );
  }

  const normalizedRegions: { code: string; name: string }[] = regions.map((r: any) => ({
    code: String(r?.code || '6108'),
    name: clampString(r?.name, 80) || 'Kabupaten Kapuas Hulu',
  }));
  const requestedRegionNames = normalizedRegions.map((r) => r.name).filter(Boolean);
  const regionFocus =
    requestedRegionNames.length <= 3
      ? requestedRegionNames.join(', ')
      : 'Kabupaten Kapuas Hulu, Provinsi Kalimantan Barat, Indonesia';
  const yearRangeLabel =
    effectiveYears.length === 1
      ? effectiveYears[0]
      : `${effectiveYears[0]}-${effectiveYears[effectiveYears.length - 1]}`;

  const [bpsApiResult, webEvidence] = await Promise.all([
    queryOfficialBpsWebApi({
      indicatorName,
      customKeyword: customQuery,
      targetYear: primaryTargetYear,
      targetYears: effectiveYears,
      regions: normalizedRegions,
    }),
    fetchLiveBpsEvidence(indicatorName, regionFocus, primaryTargetYear, customQuery, requestedRegionNames.slice(0, 3)),
  ]);

  const mergedEvidenceRaw: Omit<RetrievedEvidence, 'index'>[] = [
    ...bpsApiResult.evidenceChunks.map((ch) => ({
      title: ch.title,
      url: ch.url,
      snippet: ch.snippet,
      domainTrust: 'official_bps' as DomainTrust,
      host: ch.host,
    })),
    ...webEvidence.map(({ index: _idx, ...rest }) => rest),
  ];

  const cappedEvidence: RetrievedEvidence[] = mergedEvidenceRaw
    .slice(0, 18)
    .map((it, idx) => ({ index: idx + 1, ...it }));

  const groundingSources: GroundingSourceLink[] =
    cappedEvidence.length > 0
      ? cappedEvidence.slice(0, 6).map((e) => ({ title: e.title || e.host, url: e.url }))
      : DEFAULT_OFFICIAL_SOURCES;

  const missingPairs: { code: string; name: string; years: string[] }[] = [];
  for (const r of normalizedRegions) {
    const directBps = bpsApiResult.directMatches.get(r.code);
    const missingForReg = effectiveYears.filter(
      (yr) => !directBps || typeof directBps.yearly_values?.[yr] !== 'number'
    );
    if (missingForReg.length > 0) {
      missingPairs.push({ code: r.code, name: r.name, years: missingForReg });
    }
  }

  const aiExtractedMap = new Map<string, any>();
  if (missingPairs.length > 0 && cappedEvidence.length > 0) {
    const evidenceBlock = cappedEvidence
      .map((e) => `[SRC-${e.index}] (${e.domainTrust} | ${e.host})\nJudul: ${e.title}\nTeks: ${e.snippet}`)
      .join('\n\n');
    const regionYearListStr = missingPairs
      .map((mp) => `- kode="${mp.code}" | nama="${mp.name}" | tahun_dicari=[${mp.years.join(', ')}]`)
      .join('\n');

    const extractionPrompt = `Tugas: Ekstrak data statistik resmi BPS PER TAHUN HANYA berdasarkan TEKS BUKTI di bawah ini.
- Indikator: ${indicatorName}
- Satuan acuan: ${unit}
- Daftar Wilayah & Tahun:
${regionYearListStr}

ATURAN KETAT:
1. DILARANG mengarang angka atau menyalin angka tahun lain ke tahun yang belum dirilis.
2. Kembalikan SATU objek di "items" untuk SETIAP pasangan (region_code, year).
3. Jika data tahun belum tersedia di bukti, set "value": null dan "availability_status": "not_released_yet".
4. Sertakan "source_index" (integer [SRC-X]), "evidence_snippet" verbatim, dan "matched_year".

TEKS BUKTI:
${evidenceBlock}

Kembalikan HANYA JSON valid:
{
  "overallNote": "Ringkasan temuan",
  "items": [
    {
      "region_code": "6108",
      "year": "${primaryTargetYear}",
      "value": "6.16 atau null",
      "matched_year": "${primaryTargetYear}",
      "period": "Tahunan",
      "release_date": "${primaryTargetYear}-12-01",
      "availability_status": "available | not_released_yet | unverified",
      "source_index": 1,
      "evidence_snippet": "Kutipan verbatim",
      "latest_available_year": "2025",
      "latest_available_value": "6.86"
    }
  ]
}`;

    try {
      const { parsed } = await runSmartAiCascade(
        'Anda adalah auditor ekstraksi data statistik BPS per tahun yang disiplin dan anti-halusinasi. Kembalikan hanya JSON valid.',
        extractionPrompt,
        (obj) => Boolean(obj && Array.isArray(obj.items)),
        0.1
      );
      if (parsed && Array.isArray(parsed.items)) {
        for (const item of parsed.items) {
          if (item?.region_code) {
            const yrKey = clampString(item?.year || item?.matched_year, 8) || primaryTargetYear;
            aiExtractedMap.set(`${String(item.region_code)}_${yrKey}`, item);
          }
        }
      }
    } catch {
      // Safe fallback
    }
  }

  const auditedItems: any[] = [];
  for (const r of regions) {
    const regCode = String(r.code || '6108');
    const regName = String(r.name || 'Kabupaten Kapuas Hulu');
    const existingYearlyMap: Record<string, number> =
      r?.yearlyValues && typeof r.yearlyValues === 'object' ? r.yearlyValues : {};
    const fallbackScaleRef = parseNumericToken(r.currentValue);
    const directBps = bpsApiResult.directMatches.get(regCode);
    const portalFallback = getBpsPortalInfo(regCode);

    for (const yr of effectiveYears) {
      const existingValForYear =
        existingYearlyMap[yr] !== undefined && Number.isFinite(Number(existingYearlyMap[yr]))
          ? Number(existingYearlyMap[yr])
          : null;
      const prevYrStr = String(parseInt(yr, 10) - 1);
      const directValForYear =
        directBps && typeof directBps.yearly_values?.[yr] === 'number' ? directBps.yearly_values[yr] : null;

      if (directBps && directValForYear !== null) {
        const scrapedNum = directValForYear;
        const prevYrVal =
          typeof directBps.yearly_values?.[prevYrStr] === 'number'
            ? directBps.yearly_values[prevYrStr]
            : existingYearlyMap[prevYrStr] !== undefined
            ? Number(existingYearlyMap[prevYrStr])
            : null;
        const deltaBase = prevYrVal !== null ? prevYrVal : existingValForYear;
        let deltaPt = '0.00';
        let deltaPct = '0.00';
        if (deltaBase !== null) {
          const diff = scrapedNum - deltaBase;
          deltaPt = diff.toFixed(2);
          if (deltaBase !== 0) deltaPct = ((diff / Math.abs(deltaBase)) * 100).toFixed(2);
        }

        const scaleRef = existingValForYear ?? fallbackScaleRef;
        let anomalyFlag = false;
        let confidenceScore = 100;
        let warningMessage = '';
        if (scaleRef !== null && scaleRef !== 0) {
          const ratio = Math.abs(scrapedNum - scaleRef) / Math.abs(scaleRef);
          if (ratio > 0.6) {
            anomalyFlag = true;
            confidenceScore = 82;
            warningMessage = `Peringatan Skala: nilai BPS (${scrapedNum}) berbeda ${Math.round(
              ratio * 100
            )}% dari acuan (${scaleRef}).`;
          }
        }

        const turvarTag = directBps.turvar_label ? ` [${directBps.turvar_label}]` : '';
        const resolvedUnit = unit || directBps.unit || '';
        const perYearSnippet = `[Web API BPS v1 · var_id ${directBps.var_id || '-'} · ${portalFallback.host}] ${
          directBps.table_title || indicatorName
        }${turvarTag} — ${regName} (${yr}, ${directBps.period || 'Tahunan'}): ${scrapedNum.toFixed(
          2
        )} ${resolvedUnit}.`;

        auditedItems.push({
          region_code: regCode,
          region_name: regName,
          previous_value: existingValForYear !== null ? existingValForYear.toFixed(2) : '',
          value: scrapedNum.toFixed(2),
          unit: resolvedUnit,
          year: yr,
          matched_year: yr,
          period: directBps.period || 'Tahunan',
          changes_in_point: deltaPt,
          changes_in_percent: deltaPct,
          release_date: `${yr}-12-01`,
          source_reference: directBps.source_reference.slice(0, 220),
          source_url: directBps.source_url,
          evidence_snippet: perYearSnippet.slice(0, 320),
          domain_trust: 'official_bps',
          availability_status: 'available',
          confidence_score: confidenceScore,
          confidence_level: anomalyFlag ? 'medium' : 'high',
          anomaly_flag: anomalyFlag,
          warning_message: warningMessage,
          latest_available_year: directBps.latest_available_year || yr,
          latest_available_value: directBps.latest_available_value || scrapedNum.toFixed(2),
          selected: !anomalyFlag,
          verification_note:
            warningMessage ||
            `Terverifikasi langsung dari Web API Resmi BPS v1 untuk tahun ${yr} (${portalFallback.host}) · 100%.`,
        });
        continue;
      }

      const extracted = aiExtractedMap.get(`${regCode}_${yr}`);
      const srcIdx = Number(extracted?.source_index);
      const matchedSource =
        Number.isInteger(srcIdx) && srcIdx >= 1 && srcIdx <= cappedEvidence.length
          ? cappedEvidence[srcIdx - 1]
          : null;

      const scrapedNum = parseNumericToken(extracted?.value);
      const matchedYear = clampString(extracted?.matched_year, 8) || '';
      const evidenceSnippet = clampString(
        extracted?.evidence_snippet || directBps?.evidence_snippet || matchedSource?.snippet || '',
        280
      );
      const latestAvailableYear =
        clampString(extracted?.latest_available_year, 8) || directBps?.latest_available_year || '';
      const latestAvailableValue =
        clampString(
          extracted?.latest_available_value !== undefined && extracted?.latest_available_value !== null
            ? String(extracted.latest_available_value)
            : '',
          32
        ) || directBps?.latest_available_value || '';

      const audit = buildAuditMetrics({
        scrapedValNum: scrapedNum,
        previousValNum: existingValForYear ?? fallbackScaleRef,
        targetYear: yr,
        matchedYear,
        aiStatus: clampString(extracted?.availability_status, 32),
        evidenceSnippet,
        matchedSource,
        latestAvailableYear,
        latestAvailableValue,
      });

      let deltaPt = '0.00';
      let deltaPct = '0.00';
      const compareBase = existingValForYear ?? (existingYearlyMap[prevYrStr] ?? null);
      if (scrapedNum !== null && compareBase !== null && audit.availability_status !== 'not_released_yet') {
        const diff = scrapedNum - compareBase;
        deltaPt = diff.toFixed(2);
        if (compareBase !== 0) deltaPct = ((diff / Math.abs(compareBase)) * 100).toFixed(2);
      }

      const isUnavailable = audit.availability_status === 'not_released_yet';
      auditedItems.push({
        region_code: regCode,
        region_name: regName,
        previous_value: existingValForYear !== null ? existingValForYear.toFixed(2) : '',
        value: isUnavailable || scrapedNum === null ? '' : scrapedNum.toFixed(2),
        unit: unit || directBps?.unit || '',
        year: yr,
        matched_year: matchedYear || (isUnavailable ? latestAvailableYear : yr),
        period: clampString(extracted?.period, 40) || directBps?.period || 'Tahunan',
        changes_in_point: deltaPt,
        changes_in_percent: deltaPct,
        release_date: clampString(extracted?.release_date, 20) || `${yr}-12-01`,
        source_reference: matchedSource
          ? `${matchedSource.title} (${matchedSource.host})`.slice(0, 220)
          : directBps
          ? directBps.source_reference.slice(0, 220)
          : `Publikasi Resmi BPS (${regName}) ${yr}`,
        source_url: matchedSource?.url || directBps?.source_url || portalFallback.portalUrl,
        evidence_snippet:
          evidenceSnippet ||
          (isUnavailable ? `Data resmi BPS tahun ${yr} belum tersedia pada database maupun publikasi BPS.` : ''),
        domain_trust: matchedSource?.domainTrust || (directBps ? 'official_bps' : 'none'),
        availability_status: audit.availability_status,
        confidence_score: audit.confidence_score,
        confidence_level: audit.confidence_level,
        anomaly_flag: audit.anomaly_flag,
        warning_message: audit.warning_message,
        latest_available_year: latestAvailableYear,
        latest_available_value: latestAvailableValue,
        selected: audit.selected,
        verification_note:
          audit.warning_message ||
          `Terverifikasi verbatim dari ${matchedSource?.host || portalFallback.host} (${audit.confidence_score}%).`,
      });
    }
  }

  const highCount = auditedItems.filter((i) => i.confidence_level === 'high').length;
  const mediumCount = auditedItems.filter((i) => i.confidence_level === 'medium').length;
  const lowCount = auditedItems.filter((i) => i.confidence_level === 'low').length;
  const unavailableCount = auditedItems.filter((i) => i.availability_status === 'not_released_yet').length;

  const sourceModeLabel = bpsApiResult.apiActive
    ? `Web API BPS v1 Resmi + ${cappedEvidence.length} sumber`
    : `${cappedEvidence.length} sumber web aktif`;
  const scrapeSummary = `Audit per-tahun selesai untuk "${indicatorName}" (${yearRangeLabel}) via ${sourceModeLabel}: ${highCount} akurasi tinggi (>=90%), ${mediumCount} perlu cek manual, ${lowCount} confidence rendah, ${unavailableCount} belum tersedia.`;

  let globalWarning = '';
  if (unavailableCount === auditedItems.length) {
    globalWarning = `Data resmi BPS periode ${yearRangeLabel} untuk "${indicatorName}" belum tersedia.`;
  } else if (unavailableCount > 0 || lowCount > 0) {
    globalWarning = `Peringatan Verifikasi: ${unavailableCount} baris belum memiliki rilis resmi dan ${lowCount} baris ber-confidence rendah (<70%).`;
  }

  return jsonResponse(
    {
      success: true,
      bpsApiActive: bpsApiResult.apiActive,
      statisticId,
      targetYear: primaryTargetYear,
      targetYears: effectiveYears,
      scrapeSummary,
      globalWarning,
      stats: {
        total: auditedItems.length,
        high: highCount,
        medium: mediumCount,
        low: lowCount,
        unavailable: unavailableCount,
        sourcesScanned: cappedEvidence.length,
      },
      items: auditedItems,
      groundingSources,
      scrapedAt: new Date().toISOString(),
    },
    200,
    corsHeaders
  );
}

async function handleScrapeNewIndicator(body: any, corsHeaders: Record<string, string>): Promise<Response> {
  const indicatorName = clampString(body?.indicatorName, 160);
  const regionCode = clampString(body?.regionCode, 16) || '6108';
  const regionName = clampString(body?.regionName, 80) || 'Kabupaten Kapuas Hulu';
  const targetYear = clampString(body?.targetYear, 8) || '2025';
  const customQuery = clampString(body?.customQuery, 160);

  if (indicatorName.length < 2) {
    return jsonResponse(
      { success: false, error: 'Nama indikator baru wajib diisi (minimal 2 karakter).' },
      400,
      corsHeaders
    );
  }

  const [bpsApiResult, sirusaMeta, webEvidence] = await Promise.all([
    queryOfficialBpsWebApi({
      indicatorName,
      customKeyword: customQuery,
      targetYear,
      regions: [{ code: regionCode, name: regionName }],
    }),
    fetchSirusaMetadataEvidence(indicatorName, customQuery),
    fetchLiveBpsEvidence(indicatorName, regionName, targetYear, customQuery),
  ]);

  const directBps = bpsApiResult.directMatches.get(regionCode) || null;
  const portalFallback = getBpsPortalInfo(regionCode);

  const sirusaEvidenceItems: Omit<RetrievedEvidence, 'index'>[] = sirusaMeta
    ? [
        {
          title: sirusaMeta.title,
          url: sirusaMeta.url,
          snippet: `Metadata Resmi SIRUSA BPS: ${sirusaMeta.snippet}`,
          domainTrust: 'official_bps' as DomainTrust,
          host: 'sirusa.web.bps.go.id',
        },
      ]
    : [];

  const evidenceList: RetrievedEvidence[] = [
    ...bpsApiResult.evidenceChunks.map((ch) => ({
      title: ch.title,
      url: ch.url,
      snippet: ch.snippet,
      domainTrust: 'official_bps' as DomainTrust,
      host: ch.host,
    })),
    ...sirusaEvidenceItems,
    ...webEvidence.map(({ index: _idx, ...rest }) => rest),
  ]
    .slice(0, 18)
    .map((it, idx) => ({ index: idx + 1, ...it }));

  const groundingSources: GroundingSourceLink[] =
    evidenceList.length > 0
      ? evidenceList.slice(0, 6).map((e) => ({ title: e.title || e.host, url: e.url }))
      : DEFAULT_OFFICIAL_SOURCES;

  const ALLOWED_CATEGORIES = [
    'Statistik Ekonomi',
    'Statistik Demografi & Sosial',
    'Statistik Lingkungan Hidup & Multi-Domain',
  ];
  const ALLOWED_CHANGES_UNITS = [
    'persen', 'poin', 'persen poin', 'tahun', 'jiwa', 'ribu jiwa', 'ribu ton', 'juta Rupiah', 'triliun Rupiah', 'Rp/kapita/bulan', 'Rupiah',
  ];
  const ALLOWED_PERIODS = ['Tahunan', 'Semesteran', 'Triwulanan', 'Bulanan'];

  let parsed: any = null;
  const sirusaBlock = sirusaMeta
    ? `\nREFERENSI METADATA SIRUSA BPS (${sirusaMeta.url}):\n${sirusaMeta.snippet}\n`
    : '';
  const evidenceBlock =
    evidenceList.length > 0
      ? evidenceList.map((e) => `[SRC-${e.index}] (${e.domainTrust} | ${e.host})\nJudul: ${e.title}\nTeks: ${e.snippet}`).join('\n\n')
      : '(Tidak ditemukan cuplikan langsung dari pencarian web BPS.)';

  const prompt = `Anda membantu Redaksi BLINDSPOT menambahkan INDIKATOR STATISTIK BARU dan mengambil nilainya HANYA dari TEKS BUKTI BPS & METADATA SIRUSA di bawah.
- Nama Indikator: ${indicatorName}
- Wilayah: ${regionName} (kode ${regionCode})
- Target Tahun: ${targetYear}
${customQuery ? `- Kata kunci tambahan: ${customQuery}` : ''}
${sirusaBlock}
Aturan direction_semantics: gunakan "neutral" untuk indikator referensi yang tidak memiliki arah baik/buruk absolut (seperti Garis Kemiskinan, Jumlah Penduduk, Kepadatan Penduduk, Upah Minimum, Rasio Jenis Kelamin, Luas Wilayah).
Satuan utama ("unit") dan satuan perubahan ("changes_unit") boleh satuan kustom sesuai publikasi BPS (maks 40 karakter).
Gunakan REFERENSI METADATA SIRUSA BPS (jika tersedia) untuk menulis "description" yang akurat dan susun "hook_headline", "factfulness_myth", serta "factfulness_reality" yang tajam.

TEKS BUKTI LIVE:
${evidenceBlock}

Kembalikan HANYA objek JSON valid:
{
  "scraped_value": "68.50 atau null",
  "unit": "persen",
  "matched_year": "${targetYear}",
  "period": "Januari-Desember",
  "periods": "Tahunan",
  "release_date": "${targetYear}-12-01",
  "category": "Statistik Ekonomi",
  "direction_semantics": "higher_is_better | lower_is_better | neutral",
  "changes_unit": "persen poin",
  "historical_years": ["2024", "2025"],
  "historical_values": [67.8, 68.5],
  "description": "Definisi konsep resmi sesuai Metadata Indikator SIRUSA BPS",
  "hook_headline": "Judul temuan jurnalisme data yang netral dan lugas",
  "factfulness_myth": "Anggapan umum yang sering keliru",
  "factfulness_reality": "Fakta statistik berbasis metodologi BPS",
  "availability_status": "available | not_released_yet | unverified",
  "source_index": 1,
  "evidence_snippet": "Kutipan kalimat verbatim dari [SRC-X]",
  "latest_available_year": "2025",
  "latest_available_value": "68.50"
}`;

  try {
    const resp = await runSmartAiCascade(
      'Anda adalah auditor statistik resmi BPS yang disiplin dan anti-halusinasi. Kembalikan hanya JSON valid.',
      prompt,
      (obj) => Boolean(obj && typeof obj === 'object'),
      0.15
    );
    parsed = resp.parsed;
  } catch {
    parsed = null;
  }

  const srcIdx = Number(parsed?.source_index);
  const matchedSource =
    Number.isInteger(srcIdx) && srcIdx >= 1 && srcIdx <= evidenceList.length ? evidenceList[srcIdx - 1] : null;
  const useDirectBps = Boolean(directBps && directBps.target_year_available && directBps.value !== null);

  const scrapedNum = useDirectBps ? directBps!.value : parseNumericToken(parsed?.scraped_value);
  const matchedYear = useDirectBps ? targetYear : clampString(parsed?.matched_year, 8) || directBps?.matched_year || '';
  const evidenceSnippet = useDirectBps
    ? directBps!.evidence_snippet
    : clampString(parsed?.evidence_snippet || directBps?.evidence_snippet || matchedSource?.snippet || '', 320);
  const latestAvailableYear = directBps?.latest_available_year || clampString(parsed?.latest_available_year, 8);
  const latestAvailableValue =
    directBps?.latest_available_value ||
    clampString(
      parsed?.latest_available_value !== undefined && parsed?.latest_available_value !== null
        ? String(parsed.latest_available_value)
        : '',
      32
    );

  const audit = useDirectBps
    ? {
        availability_status: 'available' as AvailabilityStatus,
        confidence_score: 100,
        confidence_level: 'high' as ConfidenceLevel,
        anomaly_flag: false,
        warning_message: '',
        selected: true,
      }
    : buildAuditMetrics({
        scrapedValNum: scrapedNum,
        previousValNum: null,
        targetYear,
        matchedYear,
        aiStatus: clampString(parsed?.availability_status, 32),
        evidenceSnippet,
        matchedSource,
        latestAvailableYear,
        latestAvailableValue,
      });

  const isUnavailable = audit.availability_status === 'not_released_yet';
  const verifiedValueStr = !isUnavailable && scrapedNum !== null ? scrapedNum.toFixed(2) : null;

  let histYears: string[] = [];
  let histValues: number[] = [];
  if (directBps && directBps.historical_years.length > 0) {
    for (let i = 0; i < directBps.historical_years.length; i++) {
      if (isUnavailable && directBps.historical_years[i] === targetYear) continue;
      histYears.push(directBps.historical_years[i]);
      histValues.push(directBps.historical_values[i]);
    }
  } else if (Array.isArray(parsed?.historical_years) && Array.isArray(parsed?.historical_values)) {
    const len = Math.min(parsed.historical_years.length, parsed.historical_values.length, 10);
    for (let i = 0; i < len; i++) {
      const yr = clampString(String(parsed.historical_years[i] ?? ''), 12);
      const vl = parseNumericToken(parsed.historical_values[i]);
      if (/^\d{4}$/.test(yr) && vl !== null && !(isUnavailable && yr === targetYear)) {
        histYears.push(yr);
        histValues.push(Number(vl.toFixed(2)));
      }
    }
  }
  if (histYears.length === 0 && verifiedValueStr !== null && scrapedNum !== null) {
    histYears = [targetYear];
    histValues = [Number(scrapedNum.toFixed(2))];
  }

  let calcPoint = '0.00';
  let calcPercent = '0.00';
  if (histValues.length >= 2) {
    const last = histValues[histValues.length - 1];
    const prev = histValues[histValues.length - 2];
    const diff = last - prev;
    calcPoint = diff.toFixed(2);
    if (prev !== 0) calcPercent = ((diff / Math.abs(prev)) * 100).toFixed(2);
  }

  return jsonResponse(
    {
      success: true,
      result: {
        indicator_name: indicatorName,
        region_code: regionCode,
        region_name: regionName,
        target_year: targetYear,
        scraped_value: verifiedValueStr,
        unit: (useDirectBps && directBps?.unit) || clampString(parsed?.unit, 50) || 'persen',
        matched_year: matchedYear || (isUnavailable ? latestAvailableYear : targetYear),
        period: (useDirectBps && directBps?.period) || clampString(parsed?.period, 55) || 'Januari-Desember',
        periods: ALLOWED_PERIODS.includes(parsed?.periods) ? parsed.periods : 'Tahunan',
        release_date:
          clampString(parsed?.release_date, 20) ||
          `${isUnavailable && latestAvailableYear ? latestAvailableYear : targetYear}-12-01`,
        category: ALLOWED_CATEGORIES.includes(parsed?.category) ? parsed.category : 'Statistik Ekonomi',
        direction_semantics:
          parsed?.direction_semantics === 'neutral'
            ? 'neutral'
            : parsed?.direction_semantics === 'lower_is_better'
            ? 'lower_is_better'
            : parsed?.direction_semantics === 'higher_is_better'
            ? 'higher_is_better'
            : inferDirectionSemanticsFallback(indicatorName),
        changes_unit:
          ALLOWED_CHANGES_UNITS.includes(clampString(parsed?.changes_unit, 40))
            ? clampString(parsed?.changes_unit, 40)
            : clampString(parsed?.changes_unit, 40) || 'persen poin',
        changes_in_point: calcPoint,
        changes_in_percent: calcPercent,
        historical_years: histYears,
        historical_values: histValues,
        description: sanitizeEditorialCopy(
          parsed?.description || sirusaMeta?.definition || directBps?.definition,
          `Indikator ${indicatorName} untuk ${regionName} berdasarkan publikasi resmi BPS.`
        ).slice(0, 600),
        hook_headline: sanitizeEditorialCopy(
          parsed?.hook_headline,
          `Perkembangan ${indicatorName} di ${regionName}`
        ).slice(0, 200),
        factfulness_myth: sanitizeEditorialCopy(parsed?.factfulness_myth, '').slice(0, 280),
        factfulness_reality: sanitizeEditorialCopy(parsed?.factfulness_reality, '').slice(0, 360),
        source_reference: useDirectBps
          ? directBps!.source_reference.slice(0, 260)
          : matchedSource
          ? `${matchedSource.title} (${matchedSource.host})`.slice(0, 260)
          : sirusaMeta
          ? `${sirusaMeta.title} (sirusa.web.bps.go.id)`.slice(0, 260)
          : `Publikasi Resmi BPS ${regionName}`,
        source_url: useDirectBps
          ? directBps!.source_url
          : matchedSource?.url || sirusaMeta?.url || portalFallback.portalUrl,
        sirusa_url: sirusaMeta?.url || undefined,
        evidence_snippet:
          evidenceSnippet ||
          (isUnavailable ? `Publikasi resmi BPS tahun ${targetYear} untuk "${indicatorName}" di ${regionName} belum ditemukan.` : ''),
        domain_trust: useDirectBps ? 'official_bps' : matchedSource?.domainTrust || (sirusaMeta ? 'official_bps' : 'none'),
        availability_status: audit.availability_status,
        confidence_score: audit.confidence_score,
        confidence_level: audit.confidence_level,
        warning_message: audit.warning_message,
        latest_available_year: latestAvailableYear,
        latest_available_value: latestAvailableValue,
        groundingSources,
        scrapedAt: new Date().toISOString(),
      },
    },
    200,
    corsHeaders
  );
}

Deno.serve(async (req: Request) => {
  const { response: preflight, headers: corsHeaders, originAllowed } = handleCorsPreflight(req);
  if (preflight) return preflight;

  if (!originAllowed) {
    return jsonResponse({ success: false, error: 'Origin tidak diizinkan.' }, 403, corsHeaders);
  }

  if (req.method !== 'POST') {
    return jsonResponse({ success: false, error: 'Method tidak diizinkan.' }, 405, corsHeaders);
  }

  const auth = await requireAdmin(req, corsHeaders);
  if (!auth.ok && auth.errorResponse) {
    return auth.errorResponse;
  }

  try {
    const body = await req.json().catch(() => ({}));
    const mode = clampString(body?.mode, 40) || 'scrape-data';
    if (mode === 'scrape-new-indicator') {
      return await handleScrapeNewIndicator(body, corsHeaders);
    }
    return await handleBulkScrapeData(body, corsHeaders);
  } catch (err) {
    console.error('Error in ai-scrape-bps:', err);
    return jsonResponse(
      { success: false, error: 'Gagal menjalankan Scraper BPS. Silakan periksa kata kunci atau coba lagi.' },
      500,
      corsHeaders
    );
  }
});
