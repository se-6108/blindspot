import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { handleCorsPreflight, jsonResponse } from '../_shared/cors.ts';

const ALLOWED_SOURCES = new Set([
  'github-actions',
  'external-cron',
  'admin-console',
  'manual',
]);

Deno.serve(async (req: Request) => {
  const { response: preflight, headers: corsHeaders, originAllowed } = handleCorsPreflight(req, {
    allowPublicWildcard: true,
  });
  if (preflight) return preflight;

  if (!originAllowed) {
    return jsonResponse({ ok: false, error: 'Origin tidak diizinkan.' }, 403, corsHeaders);
  }

  if (req.method !== 'GET' && req.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Method tidak diizinkan.' }, 405, corsHeaders);
  }

  const startedAt = Date.now();
  const url = new URL(req.url);
  const rawSource = (url.searchParams.get('source') || 'manual').trim().toLowerCase();
  const safeSource = ALLOWED_SOURCES.has(rawSource) ? rawSource : 'manual';

  const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') || '';

  if (!supabaseUrl || !supabaseAnonKey) {
    return jsonResponse(
      {
        ok: false,
        status: 'misconfigured',
        error: 'SUPABASE_URL atau SUPABASE_ANON_KEY tidak ditemukan pada runtime Edge Function.',
      },
      500,
      corsHeaders
    );
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  try {
    // Primary: call rate-limited singleton heartbeat RPC (002_keepalive_heartbeat.sql)
    const { data: rpcData, error: rpcError } = await supabase.rpc('record_keepalive_ping', {
      p_source: safeSource,
    });

    if (!rpcError && Array.isArray(rpcData) && rpcData.length > 0) {
      const row = rpcData[0];
      return jsonResponse(
        {
          ok: true,
          status: 'alive',
          database: 'connected',
          mode: 'heartbeat_rpc',
          source: safeSource,
          checked_at: new Date().toISOString(),
          latency_ms: Date.now() - startedAt,
          last_ping_at: row.last_ping_at,
          ping_count: Number(row.ping_count) || 0,
          write_recorded: Boolean(row.write_recorded),
        },
        200,
        corsHeaders
      );
    }

    // Fallback: ultra-lightweight SELECT query on brand_settings so DB stays awake
    // even if 002_keepalive_heartbeat.sql has not been executed yet
    const { error: selectError } = await supabase
      .from('brand_settings')
      .select('id')
      .limit(1);

    if (selectError) {
      return jsonResponse(
        {
          ok: false,
          status: 'degraded',
          database: 'error',
          checked_at: new Date().toISOString(),
          latency_ms: Date.now() - startedAt,
          error: 'Gagal menjalankan query keep-alive ke PostgreSQL.',
        },
        503,
        corsHeaders
      );
    }

    return jsonResponse(
      {
        ok: true,
        status: 'alive',
        database: 'connected',
        mode: 'fallback_select',
        source: safeSource,
        checked_at: new Date().toISOString(),
        latency_ms: Date.now() - startedAt,
      },
      200,
      corsHeaders
    );
  } catch (err) {
    console.error('Error in keep-alive function:', err);
    return jsonResponse(
      {
        ok: false,
        status: 'error',
        database: 'unreachable',
        checked_at: new Date().toISOString(),
        latency_ms: Date.now() - startedAt,
        error: 'Gagal menghubungi database Supabase.',
      },
      503,
      corsHeaders
    );
  }
});
