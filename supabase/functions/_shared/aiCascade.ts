export type ExternalProviderId =
  | 'nvidia'
  | 'cerebras'
  | 'groq'
  | 'openrouter'
  | 'mistral'
  | 'sambanova'
  | 'deepseek'
  | 'openai'
  | 'custom';

export interface ExternalProviderConfig {
  id: ExternalProviderId;
  label: string;
  endpoint: string;
  apiKey: string;
  models: string[];
  extraHeaders?: Record<string, string>;
}

export interface GroundingSourceLink {
  title: string;
  url: string;
}

export const DEFAULT_OFFICIAL_SOURCES: GroundingSourceLink[] = [
  {
    title: 'BPS Kabupaten Kapuas Hulu (6108)',
    url: 'https://kapuashulukab.bps.go.id',
  },
  {
    title: 'BPS Provinsi Kalimantan Barat',
    url: 'https://kalbar.bps.go.id',
  },
  {
    title: 'Badan Pusat Statistik Republik Indonesia',
    url: 'https://www.bps.go.id',
  },
];

export function isSafeHttpsEndpoint(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '169.254.169.254' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host.endsWith('.internal') ||
      host.endsWith('.local')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function sanitizeHttpUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function dedupeModels(models: (string | undefined)[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const m of models) {
    const trimmed = m?.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      result.push(trimmed);
    }
  }
  return result;
}

export function clampString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.slice(0, maxLen).trim();
}

export function extractJsonFromText(rawText: string): any {
  const withoutThink = rawText.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const fencedMatch = withoutThink.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : withoutThink;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
  }
  return JSON.parse(candidate);
}

export function sanitizeEditorialCopy(text: unknown, fallback = ''): string {
  if (typeof text !== 'string') return fallback;
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\u2014/g, ', ')
    .replace(/\u2013/g, '-')
    .replace(/\b(Hans Rosling|Richard Feynman|Feynman|McKinsey\s*&\s*Company|McKinsey|Factfulness)\b/gi, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]+([,.;:])/g, '$1')
    .trim();
}

