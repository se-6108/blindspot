const DEFAULT_DEV_ORIGINS = [
  'http://localhost:3000',
  'http://localhost:5173',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:5173',
];

function getAllowedOrigins(): string[] {
  const raw = Deno.env.get('ALLOWED_ORIGINS') || '';
  const configured = raw
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return Array.from(new Set([...configured, ...DEFAULT_DEV_ORIGINS]));
}

export function buildCorsHeaders(
  req: Request,
  options: { allowPublicWildcard?: boolean } = {}
): { headers: Record<string, string>; originAllowed: boolean } {
  const requestOrigin = (req.headers.get('origin') || '').trim().replace(/\/+$/, '');
  const allowed = getAllowedOrigins();

  const isExactMatch = Boolean(requestOrigin && allowed.includes(requestOrigin));
  const isLocalOrigin =
    requestOrigin.startsWith('http://localhost:') ||
    requestOrigin.startsWith('http://127.0.0.1:');

  const hasCustomOriginConfigured = Boolean((Deno.env.get('ALLOWED_ORIGINS') || '').trim());

  let allowOriginValue = '';
  let originAllowed = false;

  if (!requestOrigin) {
    // Non-browser / server-to-server request
    allowOriginValue = allowed[0] || 'http://localhost:3000';
    originAllowed = true;
  } else if (isExactMatch || isLocalOrigin) {
    allowOriginValue = requestOrigin;
    originAllowed = true;
  } else if (options.allowPublicWildcard && !hasCustomOriginConfigured) {
    // Only if ALLOWED_ORIGINS has not been configured yet on a public non-authenticated endpoint
    allowOriginValue = requestOrigin;
    originAllowed = true;
  }

  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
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
