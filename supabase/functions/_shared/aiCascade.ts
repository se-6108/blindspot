export type ExternalProviderId =
  | 'groq'
  | 'openrouter'
  | 'cerebras'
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

export function getConfiguredExternalProviders(): ExternalProviderConfig[] {
  const providers: ExternalProviderConfig[] = [];

  const groqKey = cleanEnvSecret('GROQ_API_KEY');
  if (groqKey && groqKey !== 'MY_GROQ_API_KEY') {
    providers.push({
      id: 'groq',
      label: 'Groq',
      endpoint: 'https://api.groq.com/openai/v1/chat/completions',
      apiKey: groqKey,
      models: dedupeModels([
        cleanEnvSecret('GROQ_MODEL'),
        'openai/gpt-oss-120b',
        'llama-3.3-70b-versatile',
        'qwen/qwen3-32b',
        'llama-3.1-8b-instant',
      ]),
    });
  }

  const openRouterKey = cleanEnvSecret('OPENROUTER_API_KEY');
  if (openRouterKey && openRouterKey !== 'MY_OPENROUTER_API_KEY') {
    const appUrl = cleanEnvSecret('APP_URL') || 'https://blindspot.kapuashulu.id';
    providers.push({
      id: 'openrouter',
      label: 'OpenRouter',
      endpoint: 'https://openrouter.ai/api/v1/chat/completions',
      apiKey: openRouterKey,
      models: dedupeModels([
        cleanEnvSecret('OPENROUTER_MODEL'),
        'deepseek/deepseek-chat-v3-0324:free',
        'meta-llama/llama-3.3-70b-instruct:free',
        'google/gemma-3-27b-it:free',
      ]),
      extraHeaders: {
        'HTTP-Referer': appUrl,
        'X-Title': 'BLINDSPOT Data Journalism Platform',
      },
    });
  }

  const cerebrasKey = cleanEnvSecret('CEREBRAS_API_KEY');
  if (cerebrasKey && cerebrasKey !== 'MY_CEREBRAS_API_KEY') {
    providers.push({
      id: 'cerebras',
      label: 'Cerebras',
      endpoint: 'https://api.cerebras.ai/v1/chat/completions',
      apiKey: cerebrasKey,
      models: dedupeModels([cleanEnvSecret('CEREBRAS_MODEL'), 'llama-3.3-70b']),
    });
  }

  const deepseekKey = cleanEnvSecret('DEEPSEEK_API_KEY');
  if (deepseekKey && deepseekKey !== 'MY_DEEPSEEK_API_KEY') {
    providers.push({
      id: 'deepseek',
      label: 'DeepSeek',
      endpoint: 'https://api.deepseek.com/chat/completions',
      apiKey: deepseekKey,
      models: ['deepseek-chat'],
    });
  }

  const openaiKey = cleanEnvSecret('OPENAI_API_KEY');
  if (openaiKey && openaiKey !== 'MY_OPENAI_API_KEY') {
    providers.push({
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
    providers.push({
      id: 'custom',
      label: 'External AI',
      endpoint: normalizedEndpoint,
      apiKey: customKey,
      models: [customModel],
    });
  }

  return providers;
}

async function callExternalOpenAICompatible(
  provider: ExternalProviderConfig,
  systemPrompt: string,
  userPrompt: string,
  temperature = 0.3
): Promise<{ parsed: any; modelUsed: string }> {
  let lastError = new Error(`Provider ${provider.label} unavailable`);

  for (const model of provider.models) {
    try {
      const isReasoningModel =
        model.includes('gpt-oss') ||
        model.includes('deepseek-r1') ||
        model.includes('qwen3') ||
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
        signal: AbortSignal.timeout(35000),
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
            signal: AbortSignal.timeout(35000),
          });
          if (retryRes.ok) {
            const retryJson: any = await retryRes.json();
            const content = retryJson?.choices?.[0]?.message?.content || '{}';
            const parsed = extractJsonFromText(content);
            return { parsed, modelUsed: model };
          }
        }
        lastError = new Error(`HTTP ${response.status} from ${provider.id} (${model})`);
        continue;
      }

      const data: any = await response.json();
      const content = data?.choices?.[0]?.message?.content || '{}';
      const parsed = extractJsonFromText(content);
      return { parsed, modelUsed: model };
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
    }
  }

  throw lastError;
}

function extractGeminiGroundingSources(responseJson: any): GroundingSourceLink[] {
  const chunks = responseJson?.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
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

export async function runSmartAiCascade(
  systemPrompt: string,
  userPrompt: string,
  validateParsed: (parsed: any) => boolean,
  temperature = 0.3
): Promise<{ parsed: any; groundingSources: GroundingSourceLink[] }> {
  const configuredExternal = getConfiguredExternalProviders();

  for (const provider of configuredExternal) {
    try {
      const { parsed } = await callExternalOpenAICompatible(
        provider,
        systemPrompt,
        userPrompt,
        temperature
      );
      if (parsed && validateParsed(parsed)) {
        return { parsed, groundingSources: [] };
      }
    } catch {
      // Automatically cascade to the next configured provider/model
    }
  }

  const geminiKey = cleanEnvSecret('GEMINI_API_KEY');
  if (configuredExternal.length === 0 && (!geminiKey || geminiKey === 'MY_GEMINI_API_KEY')) {
    throw new Error('NO_AI_KEY_CONFIGURED');
  }

  if (geminiKey && geminiKey !== 'MY_GEMINI_API_KEY') {
    const geminiModels = ['gemini-2.5-flash', 'gemini-2.0-flash'];
    for (const model of geminiModels) {
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          model
        )}:generateContent?key=${encodeURIComponent(geminiKey)}`;

        const resp = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }],
              },
            ],
            generationConfig: {
              temperature,
              responseMimeType: 'application/json',
            },
          }),
          signal: AbortSignal.timeout(35000),
        });

        if (!resp.ok) continue;
        const json: any = await resp.json();
        const rawText =
          json?.candidates?.[0]?.content?.parts
            ?.map((p: any) => p?.text || '')
            .join('\n') || '{}';
        const parsed = extractJsonFromText(rawText);
        if (parsed && validateParsed(parsed)) {
          return {
            parsed,
            groundingSources: extractGeminiGroundingSources(json),
          };
        }
      } catch {
        // Try next Gemini model
      }
    }
  }

  throw new Error('ALL_AI_MODELS_UNAVAILABLE');
}
