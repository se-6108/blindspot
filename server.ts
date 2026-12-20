import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import {
  getBpsApiKey,
  getBpsPortalInfo,
  isValidBpsDomain,
  isValidBpsVarId,
  fetchBpsStrategicIndicators,
  fetchBpsDynamicVariables,
  fetchBpsPressReleases,
  fetchBpsDynamicTableData,
  queryOfficialBpsWebApi,
} from './bpsWebApi.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type ExternalProviderId =
  | 'nvidia'
  | 'cerebras'
  | 'groq'
  | 'openrouter'
  | 'mistral'
  | 'sambanova'
  | 'deepseek'
  | 'openai'
  | 'custom';

interface ExternalProviderConfig {
  id: ExternalProviderId;
  label: string;
  endpoint: string;
  apiKey: string;
  models: string[];
  extraHeaders?: Record<string, string>;
}

interface GroundingSourceLink {
  title: string;
  url: string;
}

const DEFAULT_OFFICIAL_SOURCES: GroundingSourceLink[] = [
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

function isSafeHttpsEndpoint(rawUrl: string): boolean {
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

interface TieredModelStep {
  provider: ExternalProviderConfig;
  model: string;
  tier: 1 | 2 | 3;
}

function getConfiguredExternalProviderMap(): Map<
  ExternalProviderId,
  ExternalProviderConfig
> {
  dotenv.config({ override: true });
  const map = new Map<ExternalProviderId, ExternalProviderConfig>();

  const nvidiaKey = process.env.NVIDIA_API_KEY?.trim();
  if (nvidiaKey && nvidiaKey !== 'MY_NVIDIA_API_KEY') {
    map.set('nvidia', {
      id: 'nvidia',
      label: 'NVIDIA NIM',
      endpoint: 'https://integrate.api.nvidia.com/v1/chat/completions',
      apiKey: nvidiaKey,
      models: dedupeModels([
        process.env.NVIDIA_MODEL,
        'deepseek-ai/deepseek-v3.2',
        'qwen/qwen3-235b-a22b',
        'deepseek-ai/deepseek-r1',
        'meta/llama-3.3-70b-instruct',
      ]),
    });
  }

  const cerebrasKey = process.env.CEREBRAS_API_KEY?.trim();
  if (cerebrasKey && cerebrasKey !== 'MY_CEREBRAS_API_KEY') {
    map.set('cerebras', {
      id: 'cerebras',
      label: 'Cerebras',
      endpoint: 'https://api.cerebras.ai/v1/chat/completions',
      apiKey: cerebrasKey,
      models: dedupeModels([
        process.env.CEREBRAS_MODEL,
        'qwen-3-235b-a22b-instruct-2507',
        'gpt-oss-120b',
        'llama-3.3-70b',
      ]),
    });
  }

  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (groqKey && groqKey !== 'MY_GROQ_API_KEY') {
    map.set('groq', {
      id: 'groq',
      label: 'Groq',
      endpoint: 'https://api.groq.com/openai/v1/chat/completions',
      apiKey: groqKey,
      models: dedupeModels([
        process.env.GROQ_MODEL,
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

  const openRouterKey = process.env.OPENROUTER_API_KEY?.trim();
  if (openRouterKey && openRouterKey !== 'MY_OPENROUTER_API_KEY') {
    const appUrl = process.env.APP_URL?.trim() || 'https://blindspot.kapuashulu.id';
    map.set('openrouter', {
      id: 'openrouter',
      label: 'OpenRouter',
      endpoint: 'https://openrouter.ai/api/v1/chat/completions',
      apiKey: openRouterKey,
      models: dedupeModels([
        process.env.OPENROUTER_MODEL,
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

  const mistralKey = process.env.MISTRAL_API_KEY?.trim();
  if (mistralKey && mistralKey !== 'MY_MISTRAL_API_KEY') {
    map.set('mistral', {
      id: 'mistral',
      label: 'Mistral',
      endpoint: 'https://api.mistral.ai/v1/chat/completions',
      apiKey: mistralKey,
      models: dedupeModels([
        process.env.MISTRAL_MODEL,
        'mistral-large-latest',
        'mistral-small-latest',
      ]),
    });
  }

  const sambanovaKey = process.env.SAMBANOVA_API_KEY?.trim();
  if (sambanovaKey && sambanovaKey !== 'MY_SAMBANOVA_API_KEY') {
    map.set('sambanova', {
      id: 'sambanova',
      label: 'SambaNova',
      endpoint: 'https://api.sambanova.ai/v1/chat/completions',
      apiKey: sambanovaKey,
      models: dedupeModels([
        process.env.SAMBANOVA_MODEL,
        'DeepSeek-V3-0324',
        'Meta-Llama-3.3-70B-Instruct',
      ]),
    });
  }

  const deepseekKey = process.env.DEEPSEEK_API_KEY?.trim();
  if (deepseekKey && deepseekKey !== 'MY_DEEPSEEK_API_KEY') {
    map.set('deepseek', {
      id: 'deepseek',
      label: 'DeepSeek',
      endpoint: 'https://api.deepseek.com/chat/completions',
      apiKey: deepseekKey,
      models: ['deepseek-chat'],
    });
  }

  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  if (openaiKey && openaiKey !== 'MY_OPENAI_API_KEY') {
    map.set('openai', {
      id: 'openai',
      label: 'OpenAI',
      endpoint: 'https://api.openai.com/v1/chat/completions',
      apiKey: openaiKey,
      models: ['gpt-4o-mini'],
    });
  }

  const customKey = process.env.EXTERNAL_AI_API_KEY?.trim();
  const customBaseUrl = process.env.EXTERNAL_AI_BASE_URL?.trim();
  const customModel = process.env.EXTERNAL_AI_MODEL?.trim();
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

  pushIfConfigured('nvidia', process.env.NVIDIA_MODEL, 1);
  pushIfConfigured('cerebras', process.env.CEREBRAS_MODEL, 1);
  pushIfConfigured('groq', process.env.GROQ_MODEL, 1);
  pushIfConfigured('openrouter', process.env.OPENROUTER_MODEL, 1);
  pushIfConfigured('mistral', process.env.MISTRAL_MODEL, 1);
  pushIfConfigured('sambanova', process.env.SAMBANOVA_MODEL, 1);
  pushIfConfigured('custom', process.env.EXTERNAL_AI_MODEL, 1);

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

function getGenAIClient(): GoogleGenAI | null {
  dotenv.config({ override: true });
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function sanitizeHttpUrl(url: string): string | null {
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

function extractGroundingSources(response: any): GroundingSourceLink[] {
  const chunks = response?.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  const links: GroundingSourceLink[] = [];
  const seen = new Set<string>();

  for (const chunk of chunks) {
    const uri = chunk?.web?.uri;
    const safeUrl = typeof uri === 'string' ? sanitizeHttpUrl(uri) : null;
    const title = chunk?.web?.title || 'Rujukan Resmi';
    if (safeUrl && !seen.has(safeUrl)) {
      seen.add(safeUrl);
      links.push({ title, url: safeUrl });
    }
  }
  return links;
}

function extractJsonFromText(rawText: string): any {
  // Strip <think>...</think> blocks emitted by reasoning models like Qwen3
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

function sanitizeEditorialCopy(text: unknown, fallback = ''): string {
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

function clampString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.slice(0, maxLen).trim();
}

async function callSingleExternalModel(
  provider: ExternalProviderConfig,
  model: string,
  systemPrompt: string,
  userPrompt: string,
  temperature = 0.3,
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

    const basePayload: Record<string, any> = {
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
      if (response.status === 401 || response.status === 403) {
        deadProviders?.add(provider.id);
      }
      return null;
    }

    const data: any = await response.json();
    const content = data?.choices?.[0]?.message?.content || '{}';
    const parsed = extractJsonFromText(content);
    return { parsed, modelUsed: model };
  } catch {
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

async function fetchRecentNewsGrounding(
  topicQuery: string
): Promise<{ promptSnippet: string; links: GroundingSourceLink[] }> {
  const cleanedTopic = topicQuery
    .replace(/[()[\]{}.,:/\\]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90);
  if (!cleanedTopic) return { promptSnippet: '', links: [] };

  const queries = [
    `${cleanedTopic} ("Kapuas Hulu" OR "Kalimantan Barat" OR Kalbar) when:1y`,
    `${cleanedTopic} (Indonesia OR BPS OR ekonomi OR daerah) when:1y`,
  ];

  const nowMs = Date.now();
  const maxAgeMs = 540 * 24 * 60 * 60 * 1000; // Strict freshness: last ~18 months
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
          if (!ts || nowMs - ts > maxAgeMs) continue;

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
        // Non-blocking
      }
    })
  );

  if (collected.length === 0) return { promptSnippet: '', links: [] };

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

function extractInteractionTextAndLinks(interaction: any): {
  text: string;
  links: GroundingSourceLink[];
} {
  const textParts: string[] = [];
  const links: GroundingSourceLink[] = [];
  const seen = new Set<string>();

  const collectOutputs = (outputs: any[]) => {
    for (const out of outputs || []) {
      if (out?.type === 'text' && typeof out.text === 'string') {
        textParts.push(out.text);
        for (const ann of out.annotations || []) {
          if (ann?.type === 'url_citation' && typeof ann.url === 'string') {
            const safeUrl = sanitizeHttpUrl(ann.url);
            if (safeUrl && !seen.has(safeUrl)) {
              seen.add(safeUrl);
              links.push({
                title: ann.title || 'Rujukan Berita & Data',
                url: safeUrl,
              });
            }
          }
        }
      }
    }
  };

  if (Array.isArray(interaction?.steps)) {
    for (const step of interaction.steps) {
      if (step?.type === 'model_output' && Array.isArray(step.outputs)) {
        collectOutputs(step.outputs);
      }
    }
  }
  if (textParts.length === 0 && Array.isArray(interaction?.outputs)) {
    collectOutputs(interaction.outputs);
  }

  return { text: textParts.join('\n'), links };
}

/**
 * Automatically cascades from the smartest configured AI model downward across providers when tokens/rate limits hit.
 * Enriches prompts with live recent Indonesian news context & Gemini Google Search grounding when requested.
 */
async function runSmartAiCascade(
  systemPrompt: string,
  userPrompt: string,
  validateParsed: (parsed: any) => boolean,
  temperature = 0.45,
  options?: { enableWebSearch?: boolean; newsTopicQuery?: string }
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

  const ai = getGenAIClient();
  const providerMap = getConfiguredExternalProviderMap();
  const tieredQueue = buildTieredExternalQueue(providerMap);
  const deadProviders = new Set<ExternalProviderId>();

  const runTier = async (tier: 1 | 2 | 3) => {
    const steps = tieredQueue.filter((s) => s.tier === tier);
    for (const step of steps) {
      const res = await callSingleExternalModel(
        step.provider,
        step.model,
        systemPrompt,
        enrichedUserPrompt,
        temperature,
        deadProviders
      );
      if (res && validateParsed(res.parsed)) {
        return { parsed: res.parsed, groundingSources: newsLinks };
      }
    }
    return null;
  };

  const tryGeminiSdkModels = async (models: string[], withSearchTool: boolean) => {
    if (!ai) return null;
    for (const model of models) {
      const isGemma = model.startsWith('gemma-');
      if (!isGemma) {
        try {
          const interactionPayload: Record<string, any> = {
            model,
            input: enrichedUserPrompt,
            system_instruction: systemPrompt,
            store: false,
          };
          if (withSearchTool) {
            interactionPayload.tools = [{ type: 'google_search' }];
          }
          const interaction = await (ai as any).interactions.create(interactionPayload);
          const { text, links } = extractInteractionTextAndLinks(interaction);
          const parsed = extractJsonFromText(text || '{}');
          if (parsed && validateParsed(parsed)) {
            return {
              parsed,
              groundingSources: mergeUniqueLinks(links, newsLinks),
            };
          }
        } catch {
          // Try generateContent fallback below
        }
      }
      try {
        const config: Record<string, any> = isGemma
          ? { temperature }
          : withSearchTool
          ? { temperature, tools: [{ googleSearch: {} }] }
          : { temperature, responseMimeType: 'application/json' };
        const response = await ai.models.generateContent({
          model,
          contents: `${systemPrompt}\n\n${enrichedUserPrompt}`,
          config,
        });
        const parsed = extractJsonFromText(response.text || '{}');
        if (parsed && validateParsed(parsed)) {
          return {
            parsed,
            groundingSources: mergeUniqueLinks(
              extractGroundingSources(response),
              newsLinks
            ),
          };
        }
      } catch {
        // Try next model
      }
    }
    return null;
  };

  // TIER 0: Live Web-Grounded Frontier Gemini when requested
  if (enableWebSearch && ai) {
    const groundedResult = await tryGeminiSdkModels(['gemini-4-hydrogen'], true);
    if (groundedResult) return groundedResult;
  }

  // TIER 1: Smartest Flagship Models across configured external providers
  const tier1Result = await runTier(1);
  if (tier1Result) return tier1Result;

  // Ungrounded Frontier Gemini fallback
  if (ai) {
    const frontierGemini = await tryGeminiSdkModels(['gemini-4-hydrogen'], false);
    if (frontierGemini) return frontierGemini;
  }

  // TIER 2: Strong 70B / Maverick / Mistral Small Workhorses
  const tier2Result = await runTier(2);
  if (tier2Result) return tier2Result;

  if (ai) {
    const liteGemini = await tryGeminiSdkModels(['gemini-3.5-flash-lite'], false);
    if (liteGemini) return liteGemini;
  }

  // TIER 3: High-Quota Safety Net (Gemma 3 27B / OpenRouter Free / Qwen3-32B / GPT-OSS-20B / Llama 8B)
  if (ai) {
    const gemmaSafety = await tryGeminiSdkModels(['gemma-3-27b-it'], false);
    if (gemmaSafety) return gemmaSafety;
  }

  const tier3Result = await runTier(3);
  if (tier3Result) return tier3Result;

  throw new Error('ALL_AI_MODELS_UNAVAILABLE');
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '2mb' }));

  // 1. AI Chart & Regional Comparison Analyzer (Automatic Smart-to-Fallback Model Cascade)
  app.post('/api/ai/analyze-chart', async (req, res) => {
    const body = req.body || {};
    const contextType = clampString(body.contextType, 64) || 'indicator_detail';
    const title = clampString(body.title, 220);
    const subtitle = clampString(body.subtitle, 220);
    const unit = clampString(body.unit, 80);
    const directionSemantics: 'higher_is_better' | 'lower_is_better' | 'neutral' =
      body.directionSemantics === 'lower_is_better'
        ? 'lower_is_better'
        : body.directionSemantics === 'neutral'
        ? 'neutral'
        : 'higher_is_better';
    const seriesSummary = clampString(body.seriesSummary, 1800);
    const selectedYear = clampString(body.selectedYear, 32);
    const correlationValue =
      typeof body.correlationValue === 'number' && !Number.isNaN(body.correlationValue)
        ? body.correlationValue
        : null;
    const regionsSummary = clampString(body.regionsSummary, 2800);
    const officialNotes = clampString(body.officialNotes, 400);

    if (!title) {
      res.status(400).json({
        success: false,
        error: 'Judul indikator tidak boleh kosong.',
      });
      return;
    }

    const currentDateLabel = new Date().toLocaleDateString('id-ID', {
      month: 'long',
      year: 'numeric',
    });

    const systemPrompt = `Anda adalah jurnalis data investigatif dan analis kebijakan publik daerah yang tajam untuk platform BLINDSPOT Kabupaten Kapuas Hulu (Kalimantan Barat). Waktu sekarang: ${currentDateLabel}.
Misi Anda: mengubah angka statistik menjadi bacaan yang MENGGUGAH, TAJAM, TIDAK MONOTON, BERBASIS FAKTA EMPIRIS, dan SANGAT TERASA DI KEHIDUPAN NYATA MASYARAKAT Kapuas Hulu dan Kalimantan Barat.

ATURAN KETAT YANG WAJIB DIPATUHI:
1. DILARANG KERAS menyebut nama tokoh, firma konsultan, atau merek kerangka kerja apa pun (JANGAN pernah menulis nama Hans Rosling, Factfulness, Richard Feynman, Feynman, atau McKinsey). Terapkan ketajaman pembongkaran mitos berbasis fakta, bahasa membumi yang terasa langsung di dapur/pasar warga, dan rekomendasi kebijakan tajam secara natural.
2. DILARANG menggunakan tanda em-dash (\u2014). Gunakan koma, titik dua, atau tanda hubung pendek biasa.
3. TAJAM, BUKAN MONOTON (ANTI-KLISÉ):
   - JANGAN memulai dengan kalimat generik birokratis seperti "Data menunjukkan peningkatan...", "Berdasarkan grafik di atas...", atau "Pemerintah daerah perlu meningkatkan...".
   - Langsung sorot paradoks, celah mengejutkan, pergeseran pra-COVID (<=2019) vs pandemi/pasca-COVID (>=2020) jika rentang tahun mencakup periode tersebut, atau divergensi antarwilayah/antarindikator (misalnya ketika dua indikator bergerak berlawanan atau melambat di saat provinsi lain melaju).
   - WAJIB membandingkan posisi Kabupaten Kapuas Hulu terhadap kabupaten/kota pembanding di Kalimantan Barat (seperti Sintang, Melawi, Sanggau, Sekadau, Sambas, Ketapang, Singkawang, atau Pontianak sesuai data), angka rata-rata Provinsi Kalimantan Barat, serta angka Nasional secara proporsional.
4. SANGAT TERASA DI MASYARAKAT (RELATE DENGAN REALITAS WARGA):
   - Terjemahkan angka ke realitas harian warga Kapuas Hulu yang konkret: harga beras, ikan, dan kebutuhan pokok di Pasar Putussibau; biaya angkut jalur darat Lintas Selatan maupun perairan Sungai Kapuas saat musim surut/banjir; nasib pendapatan petani karet, pekebun sawit rakyat, dan nelayan Danau Sentarum; dinamika lintas batas PLBN Badau-Lubok Antu; ongkos berobat/sekolah di kecamatan hulu dan perairan (Semitau, Jongkong, Selimbau, Silat Hilir, Embaloh, Bunut Hilir); atau serapan kerja lulusan SMA/SMK lokal. Jangan keliru menyebut ibu kota kabupaten lain (seperti Nanga Pinoh yang berada di Kabupaten Melawi).
5. KAITKAN DENGAN FENOMENA & BERITA TERKINI (BUKAN BERITA KEDALUWARSA):
   - Gunakan konteks berita dan fenomena aktual 2025-2026 dari daftar berita terkini yang diberikan atau hasil pencarian web terbaru (sebutkan konteks media & bulan/tahun secara wajar di analisis/sitasi bila relevan, misalnya dinamika efisiensi fiskal daerah 2025-2026, fluktuasi harga pangan/komoditas karet-sawit Kalbar terbaru, program Makan Bergizi Gratis/Koperasi Desa, konektivitas jalan Lintas Selatan & perbatasan, atau daya beli kelas menengah/pekerja informal terkini).
   - DILARANG merujuk berita lama/kedaluwarsa (tahun 2020-2023) seolah-olah baru terjadi hari ini.
6. KEBIJAKAN REKOMENDASI VARIATIF & SPESIFIK DOMAIN (ANTI-TEMPLATE):
   - Buat 3 rekomendasi kebijakan Pemda Kabupaten yang BENAR-BENAR BERBEDA sudut intervensinya dan melekat langsung pada akar masalah indikator yang sedang dibahas (BUKAN pola copy-paste yang sama di setiap indikator).
   - Pilih 3 tuas yang paling relevan dengan indikator ini dari ragam instrumen kewenangan APBD Kabupaten: (a) stabilisasi pasok & logistik pangan/TPID & cold-chain ikan air tawar, (b) hilirisasi & tata niaga komoditas lokal (karet, sawit rakyat, madu hutan, tenun, ekowisata Danau Sentarum/Betung Kerihun), (c) perbaikan konektivitas kabupaten & dermaga sungai, (d) layanan kesehatan/pendidikan jemput bola wilayah perairan & insentif nakes/guru pedalaman, (e) link-and-match vokasi lokal, koperasi/BUMDes & perizinan UMKM cepat, (f) efisiensi belanja APBD/PAD & tata kelola perdagangan perbatasan PLBN Badau. Sebutkan OPD spesifik pelaksana (misal Dinkes PP & KB, Disperindagkop UKM, Dinas Pertanian & Pangan, Disnakertrans, Disdikbud, Dinas PUPR, Dinsos P3A, Bappeda) dan lokasi/sasaran nyata.
   - DILARANG mengusulkan megaproyek tidak realistis di luar kewenangan kabupaten (kereta api, MRT, bandara internasional, jalan tol lintas pulau).
7. ATURAN AKURAT & ANTI-REPETISI DTSEN (WAJIB DIPATUHI):
   - Fakta resmi DTSEN (Data Tunggal Sosial dan Ekonomi Nasional, Inpres No. 4 Tahun 2025): DTSEN adalah basis data tunggal hasil integrasi Regsosek (BPS), DTKS (Kemensos), dan P3KE (Kemenko PMK) yang dipadankan dengan NIK/KK Dukcapil dan diperbarui berkala. Isinya mencakup identitas individu & keluarga, kondisi perumahan/sanitasi/aset, pendidikan, pekerjaan, status kepesertaan bansos, serta pemeringkatan kesejahteraan rumah tangga ke dalam Desil 1-10 melalui metode Proxy Means Test (PMT) BPS.
   - DILARANG KERAS menyebut atau menyeret DTSEN untuk indikator ekonomi makro/sektoral yang tidak berkaitan langsung dengan penargetan rumah tangga rentan (seperti Pertumbuhan Ekonomi/PDRB, Inflasi, Nilai Tukar Petani, Produksi Komoditas, Perdagangan, atau Infrastruktur).
   - Bahkan pada indikator kemiskinan/sosial (P0, P1, P2, Garis Kemiskinan, bansos, layanan dasar kelompok rentan), DTSEN TIDAK WAJIB selalu muncul; hanya boleh disebut MAKSIMAL 1 KALI dan HARUS menyebut mekanisme variabel spesifiknya (misal pemadanan keluarga Desil 1-4 untuk menekan exclusion error atau graduasi bansos produktif), DILARANG menempelkan frasa klise "berbasis DTSEN" secara berulang atau asal-asalan.
8. REFERENSI METODOLOGI: Pastikan definisi indikator selaras dengan Metadata Indikator resmi SIRUSA BPS (https://sirusa.web.bps.go.id/metadata/).
9. Kembalikan HANYA objek JSON valid berbahasa Indonesia tanpa markdown di luar JSON.`;

    const userPrompt = `KONTEKS GRAFIK YANG SEDANG DIANALISIS:
- Tipe Visualisasi: ${contextType}
- Judul Grafik / Indikator: ${title}
- Subjudul / Konteks: ${subtitle}
- Satuan: ${unit}
- Arah Interpretasi Kinerja: ${
      directionSemantics === 'lower_is_better'
        ? 'Semakin RENDAH angka ini semakin BAIK (contoh: kemiskinan, pengangguran, ketimpangan, inflasi)'
        : directionSemantics === 'neutral'
        ? 'NETRAL / angka referensi kontekstual (kenaikan atau penurunan tidak otomatis berarti baik atau buruk, contoh: Garis Kemiskinan, Jumlah Penduduk, Kepadatan Penduduk, Upah Minimum, Rasio Jenis Kelamin)'
        : 'Semakin TINGGI angka ini semakin BAIK (contoh: pertumbuhan ekonomi, IPM, UHH, HLS, PDRB, daya beli)'
    }
- Tahun Sorotan: ${selectedYear || 'Terbaru'}
${correlationValue !== null ? `- Koefisien Korelasi Pearson (r): ${correlationValue}` : ''}
- Ringkasan Data Deret Waktu: ${seriesSummary}
${
  regionsSummary
    ? `- Data Perbandingan Wilayah (Kabupaten/Kota se-Kalimantan Barat, Provinsi Kalbar & Nasional): ${regionsSummary}`
    : '- Data Perbandingan Wilayah: Posisikan capaian Kabupaten Kapuas Hulu terhadap karakteristik kabupaten tetangga di Kalimantan Barat (koridor timur/perbatasan seperti Sintang, Melawi, Sanggau), rata-rata Provinsi Kalimantan Barat, dan rata-rata Nasional.'
}
- Sumber Resmi: ${officialNotes}

Kembalikan HANYA objek JSON valid dengan struktur persis berikut:
{
  "headline": "Satu kalimat temuan investigatif yang tajam, spesifik angka/arah, mematahkan anggapan umum, dan langsung mencuri perhatian (maksimal 22 kata, tanpa nama tokoh/konsultan)",
  "executiveSummaryParagraph": "Satu paragraf tajam (2-3 kalimat) yang merangkum inti capaian terbaru, titik balik/dampak pra- vs pasca-COVID (bila ada di seri tahun), dan perbandingan posisi Kapuas Hulu secara presisi.",
  "roslingFactfulness": "Pembacaan fakta empiris yang tajam dan membongkar mitos/celah tersembunyi dari tren data, WAJIB membandingkan posisi Kabupaten Kapuas Hulu terhadap kabupaten/kota pembanding di Kalimantan Barat, rata-rata Provinsi Kalimantan Barat, dan angka Nasional, serta mengaitkannya dengan fenomena ekonomi/sosial terkini (2025-2026) yang relevan.",
  "feynmanAnalogy": "Penjelasan yang hangat, hidup, dan sangat terasa di kehidupan sehari-hari warga Kapuas Hulu (bahasa sehari-hari tanpa istilah statistik rumit; gambarkan dampak langsung angka ini ke dompet keluarga, harga belanja di pasar Putussibau, ongkos angkut sungai/jalan, penghasilan petani/nelayan/pekerja, atau akses layanan warga sehari-hari).",
  "mckinseyRecommendations": [
    {
      "title": "Judul Terobosan Kebijakan 1 (Spesifik Domain Indikator, Bukan Klise)",
      "action": "Langkah operasional konkret OPD Kabupaten Kapuas Hulu beserta mekanisme pelaksanaan, kecamatan/koridor sasaran nyata, dan alasan mengapa langkah ini menjawab akar masalah tren terbaru.",
      "impactTarget": "Sasaran dampak terukur dalam 1-2 tahun anggaran"
    },
    {
      "title": "Judul Terobosan Kebijakan 2 (Tuas Berbeda: Misal Rantai Pasok / Pasar / Layanan / Fiskal)",
      "action": "Langkah operasional kedua dengan pendekatan berbeda yang memanfaatkan karakter geografis perairan, perbatasan Badau, atau komoditas unggulan Kapuas Hulu.",
      "impactTarget": "Sasaran dampak terukur dalam 1-2 tahun anggaran"
    },
    {
      "title": "Judul Terobosan Kebijakan 3 (Penguatan Struktural / Kolaborasi Kecamatan-Desa-Swasta)",
      "action": "Langkah operasional ketiga yang inovatif, realistis dalam APBD Kabupaten, dan relevan dengan dinamika kebijakan 2025-2026 (ingat: JANGAN menyebut DTSEN jika indikator bukan soal kemiskinan/bansos rumah tangga).",
      "impactTarget": "Sasaran dampak terukur dalam 1-3 tahun anggaran"
    }
  ],
  "referenceCitations": [
    "Nama publikasi resmi BPS Kabupaten Kapuas Hulu / Provinsi Kalimantan Barat / SIRUSA Metadata yang relevan",
    "Judul & media berita terkini (2025-2026) yang benar-benar relevan dari konteks berita/pencarian (bukan berita kedaluwarsa)",
    "Publikasi BPS RI atau laporan kebijakan terkini yang relevan"
  ]
}`;

    try {
      const newsTopicQuery = `${title} ${subtitle}`.trim();
      const { parsed, groundingSources } = await runSmartAiCascade(
        systemPrompt,
        userPrompt,
        (obj) => Boolean(obj && (obj.headline || obj.roslingFactfulness)),
        0.55,
        {
          enableWebSearch: true,
          newsTopicQuery,
        }
      );

      const recommendations = Array.isArray(parsed.mckinseyRecommendations)
        ? parsed.mckinseyRecommendations.slice(0, 3).map((rec: any) => ({
            title: sanitizeEditorialCopy(rec?.title, 'Program Prioritas Pemda'),
            action: sanitizeEditorialCopy(rec?.action, ''),
            impactTarget: sanitizeEditorialCopy(rec?.impactTarget, ''),
          }))
        : [];

      const citations = Array.isArray(parsed.referenceCitations)
        ? parsed.referenceCitations
            .map((c: unknown) => sanitizeEditorialCopy(c))
            .filter(Boolean)
            .slice(0, 4)
        : [officialNotes || 'Publikasi Resmi Badan Pusat Statistik (BPS)'];

      const freshWebSources = groundingSources.slice(0, 3);
      const officialBackfill = DEFAULT_OFFICIAL_SOURCES.filter(
        (def) => !freshWebSources.some((g) => g.url === def.url)
      );
      const mergedSources: GroundingSourceLink[] = [
        ...freshWebSources,
        ...officialBackfill,
      ].slice(0, 5);

      res.json({
        success: true,
        analysis: {
          headline: sanitizeEditorialCopy(
            parsed.headline,
            `Analisis ${title} (${selectedYear || 'Terbaru'})`
          ),
          executiveSummaryParagraph: sanitizeEditorialCopy(
            parsed.executiveSummaryParagraph,
            ''
          ),
          roslingFactfulness: sanitizeEditorialCopy(
            parsed.roslingFactfulness,
            ''
          ),
          feynmanAnalogy: sanitizeEditorialCopy(parsed.feynmanAnalogy, ''),
          mckinseyRecommendations: recommendations,
          referenceCitations: citations,
          groundingSources: mergedSources,
          generatedAt: new Date().toISOString(),
        },
      });
    } catch (error: any) {
      console.error('Error in /api/ai/analyze-chart:', error?.message || error);
      res.status(503).json({
        success: false,
        error:
          'Layanan analisis AI sedang sibuk atau batas penggunaan sementara tercapai. Silakan klik tombol Coba Lagi beberapa saat lagi.',
      });
    }
  });

  // 2. Admin Organic Data Journalism Article Draft Generator
  app.post('/api/ai/generate-article', async (req, res) => {
    const body = req.body || {};
    const rawIndicators = Array.isArray(body.selectedIndicators)
      ? body.selectedIndicators.slice(0, 10)
      : [];
    const focusTopic = clampString(body.focusTopic, 260);
    const kalbarContext = clampString(body.kalbarContext, 2400);

    if (rawIndicators.length === 0) {
      res.status(400).json({
        success: false,
        error: 'Pilih minimal satu indikator statistik untuk menyusun draf artikel.',
      });
      return;
    }

    const indicatorLines = rawIndicators
      .map((ind: any, idx: number) => {
        const name = clampString(ind?.name, 140);
        const value = clampString(String(ind?.value ?? ''), 32);
        const unit = clampString(ind?.unit, 40);
        const year = clampString(String(ind?.year ?? ''), 16);
        const period = clampString(ind?.period, 40);
        const region = clampString(ind?.region_name, 80);
        const deltaPt = clampString(String(ind?.changes_in_point ?? ''), 24);
        const deltaPct = clampString(String(ind?.changes_in_percent ?? ''), 24);
        const notes = clampString(ind?.notes, 200);
        const yearsStr = Array.isArray(ind?.historical_years)
          ? ind.historical_years.slice(-6).join(', ')
          : '';
        const valsStr = Array.isArray(ind?.historical_values)
          ? ind.historical_values.slice(-6).join(', ')
          : '';
        return `${idx + 1}. ${name} (${region}) = ${value} ${unit} (${period} ${year}; perubahan: ${deltaPt} / ${deltaPct}%). Tren [${yearsStr}]: [${valsStr}]. Sumber: ${notes}`;
      })
      .join('\n');

    const currentDateLabel = new Date().toLocaleDateString('id-ID', {
      month: 'long',
      year: 'numeric',
    });

    const systemPrompt = `Anda adalah jurnalis data investigatif senior sekaligus analis kebijakan pembangunan daerah untuk ruang redaksi BLINDSPOT Kabupaten Kapuas Hulu (Kalimantan Barat). Waktu sekarang: ${currentDateLabel}.
Tugas Anda menyusun draf artikel jurnalisme data investigatif yang tajam, hidup, berakar pada realitas warga, dan seterstruktur laporan kebijakan papan atas (kesimpulan-utama-di-depan, dekomposisi akar masalah yang jernih, pemisahan tajam antara gejala permukaan vs penyebab struktural, serta pilihan kebijakan yang variatif dan realistis).

ATURAN WAJIB:
1. AKURASI ANGKA MUTLAK: Semua angka statistik dalam artikel HARUS 100% merujuk pada data indikator dan konteks perbandingan yang diberikan. Dilarang mengarang angka, tahun, atau persentase fiktif.
2. KETAJAMAN INVESTIGATIF, REALITAS WARGA & KOMPARASI BENCHMARK:
   - Bongkar paradoks, anomali, pergeseran pra- vs pasca-COVID (bila seri data mencakup tahun 2019-2021), atau "blindspot" di balik tren data Kapuas Hulu.
   - Bandingkan secara tajam posisi Kapuas Hulu terhadap kabupaten/kota pembanding di Kalimantan Barat, rata-rata Provinsi Kalimantan Barat, serta Nasional jika datanya tersedia, lalu jelaskan "mengapa celah itu terjadi" (structural drivers) dan bagaimana dampaknya benar-benar terasa di kehidupan sehari-hari warga Kapuas Hulu (harga pangan di pasar Putussibau, ongkos angkut jalan Lintas Selatan & Sungai Kapuas, penghasilan petani karet/sawit/nelayan Danau Sentarum, atau aktivitas perbatasan PLBN Badau).
   - Kaitkan narasi dengan fenomena & berita terkini (2025-2026) yang relevan dari konteks berita/pencarian terbaru. DILARANG memakai berita lama/kedaluwarsa seolah-olah isu baru hari ini.
3. KEDALAMAN KEBIJAKAN & ATURAN AKURAT DTSEN (ANTI-REPETISI):
   - Di Bagian 2, uraikan implikasi sosial-ekonomi riil bagi warga serta 2-3 tuas kebijakan prioritas yang variatif dan realistis dalam kewenangan Pemda Kabupaten di Kalimantan (bukan proyek mustahil seperti kereta api/MRT), lengkap dengan mekanisme eksekusi OPD dan risiko trade-off.
   - Fakta resmi DTSEN (Inpres No. 4 Tahun 2025): DTSEN mengintegrasikan Regsosek (BPS), DTKS (Kemensos), dan P3KE (Kemenko PMK) lewat NIK/KK Dukcapil, berisi identitas keluarga, kondisi perumahan/aset/pendidikan/pekerjaan, status bansos, serta pemeringkatan kesejahteraan Desil 1-10 (metode Proxy Means Test BPS).
   - ATURAN KERAS DTSEN: DILARANG menyebut DTSEN jika indikator yang dibahas bersifat ekonomi makro/sektoral non-bansos (PDRB, pertumbuhan ekonomi, inflasi, produksi, perdagangan, infrastruktur). Bahkan untuk indikator kemiskinan/sosial, DTSEN TIDAK WAJIB disebut; hanya boleh disinggung MAKSIMAL 1 KALI jika menjelaskan mekanisme variabel nyatanya (misalnya verifikasi rumah tangga Desil 1-4 untuk menekan exclusion error).
   - Selaraskan istilah dan definisi indikator statistik dengan standar Metadata SIRUSA BPS (https://sirusa.web.bps.go.id/metadata/).
4. SUMBER REFERENSI KREDIBEL, BERITA TERKINI & JURNAL AKADEMIK (WAJIB):
   - Perkuat argumen investigatif dengan rujukan empiris kredibel: publikasi resmi BPS (BRS, Susenas, PDRB, Metadata SIRUSA BPS), berita/fenomena aktual (2025-2026) yang relevan, laporan lembaga riset/multilateral bereputasi (World Bank, UNDP, Bappenas, SMERU, Kemenkeu DJPK), serta jurnal akademik bereputasi yang relevan (Bulletin of Indonesian Economic Studies (BIES), World Development, JEPI, Regional Studies, atau Ecological Economics).
   - INTEGRITAS SITASI: DILARANG KERAS mengarang nomor DOI palsu, nomor halaman palsu, atau URL artikel fiktif.
   - Pada field "source_reference", tuliskan 3 hingga 5 rujukan kredibel yang dipisahkan dengan baris baru ("\\n").
5. GAYA BAHASA EDITORIAL:
   - Tajam, jernih, lugas, berwibawa, menggugah, tidak monoton, dan bebas basa-basi birokratis.
   - DILARANG menyebut nama tokoh/firma konsultan (Hans Rosling, Feynman, McKinsey, Factfulness) dan DILARANG menggunakan tanda em-dash (\u2014).
6. FORMAT STRUKTUR:
   - Pisahkan antar paragraf di dalam body_section_1_text dan body_section_2_text menggunakan "\\n\\n" (dua baris baru).
   - Kembalikan HANYA objek JSON valid berbahasa Indonesia tanpa markdown di luar JSON.`;

    const userPrompt = `INDIKATOR STATISTIK PILIHAN ADMIN:
${indicatorLines}

${focusTopic ? `FOKUS TOPIK / SUDUT PANDANG LIPUTAN YANG DIINGINKAN ADMIN:\n${focusTopic}\n` : ''}
${kalbarContext ? `KONTEKS PERBANDINGAN WILAYAH (KALBAR & NASIONAL):\n${kalbarContext}\n` : ''}

Susun draf artikel jurnalisme data investigatif lengkap dalam format JSON persis berikut:
{
  "title": "Judul investigatif tajam, berbasis data, menyorot paradoks/temuan kunci (maksimal 130 karakter)",
  "category": "Pilih salah satu persis: Statistik Ekonomi | Statistik Demografi & Sosial | Statistik Lingkungan Hidup & Multi-Domain",
  "kicker": "LABEL RUBRIK HURUF KAPITAL RINGKAS (contoh: INVESTIGASI EKONOMI DAERAH atau BEDAH DATA KESEJAHTERAAN)",
  "standfirst": "Paragraf pengantar 2 kalimat tajam (maksimal 340 karakter) bergaya kesimpulan-di-depan yang langsung mengemukakan tesis investigatif dan angka kunci.",
  "key_takeaway": "Intisari fakta data & perbandingan kunci dalam 2 kalimat padat (maksimal 380 karakter) untuk kotak sorotan utama.",
  "body_section_1_heading": "Sub-judul bagian pertama yang provokatif secara analitis dan spesifik pada temuan data",
  "body_section_1_text": "3 paragraf investigasi mendalam: (1) pembedahan tren historis, dampak pra- vs pasca-COVID (bila ada), & anomali angka indikator pilihan, (2) komparasi struktural Kapuas Hulu terhadap kab/kota Kalbar, Provinsi, dan Nasional yang dikaitkan dengan fenomena/berita terkini 2025-2026, serta (3) dekomposisi akar penyebab struktural yang terasa nyata di masyarakat. Pisahkan tiap paragraf dengan \\n\\n.",
  "pull_quote": "Satu kalimat kutipan analitis yang tajam, bernas, dan mudah diingat pembaca (maksimal 240 karakter, tanpa tanda petik di awal/akhir).",
  "body_section_2_heading": "Sub-judul bagian kedua tentang implikasi struktural dan pilihan kebijakan berbasis bukti",
  "body_section_2_text": "2 hingga 3 paragraf analisis tajam mengenai: (1) implikasi nyata bagi rumah tangga, pasar, & pelaku ekonomi Kapuas Hulu termasuk risiko blindspot ke depan, dan (2) tuas kebijakan prioritas yang variatif dan realistis bagi OPD Pemda Kabupaten beserta indikator keberhasilannya (JANGAN memaksakan penyebutan DTSEN bila tidak relevan). Pisahkan tiap paragraf dengan \\n\\n.",
  "source_reference": "Daftar 3-5 sumber rujukan kredibel dipisahkan dengan \\n (mencakup publikasi resmi BPS / SIRUSA Metadata, berita/isu terkini 2025-2026 yang relevan, laporan riset lembaga kredibel, atau jurnal akademik relevan tanpa mengarang DOI/URL palsu).",
  "read_time": "5 menit baca"
}`;

    try {
      const newsTopicQuery = `${rawIndicators
        .slice(0, 2)
        .map((i: any) => clampString(i?.name, 70))
        .join(' ')} ${focusTopic}`.trim();

      const { parsed } = await runSmartAiCascade(
        systemPrompt,
        userPrompt,
        (obj) =>
          Boolean(
            obj &&
              typeof obj.title === 'string' &&
              obj.title.trim().length > 4 &&
              typeof obj.body_section_1_text === 'string'
          ),
        0.5,
        {
          enableWebSearch: true,
          newsTopicQuery,
        }
      );

      const allowedCategories = new Set([
        'Statistik Ekonomi',
        'Statistik Demografi & Sosial',
        'Statistik Lingkungan Hidup & Multi-Domain',
      ]);
      const chosenCategory = allowedCategories.has(parsed.category)
        ? parsed.category
        : rawIndicators[0]?.category && allowedCategories.has(rawIndicators[0].category)
        ? rawIndicators[0].category
        : 'Statistik Ekonomi';

      const normalizedSourceRef = Array.isArray(parsed.source_reference)
        ? parsed.source_reference
            .map((item: unknown) => sanitizeEditorialCopy(item, ''))
            .filter(Boolean)
            .join('\n')
        : sanitizeEditorialCopy(
            parsed.source_reference,
            'Publikasi Resmi BPS Kabupaten Kapuas Hulu & BPS Provinsi Kalimantan Barat\nBPS RI — Metadata Indikator SIRUSA (https://sirusa.web.bps.go.id/metadata/)'
          );

      res.json({
        success: true,
        draft: {
          title: sanitizeEditorialCopy(parsed.title, 'Laporan Jurnalisme Data Kapuas Hulu').slice(0, 195),
          category: chosenCategory,
          kicker: sanitizeEditorialCopy(parsed.kicker, 'INVESTIGASI JURNALISME DATA').toUpperCase().slice(0, 75),
          standfirst: sanitizeEditorialCopy(parsed.standfirst, '').slice(0, 390),
          key_takeaway: sanitizeEditorialCopy(parsed.key_takeaway, '').slice(0, 440),
          body_section_1_heading: sanitizeEditorialCopy(
            parsed.body_section_1_heading,
            'Membedah Fakta di Balik Angka'
          ).slice(0, 155),
          body_section_1_text: sanitizeEditorialCopy(parsed.body_section_1_text, '').slice(0, 3900),
          pull_quote: sanitizeEditorialCopy(parsed.pull_quote, '')
            .replace(/^[“""]+|[”""]+$/g, '')
            .slice(0, 390),
          body_section_2_heading: sanitizeEditorialCopy(
            parsed.body_section_2_heading,
            'Implikasi bagi Kebijakan Daerah'
          ).slice(0, 155),
          body_section_2_text: sanitizeEditorialCopy(parsed.body_section_2_text, '').slice(0, 3900),
          source_reference: normalizedSourceRef.slice(0, 1480),
          read_time: sanitizeEditorialCopy(parsed.read_time, '5 menit baca').slice(0, 30),
        },
      });
    } catch (error: any) {
      console.error('Error in /api/ai/generate-article:', error?.message || error);
      res.status(503).json({
        success: false,
        error:
          'Gagal menyusun draf artikel AI karena layanan sedang sibuk atau batas penggunaan tercapai. Silakan coba lagi beberapa saat lagi.',
      });
    }
  });

  // =========================================================================
  // 3. High-Accuracy 3-Stage Grounded BPS Scraper & Verification Engine
  //    Stage 1: Live multi-query official BPS web search (SSRF-guarded)
  //    Stage 2: Evidence-locked AI extraction (zero hallucination rule)
  //    Stage 3: Deterministic server-side verbatim, year, domain & anomaly audit
  // =========================================================================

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
      .replace(/&#x([0-9a-f]+);/gi, (_, hex) =>
        String.fromCharCode(parseInt(hex, 16))
      )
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

  function resolveDdgHref(rawHref: string): string | null {
    const decoded = decodeHtmlEntities(rawHref).trim();
    try {
      let candidate = decoded;
      if (candidate.startsWith('//')) {
        candidate = `https:${candidate}`;
      } else if (candidate.startsWith('/')) {
        candidate = `https://html.duckduckgo.com${candidate}`;
      }
      const u = new URL(candidate);
      const uddg = u.searchParams.get('uddg');
      const finalUrl = uddg ? decodeURIComponent(uddg) : candidate;
      if (!isSafeHttpsEndpoint(finalUrl)) return null;
      return finalUrl;
    } catch {
      return null;
    }
  }

  async function searchDuckDuckGoHtml(
    queryText: string
  ): Promise<Omit<RetrievedEvidence, 'index'>[]> {
    const searchUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(queryText)}`;
    try {
      const resp = await fetch(searchUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          'Accept-Language': 'id-ID,id;q=0.9,en;q=0.8',
        },
        signal: AbortSignal.timeout(9000),
      });
      if (!resp.ok) return [];
      const html = (await resp.text()).slice(0, 350000);
      const results: Omit<RetrievedEvidence, 'index'>[] = [];

      // Parse DuckDuckGo HTML result blocks
      const blocks = html.split(/class="result results_links/i).slice(1, 14);
      for (const block of blocks) {
        const linkMatch = block.match(
          /class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i
        );
        if (!linkMatch) continue;
        const resolvedUrl = resolveDdgHref(linkMatch[1]);
        if (!resolvedUrl) continue;
        const title = stripHtmlTags(linkMatch[2]).slice(0, 220);

        const snippetMatch =
          block.match(/class="result__snippet"[^>]*>([\s\S]*?)<\/a>/i) ||
          block.match(/class="result__snippet"[^>]*>([\s\S]*?)<\/div>/i);
        const snippet = snippetMatch ? stripHtmlTags(snippetMatch[1]).slice(0, 460) : '';

        if (!title && !snippet) continue;
        const { trust, host } = classifyDomainTrust(resolvedUrl);
        results.push({
          title,
          url: resolvedUrl,
          snippet,
          domainTrust: trust,
          host,
        });
      }
      return results;
    } catch {
      return [];
    }
  }

  async function fetchBpsPageExcerpt(url: string, keywords: string[]): Promise<string> {
    if (!isSafeHttpsEndpoint(url)) return '';
    const { trust } = classifyDomainTrust(url);
    if (trust !== 'official_bps' && trust !== 'official_gov') return '';
    try {
      const resp = await fetch(url, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          'Accept-Language': 'id-ID,id;q=0.9',
        },
        signal: AbortSignal.timeout(5500),
      });
      if (!resp.ok) return '';
      const contentType = resp.headers.get('content-type') || '';
      if (!contentType.includes('text/html') && !contentType.includes('text/plain')) {
        return '';
      }
      const rawHtml = (await resp.text()).slice(0, 220000);
      const plain = stripHtmlTags(rawHtml);
      if (plain.length < 80) return '';

      const lower = plain.toLowerCase();
      for (const kw of keywords) {
        const needle = kw.toLowerCase().trim();
        if (needle.length < 3) continue;
        const pos = lower.indexOf(needle);
        if (pos !== -1) {
          const start = Math.max(0, pos - 160);
          const end = Math.min(plain.length, pos + 440);
          return plain.slice(start, end).trim();
        }
      }
      return plain.slice(0, 420);
    } catch {
      return '';
    }
  }

  function classifyGroundingChunkTrust(
    rawUrl: string,
    chunkTitle: string
  ): { trust: DomainTrust; host: string } {
    const direct = classifyDomainTrust(rawUrl);
    if (direct.trust === 'official_bps' || direct.trust === 'official_gov') {
      return direct;
    }
    // Google Search grounding redirect URLs carry the publisher host in chunk.web.title
    const isGoogleGroundingRedirect =
      direct.host === 'vertexaisearch.cloud.google.com' ||
      direct.host.endsWith('.googleusercontent.com');
    if (isGoogleGroundingRedirect && chunkTitle) {
      const lowerTitle = chunkTitle.toLowerCase().trim();
      const bpsDomainMatch = lowerTitle.match(/([a-z0-9-]+\.)*bps\.go\.id/);
      if (bpsDomainMatch) {
        return { trust: 'official_bps', host: bpsDomainMatch[0] };
      }
      const govDomainMatch = lowerTitle.match(/([a-z0-9-]+\.)*go\.id/);
      if (govDomainMatch) {
        return { trust: 'official_gov', host: govDomainMatch[0] };
      }
      return { trust: 'secondary', host: lowerTitle.slice(0, 80) };
    }
    return direct;
  }

  async function searchWithGeminiGoogleSearch(
    indicatorName: string,
    regionFocus: string,
    targetYear: string,
    customQuery = ''
  ): Promise<Omit<RetrievedEvidence, 'index'>[]> {
    const ai = getGenAIClient();
    if (!ai) return [];

    const prompt = `Lakukan pencarian Google Search pada situs resmi Badan Pusat Statistik (kapuashulukab.bps.go.id, kalbar.bps.go.id, bps.go.id, dan Berita Resmi Statistik) untuk:
- Kata kunci pencarian utama BPS (PRIORITAS): ${customQuery.trim() || indicatorName}
- Nama indikator target: ${indicatorName}
- Wilayah fokus: ${regionFocus}
- Tahun target: ${targetYear}

Tuliskan fakta angka resmi BPS yang BENAR-BENAR ditemukan pada hasil pencarian untuk tahun ${targetYear} (jika tahun ${targetYear} belum dirilis oleh BPS, nyatakan secara eksplisit bahwa data ${targetYear} belum tersedia/belum dirilis, lalu sebutkan angka resmi tahun terakhir yang tersedia seperti 2024 atau 2025). Sertakan nama wilayah, tahun rilis, angka eksak sesuai tabel/BRS BPS, satuan, dan judul publikasi BPS-nya. Dilarang mengarang atau memperkirakan angka.`;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          tools: [{ googleSearch: {} }],
        },
      });

      const candidate = response.candidates?.[0];
      const groundingMeta: any = candidate?.groundingMetadata;
      const chunks: any[] = Array.isArray(groundingMeta?.groundingChunks)
        ? groundingMeta.groundingChunks
        : [];
      const supports: any[] = Array.isArray(groundingMeta?.groundingSupports)
        ? groundingMeta.groundingSupports
        : [];
      const fullGroundedText = (response.text || '').replace(/\s+/g, ' ').trim();

      // Map each groundingChunk index to the grounded text segments supported by it
      const chunkSegments = new Map<number, string[]>();
      for (const sup of supports) {
        const segText = typeof sup?.segment?.text === 'string' ? sup.segment.text.trim() : '';
        const indices: number[] = Array.isArray(sup?.groundingChunkIndices)
          ? sup.groundingChunkIndices
          : [];
        if (!segText) continue;
        for (const idx of indices) {
          const arr = chunkSegments.get(idx) || [];
          arr.push(segText);
          chunkSegments.set(idx, arr);
        }
      }

      const results: Omit<RetrievedEvidence, 'index'>[] = [];
      chunks.forEach((chunk, idx) => {
        const rawUrl = typeof chunk?.web?.uri === 'string' ? chunk.web.uri.trim() : '';
        if (!rawUrl || !isSafeHttpsEndpoint(rawUrl)) return;
        const title = clampString(chunk?.web?.title || 'Sumber Pencarian BPS', 220);
        const linkedSegments = chunkSegments.get(idx) || [];
        const snippetRaw =
          linkedSegments.length > 0
            ? linkedSegments.join(' ')
            : fullGroundedText.slice(0, 560);
        const snippet = clampString(snippetRaw.replace(/\s+/g, ' '), 650);
        if (!title && !snippet) return;
        const { trust, host } = classifyGroundingChunkTrust(rawUrl, title);
        results.push({
          title,
          url: rawUrl,
          snippet,
          domainTrust: trust,
          host,
        });
      });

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
    dotenv.config({ override: true });
    const groqKey = process.env.GROQ_API_KEY?.trim();
    if (!groqKey || groqKey === 'MY_GROQ_API_KEY') return [];

    const coreIndicator = indicatorName.replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
    const effectiveKeyword = customQuery.trim() || coreIndicator;
    const searchModels = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'];
    const queryPrompt = `Cari ANGKA STATISTIK RESMI BPS menggunakan browser_search untuk:
- Kata kunci pencarian utama BPS (PRIORITAS): ${effectiveKeyword}
- Nama indikator target: ${coreIndicator} (${indicatorName})
- Wilayah: ${regionFocus}
- Tahun target: ${targetYear}

ATURAN PENCARIAN:
1. Cari Berita Resmi Statistik (BRS / pressrelease) BPS atau ringkasan angka resmi BPS (kapuashulukab.bps.go.id, kalbar.bps.go.id, bps.go.id, atau media nasional/Databoks yang mengutip rilis resmi BPS) yang MENAMPILKAN ANGKA EKSAK (mis. persen, poin, indeks, tahun) untuk tahun ${targetYear}. Hindari hanya mengutip halaman katalog buku tanpa angka.
2. Jika data tahun ${targetYear} (khususnya 2026) belum dirilis BPS, laporkan secara jujur bahwa data ${targetYear} belum tersedia dan sertakan angka resmi tahun terakhir yang tersedia (mis. 2024/2025). Dilarang mengarang angka.

Kembalikan HANYA JSON valid:
{
  "sources": [
    {
      "title": "Judul resmi BRS / halaman BPS / berita",
      "url": "https://...",
      "snippet": "Kutipan kalimat verbatim berisi nama wilayah, tahun, dan ANGKA EKSAK dari hasil pencarian/halaman tersebut (maks 450 karakter)"
    }
  ]
}`;

    for (const model of searchModels) {
      try {
        const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${groqKey}`,
          },
          body: JSON.stringify({
            model,
            messages: [
              {
                role: 'user',
                content: queryPrompt,
              },
            ],
            tools: [{ type: 'browser_search' }],
            reasoning_effort: 'low',
            max_completion_tokens: 6000,
            temperature: 0.1,
          }),
          signal: AbortSignal.timeout(22000),
        });

        if (!resp.ok) continue;
        const data: any = await resp.json();
        const message = data?.choices?.[0]?.message;
        const executedTools = Array.isArray(message?.executed_tools)
          ? message.executed_tools
          : [];

        const results: Omit<RetrievedEvidence, 'index'>[] = [];

        // 1) Push curated JSON sources from message.content FIRST (contains numeric quotes synthesized from live search)
        const contentText = typeof message?.content === 'string' ? message.content : '';
        if (contentText.trim()) {
          try {
            const parsed = extractJsonFromText(contentText);
            if (Array.isArray(parsed?.sources)) {
              for (const s of parsed.sources) {
                const rawUrl = typeof s?.url === 'string' ? s.url.trim() : '';
                if (!rawUrl || !isSafeHttpsEndpoint(rawUrl)) continue;
                const title = clampString(s?.title || '', 220);
                const snippet = clampString(String(s?.snippet || '').replace(/\s+/g, ' '), 650);
                if (!title && !snippet) continue;
                const { trust, host } = classifyDomainTrust(rawUrl);
                results.push({ title, url: rawUrl, snippet, domainTrust: trust, host });
              }
            }
          } catch {
            // Fallback: extract URLs mentioned directly in non-JSON markdown content
            const contentUrls = contentText.match(/https:\/\/[^\s"'<>)\]]+/g) || [];
            for (const rawUrl of contentUrls.slice(0, 6)) {
              const cleanedUrl = rawUrl.replace(/[.,;]+$/, '');
              if (!isSafeHttpsEndpoint(cleanedUrl)) continue;
              const pos = contentText.indexOf(rawUrl);
              const around = contentText
                .slice(Math.max(0, pos - 240), Math.min(contentText.length, pos + 240))
                .replace(/\s+/g, ' ')
                .trim();
              const { trust, host } = classifyDomainTrust(cleanedUrl);
              results.push({
                title: host || 'Ringkasan Pencarian BPS',
                url: cleanedUrl,
                snippet: clampString(around, 600),
                domainTrust: trust,
                host,
              });
            }
          }
        }

        // 2) Extract directly from executed_tools search_results / opened page outputs
        for (const tool of executedTools) {
          const rawResults = tool?.search_results?.results;
          if (Array.isArray(rawResults)) {
            for (const item of rawResults) {
              const rawUrl = typeof item?.url === 'string' ? item.url.trim() : '';
              if (!rawUrl || !isSafeHttpsEndpoint(rawUrl)) continue;
              const title = clampString(item?.title || '', 220);
              const snippet = clampString(
                String(item?.content || item?.snippet || '').replace(/\s+/g, ' '),
                650
              );
              if (!title && !snippet) continue;
              const { trust, host } = classifyDomainTrust(rawUrl);
              results.push({ title, url: rawUrl, snippet, domainTrust: trust, host });
            }
          }

          // Capture URL from tool.arguments when browser_search opened a specific page
          let argUrl = '';
          if (typeof tool?.arguments === 'string') {
            const m = tool.arguments.match(/https:\/\/[^\s"'<>)\]]+/);
            if (m && isSafeHttpsEndpoint(m[0])) argUrl = m[0];
          }
          if (argUrl && typeof tool?.output === 'string' && tool.output.trim().length > 40) {
            const { trust, host } = classifyDomainTrust(argUrl);
            results.push({
              title: host || 'Halaman Statistik BPS',
              url: argUrl,
              snippet: clampString(tool.output.replace(/\s+/g, ' '), 650),
              domainTrust: trust,
              host,
            });
          } else if (typeof tool?.output === 'string' && tool.output.includes('http')) {
            const urlMatches = tool.output.match(/https:\/\/[^\s"'<>)\]]+/g) || [];
            for (const rawUrl of urlMatches.slice(0, 10)) {
              const cleanedUrl = rawUrl.replace(/[.,;]+$/, '');
              if (!isSafeHttpsEndpoint(cleanedUrl)) continue;
              const pos = tool.output.indexOf(rawUrl);
              const around = tool.output
                .slice(Math.max(0, pos - 220), Math.min(tool.output.length, pos + 440))
                .replace(/\s+/g, ' ')
                .trim();
              const { trust, host } = classifyDomainTrust(cleanedUrl);
              results.push({
                title: host || 'Hasil Pencarian Web',
                url: cleanedUrl,
                snippet: clampString(around, 600),
                domainTrust: trust,
                host,
              });
            }
          }
        }

        if (results.length > 0) {
          return results;
        }
      } catch {
        // Try next Groq browser_search model
      }
    }
    return [];
  }

  async function searchGoogleNewsIdRss(
    queryText: string
  ): Promise<Omit<RetrievedEvidence, 'index'>[]> {
    const rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(
      queryText
    )}&hl=id&gl=ID&ceid=ID:id`;
    try {
      const resp = await fetch(rssUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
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

        const rawTitle = titleMatch
          ? stripHtmlTags(titleMatch[1].replace(/<!\[CDATA\[|\]\]>/g, ''))
          : '';
        const rawLink = linkMatch
          ? decodeHtmlEntities(linkMatch[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim())
          : '';
        const rawDesc = descMatch
          ? stripHtmlTags(descMatch[1].replace(/<!\[CDATA\[|\]\]>/g, ''))
          : '';
        const pubDate = pubDateMatch ? pubDateMatch[1].trim() : '';
        const sourceUrl = sourceMatch?.[1] ? decodeHtmlEntities(sourceMatch[1].trim()) : '';
        const sourceLabel = sourceMatch?.[2]
          ? stripHtmlTags(sourceMatch[2].replace(/<!\[CDATA\[|\]\]>/g, ''))
          : '';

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
      /garis kemiskinan|jumlah penduduk|kepadatan penduduk|rasio jenis kelamin|sex ratio|upah minimum|umk|ump|luas wilayah|jumlah rumah tangga|jumlah desa|jumlah kecamatan|rata-rata pengeluaran|biaya hidup|jumlah angkatan kerja|penduduk usia kerja|inflasi inti|harga eceran/i.test(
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

    const searchQueries = [
      `site:sirusa.web.bps.go.id "${term}"`,
      `site:sirusa.bps.go.id "${term}"`,
    ];

    let candidates: Omit<RetrievedEvidence, 'index'>[] = [];
    for (const q of searchQueries) {
      const found = await searchDuckDuckGoHtml(q);
      const valid = found.filter((item) => isAllowedSirusaHost(item.url));
      if (valid.length > 0) {
        candidates = valid;
        break;
      }
    }

    // Rank metadata detail pages ahead of generic listing pages
    const scored = candidates.sort((a, b) => {
      const score = (u: string, t: string) => {
        let s = 0;
        if (/\/metadata\/indikator/i.test(u)) s += 5;
        if (/\/indikator\//i.test(u) || /\/detail/i.test(u) || /id=/i.test(u)) s += 4;
        if (/metadata/i.test(u)) s += 2;
        if (t.toLowerCase().includes(term.toLowerCase())) s += 3;
        return s;
      };
      return score(b.url, b.title) - score(a.url, a.title);
    });

    const top = scored[0];
    if (!top) return null;

    let fetchedDefinition = '';
    if (isAllowedSirusaHost(top.url)) {
      try {
        const resp = await fetch(top.url, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            'Accept-Language': 'id-ID,id;q=0.9,en;q=0.8',
          },
          redirect: 'follow',
          signal: AbortSignal.timeout(5500),
        });
        if (resp.ok && isAllowedSirusaHost(resp.url || top.url)) {
          const html = (await resp.text()).slice(0, 260000);
          const text = extractCleanHtmlText(html);
          if (text.length > 40) {
            // Prioritize section near Definisi / Konsep / Interpretasi if present
            const matchIdx = text.search(/Definisi\s*[:\-]|Konsep\s*[:\-]|Deskripsi\s*[:\-]|Interpretasi\s*[:\-]/i);
            const sliceStart = matchIdx >= 0 ? matchIdx : 0;
            fetchedDefinition = clampString(text.slice(sliceStart, sliceStart + 900), 900);
          }
        }
      } catch {
        // Ignore direct fetch failure and rely on search snippet
      }
    }

    const bestSnippet = clampString(fetchedDefinition || top.snippet || '', 900);
    if (!bestSnippet) return null;

    return {
      url: top.url,
      title: clampString(top.title || `Metadata SIRUSA BPS — ${indicatorName}`, 220),
      snippet: bestSnippet,
      definition: clampString(fetchedDefinition || top.snippet || '', 550),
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

    // Build clean, concise per-region RSS queries (strips "Kabupaten "/"Provinsi " for broader BPS/news headline matches)
    const normalizeRegionForSearch = (name: string) =>
      name
        .replace(/^(Kabupaten|Kota|Provinsi)\s+/i, '')
        .replace(/[^\w\s\-]/g, ' ')
        .trim();

    const rssRegionTargets = Array.from(
      new Set(
        (regionNames.length > 0 ? regionNames : [cleanReg])
          .map(normalizeRegionForSearch)
          .filter(Boolean)
      )
    ).slice(0, 3);

    // Multi-retriever Stage 1:
    // 1) Gemini Google Search Grounding (live Google Search index with official bps.go.id chunks)
    // 2) Groq browser_search (gpt-oss-120b/20b native web browsing targeting BRS/pressrelease numbers)
    // 3) DuckDuckGo HTML passive fallback
    // 4) Per-region Google News Indonesia RSS (fast Indonesian BPS & Databoks/Antara press releases)
    const [geminiResults, groqBrowserResults, ddgPrimary, ...rssBatches] = await Promise.all([
      searchWithGeminiGoogleSearch(cleanInd, cleanReg, targetYear, cleanCustom),
      searchWithGroqBrowserSearch(cleanInd, cleanReg, targetYear, cleanCustom),
      searchDuckDuckGoHtml(
        `site:bps.go.id "${primarySearchTerm}" "${cleanReg}" ${targetYear}`.trim()
      ),
      ...rssRegionTargets.map((reg) =>
        searchGoogleNewsIdRss(`${primarySearchTerm} ${reg} BPS ${targetYear}`.trim())
      ),
    ]);

    // Deduplicate by URL while merging snippets so rich numeric quotes are never overwritten by short catalog descriptions
    const byUrl = new Map<string, Omit<RetrievedEvidence, 'index'>>();

    for (const batch of [geminiResults, groqBrowserResults, ...rssBatches, ddgPrimary]) {
      for (const item of batch) {
        const existing = byUrl.get(item.url);
        if (!existing) {
          byUrl.set(item.url, { ...item });
        } else {
          if (item.snippet && !existing.snippet.includes(item.snippet.slice(0, 60))) {
            existing.snippet = `${existing.snippet} | ${item.snippet}`.slice(0, 750);
          }
          if (item.title.length > existing.title.length) {
            existing.title = item.title;
          }
        }
      }
    }

    const combined = Array.from(byUrl.values());

    // Prioritize official BPS domains + numeric-bearing snippets without letting 14 number-free catalog links crowd out numeric evidence
    const trustRank: Record<DomainTrust, number> = {
      official_bps: 0,
      official_gov: 1,
      secondary: 2,
      none: 3,
    };
    const hasStatFigure = (txt: string) =>
      /\d+[.,]\d+|\d+\s*(?:persen|%|poin|tahun|ribu|juta)/i.test(txt);

    const sortByQuality = (
      a: Omit<RetrievedEvidence, 'index'>,
      b: Omit<RetrievedEvidence, 'index'>
    ) => {
      const aHasNum = hasStatFigure(`${a.title} ${a.snippet}`) ? 0 : 1;
      const bHasNum = hasStatFigure(`${b.title} ${b.snippet}`) ? 0 : 1;
      if (aHasNum !== bHasNum) return aHasNum - bHasNum;
      const trustDiff = trustRank[a.domainTrust] - trustRank[b.domainTrust];
      if (trustDiff !== 0) return trustDiff;
      return b.snippet.length - a.snippet.length;
    };

    const officialItems = combined
      .filter((it) => it.domainTrust === 'official_bps' || it.domainTrust === 'official_gov')
      .sort(sortByQuality);
    const otherItems = combined
      .filter((it) => it.domainTrust !== 'official_bps' && it.domainTrust !== 'official_gov')
      .sort(sortByQuality);

    const selectedPool: Omit<RetrievedEvidence, 'index'>[] = [];
    const pickedUrls = new Set<string>();
    const addUpTo = (arr: Omit<RetrievedEvidence, 'index'>[], limit: number) => {
      let count = 0;
      for (const it of arr) {
        if (count >= limit) break;
        if (!pickedUrls.has(it.url)) {
          pickedUrls.add(it.url);
          selectedPool.push(it);
          count++;
        }
      }
    };

    // Reserve up to 8 official BPS/gov sources + up to 8 numeric-bearing/secondary sources (max 16)
    addUpTo(officialItems, 8);
    addUpTo(otherItems, 8);
    addUpTo(officialItems, 16 - selectedPool.length);

    const topItems = selectedPool.slice(0, 16);

    // Enrich top 2 direct official BPS pages with page excerpts when reachable
    const officialCandidates = topItems
      .filter(
        (it) =>
          it.domainTrust === 'official_bps' &&
          !it.url.includes('vertexaisearch.cloud.google.com')
      )
      .slice(0, 2);

    await Promise.all(
      officialCandidates.map(async (item) => {
        const excerpt = await fetchBpsPageExcerpt(item.url, [
          coreInd,
          cleanReg,
          targetYear,
          'kapuas hulu',
        ]);
        if (excerpt && excerpt.length > item.snippet.length) {
          item.snippet = `${item.snippet} | ${excerpt}`.slice(0, 750);
        }
      })
    );

    return topItems.map((it, idx) => ({
      index: idx + 1,
      ...it,
    }));
  }

  function parseNumericToken(val: unknown): number | null {
    if (val === null || val === undefined) return null;
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    const raw = String(val).trim();
    if (!raw || raw.toLowerCase() === 'null' || raw.toLowerCase() === 'n/a' || raw === '-') {
      return null;
    }
    // Remove percentage or unit suffix and normalize decimal separator
    const cleaned = raw
      .replace(/[^\d.,\-]/g, '')
      .replace(/\.(?=\d{3}(?:[.,]|$))/g, '') // strip thousand dots like 1.234,56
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

    // Case 1: Explicitly unavailable / not yet released (especially 2026+)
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

    // Guardrail: If requesting 2026+ and target year never appears in actual fetched source text, treat as unreleased
    if (targetYrNum >= 2026 && (!matchedSource || !targetYearPresentInSource)) {
      return {
        availability_status: 'not_released_yet',
        confidence_score: 0,
        confidence_level: 'unavailable',
        anomaly_flag: false,
        warning_message: `Publikasi resmi BPS untuk tahun ${targetYear} tidak ditemukan pada sumber web aktif. Jangan gunakan angka asumsi sebelum BRS/Publikasi ${targetYear} terbit.`,
        selected: false,
      };
    }

    // Stage 3 deterministic scoring (0-100)
    let score = 0;

    // 1) Verbatim match inside actual fetched source text (+40)
    const verbatimInSource =
      matchedSource !== null &&
      (hasVerbatimNumberInText(scrapedValNum, matchedSource.snippet) ||
        hasVerbatimNumberInText(scrapedValNum, matchedSource.title));
    const verbatimInSnippet = hasVerbatimNumberInText(scrapedValNum, evidenceSnippet);

    if (verbatimInSource) {
      score += 40;
    } else if (verbatimInSnippet && matchedSource) {
      score += 20;
      warnings.push('Angka tidak muncul persis di indeks cuplikan awal situs; verifikasi manual via tautan sumber.');
    } else {
      warnings.push('Angka tidak terverifikasi secara verbatim pada teks hasil pencarian BPS (risiko ketidakcocokan tinggi).');
    }

    // 2) Domain authority (+35 official_bps, +22 official_gov, +10 secondary)
    const trust: DomainTrust = matchedSource?.domainTrust || 'none';
    if (trust === 'official_bps') {
      score += 35;
    } else if (trust === 'official_gov') {
      score += 22;
      warnings.push('Sumber berasal dari domain pemerintah (.go.id) non-BPS; konfirmasi dengan rilis BPS.');
    } else if (trust === 'secondary') {
      score += 10;
      warnings.push('Sumber berasal dari portal non-BPS; wajib cocokkan dengan publikasi resmi BPS.');
    } else {
      warnings.push('Tidak ada tautan sumber resmi BPS yang terkonfirmasi.');
    }

    // 3) Target year present in matched source (+15)
    if (targetYearPresentInSource) {
      score += 15;
    } else {
      warnings.push(`Tahun ${targetYear} tidak tertulis tegas pada cuplikan sumber; pastikan bukan angka tahun sebelumnya.`);
    }

    // 4) Anomaly & realistic delta guard vs baseline (+10 if consistent, -20 if anomalous)
    let anomalyFlag = false;
    if (previousValNum !== null && previousValNum !== 0) {
      const relDiff = Math.abs(scrapedValNum - previousValNum) / Math.abs(previousValNum);
      if (relDiff > 0.3) {
        anomalyFlag = true;
        score -= 20;
        warnings.push(
          `Peringatan Anomali: selisih ${Math.round(relDiff * 100)}% dibanding baseline (${previousValNum}). Cek satuan atau posisi koma desimal.`
        );
      } else {
        score += 10;
      }
    } else if (verbatimInSource) {
      score += 10;
    }

    // Hard cap when number isn't verbatim in real fetched BPS text
    if (!verbatimInSource) {
      score = Math.min(score, 58);
    }

    score = Math.max(0, Math.min(100, Math.round(score)));

    const confidenceLevel: ConfidenceLevel =
      score >= 90 ? 'high' : score >= 70 ? 'medium' : 'low';

    if (confidenceLevel === 'low' && warnings.length === 0) {
      warnings.push('Tingkat keyakinan scrape rendah (<70%). Mohon verifikasi manual di situs BPS.');
    }

    const availabilityStatus: AvailabilityStatus =
      confidenceLevel === 'low' && !verbatimInSource ? 'unverified' : 'available';

    return {
      availability_status: availabilityStatus,
      confidence_score: score,
      confidence_level: confidenceLevel,
      anomaly_flag: anomalyFlag,
      warning_message: warnings.join(' '),
      // Safety gate: NEVER auto-select unless >=90% high confidence, available, and anomaly-free
      selected:
        availabilityStatus === 'available' &&
        confidenceLevel === 'high' &&
        !anomalyFlag,
    };
  }

  // 2C. Official BPS Web API v1 Routes (Admin Data Explorer & Direct Sync)
  app.get('/api/bps/status', (_req, res) => {
    const configured = Boolean(getBpsApiKey());
    res.json({
      configured,
      provider: 'BPS Web API v1 (webapi.bps.go.id)',
    });
  });

  app.get('/api/bps/browse', async (req, res) => {
    try {
      if (!getBpsApiKey()) {
        res.status(503).json({
          success: false,
          configured: false,
          error:
            'BPS_API_KEY belum dikonfigurasi di server. Tambahkan secret BPS_API_KEY di Settings > Secrets.',
        });
        return;
      }

      const domain = clampString(req.query.domain, 8) || '6108';
      const type = clampString(req.query.type, 24) || 'var';
      const keyword = clampString(req.query.keyword, 120);
      const page = Math.max(1, Math.min(50, parseInt(String(req.query.page || '1'), 10) || 1));

      if (!isValidBpsDomain(domain)) {
        res.status(400).json({
          success: false,
          error: 'Kode domain BPS harus berupa 4 digit angka (mis. 6108, 6100, 0000).',
        });
        return;
      }

      if (type === 'indicators') {
        const data = await fetchBpsStrategicIndicators(domain, page, keyword);
        res.json({
          success: true,
          configured: true,
          domain,
          type,
          page,
          totalPages: data.totalPages,
          items: data.items,
        });
        return;
      }

      if (type === 'pressrelease') {
        const data = await fetchBpsPressReleases(domain, keyword, page);
        res.json({
          success: true,
          configured: true,
          domain,
          type,
          page,
          totalPages: data.totalPages,
          items: data.items,
        });
        return;
      }

      const data = await fetchBpsDynamicVariables(domain, keyword, page);
      res.json({
        success: true,
        configured: true,
        domain,
        type: 'var',
        page,
        totalPages: data.totalPages,
        items: data.items,
      });
    } catch (error: any) {
      console.error('Error in /api/bps/browse:', error?.message || error);
      res.status(500).json({
        success: false,
        error: 'Gagal mengakses katalog Web API BPS. Silakan coba lagi.',
      });
    }
  });

  app.get('/api/bps/variable-data', async (req, res) => {
    try {
      if (!getBpsApiKey()) {
        res.status(503).json({
          success: false,
          configured: false,
          error:
            'BPS_API_KEY belum dikonfigurasi di server. Tambahkan secret BPS_API_KEY di Settings > Secrets.',
        });
        return;
      }

      const domain = clampString(req.query.domain, 8) || '6108';
      const varId = clampString(req.query.varId, 16);
      const targetYear = clampString(req.query.targetYear, 8) || '2025';

      if (!isValidBpsDomain(domain) || !isValidBpsVarId(varId)) {
        res.status(400).json({
          success: false,
          error: 'Parameter domain (4 digit) dan varId (angka ID variabel BPS) wajib valid.',
        });
        return;
      }

      const decoded = await fetchBpsDynamicTableData(domain, varId, targetYear);
      if (!decoded) {
        res.status(404).json({
          success: false,
          error: `Tabel dinamis BPS #${varId} pada domain ${domain} tidak tersedia atau belum berisi data.`,
        });
        return;
      }

      res.json({
        success: true,
        ...decoded,
      });
    } catch (error: any) {
      console.error('Error in /api/bps/variable-data:', error?.message || error);
      res.status(500).json({
        success: false,
        error: 'Gagal mendekode data tabel dinamis BPS.',
      });
    }
  });

  // 3A. Bulk Regional & Multi-Year BPS Scraper (Admin-only Workbench — Official BPS Web API v1 Primary)
  app.post('/api/ai/scrape-data', async (req, res) => {
    try {
      const body = req.body || {};
      const statisticId = clampString(body.statisticId, 64);
      const indicatorName = clampString(body.indicatorName, 200);
      const unit = clampString(body.unit, 64);
      const rawTargetYear = clampString(body.targetYear, 16) || '2025';
      const rawTargetYears: string[] = Array.isArray(body.targetYears)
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
      const regions = Array.isArray(body.regions) ? body.regions.slice(0, 20) : [];
      const customQuery = clampString(body.customQuery, 200);

      if (!indicatorName || regions.length === 0) {
        res.status(400).json({
          success: false,
          error: 'Nama indikator dan daftar wilayah wajib diisi untuk menjalankan scrape.',
        });
        return;
      }

      // Stage 1: Priority #1 Official BPS Web API v1 + Live Web Fallback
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
        fetchLiveBpsEvidence(
          indicatorName,
          regionFocus,
          primaryTargetYear,
          customQuery,
          requestedRegionNames.slice(0, 3)
        ),
      ]);

      // Merge Official BPS Web API evidence chunks FIRST (guaranteed domainTrust: 'official_bps')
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
          ? cappedEvidence.slice(0, 6).map((e) => ({
              title: e.title || e.host,
              url: e.url,
            }))
          : DEFAULT_OFFICIAL_SOURCES;

      // Identify which (region_code, year) pairs are NOT yet directly resolved by Official BPS Web API v1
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

      // Stage 2: Evidence-Locked AI Extraction ONLY for (region, year) pairs not already covered 100% by BPS Web API v1
      const aiExtractedMap = new Map<string, any>();

      if (missingPairs.length > 0 && cappedEvidence.length > 0) {
        const evidenceBlock = cappedEvidence
          .map(
            (e) =>
              `[SRC-${e.index}] (${e.domainTrust} | ${e.host})\nJudul: ${e.title}\nTeks: ${e.snippet}`
          )
          .join('\n\n');

        const regionYearListStr = missingPairs
          .map(
            (mp) =>
              `- kode="${mp.code}" | nama="${mp.name}" | tahun_dicari=[${mp.years.join(', ')}]`
          )
          .join('\n');

        const extractionPrompt = `Tugas: Ekstrak data statistik resmi BPS PER TAHUN HANYA berdasarkan TEKS BUKTI di bawah ini.

Target Ekstraksi:
- Indikator: ${indicatorName}
- Satuan acuan: ${unit}
- Daftar Wilayah & Tahun yang dicari:
${regionYearListStr}

ATURAN WAJIB ANTI-HALUSINASI (SANGAT KETAT):
1. DILARANG KERAS mengarang angka atau menyalin angka tahun lain ke tahun yang belum dirilis.
2. Kembalikan SATU objek terpisah di array "items" untuk SETIAP pasangan (region_code, year) yang diminta di atas.
3. Jika data untuk suatu tahun tertentu (terutama 2026) BELUM TERSEDIA di TEKS BUKTI, WAJIB set:
   "value": null,
   "availability_status": "not_released_yet",
   dan tuliskan tahun/nilai terakhir yang ada di bukti pada "latest_available_year" dan "latest_available_value".
4. Jika angka DITEMUKAN untuk pasangan (region_code, year), WAJIB sertakan:
   - "source_index": nomor integer [SRC-X]
   - "evidence_snippet": kutipan kalimat PERSIS (verbatim) dari [SRC-X] yang memuat angka dan tahunnya (maks 220 karakter)
   - "matched_year": tahun 4 digit yang benar-benar melekat pada angka tersebut
5. Format angka menggunakan titik desimal (contoh "6.16", bukan "6,16").

TEKS BUKTI HASIL PENCARIAN LIVE:
${evidenceBlock}

Kembalikan HANYA objek JSON valid:
{
  "overallNote": "Ringkasan singkat temuan per tahun dari bukti di atas",
  "items": [
    {
      "region_code": "6108",
      "year": "${primaryTargetYear}",
      "value": "6.16 atau null jika tidak ditemukan di bukti",
      "matched_year": "${primaryTargetYear}",
      "period": "Maret / Tahunan",
      "release_date": "${primaryTargetYear}-07-15",
      "availability_status": "available | not_released_yet | unverified",
      "source_index": 1,
      "evidence_snippet": "Kutipan kalimat verbatim dari [SRC-X] yang memuat angkanya",
      "latest_available_year": "2025",
      "latest_available_value": "6.86"
    }
  ]
}`;

        try {
          const { parsed } = await runSmartAiCascade(
            'Anda adalah auditor ekstraksi data statistik BPS per tahun yang disiplin dan anti-halusinasi. Kembalikan hanya JSON valid dengan pasangan (region_code, year).',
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
          // Safe fallback: leave aiExtractedMap empty -> missing rows marked unavailable
        }
      }

      // Stage 3: Deterministic Audit per (region_code, year) row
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
            directBps && typeof directBps.yearly_values?.[yr] === 'number'
              ? directBps.yearly_values[yr]
              : null;

          // Priority #1: Direct verified per-year value from Official BPS Web API v1 database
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
              if (deltaBase !== 0) {
                deltaPct = ((diff / Math.abs(deltaBase)) * 100).toFixed(2);
              }
            }

            // Detect extreme unit mismatch (e.g., Rupiah 617,690 vs percent 6.16)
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
                )}% dari acuan (${scaleRef}). Periksa kesesuaian satuan tabel BPS #${
                  directBps.var_id || '-'
                }.`;
              }
            }

            const turvarTag = directBps.turvar_label ? ` [${directBps.turvar_label}]` : '';
            const resolvedUnit = unit || directBps.unit || '';
            const perYearSnippet = `[Web API BPS v1 · var_id ${directBps.var_id || '-'} · ${
              portalFallback.host
            }] ${directBps.table_title || indicatorName}${turvarTag} — ${regName} (${yr}, ${
              directBps.period || 'Tahunan'
            }): ${scrapedNum.toFixed(2)} ${resolvedUnit}. Deret BPS tersedia: ${directBps.historical_years.join(
              ', '
            )}.`;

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
              domain_trust: 'official_bps' as DomainTrust,
              availability_status: 'available' as AvailabilityStatus,
              confidence_score: confidenceScore,
              confidence_level: (anomalyFlag ? 'medium' : 'high') as ConfidenceLevel,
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

          // Fallback: Evidence-Locked AI Extraction for this specific (region, year)
          const extracted = aiExtractedMap.get(`${regCode}_${yr}`);
          const srcIdx = Number(extracted?.source_index);
          const matchedSource =
            Number.isInteger(srcIdx) && srcIdx >= 1 && srcIdx <= cappedEvidence.length
              ? cappedEvidence[srcIdx - 1]
              : null;

          const scrapedNum = parseNumericToken(extracted?.value);
          const matchedYear = clampString(extracted?.matched_year, 8) || '';
          const evidenceSnippet = clampString(
            extracted?.evidence_snippet ||
              directBps?.evidence_snippet ||
              matchedSource?.snippet ||
              '',
            280
          );
          const latestAvailableYear =
            clampString(extracted?.latest_available_year, 8) ||
            directBps?.latest_available_year ||
            '';
          const latestAvailableValue =
            clampString(
              extracted?.latest_available_value !== undefined &&
                extracted?.latest_available_value !== null
                ? String(extracted.latest_available_value)
                : '',
              32
            ) ||
            directBps?.latest_available_value ||
            '';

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
          if (
            scrapedNum !== null &&
            compareBase !== null &&
            audit.availability_status !== 'not_released_yet'
          ) {
            const diff = scrapedNum - compareBase;
            deltaPt = diff.toFixed(2);
            if (compareBase !== 0) {
              deltaPct = ((diff / Math.abs(compareBase)) * 100).toFixed(2);
            }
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
              (isUnavailable
                ? `Data resmi BPS tahun ${yr} belum tersedia pada database maupun publikasi BPS.`
                : ''),
            domain_trust:
              matchedSource?.domainTrust ||
              (directBps ? ('official_bps' as DomainTrust) : ('none' as DomainTrust)),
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

      const highCount = auditedItems.filter(
        (i: { confidence_level: ConfidenceLevel }) => i.confidence_level === 'high'
      ).length;
      const mediumCount = auditedItems.filter(
        (i: { confidence_level: ConfidenceLevel }) => i.confidence_level === 'medium'
      ).length;
      const lowCount = auditedItems.filter(
        (i: { confidence_level: ConfidenceLevel }) => i.confidence_level === 'low'
      ).length;
      const unavailableCount = auditedItems.filter(
        (i: { availability_status: AvailabilityStatus }) =>
          i.availability_status === 'not_released_yet'
      ).length;

      const sourceModeLabel = bpsApiResult.apiActive
        ? `Web API BPS v1 Resmi + ${cappedEvidence.length} sumber`
        : `${cappedEvidence.length} sumber web aktif`;

      const scrapeSummary = `Audit per-tahun selesai untuk "${indicatorName}" (${yearRangeLabel}) via ${sourceModeLabel}: ${highCount} akurasi tinggi (>=90%), ${mediumCount} perlu cek manual, ${lowCount} confidence rendah, ${unavailableCount} belum tersedia.`;
      let globalWarning = '';
      if (unavailableCount === auditedItems.length) {
        globalWarning = `Data resmi BPS periode ${yearRangeLabel} untuk "${indicatorName}" belum tersedia pada ${
          bpsApiResult.apiActive ? 'database Web API BPS' : 'publikasi publik BPS'
        }. Tidak ada baris yang dicentang otomatis.`;
      } else if (unavailableCount > 0 || lowCount > 0) {
        globalWarning = `Peringatan Verifikasi: ${unavailableCount} baris wilayah-tahun belum memiliki rilis resmi dan ${lowCount} baris ber-confidence rendah (<70%). Baris berisiko otomatis tidak dicentang.`;
      }

      res.json({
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
      });
    } catch (error: any) {
      console.error('Error in /api/ai/scrape-data:', error?.message || error);
      res.status(500).json({
        success: false,
        error: 'Gagal menjalankan Scraper BPS. Silakan periksa kata kunci atau coba lagi.',
      });
    }
  });

  // 3B. Scrape Values & Metadata for a Brand-New Indicator (Admin Console)
  app.post('/api/ai/scrape-new-indicator', async (req, res) => {
    try {
      const body = req.body || {};
      const indicatorName = clampString(body.indicatorName, 160);
      const regionCode = clampString(body.regionCode, 16) || '6108';
      const regionName = clampString(body.regionName, 80) || 'Kabupaten Kapuas Hulu';
      const targetYear = clampString(body.targetYear, 8) || '2025';
      const customQuery = clampString(body.customQuery, 160);

      if (indicatorName.length < 2) {
        res.status(400).json({
          success: false,
          error: 'Nama indikator baru wajib diisi (minimal 2 karakter).',
        });
        return;
      }

      // Stage 1: Priority #1 Official BPS Web API v1 + SIRUSA Metadata + Live Web Fallback in parallel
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
          ? evidenceList.slice(0, 6).map((e) => ({
              title: e.title || e.host,
              url: e.url,
            }))
          : DEFAULT_OFFICIAL_SOURCES;

      const ALLOWED_CATEGORIES = [
        'Statistik Ekonomi',
        'Statistik Demografi & Sosial',
        'Statistik Lingkungan Hidup & Multi-Domain',
      ];
      const ALLOWED_CHANGES_UNITS = [
        'persen',
        'poin',
        'persen poin',
        'tahun',
        'jiwa',
        'ribu jiwa',
        'ribu ton',
        'juta Rupiah',
        'triliun Rupiah',
        'Rp/kapita/bulan',
        'Rupiah',
      ];
      const ALLOWED_PERIODS = ['Tahunan', 'Semesteran', 'Triwulanan', 'Bulanan'];

      let parsed: any = null;
      {
        const sirusaBlock = sirusaMeta
          ? `\nREFERENSI METADATA SIRUSA BPS (${sirusaMeta.url}):\n${sirusaMeta.snippet}\n`
          : '';
        const evidenceBlock =
          evidenceList.length > 0
            ? evidenceList
                .map(
                  (e) =>
                    `[SRC-${e.index}] (${e.domainTrust} | ${e.host})\nJudul: ${e.title}\nTeks: ${e.snippet}`
                )
                .join('\n\n')
            : '(Tidak ditemukan cuplikan langsung dari pencarian web BPS.)';

        const prompt = `Anda membantu Redaksi BLINDSPOT menambahkan INDIKATOR STATISTIK BARU dan mengambil nilainya secara ketat HANYA dari TEKS BUKTI BPS & METADATA SIRUSA di bawah.

Permintaan Indikator Baru:
- Nama Indikator: ${indicatorName}
- Wilayah: ${regionName} (kode ${regionCode})
- Target Tahun: ${targetYear}
${customQuery ? `- Kata kunci tambahan: ${customQuery}` : ''}
${sirusaBlock}
ATURAN KETAT ANTI-HALUSINASI:
1. HANYA ekstrak "scraped_value" jika angka untuk "${indicatorName}" di "${regionName}" tahun "${targetYear}" BENAR-BENAR TERTULIS di TEKS BUKTI [SRC-1..N].
2. Jika tahun "${targetYear}" (terutama 2026) BELUM TERSEDIA di TEKS BUKTI, WAJIB set:
   "scraped_value": null,
   "availability_status": "not_released_yet",
   dan jika ada nilai tahun terakhir (mis. 2024 atau 2025) yang tertulis di TEKS BUKTI, isi "latest_available_year" dan "latest_available_value".
3. Untuk "historical_years" dan "historical_values", HANYA masukkan pasangan tahun & angka yang benar-benar ada di TEKS BUKTI (boleh 1-10 titik). DILARANG mengarang angka deret historis.
4. Sertakan "source_index" (nomor integer [SRC-X]) dan "evidence_snippet" berupa kutipan kalimat PERSIS (verbatim) dari [SRC-X].
5. Pilihkan klasifikasi statistik yang tepat:
   - category: salah satu dari ${JSON.stringify(ALLOWED_CATEGORIES)}
   - direction_semantics: salah satu dari "higher_is_better", "lower_is_better", atau "neutral". Gunakan "neutral" untuk indikator referensi yang tidak memiliki arah baik/buruk absolut (misalnya Garis Kemiskinan, Jumlah Penduduk, Kepadatan Penduduk, Upah Minimum, Rasio Jenis Kelamin, Luas Wilayah).
   - unit: satuan asli yang akurat sesuai publikasi BPS (boleh satuan kustom bila di luar daftar standar, misal "Rp/kapita/bulan", "kg/kapita", "unit", "indeks").
   - changes_unit: salah satu dari ${JSON.stringify(ALLOWED_CHANGES_UNITS)} atau satuan perubahan kustom yang paling sesuai (maks 40 karakter).
   - periods: salah satu dari ${JSON.stringify(ALLOWED_PERIODS)}
6. Gunakan REFERENSI METADATA SIRUSA BPS (jika tersedia) untuk menulis "description" yang akurat dan ringkas, lalu susun "hook_headline", "factfulness_myth", dan "factfulness_reality" yang tajam dan membumi (tanpa menyebut nama tokoh/konsultan atau em-dash).

TEKS BUKTI LIVE:
${evidenceBlock}

Kembalikan HANYA objek JSON valid:
{
  "scraped_value": "68.50 atau null",
  "unit": "persen",
  "matched_year": "${targetYear}",
  "period": "Agustus / Maret / Januari-Desember",
  "periods": "Tahunan",
  "release_date": "${targetYear}-12-01",
  "category": "Statistik Ekonomi",
  "direction_semantics": "higher_is_better | lower_is_better | neutral",
  "changes_unit": "persen poin",
  "historical_years": ["2024", "2025"],
  "historical_values": [67.8, 68.5],
  "description": "Definisi konsep resmi sesuai standar Metadata Indikator SIRUSA BPS (sirusa.web.bps.go.id/metadata), ringkas dan akurat (maks 400 karakter)",
  "hook_headline": "Judul temuan jurnalisme data yang netral dan lugas (maks 140 karakter)",
  "factfulness_myth": "Anggapan umum yang sering keliru tentang indikator ini (maks 180 karakter)",
  "factfulness_reality": "Fakta statistik berbasis metodologi BPS (maks 220 karakter)",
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
      }

      // Stage 3: Deterministic audit (Direct BPS Web API v1 takes top precedence)
      const srcIdx = Number(parsed?.source_index);
      const matchedSource =
        Number.isInteger(srcIdx) && srcIdx >= 1 && srcIdx <= evidenceList.length
          ? evidenceList[srcIdx - 1]
          : null;

      const useDirectBps = Boolean(
        directBps && directBps.target_year_available && directBps.value !== null
      );

      const scrapedNum = useDirectBps
        ? directBps!.value
        : parseNumericToken(parsed?.scraped_value);
      const matchedYear = useDirectBps
        ? targetYear
        : clampString(parsed?.matched_year, 8) || directBps?.matched_year || '';
      const evidenceSnippet = useDirectBps
        ? directBps!.evidence_snippet
        : clampString(
            parsed?.evidence_snippet ||
              directBps?.evidence_snippet ||
              matchedSource?.snippet ||
              '',
            320
          );
      const latestAvailableYear =
        directBps?.latest_available_year || clampString(parsed?.latest_available_year, 8);
      const latestAvailableValue =
        directBps?.latest_available_value ||
        clampString(
          parsed?.latest_available_value !== undefined &&
            parsed?.latest_available_value !== null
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
      const verifiedValueStr =
        !isUnavailable && scrapedNum !== null ? scrapedNum.toFixed(2) : null;

      // Filter historical series strictly to valid numbers (prefer full multi-year BPS Web API series when available)
      let histYears: string[] = [];
      let histValues: number[] = [];
      if (directBps && directBps.historical_years.length > 0) {
        for (let i = 0; i < directBps.historical_years.length; i++) {
          const yr = directBps.historical_years[i];
          const vl = directBps.historical_values[i];
          if (isUnavailable && yr === targetYear) continue;
          histYears.push(yr);
          histValues.push(vl);
        }
      } else if (
        Array.isArray(parsed?.historical_years) &&
        Array.isArray(parsed?.historical_values)
      ) {
        const len = Math.min(parsed.historical_years.length, parsed.historical_values.length, 10);
        for (let i = 0; i < len; i++) {
          const yr = clampString(String(parsed.historical_years[i] ?? ''), 12);
          const vl = parseNumericToken(parsed.historical_values[i]);
          if (/^\d{4}$/.test(yr) && vl !== null) {
            // Do not include targetYear in historical series if targetYear was flagged unreleased
            if (isUnavailable && yr === targetYear) continue;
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
        if (prev !== 0) {
          calcPercent = ((diff / Math.abs(prev)) * 100).toFixed(2);
        }
      }

      const category = ALLOWED_CATEGORIES.includes(parsed?.category)
        ? parsed.category
        : 'Statistik Ekonomi';
      const directionSemantics: 'higher_is_better' | 'lower_is_better' | 'neutral' =
        parsed?.direction_semantics === 'neutral'
          ? 'neutral'
          : parsed?.direction_semantics === 'lower_is_better'
          ? 'lower_is_better'
          : parsed?.direction_semantics === 'higher_is_better'
          ? 'higher_is_better'
          : inferDirectionSemanticsFallback(indicatorName);
      const rawChangesUnit = clampString(parsed?.changes_unit, 40);
      const changesUnit = ALLOWED_CHANGES_UNITS.includes(rawChangesUnit)
        ? rawChangesUnit
        : rawChangesUnit || 'persen poin';
      const periods = ALLOWED_PERIODS.includes(parsed?.periods)
        ? parsed.periods
        : 'Tahunan';

      res.json({
        success: true,
        result: {
          indicator_name: indicatorName,
          region_code: regionCode,
          region_name: regionName,
          target_year: targetYear,
          scraped_value: verifiedValueStr,
          unit: (useDirectBps && directBps?.unit) || clampString(parsed?.unit, 50) || 'persen',
          matched_year: matchedYear || (isUnavailable ? latestAvailableYear : targetYear),
          period:
            (useDirectBps && directBps?.period) ||
            clampString(parsed?.period, 55) ||
            'Januari-Desember',
          periods,
          release_date:
            clampString(parsed?.release_date, 20) ||
            `${isUnavailable && latestAvailableYear ? latestAvailableYear : targetYear}-12-01`,
          category,
          direction_semantics: directionSemantics,
          changes_unit: changesUnit,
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
            (isUnavailable
              ? `Publikasi resmi BPS tahun ${targetYear} untuk "${indicatorName}" di ${regionName} belum ditemukan.`
              : ''),
          domain_trust: useDirectBps
            ? ('official_bps' as DomainTrust)
            : matchedSource?.domainTrust || (sirusaMeta ? ('official_bps' as DomainTrust) : ('none' as DomainTrust)),
          availability_status: audit.availability_status,
          confidence_score: audit.confidence_score,
          confidence_level: audit.confidence_level,
          warning_message: audit.warning_message,
          latest_available_year: latestAvailableYear,
          latest_available_value: latestAvailableValue,
          groundingSources,
          scrapedAt: new Date().toISOString(),
        },
      });
    } catch (error: any) {
      console.error('Error in /api/ai/scrape-new-indicator:', error?.message || error);
      res.status(500).json({
        success: false,
        error: 'Gagal mengambil nilai scrape untuk indikator baru. Silakan coba lagi.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*all', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BLINDSPOT Server running on http://localhost:${PORT}`);
  });
}

startServer();
