-- ============================================================================
-- BLINDSPOT Kabupaten Kapuas Hulu (6108) — Supabase PostgreSQL Schema & RLS
-- Migration: 001_init_schema.sql
-- Safe to run multiple times (idempotent) in Supabase SQL Editor.
-- ============================================================================

-- 1. Helper Trigger Function: auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 2. Admin Registry Table (RBAC source of truth)
CREATE TABLE IF NOT EXISTS public.admins (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE CHECK (char_length(email) BETWEEN 5 AND 160),
  role TEXT NOT NULL DEFAULT 'admin' CHECK (role = 'admin'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Helper Function: check whether current authenticated JWT belongs to an Admin
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admins a
    WHERE a.user_id = auth.uid()
      AND a.role = 'admin'
  );
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;

-- 4. Regions Table (16 Wilayah: 14 Kab/Kota Kalbar + Prov. Kalbar + Nasional)
CREATE TABLE IF NOT EXISTS public.regions (
  code TEXT PRIMARY KEY CHECK (code ~ '^\d{4}$'),
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 100),
  level TEXT NOT NULL CHECK (level IN ('Nasional', 'Provinsi', 'Kabupaten', 'Kota')),
  capital TEXT NOT NULL DEFAULT '' CHECK (char_length(capital) <= 100),
  area_km2 TEXT NOT NULL DEFAULT '' CHECK (char_length(area_km2) <= 60),
  population_summary TEXT NOT NULL DEFAULT '' CHECK (char_length(population_summary) <= 260),
  is_public BOOLEAN NOT NULL DEFAULT true,
  author_uid UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Strategic Indicators Table
CREATE TABLE IF NOT EXISTS public.indicators (
  id TEXT PRIMARY KEY CHECK (char_length(id) BETWEEN 2 AND 120),
  statistic_id TEXT NOT NULL CHECK (char_length(statistic_id) BETWEEN 2 AND 80),
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 180),
  category TEXT NOT NULL CHECK (
    category IN (
      'Statistik Ekonomi',
      'Statistik Demografi & Sosial',
      'Statistik Lingkungan Hidup & Multi-Domain'
    )
  ),
  value TEXT NOT NULL CHECK (char_length(value) BETWEEN 1 AND 32),
  unit TEXT NOT NULL CHECK (char_length(unit) BETWEEN 1 AND 60),
  is_show BOOLEAN NOT NULL DEFAULT true,
  is_public BOOLEAN NOT NULL DEFAULT true,
  description TEXT NOT NULL DEFAULT '' CHECK (char_length(description) <= 1200),
  hook_headline TEXT NOT NULL DEFAULT '' CHECK (char_length(hook_headline) <= 260),
  factfulness_myth TEXT NOT NULL DEFAULT '' CHECK (char_length(factfulness_myth) <= 400),
  factfulness_reality TEXT NOT NULL DEFAULT '' CHECK (char_length(factfulness_reality) <= 500),
  direction_semantics TEXT NOT NULL DEFAULT 'higher_is_better' CHECK (
    direction_semantics IN ('higher_is_better', 'lower_is_better')
  ),
  changes_unit TEXT NOT NULL DEFAULT 'persen' CHECK (char_length(changes_unit) <= 40),
  changes_in_percent TEXT NOT NULL DEFAULT '0' CHECK (char_length(changes_in_percent) <= 24),
  changes_in_point TEXT NOT NULL DEFAULT '0' CHECK (char_length(changes_in_point) <= 24),
  period TEXT NOT NULL DEFAULT 'Tahunan' CHECK (char_length(period) <= 80),
  month_num INTEGER NOT NULL DEFAULT 12 CHECK (month_num BETWEEN 1 AND 12),
  month TEXT NOT NULL DEFAULT 'Desember' CHECK (char_length(month) <= 40),
  periods TEXT NOT NULL DEFAULT 'Tahunan' CHECK (
    periods IN ('Tahunan', 'Semesteran', 'Triwulanan', 'Bulanan')
  ),
  year TEXT NOT NULL CHECK (year ~ '^\d{4}$'),
  release_date TEXT NOT NULL DEFAULT '' CHECK (char_length(release_date) <= 40),
  notes TEXT NOT NULL DEFAULT '' CHECK (char_length(notes) <= 800),
  default_theme TEXT NOT NULL DEFAULT 'clean editorial' CHECK (char_length(default_theme) <= 80),
  region_code TEXT NOT NULL CHECK (region_code ~ '^\d{4}$'),
  region_level TEXT NOT NULL CHECK (region_level IN ('Nasional', 'Provinsi', 'Kabupaten', 'Kota')),
  region_name TEXT NOT NULL CHECK (char_length(region_name) BETWEEN 2 AND 100),
  historical_years TEXT[] NOT NULL DEFAULT '{}'::TEXT[],
  historical_values DOUBLE PRECISION[] NOT NULL DEFAULT '{}'::DOUBLE PRECISION[],
  author_uid UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT indicators_history_length_match CHECK (
    coalesce(array_length(historical_years, 1), 0) = coalesce(array_length(historical_values, 1), 0)
    AND coalesce(array_length(historical_years, 1), 0) <= 30
  )
);

