-- ============================================================================
-- BLINDSPOT Kabupaten Kapuas Hulu (6108) — Allow Neutral Direction Semantics
-- Migration: 003_add_neutral_direction_semantics.sql
-- Safe to run multiple times (idempotent) in Supabase SQL Editor.
-- ============================================================================

ALTER TABLE public.indicators
  DROP CONSTRAINT IF EXISTS indicators_direction_semantics_check;

ALTER TABLE public.indicators
  ADD CONSTRAINT indicators_direction_semantics_check CHECK (
    direction_semantics IN ('higher_is_better', 'lower_is_better', 'neutral')
  );
