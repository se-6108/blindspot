import dotenv from 'dotenv';

export const BPS_DOMAIN_PORTAL_MAP: Record<string, { name: string; portalUrl: string; host: string }> = {
  '0000': {
    name: 'Nasional (Indonesia)',
    portalUrl: 'https://www.bps.go.id',
    host: 'www.bps.go.id',
  },
  '6100': {
    name: 'Provinsi Kalimantan Barat',
    portalUrl: 'https://kalbar.bps.go.id',
    host: 'kalbar.bps.go.id',
  },
  '6101': {
    name: 'Kabupaten Sambas',
    portalUrl: 'https://sambaskab.bps.go.id',
    host: 'sambaskab.bps.go.id',
  },
  '6102': {
    name: 'Kabupaten Bengkayang',
    portalUrl: 'https://bengkayangkab.bps.go.id',
    host: 'bengkayangkab.bps.go.id',
  },
  '6103': {
    name: 'Kabupaten Landak',
    portalUrl: 'https://landakkab.bps.go.id',
    host: 'landakkab.bps.go.id',
  },
  '6104': {
    name: 'Kabupaten Mempawah',
    portalUrl: 'https://mempawahkab.bps.go.id',
    host: 'mempawahkab.bps.go.id',
  },
  '6105': {
    name: 'Kabupaten Sanggau',
    portalUrl: 'https://sanggaukab.bps.go.id',
    host: 'sanggaukab.bps.go.id',
  },
  '6106': {
    name: 'Kabupaten Ketapang',
    portalUrl: 'https://ketapangkab.bps.go.id',
    host: 'ketapangkab.bps.go.id',
  },
  '6107': {
    name: 'Kabupaten Sintang',
    portalUrl: 'https://sintangkab.bps.go.id',
    host: 'sintangkab.bps.go.id',
  },
  '6108': {
    name: 'Kabupaten Kapuas Hulu',
    portalUrl: 'https://kapuashulukab.bps.go.id',
    host: 'kapuashulukab.bps.go.id',
  },
  '6109': {
    name: 'Kabupaten Sekadau',
    portalUrl: 'https://sekadaukab.bps.go.id',
    host: 'sekadaukab.bps.go.id',
  },
  '6110': {
    name: 'Kabupaten Melawi',
    portalUrl: 'https://melawikab.bps.go.id',
    host: 'melawikab.bps.go.id',
  },
  '6111': {
    name: 'Kabupaten Kayong Utara',
    portalUrl: 'https://kayongutarakab.bps.go.id',
    host: 'kayongutarakab.bps.go.id',
  },
  '6112': {
    name: 'Kabupaten Kubu Raya',
    portalUrl: 'https://kuburayakab.bps.go.id',
    host: 'kuburayakab.bps.go.id',
  },
  '6171': {
    name: 'Kota Pontianak',
    portalUrl: 'https://pontianakkota.bps.go.id',
    host: 'pontianakkota.bps.go.id',
  },
  '6172': {
    name: 'Kota Singkawang',
    portalUrl: 'https://singkawangkota.bps.go.id',
    host: 'singkawangkota.bps.go.id',
  },
};

export function getBpsPortalInfo(domain: string): { name: string; portalUrl: string; host: string } {
  return (
    BPS_DOMAIN_PORTAL_MAP[domain] || {
      name: `BPS Domain ${domain}`,
      portalUrl: 'https://www.bps.go.id',
      host: 'www.bps.go.id',
    }
  );
}

export function getBpsApiKey(): string | null {
  dotenv.config({ override: true });
  const key = process.env.BPS_API_KEY?.trim();
  if (!key || key === 'MY_BPS_API_KEY' || key.length < 8) {
    return null;
  }
  return key;
}

export function isValidBpsDomain(domain: string): boolean {
  return /^\d{4}$/.test(domain);
}

export function isValidBpsVarId(varId: string): boolean {
  return /^\d{1,10}$/.test(varId);
}

function decodeHtmlEntitiesBasic(str: string): string {
  return str
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_m, code) => String.fromCharCode(Number(code)));
}

function stripHtmlClean(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  return decodeHtmlEntitiesBasic(
    String(raw)
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeSafePublicUrl(url: unknown, fallback: string): string {
  if (typeof url !== 'string' || !url.trim()) return fallback;
  try {
    const parsed = new URL(url.trim());
    if (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      !parsed.hostname.includes('webapi.bps.go.id')
    ) {
      return parsed.toString();
    }
    return fallback;
  } catch {
    return fallback;
  }
}

interface BpsRawFetchResult {
  ok: boolean;
  httpStatus: number;
  byteLength: number;
  json: any | null;
  reason?: string;
}

async function bpsApiFetchJsonDetailed(pathSegments: string[]): Promise<BpsRawFetchResult> {
  const apiKey = getBpsApiKey();
  if (!apiKey) {
    return { ok: false, httpStatus: 0, byteLength: 0, json: null, reason: 'missing_api_key' };
  }

  const cleanSegments = pathSegments
    .map((s) => s.replace(/^\/+|\/+$/g, ''))
    .filter(Boolean);
  const safePathLabel = cleanSegments.join('/');
  const endpoint = `https://webapi.bps.go.id/v1/api/${safePathLabel}/key/${encodeURIComponent(
    apiKey
  )}/`;

  try {
    const resp = await fetch(endpoint, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Mozilla/5.0 (compatible; BLINDSPOT-DataJournalism/1.0)',
      },
      signal: AbortSignal.timeout(20000),
    });

    const rawText = await resp.text();
    const byteLength = rawText.length;

    if (!resp.ok) {
      console.warn(`[BPS WebAPI] HTTP ${resp.status} for ${safePathLabel} (len=${byteLength})`);
      return {
        ok: false,
        httpStatus: resp.status,
        byteLength,
        json: null,
        reason: `http_${resp.status}`,
      };
    }

    if (byteLength > 12_000_000) {
      console.warn(`[BPS WebAPI] Payload too large (${byteLength} chars) for ${safePathLabel}`);
      return {
        ok: false,
        httpStatus: resp.status,
        byteLength,
        json: null,
        reason: 'payload_too_large',
      };
    }

    let json: any = null;
    try {
      json = JSON.parse(rawText);
    } catch {
      console.warn(`[BPS WebAPI] Invalid JSON for ${safePathLabel} (len=${byteLength})`);
      return {
        ok: false,
        httpStatus: resp.status,
        byteLength,
        json: null,
        reason: 'invalid_json',
      };
    }

    if (!json || String(json.status || '').toUpperCase() !== 'OK') {
      console.warn(
        `[BPS WebAPI] Non-OK payload for ${safePathLabel}: status=${String(json?.status)} avail=${String(
          json?.['data-availability']
        )} msg=${String(json?.message || '').slice(0, 120)}`
      );
      return {
        ok: false,
        httpStatus: resp.status,
        byteLength,
        json,
        reason: `api_status_${String(json?.status || 'unknown')}`,
      };
    }

    return { ok: true, httpStatus: resp.status, byteLength, json };
  } catch (err: any) {
    console.warn(
      `[BPS WebAPI] Fetch error for ${safePathLabel}: ${String(err?.name || 'Error')} ${String(
        err?.message || ''
      ).slice(0, 120)}`
    );
    return { ok: false, httpStatus: 0, byteLength: 0, json: null, reason: 'network_error' };
  }
}

async function bpsApiFetchJson(pathSegments: string[]): Promise<any | null> {
  const res = await bpsApiFetchJsonDetailed(pathSegments);
  return res.ok ? res.json : null;
}