-- 6. Data Journalism Articles Table
CREATE TABLE IF NOT EXISTS public.articles (
  id TEXT PRIMARY KEY CHECK (char_length(id) BETWEEN 2 AND 120),
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 4 AND 220),
  category TEXT NOT NULL CHECK (
    category IN (
      'Statistik Ekonomi',
      'Statistik Demografi & Sosial',
      'Statistik Lingkungan Hidup & Multi-Domain'
    )
  ),
  kicker TEXT NOT NULL DEFAULT 'INVESTIGASI DATA' CHECK (char_length(kicker) <= 100),
  standfirst TEXT NOT NULL DEFAULT '' CHECK (char_length(standfirst) <= 500),
  key_takeaway TEXT NOT NULL DEFAULT '' CHECK (char_length(key_takeaway) <= 600),
  body_section_1_heading TEXT NOT NULL DEFAULT '' CHECK (char_length(body_section_1_heading) <= 200),
  body_section_1_text TEXT NOT NULL DEFAULT '' CHECK (char_length(body_section_1_text) <= 5000),
  pull_quote TEXT NOT NULL DEFAULT '' CHECK (char_length(pull_quote) <= 500),
  body_section_2_heading TEXT NOT NULL DEFAULT '' CHECK (char_length(body_section_2_heading) <= 200),
  body_section_2_text TEXT NOT NULL DEFAULT '' CHECK (char_length(body_section_2_text) <= 5000),
  primary_indicator_id TEXT NOT NULL DEFAULT '' CHECK (char_length(primary_indicator_id) <= 120),
  source_reference TEXT NOT NULL DEFAULT '' CHECK (char_length(source_reference) <= 2000),
  published_date TEXT NOT NULL DEFAULT '' CHECK (char_length(published_date) <= 40),
  year TEXT NOT NULL CHECK (year ~ '^\d{4}$'),
  read_time TEXT NOT NULL DEFAULT '5 menit baca' CHECK (char_length(read_time) <= 40),
  author_name TEXT NOT NULL DEFAULT 'Fayadh Abiyyi' CHECK (char_length(author_name) BETWEEN 2 AND 100),
  is_featured BOOLEAN NOT NULL DEFAULT false,
  is_public BOOLEAN NOT NULL DEFAULT true,
  author_uid UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. Brand & Hero Settings Table (singleton row id = 'brand')
