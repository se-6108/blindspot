import { apiFetch } from './apiClient';
import { isSupabaseConfigured, supabase, SUPABASE_URL } from './supabase';

export interface KeepAlivePingResult {
  ok: boolean;
  mode: 'edge_function' | 'rpc_direct' | 'rest_fallback' | 'local_preview';
  latencyMs: number;
  checkedAt: string;
  lastPingAt?: string;
  pingCount?: number;
  message: string;
}

export function getKeepAliveEndpointUrl(source: 'external-cron' | 'github-actions' = 'external-cron'): string {
  if (!isSupabaseConfigured || !SUPABASE_URL) {
    return 'https://<PROJECT_REF>.supabase.co/functions/v1/keep-alive?source=external-cron';
  }
  return `${SUPABASE_URL.replace(/\/+$/, '')}/functions/v1/keep-alive?source=${source}`;
}

/**
 * Triggers a lightweight database keep-alive ping via Edge Function (primary),
 * falling back cleanly to direct Supabase RPC / SELECT query so Admin can verify
 * that the PostgreSQL instance responds and stays awake.
 */
export async function pingSupabaseKeepAlive(): Promise<KeepAlivePingResult> {
  const startedAt = performance.now();

  if (!isSupabaseConfigured || !supabase) {
    return {
      ok: true,
      mode: 'local_preview',
      latencyMs: Math.round(performance.now() - startedAt),
      checkedAt: new Date().toISOString(),
      message:
        'Mode Pratinjau Lokal aktif. Modul anti-sleep akan otomatis berjalan setelah VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY dikonfigurasi.',
    };
  }

  // 1) Primary: call Supabase Edge Function `keep-alive`
  try {
    const resp = await apiFetch('/api/supabase/keep-alive', { method: 'GET' });
    if (resp.ok) {
      const data = await resp.json().catch(() => null);
      if (data?.ok) {
        return {
          ok: true,
          mode: 'edge_function',
          latencyMs: Number(data.latency_ms) || Math.round(performance.now() - startedAt),
          checkedAt: data.checked_at || new Date().toISOString(),
          lastPingAt: data.last_ping_at,
          pingCount: typeof data.ping_count === 'number' ? data.ping_count : undefined,
          message:
            data.mode === 'heartbeat_rpc'
              ? 'Edge Function & tabel heartbeat PostgreSQL aktif merespons.'
              : 'Edge Function & query database PostgreSQL aktif merespons.',
        };
      }
    }
  } catch {
    // Fall through to direct Supabase client check
  }

  // 2) Secondary: direct RPC call (if 002_keepalive_heartbeat.sql is applied)
  try {
    const { data: rpcData, error: rpcError } = await supabase.rpc('record_keepalive_ping', {
      p_source: 'admin-console',
    });
    if (!rpcError && Array.isArray(rpcData) && rpcData.length > 0) {
      const row = rpcData[0];
      return {
        ok: true,
        mode: 'rpc_direct',
        latencyMs: Math.round(performance.now() - startedAt),
        checkedAt: new Date().toISOString(),
        lastPingAt: row.last_ping_at,
        pingCount: Number(row.ping_count) || 0,
        message: 'Query heartbeat PostgreSQL langsung berhasil (Edge Function belum di-deploy).',
      };
    }
  } catch {
    // Fall through to lightweight SELECT
  }

  // 3) Tertiary: ultra-lightweight SELECT query
  try {
    const { error } = await supabase.from('brand_settings').select('id').limit(1);
    if (!error) {
      return {
        ok: true,
        mode: 'rest_fallback',
        latencyMs: Math.round(performance.now() - startedAt),
        checkedAt: new Date().toISOString(),
        message: 'Koneksi query PostgreSQL aktif dan merespons normal.',
      };
    }
    return {
      ok: false,
      mode: 'rest_fallback',
      latencyMs: Math.round(performance.now() - startedAt),
      checkedAt: new Date().toISOString(),
      message: `Database merespons error: ${error.message}`,
    };
  } catch (err: any) {
    return {
      ok: false,
      mode: 'rest_fallback',
      latencyMs: Math.round(performance.now() - startedAt),
      checkedAt: new Date().toISOString(),
      message: err?.message || 'Gagal menghubungi database Supabase.',
    };
  }
}
