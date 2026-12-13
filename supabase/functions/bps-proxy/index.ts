import { clampString } from '../_shared/aiCascade.ts';
import { requireAdmin } from '../_shared/auth.ts';
import {
  fetchBpsDynamicTableData,
  fetchBpsDynamicVariables,
  fetchBpsPressReleases,
  fetchBpsStrategicIndicators,
  getBpsApiKey,
  isValidBpsDomain,
  isValidBpsVarId,
} from '../_shared/bpsWebApi.ts';
import { handleCorsPreflight, jsonResponse } from '../_shared/cors.ts';

Deno.serve(async (req: Request) => {
  const { response: preflight, headers: corsHeaders, originAllowed } = handleCorsPreflight(req);
  if (preflight) return preflight;

  if (!originAllowed) {
    return jsonResponse({ success: false, error: 'Origin tidak diizinkan.' }, 403, corsHeaders);
  }

  if (req.method !== 'GET') {
    return jsonResponse({ success: false, error: 'Method tidak diizinkan.' }, 405, corsHeaders);
  }

  const auth = await requireAdmin(req, corsHeaders);
  if (!auth.ok && auth.errorResponse) {
    return auth.errorResponse;
  }

  try {
    const url = new URL(req.url);
    const action = clampString(url.searchParams.get('action'), 32) || 'status';

    if (action === 'status') {
      return jsonResponse(
        {
          configured: Boolean(getBpsApiKey()),
          provider: 'BPS Web API v1 (webapi.bps.go.id)',
        },
        200,
        corsHeaders
      );
    }

    if (!getBpsApiKey()) {
      return jsonResponse(
        {
          success: false,
          configured: false,
          error:
            'BPS_API_KEY belum dikonfigurasi di Supabase Secrets. Jalankan: supabase secrets set BPS_API_KEY=...',
        },
        503,
        corsHeaders
      );
    }

    if (action === 'browse') {
      const domain = clampString(url.searchParams.get('domain'), 8) || '6108';
      const type = clampString(url.searchParams.get('type'), 24) || 'var';
      const keyword = clampString(url.searchParams.get('keyword'), 120);
      const page = Math.max(
        1,
        Math.min(50, parseInt(url.searchParams.get('page') || '1', 10) || 1)
      );

      if (!isValidBpsDomain(domain)) {
        return jsonResponse(
          {
            success: false,
            error: 'Kode domain BPS harus berupa 4 digit angka (mis. 6108, 6100, 0000).',
          },
          400,
          corsHeaders
        );
      }

      if (type === 'indicators') {
        const data = await fetchBpsStrategicIndicators(domain, page, keyword);
        return jsonResponse(
          { success: true, configured: true, domain, type, page, totalPages: data.totalPages, items: data.items },
          200,
          corsHeaders
        );
      }

      if (type === 'pressrelease') {
        const data = await fetchBpsPressReleases(domain, keyword, page);
        return jsonResponse(
          { success: true, configured: true, domain, type, page, totalPages: data.totalPages, items: data.items },
          200,
          corsHeaders
        );
      }

      const data = await fetchBpsDynamicVariables(domain, keyword, page);
      return jsonResponse(
        { success: true, configured: true, domain, type: 'var', page, totalPages: data.totalPages, items: data.items },
        200,
        corsHeaders
      );
    }

    if (action === 'variable-data') {
      const domain = clampString(url.searchParams.get('domain'), 8) || '6108';
      const varId = clampString(url.searchParams.get('varId'), 16);
      const targetYear = clampString(url.searchParams.get('targetYear'), 8) || '2025';

      if (!isValidBpsDomain(domain) || !isValidBpsVarId(varId)) {
        return jsonResponse(
          {
            success: false,
            error: 'Parameter domain (4 digit) dan varId (angka ID variabel BPS) wajib valid.',
          },
          400,
          corsHeaders
        );
      }

      const decoded = await fetchBpsDynamicTableData(domain, varId, targetYear);
      if (!decoded) {
        return jsonResponse(
          {
            success: false,
            error: `Tabel dinamis BPS #${varId} pada domain ${domain} tidak tersedia atau belum berisi data.`,
          },
          404,
          corsHeaders
        );
      }

      return jsonResponse({ success: true, ...decoded }, 200, corsHeaders);
    }

    return jsonResponse(
      { success: false, error: `Action '${action}' tidak dikenali.` },
      400,
      corsHeaders
    );
  } catch (err) {
    console.error('Error in bps-proxy:', err);
    return jsonResponse(
      { success: false, error: 'Gagal mengakses Web API BPS. Silakan coba lagi.' },
      500,
      corsHeaders
    );
  }
});
