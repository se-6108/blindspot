-- ============================================================================
-- BLINDSPOT Kabupaten Kapuas Hulu (6108) — Modul Anti-Sleep (Keep-Alive)
-- Migration: 002_keepalive_heartbeat.sql
--
-- Tujuan:
-- Menjaga proyek Supabase Free Tier tetap aktif (tidak auto-pause setelah 7 hari
-- tanpa aktivitas) menggunakan tabel heartbeat 1 baris yang aman dari spam write.
-- ============================================================================

-- 1. Tabel Singleton 1 Baris (tidak akan pernah membengkak memenuhi kuota storage)
CREATE TABLE IF NOT EXISTS public.keepalive_heartbeat (
  id TEXT PRIMARY KEY DEFAULT 'heartbeat' CHECK (id = 'heartbeat'),
  last_ping_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ping_count BIGINT NOT NULL DEFAULT 0 CHECK (ping_count >= 0),
  last_source TEXT NOT NULL DEFAULT 'manual' CHECK (
    last_source IN ('github-actions', 'external-cron', 'admin-console', 'manual')
  ),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Inisialisasi baris singleton awal secara idempoten
INSERT INTO public.keepalive_heartbeat (id, last_ping_at, ping_count, last_source)
VALUES ('heartbeat', now(), 0, 'manual')
ON CONFLICT (id) DO NOTHING;

-- 2. Aktifkan RLS Ketat: Publik hanya bisa membaca status, tidak bisa write langsung
ALTER TABLE public.keepalive_heartbeat ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "keepalive_public_read" ON public.keepalive_heartbeat;
CREATE POLICY "keepalive_public_read"
  ON public.keepalive_heartbeat
  FOR SELECT
  TO anon, authenticated
  USING (true);

-- 3. RPC Aman & Terproteksi Rate-Limit (maksimal 1 write per 5 menit)
--    - Memastikan ada query nyata ke PostgreSQL setiap kali dipanggil
--    - Mencegah spam write jika endpoint publik dipanggil berulang kali dalam hitungan detik
CREATE OR REPLACE FUNCTION public.record_keepalive_ping(p_source TEXT DEFAULT 'manual')
RETURNS TABLE (
  last_ping_at TIMESTAMPTZ,
  ping_count BIGINT,
  last_source TEXT,
  write_recorded BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_safe_source TEXT;
  v_row public.keepalive_heartbeat%ROWTYPE;
BEGIN
  v_safe_source := CASE
    WHEN p_source IN ('github-actions', 'external-cron', 'admin-console', 'manual')
      THEN p_source
    ELSE 'manual'
  END;

  SELECT *
  INTO v_row
  FROM public.keepalive_heartbeat
  WHERE id = 'heartbeat';

  IF NOT FOUND THEN
    INSERT INTO public.keepalive_heartbeat (id, last_ping_at, ping_count, last_source, updated_at)
    VALUES ('heartbeat', now(), 1, v_safe_source, now())
    RETURNING * INTO v_row;

    RETURN QUERY SELECT v_row.last_ping_at, v_row.ping_count, v_row.last_source, true;
    RETURN;
  END IF;

  -- Rate-limit write: hanya UPDATE jika jarak dari ping terakhir >= 5 menit
  IF (now() - v_row.last_ping_at) >= INTERVAL '5 minutes' OR v_row.ping_count = 0 THEN
    UPDATE public.keepalive_heartbeat
    SET
      last_ping_at = now(),
      ping_count = v_row.ping_count + 1,
      last_source = v_safe_source,
      updated_at = now()
    WHERE id = 'heartbeat'
    RETURNING * INTO v_row;

    RETURN QUERY SELECT v_row.last_ping_at, v_row.ping_count, v_row.last_source, true;
  ELSE
    RETURN QUERY SELECT v_row.last_ping_at, v_row.ping_count, v_row.last_source, false;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.record_keepalive_ping(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_keepalive_ping(TEXT) TO anon, authenticated;