export function cleanEnvSecret(name: string): string {
  return (Deno.env.get(name) || '')
    .trim()
    .replace(/^["'`]+|["'`]+$/g, '')
    .trim();
}

export interface TieredModelStep {
  provider: ExternalProviderConfig;
  model: string;
  tier: 1 | 2 | 3;
}

export function getConfiguredExternalProviderMap(): Map<
  ExternalProviderId,
  ExternalProviderConfig
> {
  const map = new Map<ExternalProviderId, ExternalProviderConfig>();

  // NVIDIA NIM (~40 RPM free, no hard daily token cap)
  const nvidiaKey = cleanEnvSecret('NVIDIA_API_KEY');
  if (nvidiaKey && nvidiaKey !== 'MY_NVIDIA_API_KEY') {
    map.set('nvidia', {
      id: 'nvidia',
      label: 'NVIDIA NIM',
      endpoint: 'https://integrate.api.nvidia.com/v1/chat/completions',
      apiKey: nvidiaKey,
      models: dedupeModels([
        cleanEnvSecret('NVIDIA_MODEL'),
        'deepseek-ai/deepseek-v3.2',
        'qwen/qwen3-235b-a22b',
        'deepseek-ai/deepseek-r1',
        'meta/llama-3.3-70b-instruct',
      ]),
    });
  }

  // Cerebras (1,000,000 tokens/day free, ultra-fast inference)
  const cerebrasKey = cleanEnvSecret('CEREBRAS_API_KEY');
  if (cerebrasKey && cerebrasKey !== 'MY_CEREBRAS_API_KEY') {
    map.set('cerebras', {
      id: 'cerebras',
      label: 'Cerebras',
      endpoint: 'https://api.cerebras.ai/v1/chat/completions',
      apiKey: cerebrasKey,
      models: dedupeModels([
        cleanEnvSecret('CEREBRAS_MODEL'),
        'qwen-3-235b-a22b-instruct-2507',
        'gpt-oss-120b',
        'llama-3.3-70b',
      ]),
    });
  }

  // Groq
  const groqKey = cleanEnvSecret('GROQ_API_KEY');
  if (groqKey && groqKey !== 'MY_GROQ_API_KEY') {
    map.set('groq', {
      id: 'groq',
      label: 'Groq',
      endpoint: 'https://api.groq.com/openai/v1/chat/completions',
      apiKey: groqKey,
      models: dedupeModels([
        cleanEnvSecret('GROQ_MODEL'),
        'moonshotai/kimi-k2-instruct',
        'openai/gpt-oss-120b',
        'llama-3.3-70b-versatile',
        'meta-llama/llama-4-maverick-17b-128e-instruct',
        'qwen/qwen3-32b',
        'openai/gpt-oss-20b',
        'llama-3.1-8b-instant',
      ]),
    });
  }

  // OpenRouter
  const openRouterKey = cleanEnvSecret('OPENROUTER_API_KEY');
  if (openRouterKey && openRouterKey !== 'MY_OPENROUTER_API_KEY') {
    const appUrl = cleanEnvSecret('APP_URL') || 'https://blindspot.kapuashulu.id';
    map.set('openrouter', {
      id: 'openrouter',
      label: 'OpenRouter',
      endpoint: 'https://openrouter.ai/api/v1/chat/completions',
      apiKey: openRouterKey,
      models: dedupeModels([
        cleanEnvSecret('OPENROUTER_MODEL'),
        'deepseek/deepseek-chat-v3-0324:free',
        'qwen/qwen3-235b-a22b:free',
        'meta-llama/llama-3.3-70b-instruct:free',
        'google/gemma-3-27b-it:free',
        'openrouter/free',
      ]),
      extraHeaders: {
        'HTTP-Referer': appUrl,
        'X-Title': 'BLINDSPOT Data Journalism Platform',
      },
    });
  }

  // Mistral AI
  const mistralKey = cleanEnvSecret('MISTRAL_API_KEY');
  if (mistralKey && mistralKey !== 'MY_MISTRAL_API_KEY') {
    map.set('mistral', {
      id: 'mistral',
      label: 'Mistral',
      endpoint: 'https://api.mistral.ai/v1/chat/completions',
      apiKey: mistralKey,
      models: dedupeModels([
        cleanEnvSecret('MISTRAL_MODEL'),
        'mistral-large-latest',
        'mistral-small-latest',
      ]),
    });
  }

  // SambaNova Cloud
  const sambanovaKey = cleanEnvSecret('SAMBANOVA_API_KEY');
  if (sambanovaKey && sambanovaKey !== 'MY_SAMBANOVA_API_KEY') {
    map.set('sambanova', {
      id: 'sambanova',
      label: 'SambaNova',
      endpoint: 'https://api.sambanova.ai/v1/chat/completions',
      apiKey: sambanovaKey,
      models: dedupeModels([
        cleanEnvSecret('SAMBANOVA_MODEL'),
        'DeepSeek-V3-0324',
        'Meta-Llama-3.3-70B-Instruct',
      ]),
    });
  }

  const deepseekKey = cleanEnvSecret('DEEPSEEK_API_KEY');
  if (deepseekKey && deepseekKey !== 'MY_DEEPSEEK_API_KEY') {
    map.set('deepseek', {
      id: 'deepseek',
      label: 'DeepSeek',
      endpoint: 'https://api.deepseek.com/chat/completions',
      apiKey: deepseekKey,
      models: ['deepseek-chat'],
    });
  }

  const openaiKey = cleanEnvSecret('OPENAI_API_KEY');
  if (openaiKey && openaiKey !== 'MY_OPENAI_API_KEY') {
    map.set('openai', {
      id: 'openai',
      label: 'OpenAI',
      endpoint: 'https://api.openai.com/v1/chat/completions',
      apiKey: openaiKey,
      models: ['gpt-4o-mini'],
    });
  }

  const customKey = cleanEnvSecret('EXTERNAL_AI_API_KEY');
  const customBaseUrl = cleanEnvSecret('EXTERNAL_AI_BASE_URL');
  const customModel = cleanEnvSecret('EXTERNAL_AI_MODEL');
  if (customKey && customBaseUrl && customModel && isSafeHttpsEndpoint(customBaseUrl)) {
    const normalizedEndpoint = customBaseUrl.endsWith('/chat/completions')
      ? customBaseUrl
      : `${customBaseUrl.replace(/\/+$/, '')}/chat/completions`;
    map.set('custom', {
      id: 'custom',
      label: 'External AI',
      endpoint: normalizedEndpoint,
      apiKey: customKey,
      models: [customModel],
    });
  }

  return map;
}

export function getConfiguredExternalProviders(): ExternalProviderConfig[] {
  return Array.from(getConfiguredExternalProviderMap().values());
}

/**
 * Builds a strict smartest-first cross-provider execution queue:
 * Tier 1: Flagship reasoning/frontier models across all configured keys (DeepSeek V3.2, Qwen3-235B, DeepSeek-R1, Kimi K2, GPT-OSS-120B, Mistral Large, DeepSeek Direct)
 * Tier 2: Strong 70B / Maverick / Mistral Small workhorses
 * Tier 3: High-quota safety-net models (Gemma 3 27B / Qwen3-32B / GPT-OSS-20B / Llama 8B / openrouter/free)
 */
function buildTieredExternalQueue(
  providerMap: Map<ExternalProviderId, ExternalProviderConfig>
): TieredModelStep[] {
  const queue: TieredModelStep[] = [];
  const seen = new Set<string>();

  const pushIfConfigured = (
    providerId: ExternalProviderId,
    model: string | undefined,
    tier: 1 | 2 | 3
  ) => {
    const trimmed = model?.trim();
    const provider = providerMap.get(providerId);
    if (!provider || !trimmed) return;
    const key = `${providerId}::${trimmed}`;
    if (seen.has(key)) return;
    seen.add(key);
    queue.push({ provider, model: trimmed, tier });
  };

  // Explicit user model overrides first in Tier 1
  pushIfConfigured('nvidia', cleanEnvSecret('NVIDIA_MODEL'), 1);
  pushIfConfigured('cerebras', cleanEnvSecret('CEREBRAS_MODEL'), 1);
  pushIfConfigured('groq', cleanEnvSecret('GROQ_MODEL'), 1);
  pushIfConfigured('openrouter', cleanEnvSecret('OPENROUTER_MODEL'), 1);
  pushIfConfigured('mistral', cleanEnvSecret('MISTRAL_MODEL'), 1);
  pushIfConfigured('sambanova', cleanEnvSecret('SAMBANOVA_MODEL'), 1);
  pushIfConfigured('custom', cleanEnvSecret('EXTERNAL_AI_MODEL'), 1);

  // TIER 1: Flagship Frontier Models across providers
  pushIfConfigured('nvidia', 'deepseek-ai/deepseek-v3.2', 1);
  pushIfConfigured('cerebras', 'qwen-3-235b-a22b-instruct-2507', 1);
  pushIfConfigured('nvidia', 'qwen/qwen3-235b-a22b', 1);
  pushIfConfigured('deepseek', 'deepseek-chat', 1);
  pushIfConfigured('cerebras', 'gpt-oss-120b', 1);
  pushIfConfigured('nvidia', 'deepseek-ai/deepseek-r1', 1);
  pushIfConfigured('groq', 'moonshotai/kimi-k2-instruct', 1);
  pushIfConfigured('groq', 'openai/gpt-oss-120b', 1);
  pushIfConfigured('sambanova', 'DeepSeek-V3-0324', 1);
  pushIfConfigured('mistral', 'mistral-large-latest', 1);
  pushIfConfigured('openrouter', 'deepseek/deepseek-chat-v3-0324:free', 1);
  pushIfConfigured('openrouter', 'qwen/qwen3-235b-a22b:free', 1);
  pushIfConfigured('openai', 'gpt-4o-mini', 1);

  // TIER 2: Strong 70B / Maverick / Mistral Small Workhorses
  pushIfConfigured('groq', 'llama-3.3-70b-versatile', 2);
  pushIfConfigured('nvidia', 'meta/llama-3.3-70b-instruct', 2);
  pushIfConfigured('cerebras', 'llama-3.3-70b', 2);
  pushIfConfigured('groq', 'meta-llama/llama-4-maverick-17b-128e-instruct', 2);
  pushIfConfigured('sambanova', 'Meta-Llama-3.3-70B-Instruct', 2);
  pushIfConfigured('mistral', 'mistral-small-latest', 2);
  pushIfConfigured('openrouter', 'meta-llama/llama-3.3-70b-instruct:free', 2);

  // TIER 3: High-Quota Safety Net
  pushIfConfigured('openrouter', 'google/gemma-3-27b-it:free', 3);
  pushIfConfigured('openrouter', 'openrouter/free', 3);
  pushIfConfigured('groq', 'qwen/qwen3-32b', 3);
  pushIfConfigured('groq', 'openai/gpt-oss-20b', 3);
  pushIfConfigured('groq', 'llama-3.1-8b-instant', 3);

  return queue;
}

async function callSingleExternalModel(
  provider: ExternalProviderConfig,
  model: string,
  systemPrompt: string,
  userPrompt: string,
  temperature = 0.3,
  failureNotes?: string[],
  deadProviders?: Set<ExternalProviderId>
): Promise<{ parsed: any; modelUsed: string } | null> {
  if (deadProviders?.has(provider.id)) return null;

  try {
    const isReasoningModel =
      model.includes('gpt-oss') ||
      model.includes('deepseek-r1') ||
      model.includes('deepseek-v3.2') ||
      model.includes('qwen3') ||
      model.includes('qwen-3') ||
      model.includes('qwq');

    const basePayload: Record<string, unknown> = {
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature,
    };
    if (!isReasoningModel) {
      basePayload.response_format = { type: 'json_object' };
    } else if (model.includes('gpt-oss')) {
      basePayload.reasoning_effort = 'low';
    }

    const response = await fetch(provider.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${provider.apiKey}`,
        ...(provider.extraHeaders || {}),
      },
      body: JSON.stringify(basePayload),
      signal: AbortSignal.timeout(22000),
    });

    if (!response.ok) {
      if ((response.status === 400 || response.status === 422) && !isReasoningModel) {
        const retryRes = await fetch(provider.endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${provider.apiKey}`,
            ...(provider.extraHeaders || {}),
          },
          body: JSON.stringify({
            model,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt },
            ],
            temperature,
          }),
          signal: AbortSignal.timeout(25000),
        });
        if (retryRes.ok) {
          const retryJson: any = await retryRes.json();
          const content = retryJson?.choices?.[0]?.message?.content || '{}';
          const parsed = extractJsonFromText(content);
          return { parsed, modelUsed: model };
        }
      }
      failureNotes?.push(`${provider.label}(${model}):HTTP_${response.status}`);
      if (response.status === 401 || response.status === 403) {
        deadProviders?.add(provider.id);
      }
      return null;
    }

    const data: any = await response.json();
    const content = data?.choices?.[0]?.message?.content || '{}';
    const parsed = extractJsonFromText(content);
    return { parsed, modelUsed: model };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    failureNotes?.push(`${provider.label}(${model}):${msg.slice(0, 32)}`);
    return null;
  }
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatIndoMonthYear(date: Date): string {
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
    'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
  ];
  return `${months[date.getMonth()] || ''} ${date.getFullYear()}`.trim();
}

