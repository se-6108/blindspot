const DEFAULT_DEV_ORIGINS = [
  'http://localhost:3000',
  'http://localhost:5173',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:5173',
];

const DEFAULT_PRODUCTION_ORIGINS = [
  'https://bps-6108.cloud',
  'https://www.bps-6108.cloud',
  'https://se-6108.github.io',
];

function normalizeOrigin(rawValue: string): string {
  const cleaned = rawValue
    .trim()
    .replace(/^["'`]+|["'`]+$/g, '')
    .trim();
  if (!cleaned) return '';
  if (cleaned === '*') return '*';
  try {
    if (/^https?:\/\//i.test(cleaned)) {
      return new URL(cleaned).origin.toLowerCase();
    }
    // Support bare hostnames configured in ALLOWED_ORIGINS (e.g. "bps-6108.cloud" or "se-6108.github.io/blindspot")
    if (/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(cleaned)) {
      return new URL(`https://${cleaned}`).origin.toLowerCase();
    }
  } catch {
    // Fallback to trimmed string without trailing slashes
  }
  return cleaned.replace(/\/+$/, '').toLowerCase();
}

function getAllowedOrigins(): { origins: string[]; hasWildcard: boolean } {
  const rawAllowed = Deno.env.get('ALLOWED_ORIGINS') || '';
  const rawAppUrl = Deno.env.get('APP_URL') || '';
  const combinedRaw = [rawAllowed, rawAppUrl].filter(Boolean).join(',');

  const parsed = combinedRaw
    .split(/[\n,;]+/)
    .map(normalizeOrigin)
    .filter(Boolean);

  const hasWildcard = parsed.includes('*');
  const origins = Array.from(
    new Set([
      ...parsed.filter((o) => o !== '*'),
      ...DEFAULT_PRODUCTION_ORIGINS,
      ...DEFAULT_DEV_ORIGINS,
    ])
  );
  return { origins, hasWildcard };
}

export function buildCorsHeaders(
  req: Request,
  options: { allowPublicWildcard?: boolean } = {}
): { headers: Record<string, string>; originAllowed: boolean } {
  const rawRequestOrigin = (req.headers.get('origin') || '').trim();
  const requestOrigin = normalizeOrigin(rawRequestOrigin);
  const { origins: allowed, hasWildcard } = getAllowedOrigins();

  const isExactMatch = Boolean(requestOrigin && allowed.includes(requestOrigin));
  const isLocalOrigin =
    requestOrigin.startsWith('http://localhost:') ||
    requestOrigin.startsWith('http://127.0.0.1:');
  const isGitHubPagesOrigin = /^https:\/\/[a-z0-9-]+\.github\.io$/i.test(requestOrigin);
  const isBpsCustomDomainOrigin = /^https:\/\/([a-z0-9-]+\.)*bps-6108\.cloud$/i.test(
    requestOrigin
  );

  const hasCustomOriginConfigured = Boolean(
    (Deno.env.get('ALLOWED_ORIGINS') || '').trim()
  );

  let allowOriginValue = '';
  let originAllowed = false;

  if (!requestOrigin) {
    // Non-browser / server-to-server request (e.g., GitHub Actions keep-alive cron)
    allowOriginValue = allowed[0] || 'https://bps-6108.cloud';
    originAllowed = true;
  } else if (
    isExactMatch ||
    isLocalOrigin ||
    hasWildcard ||
    isGitHubPagesOrigin ||
    isBpsCustomDomainOrigin
  ) {
    // Allowed origins (admin endpoints still enforce strict Bearer JWT + public.admins RBAC)
    allowOriginValue = rawRequestOrigin.replace(/\/+$/, '');
    originAllowed = true;
  } else if (options.allowPublicWildcard && !hasCustomOriginConfigured) {
    // Public unauthenticated endpoints (ai-analyze-chart, keep-alive)
    allowOriginValue = rawRequestOrigin.replace(/\/+$/, '');
    originAllowed = true;
  }

  const requestedHeaders = req.headers.get('access-control-request-headers');
  const allowedHeaders = requestedHeaders
    ? requestedHeaders
    : 'authorization, x-client-info, apikey, content-type';

  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': allowedHeaders,
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };

  if (allowOriginValue) {
    headers['Access-Control-Allow-Origin'] = allowOriginValue;
  }

  return { headers, originAllowed };
}

export function handleCorsPreflight(
  req: Request,
  options: { allowPublicWildcard?: boolean } = {}
): { response: Response | null; headers: Record<string, string>; originAllowed: boolean } {
  const { headers, originAllowed } = buildCorsHeaders(req, options);
  if (req.method === 'OPTIONS') {
    if (!originAllowed) {
      return {
        response: new Response('Origin not allowed', { status: 403, headers }),
        headers,
        originAllowed,
      };
    }
    return {
      response: new Response(null, { status: 204, headers }),
      headers,
      originAllowed,
    };
  }
  return { response: null, headers, originAllowed };
}

export function jsonResponse(
  body: unknown,
  status: number,
  corsHeaders: Record<string, string>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}
