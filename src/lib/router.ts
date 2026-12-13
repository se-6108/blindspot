/**
 * Subpath-aware client-side router for BLINDSPOT.
 * Works seamlessly on both local dev ('/admin') and GitHub Pages ('/blindspot/admin'),
 * as well as hash fallback ('#/admin').
 */

export function getBasePath(): string {
  const raw = (import.meta.env.BASE_URL || '/').trim();
  const withLeading = raw.startsWith('/') ? raw : `/${raw}`;
  return withLeading.endsWith('/') ? withLeading : `${withLeading}/`;
}

export function getRelativeRoutePath(): string {
  if (typeof window === 'undefined') return '';

  const hash = (window.location.hash || '').trim().toLowerCase();
  if (hash === '#/admin' || hash.startsWith('#/admin/')) {
    return hash.slice(2).replace(/^\/+|\/+$/g, '');
  }

  const basePath = getBasePath();
  const pathname = window.location.pathname || '/';

  let relative = pathname;
  if (basePath !== '/' && pathname.toLowerCase().startsWith(basePath.toLowerCase())) {
    relative = pathname.slice(basePath.length);
  } else if (basePath !== '/' && pathname.toLowerCase() === basePath.slice(0, -1).toLowerCase()) {
    relative = '';
  }

  return relative.replace(/^\/+|\/+$/g, '').toLowerCase();
}

export function isAdminPath(): boolean {
  const rel = getRelativeRoutePath();
  return rel === 'admin' || rel.startsWith('admin/');
}

export function getAdminUrl(): string {
  return `${getBasePath()}admin`;
}

export function getHomeUrl(): string {
  return getBasePath();
}

export function navigateToAdmin(): void {
  if (typeof window === 'undefined') return;
  const target = getAdminUrl();
  if (window.location.pathname !== target || window.location.hash) {
    window.history.pushState({}, '', target);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

export function navigateToHome(): void {
  if (typeof window === 'undefined') return;
  const target = getHomeUrl();
  if (window.location.pathname !== target || window.location.hash) {
    window.history.pushState({}, '', target);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

export function getArticleIdFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const art = params.get('artikel') || params.get('article');
    return art && art.trim() ? art.trim() : null;
  } catch {
    return null;
  }
}

export function buildArticleShareUrl(articleId: string): string {
  if (typeof window === 'undefined') {
    return `https://se-6108.github.io/blindspot/?artikel=${encodeURIComponent(articleId)}`;
  }
  const basePath = getBasePath();
  const origin = window.location.origin;
  return `${origin}${basePath}?artikel=${encodeURIComponent(articleId)}`;
}

export function syncArticleUrlParam(articleId: string | null): void {
  if (typeof window === 'undefined' || isAdminPath()) return;
  try {
    const url = new URL(window.location.href);
    if (articleId) {
      url.searchParams.set('artikel', articleId);
    } else {
      url.searchParams.delete('artikel');
      url.searchParams.delete('article');
    }
    const nextRelative = `${url.pathname}${url.search}${url.hash}`;
    const currentRelative = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextRelative !== currentRelative) {
      window.history.replaceState({}, '', nextRelative);
    }
  } catch {
    // ignore URL update error
  }
}
