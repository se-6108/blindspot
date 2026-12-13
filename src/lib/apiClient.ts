import {
  getSupabaseAccessToken,
  isSupabaseConfigured,
  SUPABASE_ANON_KEY,
  SUPABASE_URL,
} from './supabase';

/**
 * Resolves a public static asset path cleanly for both root dev ('/')
 * and GitHub Pages subpath deployments ('/<repo-name>/').
 */
export function resolveAssetUrl(relativePath: string): string {
  const base = import.meta.env.BASE_URL || '/';
  const cleanBase = base.endsWith('/') ? base : `${base}/`;
  const cleanPath = relativePath.replace(/^\/+/, '');
  return `${cleanBase}${cleanPath}`;
}

/**
 * Maps internal /api/* paths to Supabase Edge Functions when Supabase is configured,
 * or keeps local Express /api/* routes when running locally without Supabase env vars.
 */
function resolveApiEndpoint(
  localPath: string,
  init?: RequestInit
): { url: string; init: RequestInit; isEdgeFunction: boolean } {
  const useEdgeFunctions =
    isSupabaseConfigured && import.meta.env.VITE_USE_LOCAL_API !== 'true';

  if (!useEdgeFunctions) {
    return { url: localPath, init: init || {}, isEdgeFunction: false };
  }

  const baseFnUrl = `${SUPABASE_URL.replace(/\/+$/, '')}/functions/v1`;
  const parsed = new URL(localPath, 'https://local.invalid');
  const pathname = parsed.pathname;

  if (pathname === '/api/ai/analyze-chart') {
    return {
      url: `${baseFnUrl}/ai-analyze-chart`,
      init: init || {},
      isEdgeFunction: true,
    };
  }

  if (pathname === '/api/ai/generate-article') {
    return {
      url: `${baseFnUrl}/ai-generate-article`,
      init: init || {},
      isEdgeFunction: true,
    };
  }

  if (pathname === '/api/bps/status') {
    return {
      url: `${baseFnUrl}/bps-proxy?action=status`,
      init: init || {},
      isEdgeFunction: true,
    };
  }

  if (pathname === '/api/bps/browse') {
    const qs = new URLSearchParams(parsed.search);
    qs.set('action', 'browse');
    return {
      url: `${baseFnUrl}/bps-proxy?${qs.toString()}`,
      init: init || {},
      isEdgeFunction: true,
    };
  }

  if (pathname === '/api/bps/variable-data') {
    const qs = new URLSearchParams(parsed.search);
    qs.set('action', 'variable-data');
    return {
      url: `${baseFnUrl}/bps-proxy?${qs.toString()}`,
      init: init || {},
      isEdgeFunction: true,
    };
  }

  if (pathname === '/api/ai/scrape-data') {
    let patchedBody = init?.body;
    if (typeof patchedBody === 'string') {
      try {
        const obj = JSON.parse(patchedBody);
        patchedBody = JSON.stringify({ ...obj, mode: 'scrape-data' });
      } catch {
        // leave body as-is
      }
    }
    return {
      url: `${baseFnUrl}/ai-scrape-bps`,
      init: { ...(init || {}), body: patchedBody },
      isEdgeFunction: true,
    };
  }

  if (pathname === '/api/ai/scrape-new-indicator') {
    let patchedBody = init?.body;
    if (typeof patchedBody === 'string') {
      try {
        const obj = JSON.parse(patchedBody);
        patchedBody = JSON.stringify({ ...obj, mode: 'scrape-new-indicator' });
      } catch {
        // leave body as-is
      }
    }
    return {
      url: `${baseFnUrl}/ai-scrape-bps`,
      init: { ...(init || {}), body: patchedBody },
      isEdgeFunction: true,
    };
  }

  if (pathname === '/api/supabase/keep-alive') {
    const qs = new URLSearchParams(parsed.search);
    if (!qs.has('source')) {
      qs.set('source', 'admin-console');
    }
    return {
      url: `${baseFnUrl}/keep-alive?${qs.toString()}`,
      init: init || {},
      isEdgeFunction: true,
    };
  }

  return { url: localPath, init: init || {}, isEdgeFunction: false };
}

/**
 * Unified fetch wrapper that transparently calls Supabase Edge Functions in production
 * (with apikey + active user JWT Bearer token) or local Express routes in dev preview.
 */
export async function apiFetch(
  localPath: string,
  init?: RequestInit
): Promise<Response> {
  const { url, init: resolvedInit, isEdgeFunction } = resolveApiEndpoint(
    localPath,
    init
  );

  if (!isEdgeFunction) {
    return fetch(url, resolvedInit);
  }

  const headers = new Headers(resolvedInit.headers || {});
  headers.set('apikey', SUPABASE_ANON_KEY);

  const accessToken = await getSupabaseAccessToken();
  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  } else {
    headers.set('Authorization', `Bearer ${SUPABASE_ANON_KEY}`);
  }

  return fetch(url, {
    ...resolvedInit,
    headers,
  });
}