export async function fetchRecentNewsGrounding(
  topicQuery: string
): Promise<{ promptSnippet: string; links: GroundingSourceLink[] }> {
  const cleanedTopic = topicQuery
    .replace(/[()[\]{}.,:/\\]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90);
  if (!cleanedTopic) return { promptSnippet: '', links: [] };

  // Build 2 focused Indonesian news queries: local Kalbar/Kapuas Hulu + national policy/economy
  const queries = [
    `${cleanedTopic} ("Kapuas Hulu" OR "Kalimantan Barat" OR Kalbar) when:1y`,
    `${cleanedTopic} (Indonesia OR BPS OR ekonomi OR daerah) when:1y`,
  ];

  const nowMs = Date.now();
  const maxAgeMs = 540 * 24 * 60 * 60 * 1000; // Strict freshness window: max ~18 months
  const seenTitles = new Set<string>();
  const collected: {
    title: string;
    source: string;
    dateLabel: string;
    timestamp: number;
    url: string;
  }[] = [];

  await Promise.all(
    queries.map(async (q) => {
      try {
        const rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(
          q
        )}&hl=id&gl=ID&ceid=ID:id`;
        const resp = await fetch(rssUrl, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; BlindspotDataJournalism/1.0)',
            Accept: 'application/rss+xml, application/xml, text/xml',
          },
          signal: AbortSignal.timeout(4500),
        });
        if (!resp.ok) return;
        const xml = await resp.text();
        const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/gi) || [];

        for (const itemXml of itemMatches.slice(0, 8)) {
          const rawTitle = itemXml.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || '';
          const rawLink = itemXml.match(/<link>([\s\S]*?)<\/link>/i)?.[1] || '';
          const rawPubDate = itemXml.match(/<pubDate>([\s\S]*?)<\/pubDate>/i)?.[1] || '';
          const rawSource = itemXml.match(/<source[^>]*>([\s\S]*?)<\/source>/i)?.[1] || '';

          const safeUrl = sanitizeHttpUrl(decodeXmlEntities(rawLink));
          if (!safeUrl) continue;

          const parsedDate = rawPubDate ? new Date(decodeXmlEntities(rawPubDate)) : null;
          const ts = parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.getTime() : 0;
          if (!ts || nowMs - ts > maxAgeMs) continue; // Reject stale/outdated news

          let cleanTitle = decodeXmlEntities(rawTitle);
          const sourceName = decodeXmlEntities(rawSource);
          if (sourceName && cleanTitle.endsWith(` - ${sourceName}`)) {
            cleanTitle = cleanTitle.slice(0, -(sourceName.length + 3)).trim();
          }

          const normKey = cleanTitle.toLowerCase().slice(0, 52);
          if (!cleanTitle || seenTitles.has(normKey)) continue;
          seenTitles.add(normKey);

          collected.push({
            title: cleanTitle.slice(0, 140),
            source: sourceName || 'Media Nasional/Daerah',
            dateLabel: formatIndoMonthYear(parsedDate!),
            timestamp: ts,
            url: safeUrl,
          });
        }
      } catch {
        // Non-blocking: continue even if RSS fetch times out
      }
    })
  );

  if (collected.length === 0) {
    return { promptSnippet: '', links: [] };
  }

  // Sort newest first, prioritize items mentioning Kapuas Hulu / Kalbar
  collected.sort((a, b) => {
    const aLocal = /kapuas hulu|kalbar|kalimantan barat|putussibau|sintang|pontianak/i.test(
      `${a.title} ${a.source}`
    )
      ? 1
      : 0;
    const bLocal = /kapuas hulu|kalbar|kalimantan barat|putussibau|sintang|pontianak/i.test(
      `${b.title} ${b.source}`
    )
      ? 1
      : 0;
    if (aLocal !== bLocal) return bLocal - aLocal;
    return b.timestamp - a.timestamp;
  });

  const topItems = collected.slice(0, 4);
  const promptSnippet = topItems
    .map(
      (item, idx) =>
        `${idx + 1}. [${item.source}, ${item.dateLabel}] ${item.title.slice(0, 110)}`
    )
    .join('\n');

  const links: GroundingSourceLink[] = topItems.slice(0, 3).map((item) => ({
    title: `${item.source} (${item.dateLabel}): ${
      item.title.length > 54 ? `${item.title.slice(0, 51)}...` : item.title
    }`,
    url: item.url,
  }));

  return { promptSnippet, links };
}

function extractGeminiGroundingSources(responseJson: any): GroundingSourceLink[] {
  const chunks = responseJson?.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  const links: GroundingSourceLink[] = [];
  const seen = new Set<string>();

  for (const chunk of chunks) {
    const uri = chunk?.web?.uri;
    const safeUrl = typeof uri === 'string' ? sanitizeHttpUrl(uri) : null;
    const title = chunk?.web?.title || 'Rujukan Berita & Data';
    if (safeUrl && !seen.has(safeUrl)) {
      seen.add(safeUrl);
      links.push({ title, url: safeUrl });
    }
  }
  return links;
}

function mergeUniqueLinks(
  ...groups: GroundingSourceLink[][]
): GroundingSourceLink[] {
  const seen = new Set<string>();
  const merged: GroundingSourceLink[] = [];
  for (const group of groups) {
    for (const item of group) {
      if (item?.url && !seen.has(item.url)) {
        seen.add(item.url);
        merged.push(item);
      }
    }
  }
  return merged;
}

export interface SmartAiCascadeOptions {
  enableWebSearch?: boolean;
  newsTopicQuery?: string;
}

export async function runSmartAiCascade(
  systemPrompt: string,
  userPrompt: string,
  validateParsed: (parsed: any) => boolean,
  temperature = 0.45,
  options?: SmartAiCascadeOptions
): Promise<{ parsed: any; groundingSources: GroundingSourceLink[] }> {
  const enableWebSearch = Boolean(options?.enableWebSearch);
  let newsLinks: GroundingSourceLink[] = [];
  let enrichedUserPrompt = userPrompt;

  if (enableWebSearch && options?.newsTopicQuery) {
    const recentNews = await fetchRecentNewsGrounding(options.newsTopicQuery);
    newsLinks = recentNews.links;
    if (recentNews.promptSnippet) {
      enrichedUserPrompt = `${userPrompt}\n\nBERITA & FENOMENA TERKINI TERVERIFIKASI (18 BULAN TERAKHIR, WAJIB JADIKAN KONTEKS JIKA RELEVAN DAN JANGAN PAKAI BERITA KEDALUWARSA):\n${recentNews.promptSnippet}`;
    }
  }

  const providerMap = getConfiguredExternalProviderMap();
  const tieredQueue = buildTieredExternalQueue(providerMap);
  const geminiKey = cleanEnvSecret('GEMINI_API_KEY');
  const hasGeminiKey = Boolean(geminiKey && geminiKey !== 'MY_GEMINI_API_KEY');

  if (tieredQueue.length === 0 && !hasGeminiKey) {
    throw new Error('NO_AI_KEY_CONFIGURED');
  }

  const failureNotes: string[] = [];
  const deadProviders = new Set<ExternalProviderId>();
  let geminiUnauthorized = false;

  const tryGeminiModelList = async (models: string[], withSearchTool: boolean) => {
    if (!hasGeminiKey || geminiUnauthorized) return null;

    for (const model of models) {
      try {
        const isGemma = model.startsWith('gemma-');
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          model
        )}:generateContent?key=${encodeURIComponent(geminiKey)}`;

        const payload: Record<string, unknown> = isGemma
          ? {
              contents: [
                {
                  role: 'user',
                  parts: [
                    {
                      text: `${systemPrompt}\n\n---\n\n${enrichedUserPrompt}`,
                    },
                  ],
                },
              ],
              generationConfig: { temperature },
            }
          : {
              systemInstruction: {
                parts: [{ text: systemPrompt }],
              },
              contents: [
                {
                  role: 'user',
                  parts: [{ text: enrichedUserPrompt }],
                },
              ],
              generationConfig: withSearchTool
                ? { temperature }
                : { temperature, responseMimeType: 'application/json' },
            };

        if (withSearchTool && !isGemma) {
          payload.tools = [{ google_search: {} }];
        }

        const resp = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(22000),
        });

        if (!resp.ok) {
          failureNotes.push(`Gemini(${model}):HTTP_${resp.status}`);
          if (resp.status === 401 || resp.status === 403) {
            geminiUnauthorized = true;
            break;
          }
          continue;
        }
        const json: any = await resp.json();
        const rawText =
          json?.candidates?.[0]?.content?.parts
            ?.map((p: any) => p?.text || '')
            .join('\n') || '{}';
        const parsed = extractJsonFromText(rawText);
        if (parsed && validateParsed(parsed)) {
          const geminiLinks = extractGeminiGroundingSources(json);
          return {
            parsed,
            groundingSources: mergeUniqueLinks(geminiLinks, newsLinks),
          };
        }
        failureNotes.push(`Gemini(${model}):INVALID_JSON`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        failureNotes.push(`Gemini(${model}):${msg.slice(0, 32)}`);
      }
    }
    return null;
  };

  const runTier = async (tier: 1 | 2 | 3) => {
    const steps = tieredQueue.filter((s) => s.tier === tier);
    for (const step of steps) {
      const res = await callSingleExternalModel(
        step.provider,
        step.model,
        systemPrompt,
        enrichedUserPrompt,
        temperature,
        failureNotes,
        deadProviders
      );
      if (res && validateParsed(res.parsed)) {
        return { parsed: res.parsed, groundingSources: newsLinks };
      }
      if (res) {
        failureNotes.push(`${step.provider.label}(${step.model}):INVALID_JSON`);
      }
    }
    return null;
  };

  // TIER 0: Live Web-Grounded Frontier Gemini (when web search is enabled)
  if (enableWebSearch && hasGeminiKey) {
    const groundedResult = await tryGeminiModelList(
      ['gemini-4-hydrogen', 'gemini-2.5-flash'],
      true
    );
    if (groundedResult) return groundedResult;
  }

  // TIER 1: Smartest Flagship Models across configured providers (DeepSeek V3.2, Qwen3-235B, R1, GPT-OSS-120B, Kimi K2, Mistral Large)
  const tier1Result = await runTier(1);
  if (tier1Result) return tier1Result;

  // Ungrounded Frontier Gemini (in case Google Search grounding hit separate tool quota or web search was disabled)
  if (hasGeminiKey) {
    const frontierGemini = await tryGeminiModelList(
      ['gemini-4-hydrogen', 'gemini-2.5-flash'],
      false
    );
    if (frontierGemini) return frontierGemini;
  }

  // TIER 2: Strong Mid-Tier Workhorses (Llama 3.3 70B / Llama 4 Maverick / Mistral Small / Flash-Lite)
  const tier2Result = await runTier(2);
  if (tier2Result) return tier2Result;

  if (hasGeminiKey) {
    const liteGemini = await tryGeminiModelList(
      ['gemini-2.5-flash-lite', 'gemini-3.5-flash-lite'],
      false
    );
    if (liteGemini) return liteGemini;
  }

  // TIER 3: High-Quota Safety Net (Gemma 3 27B / OpenRouter Auto-Free / Qwen3-32B / GPT-OSS-20B / Llama 8B)
  if (hasGeminiKey) {
    const gemmaSafety = await tryGeminiModelList(['gemma-3-27b-it'], false);
    if (gemmaSafety) return gemmaSafety;
  }

  const tier3Result = await runTier(3);
  if (tier3Result) return tier3Result;

  throw new Error(
    `ALL_AI_MODELS_UNAVAILABLE${failureNotes.length > 0 ? `:${failureNotes.slice(0, 6).join(',')}` : ''}`
  );
}