export interface BpsStrategicIndicatorRecord {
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

export interface BpsVariableRecord {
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

export interface BpsPressReleaseRecord {
  brs_id: string;
  title: string;
  abstract: string;
  rl_date: string;
  pdf_url: string;
  domain: string;
  portal_url: string;
}

export interface BpsDecodedRow {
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

export interface BpsDecodedTableResult {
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
  rows: BpsDecodedRow[];
}

export async function fetchBpsStrategicIndicators(
  domain: string,
  page = 1,
  keyword = ''
): Promise<{ items: BpsStrategicIndicatorRecord[]; totalPages: number }> {
  if (!isValidBpsDomain(domain)) return { items: [], totalPages: 0 };
  const safePage = Math.max(1, Math.min(50, Math.floor(page) || 1));
  const portal = getBpsPortalInfo(domain);

  const json = await bpsApiFetchJson([
    'list',
    'model',
    'indicators',
    'lang',
    'ind',
    'domain',
    domain,
    'page',
    String(safePage),
  ]);

  if (!json || json['data-availability'] !== 'available' || !Array.isArray(json.data)) {
    return { items: [], totalPages: 0 };
  }

  const meta = json.data[0] || {};
  const list = Array.isArray(json.data[1]) ? json.data[1] : [];
  const totalPages = Number(meta.pages) || 1;

  let items: BpsStrategicIndicatorRecord[] = list.map((row: any) => ({
    indicator_id: String(row?.indicator_id ?? row?.id ?? ''),
    title: stripHtmlClean(row?.title || row?.name || ''),
    name: stripHtmlClean(row?.name || row?.title || ''),
    data_source: stripHtmlClean(row?.data_source || ''),
    value: row?.value !== undefined && row?.value !== null ? String(row.value).trim() : '',
    unit: stripHtmlClean(row?.unit || ''),
    period: stripHtmlClean(row?.period || row?.tahun || ''),
    category: stripHtmlClean(row?.category || row?.csa_subject_name || ''),
    var_id: row?.var !== undefined && row?.var !== null ? String(row.var) : undefined,
    domain,
    portal_url: portal.portalUrl,
  }));

  const kw = keyword.trim().toLowerCase();
  if (kw) {
    const tokens = kw.split(/\s+/).filter((t) => t.length >= 2);
    items = items.filter((it) => {
      const hay = `${it.title} ${it.name} ${it.category} ${it.data_source}`.toLowerCase();
      return tokens.some((tok) => hay.includes(tok));
    });
  }

  return { items, totalPages };
}

export async function fetchBpsDynamicVariables(
  domain: string,
  keyword = '',
  page = 1
): Promise<{ items: BpsVariableRecord[]; totalPages: number }> {
  if (!isValidBpsDomain(domain)) return { items: [], totalPages: 0 };
  const safePage = Math.max(1, Math.min(50, Math.floor(page) || 1));
  const portal = getBpsPortalInfo(domain);

  const segments = [
    'list',
    'model',
    'var',
    'lang',
    'ind',
    'domain',
    domain,
    'page',
    String(safePage),
  ];
  const cleanKw = keyword.replace(/[^\w\s\-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (cleanKw) {
    segments.push('keyword', encodeURIComponent(cleanKw));
  }

  const json = await bpsApiFetchJson(segments);
  if (!json || json['data-availability'] !== 'available' || !Array.isArray(json.data)) {
    return { items: [], totalPages: 0 };
  }

  const meta = json.data[0] || {};
  const list = Array.isArray(json.data[1]) ? json.data[1] : [];
  const totalPages = Number(meta.pages) || 1;

  const items: BpsVariableRecord[] = list.map((row: any) => ({
    var_id: String(row?.var_id ?? ''),
    title: stripHtmlClean(row?.title || ''),
    sub_name: stripHtmlClean(row?.sub_name || row?.subj || ''),
    unit: stripHtmlClean(row?.unit || ''),
    def: stripHtmlClean(row?.def || '').slice(0, 450),
    notes: stripHtmlClean(row?.notes || '').slice(0, 350),
    vertical: stripHtmlClean(row?.vertical || ''),
    domain,
    portal_url: portal.portalUrl,
  }));

  return { items, totalPages };
}

export async function fetchBpsPressReleases(
  domain: string,
  keyword = '',
  page = 1
): Promise<{ items: BpsPressReleaseRecord[]; totalPages: number }> {
  if (!isValidBpsDomain(domain)) return { items: [], totalPages: 0 };
  const safePage = Math.max(1, Math.min(50, Math.floor(page) || 1));
  const portal = getBpsPortalInfo(domain);

  const segments = [
    'list',
    'model',
    'pressrelease',
    'lang',
    'ind',
    'domain',
    domain,
    'page',
    String(safePage),
  ];
  const cleanKw = keyword.replace(/[^\w\s\-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (cleanKw) {
    segments.push('keyword', encodeURIComponent(cleanKw));
  }

  const json = await bpsApiFetchJson(segments);
  if (!json || json['data-availability'] !== 'available' || !Array.isArray(json.data)) {
    return { items: [], totalPages: 0 };
  }

  const meta = json.data[0] || {};
  const list = Array.isArray(json.data[1]) ? json.data[1] : [];
  const totalPages = Number(meta.pages) || 1;

  const items: BpsPressReleaseRecord[] = list.map((row: any) => ({
    brs_id: String(row?.brs_id ?? ''),
    title: stripHtmlClean(row?.title || ''),
    abstract: stripHtmlClean(row?.abstract || '').slice(0, 750),
    rl_date: stripHtmlClean(row?.rl_date || ''),
    pdf_url: sanitizeSafePublicUrl(row?.pdf, portal.portalUrl),
    domain,
    portal_url: portal.portalUrl,
  }));

  return { items, totalPages };
}

function parseBpsNumericValue(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  const s = String(raw).trim();
  if (!s || s === '-' || s === 'null' || s.toLowerCase() === 'n/a') return null;
  const cleaned = s
    .replace(/[^\d.,\-]/g, '')
    .replace(/\.(?=\d{3}(?:[.,]|$))/g, '')
    .replace(',', '.');
  const num = parseFloat(cleaned);
  return Number.isFinite(num) ? num : null;
}

interface BpsYearEntry {
  th_id: string;
  label: string;
  yearNum: number;
}

async function fetchBpsVariableYears(domain: string, varId: string): Promise<BpsYearEntry[]> {
  if (!isValidBpsDomain(domain) || !isValidBpsVarId(varId)) return [];

  const parseList = (json: any): { items: BpsYearEntry[]; totalPages: number } => {
    if (!json || !Array.isArray(json.data) || !Array.isArray(json.data[1])) {
      return { items: [], totalPages: 0 };
    }
    const totalPages = Number(json.data[0]?.pages) || 1;
    const items: BpsYearEntry[] = json.data[1]
      .map((row: any) => {
        const thId = String(row?.th_id ?? row?.val ?? '').trim();
        const rawLabel = stripHtmlClean(row?.th ?? row?.label ?? '');
        const yrMatch = rawLabel.match(/\b(19|20)\d{2}\b/);
        const label = yrMatch ? yrMatch[0] : rawLabel;
        return {
          th_id: thId,
          label,
          yearNum: parseInt(label, 10) || 0,
        };
      })
      .filter((x: BpsYearEntry) => Boolean(x.th_id));
    return { items, totalPages };
  };

  let firstJson = await bpsApiFetchJson([
    'list',
    'model',
    'th',
    'lang',
    'ind',
    'domain',
    domain,
    'var',
    varId,
    'page',
    '1',
  ]);
  if (!firstJson || !Array.isArray(firstJson.data)) {
    firstJson = await bpsApiFetchJson([
      'list',
      'model',
      'th',
      'domain',
      domain,
      'var',
      varId,
      'page',
      '1',
    ]);
  }

  const firstParsed = parseList(firstJson);
  const allMap = new Map<string, BpsYearEntry>();
  for (const item of firstParsed.items) allMap.set(item.th_id, item);

  // If paginated across multiple pages, also fetch the last 2 pages so newest years (2025/2026) are included
  if (firstParsed.totalPages > 1) {
    const pagesToFetch: number[] = [];
    if (firstParsed.totalPages >= 2) pagesToFetch.push(firstParsed.totalPages);
    if (firstParsed.totalPages >= 3) pagesToFetch.push(firstParsed.totalPages - 1);
    await Promise.all(
      pagesToFetch.map(async (p) => {
        const pJson = await bpsApiFetchJson([
          'list',
          'model',
          'th',
          'lang',
          'ind',
          'domain',
          domain,
          'var',
          varId,
          'page',
          String(p),
        ]);
        for (const item of parseList(pJson).items) {
          allMap.set(item.th_id, item);
        }
      })
    );
  }

  return Array.from(allMap.values()).sort((a, b) => a.yearNum - b.yearNum);
}

function hasUsableDynamicPayload(json: any): boolean {
  if (!json || typeof json !== 'object') return false;
  if (String(json.status || '').toUpperCase() !== 'OK') return false;
  if (json['data-availability'] === 'list-not-available') return false;
  const hasContent =
    json.datacontent &&
    typeof json.datacontent === 'object' &&
    Object.keys(json.datacontent).length > 0;
  if (hasContent) return true;
  if (json['data-availability'] === 'available' && Array.isArray(json.vervar) && json.vervar.length > 0) {
    return true;
  }
  return false;
}

function mergeDynamicPayloads(payloads: any[]): any | null {
  const valid = payloads.filter((p) => hasUsableDynamicPayload(p));
  if (valid.length === 0) return null;
  if (valid.length === 1) return valid[0];

  const base = { ...valid[0] };
  const vervarMap = new Map<string, any>();
  const turvarMap = new Map<string, any>();
  const tahunMap = new Map<string, any>();
  const turtahunMap = new Map<string, any>();
  const mergedDatacontent: Record<string, unknown> = {};

  for (const p of valid) {
    if (Array.isArray(p.vervar)) {
      for (const item of p.vervar) vervarMap.set(String(item?.val ?? ''), item);
    }
    if (Array.isArray(p.turvar)) {
      for (const item of p.turvar) turvarMap.set(String(item?.val ?? ''), item);
    }
    if (Array.isArray(p.tahun)) {
      for (const item of p.tahun) tahunMap.set(String(item?.val ?? ''), item);
    }
    if (Array.isArray(p.turtahun)) {
      for (const item of p.turtahun) turtahunMap.set(String(item?.val ?? ''), item);
    }
    if (p.datacontent && typeof p.datacontent === 'object') {
      Object.assign(mergedDatacontent, p.datacontent);
    }
  }

  base.vervar = Array.from(vervarMap.values());
  base.turvar = Array.from(turvarMap.values());
  base.tahun = Array.from(tahunMap.values());
  base.turtahun = Array.from(turtahunMap.values());
  base.datacontent = mergedDatacontent;
  base['data-availability'] = 'available';
  return base;
}

async function fetchSingleDataEndpoint(
  domain: string,
  varId: string,
  thParam?: string
): Promise<any | null> {
  const withLang = ['list', 'model', 'data', 'lang', 'ind', 'domain', domain, 'var', varId];
  const withoutLang = ['list', 'model', 'data', 'domain', domain, 'var', varId];
  if (thParam) {
    withLang.push('th', thParam);
    withoutLang.push('th', thParam);
  }

  let res1 = await bpsApiFetchJsonDetailed(withLang);
  if (res1.ok && hasUsableDynamicPayload(res1.json)) {
    return res1.json;
  }

  // Handle BPS burst rate limit (HTTP 429) with a brief backoff retry
  if (res1.httpStatus === 429) {
    await new Promise((r) => setTimeout(r, 1200));
    res1 = await bpsApiFetchJsonDetailed(withLang);
    if (res1.ok && hasUsableDynamicPayload(res1.json)) {
      return res1.json;
    }
  }

  // Only try without `lang/ind` if HTTP error / non-OK status (not when BPS cleanly returned list-not-available)
  if (!res1.ok || !res1.json) {
    const res2 = await bpsApiFetchJsonDetailed(withoutLang);
    if (res2.ok && hasUsableDynamicPayload(res2.json)) {
      return res2.json;
    }
  }

  return null;
}

export async function fetchBpsDynamicTableData(
  domain: string,
  varId: string,
  targetYear = '2025',
  requestedYears: string[] = []
): Promise<BpsDecodedTableResult | null> {
  if (!isValidBpsDomain(domain) || !isValidBpsVarId(varId)) return null;
  const portal = getBpsPortalInfo(domain);

  const desiredYears = Array.from(
    new Set([targetYear, ...requestedYears].filter((y) => /^\d{4}$/.test(y)))
  ).sort();

  // Strategy 1: Try full table directly (1 request)
  let json = await fetchSingleDataEndpoint(domain, varId);

  // Strategy 2: Query `model/th` to discover official year IDs (`th_id`) if full fetch failed
  // OR if any requested year is missing from the full fetch (BPS omits/caps years on large multi-column tables!)
  const existingYearsInPayload = new Set<string>(
    Array.isArray(json?.tahun)
      ? json.tahun
          .map((th: any) => {
            const m = stripHtmlClean(th?.label || '').match(/\b(19|20)\d{2}\b/);
            return m ? m[0] : stripHtmlClean(th?.label || '');
          })
          .filter(Boolean)
      : []
  );

  const missingDesiredYears = desiredYears.filter((y) => !existingYearsInPayload.has(y));

  if (!json || missingDesiredYears.length > 0) {
    const thList = await fetchBpsVariableYears(domain, varId);
    if (thList.length > 0) {
      if (!json) {
        const selectedMap = new Map<string, BpsYearEntry>();
        for (const dy of desiredYears) {
          const matchEntry = thList.find((t) => t.label === dy);
          if (matchEntry) selectedMap.set(matchEntry.th_id, matchEntry);
        }
        // Also include latest 12 available years for context & full historical continuity
        for (const t of thList.slice(-12)) {
          selectedMap.set(t.th_id, t);
        }
        const selected = Array.from(selectedMap.values())
          .sort((a, b) => a.yearNum - b.yearNum)
          .slice(-15);

        // Try colon-separated range first (1 request!) if >= 2 years
        if (selected.length >= 2) {
          const rangeParam = `${selected[0].th_id}:${selected[selected.length - 1].th_id}`;
          const rangedJson = await fetchSingleDataEndpoint(domain, varId, rangeParam);
          if (rangedJson) {
            json = rangedJson;
          }
        }

        // If range call didn't return data, fetch individual years in small batches (2 at a time)
        if (!json) {
          const perYearPayloads: any[] = [];
          for (let i = 0; i < selected.length; i += 2) {
            const batch = selected.slice(i, i + 2);
            const batchRes = await Promise.all(
              batch.map((entry) => fetchSingleDataEndpoint(domain, varId, entry.th_id))
            );
            perYearPayloads.push(...batchRes);
          }
          json = mergeDynamicPayloads(perYearPayloads);
        }
      } else {
        // Full fetch succeeded, fetch any missing desired years that exist in model/th
        const missingEntries = missingDesiredYears
          .map((y) => thList.find((t) => t.label === y))
          .filter((x): x is BpsYearEntry => Boolean(x))
          .slice(0, 12);
        if (missingEntries.length > 0) {
          const extraPayloads: any[] = [json];
          for (let i = 0; i < missingEntries.length; i += 2) {
            const batch = missingEntries.slice(i, i + 2);
            const resBatch = await Promise.all(
              batch.map((entry) => fetchSingleDataEndpoint(domain, varId, entry.th_id))
            );
            extraPayloads.push(...resBatch);
          }
          json = mergeDynamicPayloads(extraPayloads);
        }
      }
    }
  }

  if (!json || !hasUsableDynamicPayload(json)) {
    return null;
  }

  const varArr: any[] = Array.isArray(json.var) ? json.var : [];
  const primaryVar = varArr[0] || {};
  const varVal = String(primaryVar.val ?? varId);

  const vervars: { val: string; label: string }[] = Array.isArray(json.vervar)
    ? json.vervar.map((v: any) => ({
        val: String(v?.val ?? ''),
        label: stripHtmlClean(v?.label || ''),
      }))
    : [];

  const turvars: { val: string; label: string }[] =
    Array.isArray(json.turvar) && json.turvar.length > 0
      ? json.turvar.map((t: any) => ({
          val: String(t?.val ?? '0'),
          label: stripHtmlClean(t?.label || ''),
        }))
      : [{ val: '0', label: 'Tidak Ada' }];

  const tahuns: { val: string; label: string; yearNum: number }[] = Array.isArray(json.tahun)
    ? json.tahun
        .map((th: any) => {
          const label = stripHtmlClean(th?.label || '');
          const yearMatch = label.match(/\b(19|20)\d{2}\b/);
          const yearStr = yearMatch ? yearMatch[0] : label;
          return {
            val: String(th?.val ?? ''),
            label: yearStr,
            yearNum: parseInt(yearStr, 10) || 0,
          };
        })
        .sort((a: { yearNum: number }, b: { yearNum: number }) => a.yearNum - b.yearNum)
    : [];

  const turtahuns: { val: string; label: string }[] =
    Array.isArray(json.turtahun) && json.turtahun.length > 0
      ? json.turtahun.map((tt: any) => ({
          val: String(tt?.val ?? '0'),
          label: stripHtmlClean(tt?.label || 'Tahunan'),
        }))
      : [{ val: '0', label: 'Tahunan' }];

  const datacontent: Record<string, unknown> =
    json.datacontent && typeof json.datacontent === 'object' ? json.datacontent : {};

  // Helper to lookup composite key in BPS datacontent
  const lookupCell = (vv: string, tv: string, th: string, tt: string): number | null => {
    const candidates = [
      `${vv}${varVal}${tv}${th}${tt}`,
      `${vv}${varVal}${th}${tt}`,
      `${vv}${varVal}${tv}${th}`,
      `${vv}${varVal}${tv}${th}0`,
      `${vv}${varVal}0${th}${tt}`,
    ];
    for (const k of candidates) {
      if (Object.prototype.hasOwnProperty.call(datacontent, k)) {
        const parsed = parseBpsNumericValue(datacontent[k]);
        if (parsed !== null) return parsed;
      }
    }
    return null;
  };

  // Prefer annual/total turtahun when multiple sub-periods exist in a year, otherwise latest non-null sub-period
  const pickBestPeriodForYear = (
    vv: string,
    tv: string,
    thVal: string
  ): { value: number; periodLabel: string } | null => {
    const annualCandidate = turtahuns.find((tt) =>
      /tahunan|jumlah|total|setahun|tidak ada/i.test(tt.label)
    );
    if (annualCandidate) {
      const val = lookupCell(vv, tv, thVal, annualCandidate.val);
      if (val !== null) {
        return {
          value: val,
          periodLabel: annualCandidate.label === 'Tidak Ada' ? 'Tahunan' : annualCandidate.label,
        };
      }
    }
    for (let i = turtahuns.length - 1; i >= 0; i--) {
      const tt = turtahuns[i];
      const val = lookupCell(vv, tv, thVal, tt.val);
      if (val !== null) {
        return {
          value: val,
          periodLabel: tt.label === 'Tidak Ada' ? 'Tahunan' : tt.label,
        };
      }
    }
    return null;
  };

  const rows: BpsDecodedRow[] = [];
  for (const vv of vervars) {
    for (const tv of turvars) {
      const years: string[] = [];
      const values: number[] = [];
      let targetYearValue: number | null = null;
      let targetYearPeriod = 'Tahunan';

      for (const th of tahuns) {
        const found = pickBestPeriodForYear(vv.val, tv.val, th.val);
        if (found !== null) {
          years.push(th.label);
          values.push(Number(found.value.toFixed(2)));
          if (th.label === targetYear) {
            targetYearValue = Number(found.value.toFixed(2));
            targetYearPeriod = found.periodLabel;
          }
        }
      }

      if (years.length > 0) {
        rows.push({
          vervar_id: vv.val,
          vervar_label: vv.label,
          turvar_id: tv.val,
          turvar_label: tv.label === 'Tidak Ada' ? '' : tv.label,
          years,
          values,
          latest_year: years[years.length - 1],
          latest_value: values[values.length - 1],
          target_year_value: targetYearValue,
          target_year_period: targetYearPeriod,
        });
      }
    }
  }

  if (rows.length === 0 && Object.keys(datacontent).length > 0) {
    console.warn(
      `[BPS WebAPI] Decoded 0 rows for domain=${domain} var=${varId} despite ${
        Object.keys(datacontent).length
      } datacontent keys. Sample keys: ${Object.keys(datacontent).slice(0, 3).join(', ')}`
    );
  }

  const availableYears = Array.from(new Set(tahuns.map((t) => t.label).filter(Boolean)));
  const targetYearAvailable =
    availableYears.includes(targetYear) && rows.some((r) => r.target_year_value !== null);

  return {
    domain,
    var_id: varVal,
    title: stripHtmlClean(primaryVar.label || ''),
    unit: stripHtmlClean(primaryVar.unit || ''),
    subject: stripHtmlClean(primaryVar.subj || ''),
    definition: stripHtmlClean(primaryVar.def || '').slice(0, 500),
    note: stripHtmlClean(primaryVar.note || '').slice(0, 400),
    vervar_header: stripHtmlClean(json.labelvervar || 'Kategori / Wilayah'),
    available_years: availableYears,
    target_year: targetYear,
    target_year_available: targetYearAvailable,
    portal_url: portal.portalUrl,
    rows,
  };
}

export interface BpsDirectMatch {
  region_code: string;
  value: number | null;
  matched_year: string;
  period: string;
  unit: string;
  source_reference: string;
  source_url: string;
  evidence_snippet: string;
  target_year_available: boolean;
  latest_available_year: string;
  latest_available_value: string;
  historical_years: string[];
  historical_values: number[];
  yearly_values: Record<string, number>;
  table_title?: string;
  turvar_label?: string;
  definition: string;
  var_id?: string;
}

export interface BpsEvidenceChunk {
  title: string;
  url: string;
  snippet: string;
  host: string;
}

function normalizeTextForMatch(str: string): string {
  return str
    .toLowerCase()
    .replace(/^(kabupaten|kota|provinsi|kab\.?|prov\.?)\s+/i, '')
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractUnitFromTurvarLabel(turvarLabel: string, fallbackUnit: string): string {
  if (fallbackUnit && fallbackUnit !== '-') return fallbackUnit;
  const match = turvarLabel.match(/\(([^)]+)\)/);
  if (match && match[1]) {
    const raw = match[1].trim();
    if (raw === '%') return 'persen';
    return raw;
  }
  return fallbackUnit || '';
}

function buildBpsSearchKeywords(indicatorName: string, customKeyword = ''): string[] {
  const customClean = customKeyword.replace(/\s+/g, ' ').trim();
  const effectiveSource = customClean || indicatorName;
  const lower = effectiveSource.toLowerCase();
  const core = effectiveSource.replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
  const dbCore = indicatorName.replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
  const candidates: string[] = [];

  if (customClean) {
    candidates.push(customClean);
  }

  if (lower.includes('garis kemiskinan')) {
    candidates.push('Garis Kemiskinan', 'Kemiskinan');
  } else if (lower.includes('kedalaman') || /\bp1\b/.test(lower)) {
    candidates.push('Kedalaman Kemiskinan', 'Kemiskinan');
  } else if (lower.includes('keparahan') || /\bp2\b/.test(lower)) {
    candidates.push('Keparahan Kemiskinan', 'Kemiskinan');
  } else if (lower.includes('jumlah') && lower.includes('miskin') && !lower.includes('persentase')) {
    candidates.push('Jumlah Penduduk Miskin', 'Kemiskinan');
  } else if (lower.includes('kemiskinan') || lower.includes('penduduk miskin') || /\bp0\b/.test(lower)) {
    candidates.push('Persentase Penduduk Miskin', 'Kemiskinan');
  } else if (lower.includes('pengangguran') || /\btpt\b/.test(lower)) {
    candidates.push('Tingkat Pengangguran Terbuka', 'Pengangguran');
  } else if (lower.includes('partisipasi angkatan kerja') || /\btpak\b/.test(lower)) {
    candidates.push('Tingkat Partisipasi Angkatan Kerja', 'TPAK');
  } else if (lower.includes('pembangunan manusia') || /\bipm\b/.test(lower)) {
    candidates.push('Indeks Pembangunan Manusia', 'IPM');
  } else if (lower.includes('pertumbuhan ekonomi') || lower.includes('laju pertumbuhan')) {
    candidates.push('Laju Pertumbuhan PDRB', 'Pertumbuhan Ekonomi');
  } else if (lower.includes('pdrb')) {
    candidates.push('PDRB', core || 'Produk Domestik Regional Bruto');
  } else if (lower.includes('gini')) {
    candidates.push('Gini Ratio', 'Rasio Gini');
  } else if (lower.includes('inflasi')) {
    candidates.push('Inflasi');
  } else if (lower.includes('harapan hidup') || /\buhh\b/.test(lower)) {
    candidates.push('Umur Harapan Hidup', 'Harapan Hidup');
  } else if (lower.includes('harapan lama sekolah') || /\bhls\b/.test(lower)) {
    candidates.push('Harapan Lama Sekolah', 'Lama Sekolah');
  } else if (lower.includes('rata-rata lama sekolah') || lower.includes('rata rata lama sekolah') || /\brls\b/.test(lower)) {
    candidates.push('Rata-rata Lama Sekolah', 'Lama Sekolah');
  } else if (lower.includes('pengeluaran per kapita') || lower.includes('pengeluaran perkapita')) {
    candidates.push('Pengeluaran per Kapita');
  }

  if (core && !candidates.some((c) => c.toLowerCase() === core.toLowerCase())) {
    candidates.push(core);
  }
  if (dbCore && !candidates.some((c) => c.toLowerCase() === dbCore.toLowerCase())) {
    candidates.push(dbCore);
  }
  return Array.from(new Set(candidates.map((c) => c.trim()).filter(Boolean))).slice(0, 3);
}

type SemanticMetricProfile =
  | 'poverty_p0'
  | 'poverty_p1'
  | 'poverty_p2'
  | 'poverty_line'
  | 'poverty_count'
  | 'ipm_headline'
  | 'ipm_uhh'
  | 'ipm_hls'
  | 'ipm_rls'
  | 'ipm_expenditure'
  | 'labor_tpt'
  | 'labor_tpak'
  | 'econ_growth'
  | 'gini'
  | 'inflation'
  | 'generic';

function detectSemanticProfile(text: string): SemanticMetricProfile {
  const s = text.toLowerCase();
  if (s.includes('kedalaman') || /\bp1\b/.test(s)) return 'poverty_p1';
  if (s.includes('keparahan') || /\bp2\b/.test(s)) return 'poverty_p2';
  if (s.includes('garis kemiskinan')) return 'poverty_line';
  if (
    (s.includes('jumlah penduduk miskin') ||
      (s.includes('jumlah') && s.includes('miskin') && !s.includes('persentase'))) &&
    !/\bp0\b/.test(s)
  ) {
    return 'poverty_count';
  }
  if (
    s.includes('persentase penduduk miskin') ||
    /\bp0\b/.test(s) ||
    s.includes('penduduk miskin') ||
    s.includes('kemiskinan')
  ) {
    return 'poverty_p0';
  }
  if (s.includes('umur harapan hidup') || s.includes('harapan hidup') || /\buhh\b/.test(s)) {
    return 'ipm_uhh';
  }
  if (s.includes('harapan lama sekolah') || /\bhls\b/.test(s)) return 'ipm_hls';
  if (s.includes('rata-rata lama sekolah') || s.includes('rata rata lama sekolah') || /\brls\b/.test(s)) {
    return 'ipm_rls';
  }
  if (s.includes('pengeluaran per kapita') || s.includes('pengeluaran perkapita')) {
    return 'ipm_expenditure';
  }
  if (s.includes('indeks pembangunan manusia') || /\bipm\b/.test(s)) return 'ipm_headline';
  if (s.includes('tingkat pengangguran terbuka') || /\btpt\b/.test(s) || s.includes('pengangguran')) {
    return 'labor_tpt';
  }
  if (s.includes('partisipasi angkatan kerja') || /\btpak\b/.test(s)) return 'labor_tpak';
  if (s.includes('pertumbuhan ekonomi') || s.includes('laju pertumbuhan')) return 'econ_growth';
  if (s.includes('gini')) return 'gini';
  if (s.includes('inflasi')) return 'inflation';
  return 'generic';
}

/**
 * Strict semantic compatibility gate between requested indicator and candidate BPS table title / label.
 * Returns true if the candidate is a DIFFERENT metric (e.g., P1/P2/Garis Kemiskinan/Jumlah when P0 is requested).
 */
function hasHardMetricMismatch(indicatorName: string, candidateText: string, customKeyword = ''): boolean {
  const combinedInd = `${indicatorName} ${customKeyword}`.toLowerCase();
  const cand = candidateText.toLowerCase();
  const customProf = customKeyword ? detectSemanticProfile(customKeyword) : 'generic';
  const targetProfile =
    customProf !== 'generic' ? customProf : detectSemanticProfile(indicatorName);

  // Reject specialized subset tables unless explicitly requested by user in DB name or customKeyword
  const nicheSubsets = [
    'daerah tertinggal',
    'kabupaten tertinggal',
    'ekstrem',
    'stunting',
    'gender',
    'pemberdayaan gender',
    'kelompok umur',
    'menurut pendidikan',
    'menurut lapangan usaha',
    'menurut jenis kelamin',
    'menurut golongan pengeluaran',
  ];
  for (const niche of nicheSubsets) {
    if (cand.includes(niche) && !combinedInd.includes(niche)) {
      return true;
    }
  }

  // Poverty family strict mutual exclusion (P0 vs P1 vs P2 vs Garis Kemiskinan vs Jumlah Penduduk Miskin)
  const candIsP1 = cand.includes('kedalaman') || /\bp1\b/.test(cand);
  const candIsP2 = cand.includes('keparahan') || /\bp2\b/.test(cand);
  const candIsLine = cand.includes('garis kemiskinan') || cand.includes('rupiah/kapita');
  const candIsCount =
    (cand.includes('jumlah penduduk miskin') ||
      cand.includes('ribu jiwa') ||
      cand.includes('juta jiwa')) &&
    !cand.includes('persentase');
  const candIsP0 = cand.includes('persentase penduduk miskin') || /\bp0\b/.test(cand);

  if (targetProfile === 'poverty_p0') {
    if (candIsP1 || candIsP2 || candIsLine || candIsCount) return true;
  } else if (targetProfile === 'poverty_p1') {
    if (candIsP0 || candIsP2 || candIsLine || candIsCount) return true;
  } else if (targetProfile === 'poverty_p2') {
    if (candIsP0 || candIsP1 || candIsLine || candIsCount) return true;
  } else if (targetProfile === 'poverty_line') {
    if (candIsP0 || candIsP1 || candIsP2 || candIsCount) return true;
  } else if (targetProfile === 'poverty_count') {
    if (candIsP0 || candIsP1 || candIsP2 || candIsLine) return true;
  }

  // IPM vs IPM sub-components / growth rate
  if (targetProfile === 'ipm_headline') {
    if (
      cand.includes('umur harapan hidup') ||
      cand.includes('harapan lama sekolah') ||
      cand.includes('rata-rata lama sekolah') ||
      cand.includes('rata rata lama sekolah') ||
      cand.includes('pengeluaran per kapita') ||
      cand.includes('pertumbuhan ipm') ||
      cand.includes('pertumbuhan indeks pembangunan')
    ) {
      return true;
    }
  }

  // Labor: TPT (%) vs TPAK (%) vs counts
  if (targetProfile === 'labor_tpt') {
    if (
      cand.includes('partisipasi angkatan kerja') ||
      /\btpak\b/.test(cand) ||
      cand.includes('penduduk bekerja') ||
      (cand.includes('jumlah pengangguran') && !cand.includes('tingkat'))
    ) {
      return true;
    }
  } else if (targetProfile === 'labor_tpak') {
    if (cand.includes('pengangguran') || /\btpt\b/.test(cand)) return true;
  }

  // Economy: Laju Pertumbuhan Ekonomi (%) vs PDRB level / distribution / per capita
  if (targetProfile === 'econ_growth') {
    if (
      cand.includes('distribusi') ||
      cand.includes('per kapita') ||
      cand.includes('perkapita') ||
      (cand.includes('atas dasar harga berlaku') && !cand.includes('laju') && !cand.includes('pertumbuhan')) ||
      (cand.includes('rupiah') && !cand.includes('laju') && !cand.includes('pertumbuhan'))
    ) {
      return true;
    }
  }

  // Gini vs poverty/expenditure
  if (targetProfile === 'gini') {
    if (!cand.includes('gini')) return true;
  }

  // Inflation vs raw CPI (IHK)
  if (targetProfile === 'inflation') {
    if (cand.includes('indeks harga konsumen') && !cand.includes('inflasi')) return true;
  }

  return false;
}

function scoreVariableTitleMatch(
  indicatorName: string,
  candidateTitle: string,
  domain = '',
  customKeyword = ''
): number {
  if (hasHardMetricMismatch(indicatorName, candidateTitle, customKeyword)) {
    return -100;
  }

  const candLower = normalizeTextForMatch(candidateTitle);
  if (!candLower) return 0;

  const tokenScore = (sourceStr: string) => {
    const toks = normalizeTextForMatch(sourceStr)
      .split(' ')
      .filter((t) => t.length >= 2 && !['dan', 'yang', 'atau', 'dari', 'untuk', 'tahun'].includes(t));
    if (toks.length === 0) return 0;
    let hits = 0;
    for (const tok of toks) {
      if (candLower.includes(tok)) hits++;
    }
    return hits / toks.length;
  };

  const baseScore = tokenScore(indicatorName);
  const customScore = customKeyword.trim() ? tokenScore(customKeyword) + 0.15 : 0;
  let score = Math.max(baseScore, customScore);

  const indLower = `${indicatorName} ${customKeyword}`.toLowerCase();
  const customProf = customKeyword ? detectSemanticProfile(customKeyword) : 'generic';
  const targetProfile =
    customProf !== 'generic' ? customProf : detectSemanticProfile(indicatorName);

  // Multi-column BPS parent tables (e.g., "Kemiskinan Menurut Kabupaten/Kota" holds P0, Garis, Jumlah, P1, P2)
  // Allowed ONLY because hasHardMetricMismatch already rejected single-metric P1/P2/Garis/Jumlah titles!
  if (
    targetProfile.startsWith('poverty_') &&
    (candLower.includes('kemiskinan') || candLower.includes('penduduk miskin'))
  ) {
    score = Math.max(score, 0.65);
    if (targetProfile === 'poverty_p0' && (candLower.includes('persentase') || /\bp0\b/.test(candLower))) {
      score += 0.35;
    }
  }
  if (targetProfile === 'labor_tpt' && candLower.includes('pengangguran')) {
    score = Math.max(score, 0.65);
    if (candLower.includes('tingkat pengangguran terbuka') || /\btpt\b/.test(candLower)) {
      score += 0.3;
    }
  }
  if (
    targetProfile === 'ipm_headline' &&
    (candLower.includes('indeks pembangunan manusia') || /\bipm\b/.test(candLower))
  ) {
    score = Math.max(score, 0.75);
  }
  if (targetProfile === 'gini' && candLower.includes('gini')) {
    score = Math.max(score, 0.8);
  }
  if (
    targetProfile === 'econ_growth' &&
    (candLower.includes('laju pertumbuhan') || candLower.includes('pertumbuhan ekonomi'))
  ) {
    score = Math.max(score, 0.75);
  }

  if (indLower.includes('persentase') && candLower.includes('persentase')) score += 0.2;

  // Domain-aware table granularity preference:
  // - Domain 0000 (National): prefer "Menurut Provinsi" / "Menurut Daerah" (which hold official INDONESIA aggregate!) over 514-district tables
  // - Domain 6100 (Province): prefer "Menurut Kabupaten/Kota" (covers all 14 districts + Prov. Kalbar in one table!)
  if (domain === '0000') {
    if (candLower.includes('provinsi') || candLower.includes('menurut daerah')) score += 0.25;
    if (candLower.includes('kabupaten') || candLower.includes('kota')) score -= 0.15;
  } else {
    if (candLower.includes('kabupaten') || candLower.includes('kota')) score += 0.2;
  }

  return score;
}

function scoreTurvarForIndicator(indicatorName: string, labelText: string): number {
  const ind = indicatorName.toLowerCase();
  const rawTv = labelText.trim();
  const tv = rawTv.toLowerCase();
  if (!tv || tv === 'tidak ada') return 0.1;

  // Strictly reject mismatched metric rows/columns (e.g., P1/P2/Garis Kemiskinan/Jumlah Penduduk Miskin when requesting P0)
  if (hasHardMetricMismatch(indicatorName, rawTv)) {
    return -20;
  }

  let score = 0;
  const targetProfile = detectSemanticProfile(indicatorName);

  // Pure aggregate breakdown labels (e.g., #192 "Jumlah", #184 "Kota+Desa", "Perkotaan+Perdesaan", "Total")
  // MUST be strongly preferred over disaggregated slices ("Perkotaan", "Perdesaan", "Kota", "Desa", "Laki-laki", "Perempuan")
  const isPureAggregate =
    /^(jumlah|total|semua|umum|nasional|indonesia)$/i.test(tv) ||
    /kota\s*\+\s*desa|perkotaan\s*\+\s*perdesaan|laki[\s\-]*laki\s*\+\s*perempuan/i.test(tv);
  const isDisaggregatedSlice =
    /^(perkotaan|perdesaan|kota|desa|laki[\s\-]*laki|perempuan)$/i.test(tv);

  if (isPureAggregate) {
    score += 4;
  } else if (isDisaggregatedSlice && !ind.includes(tv)) {
    score -= 2;
  }

  // Poverty multi-column / multi-row metric disambiguation (e.g., BPS Kalbar var #40 & #284)
  if (targetProfile === 'poverty_p0') {
    if (tv.includes('persentase') || tv.includes('(%)') || tv.includes('persen') || /\bp0\b/.test(tv)) {
      score += 6;
    }
    if (tv.includes('garis kemiskinan') || tv.includes('rupiah')) score -= 10;
    if ((tv.includes('jumlah penduduk') || tv.includes('jiwa')) && !tv.includes('persentase')) {
      score -= 10;
    }
    if (tv.includes('kedalaman') || /\bp1\b/.test(tv)) score -= 10;
    if (tv.includes('keparahan') || /\bp2\b/.test(tv)) score -= 10;
  } else if (targetProfile === 'poverty_line') {
    if (tv.includes('garis kemiskinan')) score += 6;
    else if (!isPureAggregate) score -= 4;
  } else if (targetProfile === 'poverty_p1') {
    if (tv.includes('kedalaman') || /\bp1\b/.test(tv)) score += 6;
    else if (!isPureAggregate) score -= 4;
  } else if (targetProfile === 'poverty_p2') {
    if (tv.includes('keparahan') || /\bp2\b/.test(tv)) score += 6;
    else if (!isPureAggregate) score -= 4;
  } else if (targetProfile === 'poverty_count') {
    if (tv.includes('jumlah') || tv.includes('jiwa')) score += 6;
    else if (!isPureAggregate) score -= 4;
  }

  // General token overlap
  const indTokens = normalizeTextForMatch(indicatorName)
    .split(' ')
    .filter((t) => t.length >= 3);
  for (const tok of indTokens) {
    if (tv.includes(tok)) score += 1;
  }

  return score;
}

function matchRegionRowInTable(
  regionCode: string,
  regionName: string,
  rows: BpsDecodedRow[],
  tableDomain: string,
  indicatorName = '',
  vervarHeader = '',
  tableTitle = ''
): BpsDecodedRow | null {
  if (hasHardMetricMismatch(indicatorName, tableTitle)) {
    return null;
  }

  const normRegion = normalizeTextForMatch(regionName);

  const pickBestRow = (candidates: BpsDecodedRow[], scoreBothLabels = false): BpsDecodedRow | null => {
    if (candidates.length === 0) return null;
    const scored = candidates
      .map((r) => ({
        row: r,
        score: scoreTurvarForIndicator(
          indicatorName,
          scoreBothLabels ? `${r.vervar_label} ${r.turvar_label}` : r.turvar_label
        ),
      }))
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        const targetDiff =
          (b.row.target_year_value !== null ? 1 : 0) - (a.row.target_year_value !== null ? 1 : 0);
        if (targetDiff !== 0) return targetDiff;
        return b.row.years.length - a.row.years.length;
      });
    // Reject explicitly mismatched metrics or disaggregated-only mismatches (negative score)
    if (scored[0].score < 0) return null;
    return scored[0].row;
  };

  // 1) Direct label match on vervar (e.g., "Kapuas Hulu" in Kalbar #40, or "INDONESIA" in National #192)
  const exactRegionRows = rows.filter((r) => {
    const normVervar = normalizeTextForMatch(r.vervar_label);
    if (!normVervar) return false;
    if (regionCode === '0000') {
      return normVervar === 'indonesia' || normVervar === 'nasional' || normVervar.includes('indonesia');
    }
    return normVervar === normRegion || normVervar.includes(normRegion);
  });

  if (exactRegionRows.length > 0) {
    return pickBestRow(exactRegionRows, false);
  }

  // 2) Guarded fallback ONLY for single-region / breakdown tables (NOT multi-region Kabupaten/Kota or Provinsi tables!)
  // This prevents accidentally picking an arbitrary district/province row (like Aceh/Simeulue) as "Nasional (Indonesia)"!
  const headerAndTitle = `${vervarHeader} ${tableTitle}`.toLowerCase();
  const isRegionalListingTable =
    /\b(kabupaten|kab\/kota|kecamatan|provinsi|34 provinsi|38 provinsi)\b/i.test(headerAndTitle) ||
    rows.length > 18;

  if (tableDomain === regionCode && !isRegionalListingTable) {
    // Prefer aggregate total row if rows are Urban/Rural or Gender splits (e.g., #184: Kota, Desa, Kota+Desa)
    const aggregateRows = rows.filter((r) =>
      /kota\s*\+\s*desa|perkotaan\s*\+\s*perdesaan|laki[\s\-]*laki\s*\+\s*perempuan|^(jumlah|total|semua|umum)$/i.test(
        r.vervar_label.trim()
      )
    );
    if (aggregateRows.length > 0) {
      const bestAgg = pickBestRow(aggregateRows, false);
      if (bestAgg) return bestAgg;
    }

    // Otherwise match metric-named rows (e.g., domain 6100 table #284 whose rows ARE metric names!)
    const metricMatched = pickBestRow(rows, true);
    if (metricMatched) return metricMatched;
  }

  return null;
}

/**
 * Queries official BPS Web API v1 (`webapi.bps.go.id`) for structured data & official press releases.
 * Returns both 100%-deterministic direct regional matches AND official BPS evidence chunks.
 */
export async function queryOfficialBpsWebApi(params: {
  indicatorName: string;
  customKeyword?: string;
  targetYear: string;
  targetYears?: string[];
  regions: { code: string; name: string }[];
}): Promise<{
  apiActive: boolean;
  directMatches: Map<string, BpsDirectMatch>;
  evidenceChunks: BpsEvidenceChunk[];
}> {
  const directMatches = new Map<string, BpsDirectMatch>();
  const evidenceChunks: BpsEvidenceChunk[] = [];

  if (!getBpsApiKey()) {
    return { apiActive: false, directMatches, evidenceChunks };
  }

  const { indicatorName, customKeyword = '', targetYear, regions } = params;
  const cleanCustomKw = customKeyword.trim();
  const effectiveMatchName = cleanCustomKw || indicatorName;
  const requestedYears = Array.from(
    new Set(
      (params.targetYears && params.targetYears.length > 0 ? params.targetYears : [targetYear]).filter(
        (y) => /^\d{4}$/.test(y)
      )
    )
  ).sort();
  const primaryTargetYear = requestedYears[requestedYears.length - 1] || targetYear;
  const keywords = buildBpsSearchKeywords(indicatorName, cleanCustomKw);
  const primaryKw = keywords[0] || effectiveMatchName;
  const secondaryKw = keywords[1] || '';
  const tertiaryKw = keywords[2] || '';

  const hasAllRequestedYears = (match?: BpsDirectMatch): boolean => {
    if (!match) return false;
    return requestedYears.every((yr) => typeof match.yearly_values[yr] === 'number');
  };

  // Choose up to 3 strategic BPS domains in priority order (respecting BPS 20-req burst limit!):
  // Domain 6100 (Kalbar) goes FIRST because provincial tables (e.g. #40) cover ALL 14 kab/kota + Kalbar!
  const domainsToQuery: string[] = [];
  const hasKalbarDistrict = regions.some(
    (r) => r.code.startsWith('61') && r.code !== '6100'
  );
  if (regions.some((r) => r.code === '6100') || hasKalbarDistrict) {
    domainsToQuery.push('6100');
  }
  if (regions.some((r) => r.code === '6108') && !domainsToQuery.includes('6108')) {
    domainsToQuery.push('6108');
  }
  if (regions.some((r) => r.code === '0000') && !domainsToQuery.includes('0000')) {
    domainsToQuery.push('0000');
  }
  if (domainsToQuery.length === 0 && regions[0]?.code && isValidBpsDomain(regions[0].code)) {
    domainsToQuery.push(regions[0].code);
  }

  for (const domain of domainsToQuery.slice(0, 3)) {
    const allRequestedVerified = regions.every((reg) =>
      hasAllRequestedYears(directMatches.get(reg.code))
    );
    if (allRequestedVerified) break;

    const portal = getBpsPortalInfo(domain);
    // Query custom/primaryKw, secondaryKw, and optional tertiaryKw in parallel and merge deduplicated variables
    const [varRes1, varRes2, varRes3, indRes, brsRes] = await Promise.all([
      fetchBpsDynamicVariables(domain, primaryKw, 1),
      secondaryKw && secondaryKw.toLowerCase() !== primaryKw.toLowerCase()
        ? fetchBpsDynamicVariables(domain, secondaryKw, 1)
        : Promise.resolve({ items: [] as BpsVariableRecord[], totalPages: 0 }),
      tertiaryKw &&
      tertiaryKw.toLowerCase() !== primaryKw.toLowerCase() &&
      tertiaryKw.toLowerCase() !== secondaryKw.toLowerCase()
        ? fetchBpsDynamicVariables(domain, tertiaryKw, 1)
        : Promise.resolve({ items: [] as BpsVariableRecord[], totalPages: 0 }),
      fetchBpsStrategicIndicators(domain, 1, primaryKw),
      fetchBpsPressReleases(domain, primaryKw, 1),
    ]);

    const mergedVarMap = new Map<string, BpsVariableRecord>();
    for (const v of [...varRes1.items, ...varRes2.items, ...varRes3.items]) {
      if (v.var_id && !mergedVarMap.has(v.var_id)) {
        mergedVarMap.set(v.var_id, v);
      }
    }
    const varItems = Array.from(mergedVarMap.values());

    // 1) Collect official BRS press releases as top-tier official_bps evidence
    for (const brs of brsRes.items.slice(0, 3)) {
      if (brs.abstract || brs.title) {
        evidenceChunks.push({
          title: `[BRS BPS ${domain}] ${brs.title} (${brs.rl_date})`,
          url: brs.pdf_url || portal.portalUrl,
          snippet: `${brs.title} (${brs.rl_date}): ${brs.abstract}`.slice(0, 680),
          host: portal.host,
        });
      }
    }

    // 2) Collect official Strategic Indicators as evidence & potential direct match
    for (const ind of indRes.items.slice(0, 4)) {
      const valNum = parseBpsNumericValue(ind.value);
      const periodYearMatch = `${ind.period} ${ind.title} ${ind.name}`.match(/\b(20\d{2})\b/);
      const indYear = periodYearMatch ? periodYearMatch[1] : '';
      evidenceChunks.push({
        title: `[Indikator Strategis Web API BPS ${domain}] ${ind.title}`,
        url: portal.portalUrl,
        snippet: `${ind.title}: ${ind.value} ${ind.unit} (${ind.period || indYear || 'terbaru'}). Sumber: ${ind.data_source || portal.name}.`,
        host: portal.host,
      });

      if (
        valNum !== null &&
        scoreVariableTitleMatch(indicatorName, ind.title, domain, cleanCustomKw) >=
          (cleanCustomKw ? 0.5 : 0.65) &&
        regions.some((r) => r.code === domain) &&
        !directMatches.has(domain)
      ) {
        const matchesTarget = indYear === primaryTargetYear;
        const yMap: Record<string, number> = {};
        if (indYear) yMap[indYear] = Number(valNum.toFixed(2));
        directMatches.set(domain, {
          region_code: domain,
          value: matchesTarget ? Number(valNum.toFixed(2)) : null,
          matched_year: matchesTarget ? primaryTargetYear : indYear,
          period: ind.period || 'Tahunan',
          unit: ind.unit,
          source_reference: `Web API BPS Resmi · Indikator Strategis #${ind.indicator_id}: ${ind.title} (${portal.host})`,
          source_url: portal.portalUrl,
          evidence_snippet: `[Web API BPS v1 · ${portal.host}] ${ind.title}: ${ind.value} ${ind.unit} (${ind.period || indYear}). Sumber: ${ind.data_source || 'BPS'}.`,
          target_year_available: matchesTarget,
          latest_available_year: indYear,
          latest_available_value: valNum.toFixed(2),
          historical_years: indYear ? [indYear] : [],
          historical_values: indYear ? [Number(valNum.toFixed(2))] : [],
          yearly_values: yMap,
          table_title: ind.title,
          definition: ind.data_source || '',
          var_id: ind.var_id,
        });
      }
    }

    // 3) Pick best matching Dynamic Table (`var_id`) and decode its full `datacontent`!
    const minMatchScore = cleanCustomKw ? 0.3 : 0.45;
    const rankedVars = varItems
      .map((v) => ({
        item: v,
        score: scoreVariableTitleMatch(indicatorName, v.title, domain, cleanCustomKw),
      }))
      .filter((x) => x.score >= minMatchScore)
      .sort((a, b) => b.score - a.score)
      .slice(0, 2);

    for (const { item: bestVar } of rankedVars) {
      const relevantRegionsPending = regions.some((reg) => {
        if (domain === '6100' && !reg.code.startsWith('61')) return false;
        if (domain !== '6100' && reg.code !== domain) return false;
        return !hasAllRequestedYears(directMatches.get(reg.code));
      });
      if (!relevantRegionsPending) break;

      const decoded = await fetchBpsDynamicTableData(
        domain,
        bestVar.var_id,
        primaryTargetYear,
        requestedYears
      );
      if (!decoded || decoded.rows.length === 0) continue;

      const sampleSummary = decoded.rows
        .slice(0, 8)
        .map(
          (r) =>
            `${r.vervar_label}${r.turvar_label ? ` (${r.turvar_label})` : ''}: ${
              r.target_year_value !== null
                ? `${r.target_year_value} (${primaryTargetYear})`
                : `${r.latest_value} (${r.latest_year})`
            }`
        )
        .join('; ');

      evidenceChunks.push({
        title: `[Web API BPS Tabel Dinamis #${decoded.var_id}] ${decoded.title}`,
        url: portal.portalUrl,
        snippet: `${decoded.title} (Satuan: ${decoded.unit || '-'}, Tahun tersedia: ${decoded.available_years.join(', ')}). ${sampleSummary}`.slice(
          0,
          720
        ),
        host: portal.host,
      });

      for (const reg of regions) {
        const existing = directMatches.get(reg.code);
        if (hasAllRequestedYears(existing)) continue;

        const matchedRow = matchRegionRowInTable(
          reg.code,
          reg.name,
          decoded.rows,
          domain,
          effectiveMatchName,
          decoded.vervar_header,
          decoded.title
        );
        if (!matchedRow) continue;

        const resolvedUnit = extractUnitFromTurvarLabel(
          matchedRow.turvar_label || matchedRow.vervar_label,
          decoded.unit
        );
        const turvarNote = matchedRow.turvar_label ? ` [${matchedRow.turvar_label}]` : '';
        const hasTarget = matchedRow.target_year_value !== null;

        const mergedYearly: Record<string, number> = {
          ...(existing?.yearly_values || {}),
        };
        for (let i = 0; i < matchedRow.years.length; i++) {
          const yr = matchedRow.years[i];
          const vl = matchedRow.values[i];
          if (/^\d{4}$/.test(yr) && typeof vl === 'number' && Number.isFinite(vl)) {
            mergedYearly[yr] = vl;
          }
        }
        const sortedYears = Object.keys(mergedYearly).sort();
        const sortedValues = sortedYears.map((y) => mergedYearly[y]);

        const snippet = hasTarget
          ? `[Web API BPS v1 · var_id ${decoded.var_id} · ${portal.host}] ${decoded.title}${turvarNote} — ${matchedRow.vervar_label} (${primaryTargetYear}, ${matchedRow.target_year_period}): ${matchedRow.target_year_value} ${resolvedUnit}. Tahun tersedia: ${sortedYears.join(', ')}.`
          : `[Web API BPS v1 · var_id ${decoded.var_id} · ${portal.host}] ${decoded.title}${turvarNote} — ${matchedRow.vervar_label}: Tahun ${primaryTargetYear} belum tersedia di database BPS. Rilis terakhir ${matchedRow.latest_year}: ${matchedRow.latest_value} ${resolvedUnit}.`;

        directMatches.set(reg.code, {
          region_code: reg.code,
          value: hasTarget ? matchedRow.target_year_value : null,
          matched_year: hasTarget ? primaryTargetYear : matchedRow.latest_year,
          period: matchedRow.target_year_period || 'Tahunan',
          unit: resolvedUnit,
          source_reference: `Web API BPS Resmi · Tabel #${decoded.var_id}: ${decoded.title} (${portal.host})`,
          source_url: portal.portalUrl,
          evidence_snippet: snippet.slice(0, 320),
          target_year_available: hasTarget,
          latest_available_year: sortedYears[sortedYears.length - 1] || matchedRow.latest_year,
          latest_available_value:
            sortedValues.length > 0 ? sortedValues[sortedValues.length - 1].toFixed(2) : '',
          historical_years: sortedYears.slice(-25),
          historical_values: sortedValues.slice(-25),
          yearly_values: mergedYearly,
          table_title: decoded.title,
          turvar_label: matchedRow.turvar_label || '',
          definition: decoded.definition || decoded.note || '',
          var_id: decoded.var_id,
        });
      }
    }
  }

  return {
    apiActive: true,
    directMatches,
    evidenceChunks,
  };
}