CREATE TABLE IF NOT EXISTS public.brand_settings (
  id TEXT PRIMARY KEY DEFAULT 'brand' CHECK (id = 'brand'),
  preset_id TEXT NOT NULL CHECK (char_length(preset_id) BETWEEN 2 AND 60),
  brand_name TEXT NOT NULL CHECK (char_length(brand_name) BETWEEN 2 AND 80),
  sub_brand TEXT NOT NULL CHECK (char_length(sub_brand) BETWEEN 2 AND 140),
  hero_hook_headline TEXT NOT NULL CHECK (char_length(hero_hook_headline) BETWEEN 4 AND 260),
  hero_subhook TEXT NOT NULL CHECK (char_length(hero_subhook) BETWEEN 4 AND 480),
  is_public BOOLEAN NOT NULL DEFAULT true,
  author_uid UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 8. Indexes for fast filtering
CREATE INDEX IF NOT EXISTS idx_indicators_region_code ON public.indicators (region_code);
CREATE INDEX IF NOT EXISTS idx_indicators_statistic_id ON public.indicators (statistic_id);
CREATE INDEX IF NOT EXISTS idx_indicators_category ON public.indicators (category);
CREATE INDEX IF NOT EXISTS idx_articles_published_date ON public.articles (published_date DESC);

-- 9. Updated_at Triggers (idempotent drop + create)
DROP TRIGGER IF EXISTS trg_regions_updated_at ON public.regions;
CREATE TRIGGER trg_regions_updated_at
  BEFORE UPDATE ON public.regions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_indicators_updated_at ON public.indicators;
CREATE TRIGGER trg_indicators_updated_at
  BEFORE UPDATE ON public.indicators
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_articles_updated_at ON public.articles;
CREATE TRIGGER trg_articles_updated_at
  BEFORE UPDATE ON public.articles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_brand_settings_updated_at ON public.brand_settings;
CREATE TRIGGER trg_brand_settings_updated_at
  BEFORE UPDATE ON public.brand_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 10. STRICT ROW LEVEL SECURITY (RLS) POLICIES
-- Public readers: SELECT only where is_public = true
-- Admins (in public.admins): Full INSERT / UPDATE / DELETE + SELECT
-- ============================================================================

ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.regions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.indicators ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.brand_settings ENABLE ROW LEVEL SECURITY;

-- Table: admins (users can ONLY verify their own admin row; never modify from browser)
DROP POLICY IF EXISTS "admins_select_own" ON public.admins;
CREATE POLICY "admins_select_own"
  ON public.admins
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Table: regions
DROP POLICY IF EXISTS "regions_public_read" ON public.regions;
CREATE POLICY "regions_public_read"
  ON public.regions
  FOR SELECT
  TO anon, authenticated
  USING (is_public = true OR public.is_admin());

DROP POLICY IF EXISTS "regions_admin_insert" ON public.regions;
CREATE POLICY "regions_admin_insert"
  ON public.regions
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "regions_admin_update" ON public.regions;
CREATE POLICY "regions_admin_update"
  ON public.regions
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "regions_admin_delete" ON public.regions;
CREATE POLICY "regions_admin_delete"
  ON public.regions
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- Table: indicators
DROP POLICY IF EXISTS "indicators_public_read" ON public.indicators;
CREATE POLICY "indicators_public_read"
  ON public.indicators
  FOR SELECT
  TO anon, authenticated
  USING (is_public = true OR public.is_admin());

DROP POLICY IF EXISTS "indicators_admin_insert" ON public.indicators;
CREATE POLICY "indicators_admin_insert"
  ON public.indicators
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "indicators_admin_update" ON public.indicators;
CREATE POLICY "indicators_admin_update"
  ON public.indicators
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "indicators_admin_delete" ON public.indicators;
CREATE POLICY "indicators_admin_delete"
  ON public.indicators
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- Table: articles
DROP POLICY IF EXISTS "articles_public_read" ON public.articles;
CREATE POLICY "articles_public_read"
  ON public.articles
  FOR SELECT
  TO anon, authenticated
  USING (is_public = true OR public.is_admin());

DROP POLICY IF EXISTS "articles_admin_insert" ON public.articles;
CREATE POLICY "articles_admin_insert"
  ON public.articles
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "articles_admin_update" ON public.articles;
CREATE POLICY "articles_admin_update"
  ON public.articles
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "articles_admin_delete" ON public.articles;
CREATE POLICY "articles_admin_delete"
  ON public.articles
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- Table: brand_settings
DROP POLICY IF EXISTS "brand_settings_public_read" ON public.brand_settings;
CREATE POLICY "brand_settings_public_read"
  ON public.brand_settings
  FOR SELECT
  TO anon, authenticated
  USING (is_public = true OR public.is_admin());

DROP POLICY IF EXISTS "brand_settings_admin_insert" ON public.brand_settings;
CREATE POLICY "brand_settings_admin_insert"
  ON public.brand_settings
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "brand_settings_admin_update" ON public.brand_settings;
CREATE POLICY "brand_settings_admin_update"
  ON public.brand_settings
  FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "brand_settings_admin_delete" ON public.brand_settings;
CREATE POLICY "brand_settings_admin_delete"
  ON public.brand_settings
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- ============================================================================
-- LANGKAH LANJUTAN (SETELAH MEMBUAT USER ADMIN DI SUPABASE AUTH):
-- Jalankan query berikut di Supabase SQL Editor (ganti email jika berbeda):
--
-- INSERT INTO public.admins (user_id, email, role)
-- SELECT id, email, 'admin'
-- FROM auth.users
-- WHERE lower(email) = 'lulzec6108@gmail.com'
-- ON CONFLICT (user_id) DO NOTHING;
-- ============================================================================
