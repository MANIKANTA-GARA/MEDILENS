-- MediLens Initial Schema Migration (001_initial_schema.sql)
-- Compatible with Supabase PostgreSQL (PostgreSQL 15+)

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Private schema for privileged trigger/helper functions
CREATE SCHEMA IF NOT EXISTS private;

-- Reusable updated_at trigger function
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 10.1 profiles
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT,
  preferred_language TEXT NOT NULL DEFAULT 'en'
    CHECK (preferred_language IN ('en', 'te', 'hi', 'ta', 'kn', 'ml', 'bn', 'mr')),
  accessibility_preferences JSONB NOT NULL DEFAULT '{"largeText": false, "highContrast": false, "voiceEnabled": true}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS profiles_created_at_idx ON public.profiles (created_at DESC);

DROP TRIGGER IF EXISTS set_profiles_updated_at ON public.profiles;
CREATE TRIGGER set_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 10.2 medical_reports
-- Note: Original medical uploads are never permanently stored here.
-- Only user-consented extracted metadata and plain-language explanations are saved.
CREATE TABLE IF NOT EXISTS public.medical_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  document_name TEXT NOT NULL CHECK (char_length(trim(document_name)) > 0),
  document_type TEXT NOT NULL
    CHECK (document_type IN ('LAB_REPORT', 'IMAGING_REPORT', 'PRESCRIPTION', 'MEDICINE_PACKAGING', 'UNKNOWN')),
  selected_language TEXT NOT NULL DEFAULT 'en'
    CHECK (selected_language IN ('en', 'te', 'hi', 'ta', 'kn', 'ml', 'bn', 'mr')),
  processing_status TEXT NOT NULL DEFAULT 'PENDING'
    CHECK (processing_status IN ('PENDING', 'PROCESSING', 'COMPLETED', 'NEEDS_REVIEW', 'UNSUPPORTED', 'FAILED')),
  extracted_text TEXT,
  extraction_confidence NUMERIC(4,3)
    CHECK (extraction_confidence IS NULL OR (extraction_confidence >= 0 AND extraction_confidence <= 1)),
  user_consented BOOLEAN NOT NULL DEFAULT false,
  summary TEXT,
  overall_note TEXT,
  missing_information JSONB NOT NULL DEFAULT '[]'::jsonb,
  translations JSONB NOT NULL DEFAULT '{}'::jsonb,
  requires_manual_review BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS medical_reports_user_id_idx ON public.medical_reports (user_id);
CREATE INDEX IF NOT EXISTS medical_reports_created_at_idx ON public.medical_reports (created_at DESC);
CREATE INDEX IF NOT EXISTS medical_reports_user_created_idx ON public.medical_reports (user_id, created_at DESC);

DROP TRIGGER IF EXISTS set_medical_reports_updated_at ON public.medical_reports;
CREATE TRIGGER set_medical_reports_updated_at
  BEFORE UPDATE ON public.medical_reports
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- 10.3 lab_results
CREATE TABLE IF NOT EXISTS public.lab_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES public.medical_reports(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  test_name TEXT NOT NULL CHECK (char_length(trim(test_name)) > 0),
  measured_value NUMERIC,
  measured_value_text TEXT,
  unit TEXT,
  reference_range TEXT,
  lower_reference_value NUMERIC,
  upper_reference_value NUMERIC,
  status TEXT NOT NULL DEFAULT 'UNKNOWN'
    CHECK (status IN ('NORMAL', 'HIGH', 'LOW', 'OUT_OF_RANGE', 'UNKNOWN', 'NEEDS_REVIEW')),
  explanation TEXT,
  important_note TEXT,
  confidence NUMERIC(4,3)
    CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1)),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS lab_results_user_id_idx ON public.lab_results (user_id);
CREATE INDEX IF NOT EXISTS lab_results_report_id_idx ON public.lab_results (report_id);
CREATE INDEX IF NOT EXISTS lab_results_created_at_idx ON public.lab_results (created_at DESC);

-- 10.4 imaging_reports
CREATE TABLE IF NOT EXISTS public.imaging_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES public.medical_reports(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  imaging_type TEXT NOT NULL,
  findings TEXT NOT NULL,
  impression TEXT,
  recommendations TEXT,
  simple_explanation TEXT NOT NULL,
  medical_terms JSONB NOT NULL DEFAULT '[]'::jsonb,
  confidence NUMERIC(4,3)
    CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1)),
  needs_manual_review BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS imaging_reports_user_id_idx ON public.imaging_reports (user_id);
CREATE INDEX IF NOT EXISTS imaging_reports_report_id_idx ON public.imaging_reports (report_id);
CREATE INDEX IF NOT EXISTS imaging_reports_created_at_idx ON public.imaging_reports (created_at DESC);

-- 10.5 medicine_analyses
CREATE TABLE IF NOT EXISTS public.medicine_analyses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES public.medical_reports(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  medicine_name TEXT NOT NULL,
  generic_name TEXT,
  active_ingredient TEXT,
  strength TEXT,
  dosage_form TEXT,
  manufacturer TEXT,
  expiry_date DATE,
  general_uses TEXT,
  common_side_effects JSONB NOT NULL DEFAULT '[]'::jsonb,
  warnings JSONB NOT NULL DEFAULT '[]'::jsonb,
  storage_info TEXT,
  prescription_instructions TEXT,
  identification_confidence NUMERIC(4,3)
    CHECK (identification_confidence IS NULL OR (identification_confidence >= 0 AND identification_confidence <= 1)),
  verification_status TEXT NOT NULL DEFAULT 'UNVERIFIED'
    CHECK (verification_status IN ('VERIFIED', 'UNVERIFIED', 'NEEDS_MANUAL_CONFIRMATION')),
  needs_manual_review BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS medicine_analyses_user_id_idx ON public.medicine_analyses (user_id);
CREATE INDEX IF NOT EXISTS medicine_analyses_report_id_idx ON public.medicine_analyses (report_id);
CREATE INDEX IF NOT EXISTS medicine_analyses_created_at_idx ON public.medicine_analyses (created_at DESC);

-- 10.6 conversations
CREATE TABLE IF NOT EXISTS public.conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  report_id UUID NOT NULL REFERENCES public.medical_reports(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'Report Consultation',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS conversations_user_id_idx ON public.conversations (user_id);
CREATE INDEX IF NOT EXISTS conversations_report_id_idx ON public.conversations (report_id);
CREATE INDEX IF NOT EXISTS conversations_created_at_idx ON public.conversations (created_at DESC);

-- 10.7 chat_messages
CREATE TABLE IF NOT EXISTS public.chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS chat_messages_user_id_idx ON public.chat_messages (user_id);
CREATE INDEX IF NOT EXISTS chat_messages_conversation_id_idx ON public.chat_messages (conversation_id);
CREATE INDEX IF NOT EXISTS chat_messages_created_at_idx ON public.chat_messages (created_at ASC);

-- 10.8 doctor_questions
CREATE TABLE IF NOT EXISTS public.doctor_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES public.medical_reports(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  question TEXT NOT NULL CHECK (char_length(trim(question)) > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS doctor_questions_user_id_idx ON public.doctor_questions (user_id);
CREATE INDEX IF NOT EXISTS doctor_questions_report_id_idx ON public.doctor_questions (report_id);
CREATE INDEX IF NOT EXISTS doctor_questions_created_at_idx ON public.doctor_questions (created_at ASC);

-- 10.9 user_preferences
CREATE TABLE IF NOT EXISTS public.user_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  language TEXT NOT NULL DEFAULT 'en'
    CHECK (language IN ('en', 'te', 'hi', 'ta', 'kn', 'ml', 'bn', 'mr')),
  voice_enabled BOOLEAN NOT NULL DEFAULT true,
  large_text BOOLEAN NOT NULL DEFAULT false,
  high_contrast BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS user_preferences_user_id_idx ON public.user_preferences (user_id);
CREATE INDEX IF NOT EXISTS user_preferences_created_at_idx ON public.user_preferences (created_at DESC);

DROP TRIGGER IF EXISTS set_user_preferences_updated_at ON public.user_preferences;
CREATE TRIGGER set_user_preferences_updated_at
  BEFORE UPDATE ON public.user_preferences
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();



-- MediLens RLS, User Onboarding Trigger & Transactional Persistence (002_rls_and_triggers.sql)

-- Auto-create profile and user_preferences rows when a new user registers
CREATE OR REPLACE FUNCTION private.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, preferred_language)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''), split_part(NEW.email, '@', 1)),
    'en'
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_preferences (user_id, language, voice_enabled, large_text, high_contrast)
  VALUES (NEW.id, 'en', true, false, false)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION private.handle_new_user() FROM PUBLIC, anon, authenticated, service_role;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION private.handle_new_user();

-- Atomic transactional persistence function for medical reports and child analyses
-- SECURITY INVOKER ensures caller's RLS policies are strictly enforced.
CREATE OR REPLACE FUNCTION public.save_medical_analysis(
  p_report JSONB,
  p_lab_results JSONB DEFAULT '[]'::jsonb,
  p_imaging_report JSONB DEFAULT NULL,
  p_medicine_analysis JSONB DEFAULT NULL,
  p_doctor_questions JSONB DEFAULT '[]'::jsonb
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_report_id UUID;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF COALESCE((p_report ->> 'user_consented')::boolean, false) IS NOT TRUE THEN
    RAISE EXCEPTION 'Explicit user consent is required to save report history';
  END IF;

  INSERT INTO public.medical_reports (
    user_id,
    document_name,
    document_type,
    selected_language,
    processing_status,
    extracted_text,
    extraction_confidence,
    user_consented,
    summary,
    overall_note,
    missing_information,
    translations,
    requires_manual_review
  )
  VALUES (
    v_user_id,
    p_report ->> 'document_name',
    p_report ->> 'document_type',
    COALESCE(p_report ->> 'selected_language', 'en'),
    COALESCE(p_report ->> 'processing_status', 'COMPLETED'),
    p_report ->> 'extracted_text',
    (p_report ->> 'extraction_confidence')::numeric,
    true,
    p_report ->> 'summary',
    p_report ->> 'overall_note',
    COALESCE(p_report -> 'missing_information', '[]'::jsonb),
    COALESCE(p_report -> 'translations', '{}'::jsonb),
    COALESCE((p_report ->> 'requires_manual_review')::boolean, false)
  )
  RETURNING id INTO v_report_id;

  IF jsonb_typeof(p_lab_results) = 'array' AND jsonb_array_length(p_lab_results) > 0 THEN
    INSERT INTO public.lab_results (
      report_id,
      user_id,
      test_name,
      measured_value,
      measured_value_text,
      unit,
      reference_range,
      lower_reference_value,
      upper_reference_value,
      status,
      explanation,
      important_note,
      confidence
    )
    SELECT
      v_report_id,
      v_user_id,
      item ->> 'test_name',
      NULLIF(item ->> 'measured_value', '')::numeric,
      item ->> 'measured_value_text',
      item ->> 'unit',
      item ->> 'reference_range',
      NULLIF(item ->> 'lower_reference_value', '')::numeric,
      NULLIF(item ->> 'upper_reference_value', '')::numeric,
      COALESCE(item ->> 'status', 'UNKNOWN'),
      item ->> 'explanation',
      item ->> 'important_note',
      NULLIF(item ->> 'confidence', '')::numeric
    FROM jsonb_array_elements(p_lab_results) AS item;
  END IF;

  IF p_imaging_report IS NOT NULL THEN
    INSERT INTO public.imaging_reports (
      report_id,
      user_id,
      imaging_type,
      findings,
      impression,
      recommendations,
      simple_explanation,
      medical_terms,
      confidence,
      needs_manual_review
    )
    VALUES (
      v_report_id,
      v_user_id,
      p_imaging_report ->> 'imaging_type',
      p_imaging_report ->> 'findings',
      p_imaging_report ->> 'impression',
      p_imaging_report ->> 'recommendations',
      p_imaging_report ->> 'simple_explanation',
      COALESCE(p_imaging_report -> 'medical_terms', '[]'::jsonb),
      NULLIF(p_imaging_report ->> 'confidence', '')::numeric,
      COALESCE((p_imaging_report ->> 'needs_manual_review')::boolean, false)
    );
  END IF;

  IF p_medicine_analysis IS NOT NULL THEN
    INSERT INTO public.medicine_analyses (
      report_id,
      user_id,
      medicine_name,
      generic_name,
      active_ingredient,
      strength,
      dosage_form,
      manufacturer,
      expiry_date,
      general_uses,
      common_side_effects,
      warnings,
      storage_info,
      prescription_instructions,
      identification_confidence,
      verification_status,
      needs_manual_review
    )
    VALUES (
      v_report_id,
      v_user_id,
      p_medicine_analysis ->> 'medicine_name',
      p_medicine_analysis ->> 'generic_name',
      p_medicine_analysis ->> 'active_ingredient',
      p_medicine_analysis ->> 'strength',
      p_medicine_analysis ->> 'dosage_form',
      p_medicine_analysis ->> 'manufacturer',
      NULLIF(p_medicine_analysis ->> 'expiry_date', '')::date,
      p_medicine_analysis ->> 'general_uses',
      COALESCE(p_medicine_analysis -> 'common_side_effects', '[]'::jsonb),
      COALESCE(p_medicine_analysis -> 'warnings', '[]'::jsonb),
      p_medicine_analysis ->> 'storage_info',
      p_medicine_analysis ->> 'prescription_instructions',
      NULLIF(p_medicine_analysis ->> 'identification_confidence', '')::numeric,
      COALESCE(p_medicine_analysis ->> 'verification_status', 'UNVERIFIED'),
      COALESCE((p_medicine_analysis ->> 'needs_manual_review')::boolean, true)
    );
  END IF;

  IF jsonb_typeof(p_doctor_questions) = 'array' AND jsonb_array_length(p_doctor_questions) > 0 THEN
    INSERT INTO public.doctor_questions (report_id, user_id, question)
    SELECT v_report_id, v_user_id, q.value #>> '{}'
    FROM jsonb_array_elements(p_doctor_questions) AS q
    WHERE length(trim(q.value #>> '{}')) > 0;
  END IF;

  RETURN v_report_id;
END;
$$;



-- MediLens Migration 003: Row Level Security Policies
-- Identical to database/policies/rls_policies.sql so ordered migration runs enable RLS automatically.

GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS profiles_select_own ON public.profiles;
CREATE POLICY profiles_select_own ON public.profiles FOR SELECT TO authenticated USING ((select auth.uid()) = id);
DROP POLICY IF EXISTS profiles_insert_own ON public.profiles;
CREATE POLICY profiles_insert_own ON public.profiles FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = id);
DROP POLICY IF EXISTS profiles_update_own ON public.profiles;
CREATE POLICY profiles_update_own ON public.profiles FOR UPDATE TO authenticated USING ((select auth.uid()) = id) WITH CHECK ((select auth.uid()) = id);

ALTER TABLE public.medical_reports ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS medical_reports_select_own ON public.medical_reports;
CREATE POLICY medical_reports_select_own ON public.medical_reports FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS medical_reports_insert_own ON public.medical_reports;
CREATE POLICY medical_reports_insert_own ON public.medical_reports FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS medical_reports_update_own ON public.medical_reports;
CREATE POLICY medical_reports_update_own ON public.medical_reports FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS medical_reports_delete_own ON public.medical_reports;
CREATE POLICY medical_reports_delete_own ON public.medical_reports FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

ALTER TABLE public.lab_results ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS lab_results_select_own ON public.lab_results;
CREATE POLICY lab_results_select_own ON public.lab_results FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS lab_results_insert_own ON public.lab_results;
CREATE POLICY lab_results_insert_own ON public.lab_results FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id AND EXISTS (SELECT 1 FROM public.medical_reports mr WHERE mr.id = report_id AND mr.user_id = (select auth.uid())));
DROP POLICY IF EXISTS lab_results_update_own ON public.lab_results;
CREATE POLICY lab_results_update_own ON public.lab_results FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id AND EXISTS (SELECT 1 FROM public.medical_reports mr WHERE mr.id = report_id AND mr.user_id = (select auth.uid())));
DROP POLICY IF EXISTS lab_results_delete_own ON public.lab_results;
CREATE POLICY lab_results_delete_own ON public.lab_results FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

ALTER TABLE public.imaging_reports ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS imaging_reports_select_own ON public.imaging_reports;
CREATE POLICY imaging_reports_select_own ON public.imaging_reports FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS imaging_reports_insert_own ON public.imaging_reports;
CREATE POLICY imaging_reports_insert_own ON public.imaging_reports FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id AND EXISTS (SELECT 1 FROM public.medical_reports mr WHERE mr.id = report_id AND mr.user_id = (select auth.uid())));
DROP POLICY IF EXISTS imaging_reports_update_own ON public.imaging_reports;
CREATE POLICY imaging_reports_update_own ON public.imaging_reports FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id AND EXISTS (SELECT 1 FROM public.medical_reports mr WHERE mr.id = report_id AND mr.user_id = (select auth.uid())));
DROP POLICY IF EXISTS imaging_reports_delete_own ON public.imaging_reports;
CREATE POLICY imaging_reports_delete_own ON public.imaging_reports FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

ALTER TABLE public.medicine_analyses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS medicine_analyses_select_own ON public.medicine_analyses;
CREATE POLICY medicine_analyses_select_own ON public.medicine_analyses FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS medicine_analyses_insert_own ON public.medicine_analyses;
CREATE POLICY medicine_analyses_insert_own ON public.medicine_analyses FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id AND EXISTS (SELECT 1 FROM public.medical_reports mr WHERE mr.id = report_id AND mr.user_id = (select auth.uid())));
DROP POLICY IF EXISTS medicine_analyses_update_own ON public.medicine_analyses;
CREATE POLICY medicine_analyses_update_own ON public.medicine_analyses FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id AND EXISTS (SELECT 1 FROM public.medical_reports mr WHERE mr.id = report_id AND mr.user_id = (select auth.uid())));
DROP POLICY IF EXISTS medicine_analyses_delete_own ON public.medicine_analyses;
CREATE POLICY medicine_analyses_delete_own ON public.medicine_analyses FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS conversations_select_own ON public.conversations;
CREATE POLICY conversations_select_own ON public.conversations FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS conversations_insert_own ON public.conversations;
CREATE POLICY conversations_insert_own ON public.conversations FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id AND EXISTS (SELECT 1 FROM public.medical_reports mr WHERE mr.id = report_id AND mr.user_id = (select auth.uid())));
DROP POLICY IF EXISTS conversations_update_own ON public.conversations;
CREATE POLICY conversations_update_own ON public.conversations FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id AND EXISTS (SELECT 1 FROM public.medical_reports mr WHERE mr.id = report_id AND mr.user_id = (select auth.uid())));
DROP POLICY IF EXISTS conversations_delete_own ON public.conversations;
CREATE POLICY conversations_delete_own ON public.conversations FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS chat_messages_select_own ON public.chat_messages;
CREATE POLICY chat_messages_select_own ON public.chat_messages FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS chat_messages_insert_own ON public.chat_messages;
CREATE POLICY chat_messages_insert_own ON public.chat_messages FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id AND EXISTS (SELECT 1 FROM public.conversations c WHERE c.id = conversation_id AND c.user_id = (select auth.uid())));
DROP POLICY IF EXISTS chat_messages_delete_own ON public.chat_messages;
CREATE POLICY chat_messages_delete_own ON public.chat_messages FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

ALTER TABLE public.doctor_questions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS doctor_questions_select_own ON public.doctor_questions;
CREATE POLICY doctor_questions_select_own ON public.doctor_questions FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS doctor_questions_insert_own ON public.doctor_questions;
CREATE POLICY doctor_questions_insert_own ON public.doctor_questions FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id AND EXISTS (SELECT 1 FROM public.medical_reports mr WHERE mr.id = report_id AND mr.user_id = (select auth.uid())));
DROP POLICY IF EXISTS doctor_questions_delete_own ON public.doctor_questions;
CREATE POLICY doctor_questions_delete_own ON public.doctor_questions FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS user_preferences_select_own ON public.user_preferences;
CREATE POLICY user_preferences_select_own ON public.user_preferences FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS user_preferences_insert_own ON public.user_preferences;
CREATE POLICY user_preferences_insert_own ON public.user_preferences FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
DROP POLICY IF EXISTS user_preferences_update_own ON public.user_preferences;
CREATE POLICY user_preferences_update_own ON public.user_preferences FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);



-- MediLens Migration 004: Unified Enhancements (Idempotent)
-- Integrates multi-medicine rows, segment-level verified translations, urgent notices,
-- user confirmation tracking, composite tenant foreign keys, and preference mirroring.

BEGIN;

-- 1. medical_reports additions
ALTER TABLE public.medical_reports
  ADD COLUMN IF NOT EXISTS category TEXT,
  ADD COLUMN IF NOT EXISTS urgent_notice TEXT,
  ADD COLUMN IF NOT EXISTS user_confirmed BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS explanations JSONB NOT NULL DEFAULT '{}'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'medical_reports_id_user_id_key'
      AND conrelid = 'public.medical_reports'::regclass
  ) THEN
    ALTER TABLE public.medical_reports ADD CONSTRAINT medical_reports_id_user_id_key UNIQUE (id, user_id);
  END IF;
END $$;

-- 2. lab_results additions
ALTER TABLE public.lab_results
  ADD COLUMN IF NOT EXISTS position INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS printed_flag TEXT,
  ADD COLUMN IF NOT EXISTS review_reason TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'lab_results_report_user_fk'
      AND conrelid = 'public.lab_results'::regclass
  ) THEN
    ALTER TABLE public.lab_results
      ADD CONSTRAINT lab_results_report_user_fk
      FOREIGN KEY (report_id, user_id) REFERENCES public.medical_reports (id, user_id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'lab_results_bounds_check'
      AND conrelid = 'public.lab_results'::regclass
  ) THEN
    ALTER TABLE public.lab_results
      ADD CONSTRAINT lab_results_bounds_check
      CHECK (lower_reference_value IS NULL OR upper_reference_value IS NULL OR lower_reference_value <= upper_reference_value);
  END IF;
END $$;

-- 3. imaging_reports additions
ALTER TABLE public.imaging_reports
  ADD COLUMN IF NOT EXISTS review_reason TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'imaging_reports_report_user_fk'
      AND conrelid = 'public.imaging_reports'::regclass
  ) THEN
    ALTER TABLE public.imaging_reports
      ADD CONSTRAINT imaging_reports_report_user_fk
      FOREIGN KEY (report_id, user_id) REFERENCES public.medical_reports (id, user_id) ON DELETE CASCADE;
  END IF;
END $$;

-- 4. medicine_analyses additions (supports multiple medicines per prescription/pack)
ALTER TABLE public.medicine_analyses
  ADD COLUMN IF NOT EXISTS position INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS expiry_text TEXT,
  ADD COLUMN IF NOT EXISTS other_information JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS reference_source TEXT,
  ADD COLUMN IF NOT EXISTS review_reason TEXT;

ALTER TABLE public.medicine_analyses
  DROP CONSTRAINT IF EXISTS medicine_analyses_verification_status_check;

ALTER TABLE public.medicine_analyses
  ADD CONSTRAINT medicine_analyses_verification_status_check
  CHECK (verification_status IN ('VERIFIED', 'REFERENCE_MATCHED', 'UNVERIFIED', 'NEEDS_MANUAL_CONFIRMATION', 'NEEDS_REVIEW'));

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'medicine_analyses_report_user_fk'
      AND conrelid = 'public.medicine_analyses'::regclass
  ) THEN
    ALTER TABLE public.medicine_analyses
      ADD CONSTRAINT medicine_analyses_report_user_fk
      FOREIGN KEY (report_id, user_id) REFERENCES public.medical_reports (id, user_id) ON DELETE CASCADE;
  END IF;
END $$;

-- 5. conversations & chat_messages additions
ALTER TABLE public.chat_messages
  ADD COLUMN IF NOT EXISTS safety_message TEXT,
  ADD COLUMN IF NOT EXISTS based_on_report BOOLEAN;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'conversations_id_user_id_key'
      AND conrelid = 'public.conversations'::regclass
  ) THEN
    ALTER TABLE public.conversations ADD CONSTRAINT conversations_id_user_id_key UNIQUE (id, user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'conversations_report_user_fk'
      AND conrelid = 'public.conversations'::regclass
  ) THEN
    ALTER TABLE public.conversations
      ADD CONSTRAINT conversations_report_user_fk
      FOREIGN KEY (report_id, user_id) REFERENCES public.medical_reports (id, user_id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chat_messages_conv_user_fk'
      AND conrelid = 'public.chat_messages'::regclass
  ) THEN
    ALTER TABLE public.chat_messages
      ADD CONSTRAINT chat_messages_conv_user_fk
      FOREIGN KEY (conversation_id, user_id) REFERENCES public.conversations (id, user_id) ON DELETE CASCADE;
  END IF;
END $$;

-- 6. doctor_questions additions
ALTER TABLE public.doctor_questions
  ADD COLUMN IF NOT EXISTS position INTEGER NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'doctor_questions_report_user_fk'
      AND conrelid = 'public.doctor_questions'::regclass
  ) THEN
    ALTER TABLE public.doctor_questions
      ADD CONSTRAINT doctor_questions_report_user_fk
      FOREIGN KEY (report_id, user_id) REFERENCES public.medical_reports (id, user_id) ON DELETE CASCADE;
  END IF;
END $$;

-- 7. Mirror user_preferences changes onto profiles automatically
CREATE OR REPLACE FUNCTION private.mirror_preferences()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.profiles
  SET preferred_language = NEW.language,
      accessibility_preferences = jsonb_build_object(
        'largeText', NEW.large_text,
        'highContrast', NEW.high_contrast,
        'voiceEnabled', NEW.voice_enabled
      )
  WHERE id = NEW.user_id;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.mirror_preferences() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS user_preferences_mirror ON public.user_preferences;
CREATE TRIGGER user_preferences_mirror
  AFTER INSERT OR UPDATE ON public.user_preferences
  FOR EACH ROW
  EXECUTE FUNCTION private.mirror_preferences();

-- 8. Unified transactional persistence RPC supporting single or multi-medicine arrays
DROP FUNCTION IF EXISTS public.save_medical_analysis(JSONB, JSONB, JSONB, JSONB, JSONB);

CREATE OR REPLACE FUNCTION public.save_medical_analysis(
  p_report JSONB,
  p_lab_results JSONB DEFAULT '[]'::jsonb,
  p_imaging_report JSONB DEFAULT NULL,
  p_medicine_analysis JSONB DEFAULT NULL,
  p_doctor_questions JSONB DEFAULT '[]'::jsonb,
  p_medicine_analyses JSONB DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID := (SELECT auth.uid());
  v_report_id UUID;
  v_medicines JSONB;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING errcode = '42501';
  END IF;

  IF COALESCE((p_report ->> 'user_consented')::boolean, false) IS NOT TRUE THEN
    RAISE EXCEPTION 'Explicit user consent is required to save report history';
  END IF;

  v_report_id := COALESCE(NULLIF(p_report ->> 'id', '')::uuid, gen_random_uuid());

  INSERT INTO public.medical_reports (
    id,
    user_id,
    document_name,
    document_type,
    category,
    selected_language,
    processing_status,
    extracted_text,
    extraction_confidence,
    urgent_notice,
    user_confirmed,
    user_consented,
    summary,
    overall_note,
    missing_information,
    translations,
    explanations,
    requires_manual_review
  )
  VALUES (
    v_report_id,
    v_user_id,
    p_report ->> 'document_name',
    p_report ->> 'document_type',
    p_report ->> 'category',
    COALESCE(p_report ->> 'selected_language', 'en'),
    COALESCE(p_report ->> 'processing_status', 'COMPLETED'),
    p_report ->> 'extracted_text',
    NULLIF(p_report ->> 'extraction_confidence', '')::numeric,
    p_report ->> 'urgent_notice',
    COALESCE((p_report ->> 'user_confirmed')::boolean, false),
    true,
    p_report ->> 'summary',
    p_report ->> 'overall_note',
    COALESCE(p_report -> 'missing_information', '[]'::jsonb),
    COALESCE(p_report -> 'translations', '{}'::jsonb),
    COALESCE(p_report -> 'explanations', '{}'::jsonb),
    COALESCE((p_report ->> 'requires_manual_review')::boolean, false)
  )
  ON CONFLICT (id) DO UPDATE SET
    category = EXCLUDED.category,
    selected_language = EXCLUDED.selected_language,
    processing_status = EXCLUDED.processing_status,
    extracted_text = EXCLUDED.extracted_text,
    extraction_confidence = EXCLUDED.extraction_confidence,
    urgent_notice = EXCLUDED.urgent_notice,
    user_confirmed = EXCLUDED.user_confirmed,
    summary = EXCLUDED.summary,
    overall_note = EXCLUDED.overall_note,
    missing_information = EXCLUDED.missing_information,
    translations = EXCLUDED.translations,
    explanations = EXCLUDED.explanations,
    requires_manual_review = EXCLUDED.requires_manual_review
  WHERE public.medical_reports.user_id = v_user_id;

  DELETE FROM public.lab_results WHERE report_id = v_report_id AND user_id = v_user_id;
  IF jsonb_typeof(p_lab_results) = 'array' AND jsonb_array_length(p_lab_results) > 0 THEN
    INSERT INTO public.lab_results (
      report_id,
      user_id,
      position,
      test_name,
      measured_value,
      measured_value_text,
      unit,
      reference_range,
      lower_reference_value,
      upper_reference_value,
      printed_flag,
      status,
      explanation,
      important_note,
      confidence,
      review_reason
    )
    SELECT
      v_report_id,
      v_user_id,
      COALESCE(NULLIF(item.value ->> 'position', '')::integer, (item.ordinality - 1)::integer),
      item.value ->> 'test_name',
      NULLIF(item.value ->> 'measured_value', '')::numeric,
      item.value ->> 'measured_value_text',
      item.value ->> 'unit',
      item.value ->> 'reference_range',
      NULLIF(item.value ->> 'lower_reference_value', '')::numeric,
      NULLIF(item.value ->> 'upper_reference_value', '')::numeric,
      item.value ->> 'printed_flag',
      COALESCE(item.value ->> 'status', 'UNKNOWN'),
      item.value ->> 'explanation',
      item.value ->> 'important_note',
      NULLIF(item.value ->> 'confidence', '')::numeric,
      item.value ->> 'review_reason'
    FROM jsonb_array_elements(p_lab_results) WITH ORDINALITY AS item(value, ordinality);
  END IF;

  DELETE FROM public.imaging_reports WHERE report_id = v_report_id AND user_id = v_user_id;
  IF p_imaging_report IS NOT NULL THEN
    INSERT INTO public.imaging_reports (
      report_id,
      user_id,
      imaging_type,
      findings,
      impression,
      recommendations,
      simple_explanation,
      medical_terms,
      confidence,
      needs_manual_review,
      review_reason
    )
    VALUES (
      v_report_id,
      v_user_id,
      p_imaging_report ->> 'imaging_type',
      COALESCE(p_imaging_report ->> 'findings', ''),
      p_imaging_report ->> 'impression',
      p_imaging_report ->> 'recommendations',
      COALESCE(p_imaging_report ->> 'simple_explanation', ''),
      COALESCE(p_imaging_report -> 'medical_terms', '[]'::jsonb),
      NULLIF(p_imaging_report ->> 'confidence', '')::numeric,
      COALESCE((p_imaging_report ->> 'needs_manual_review')::boolean, false),
      p_imaging_report ->> 'review_reason'
    );
  END IF;

  DELETE FROM public.medicine_analyses WHERE report_id = v_report_id AND user_id = v_user_id;
  v_medicines := CASE
    WHEN p_medicine_analyses IS NOT NULL AND jsonb_typeof(p_medicine_analyses) = 'array' THEN p_medicine_analyses
    WHEN p_medicine_analysis IS NOT NULL THEN jsonb_build_array(p_medicine_analysis)
    ELSE '[]'::jsonb
  END;

  IF jsonb_array_length(v_medicines) > 0 THEN
    INSERT INTO public.medicine_analyses (
      report_id,
      user_id,
      position,
      medicine_name,
      generic_name,
      active_ingredient,
      strength,
      dosage_form,
      manufacturer,
      expiry_text,
      expiry_date,
      other_information,
      general_uses,
      common_side_effects,
      warnings,
      storage_info,
      prescription_instructions,
      identification_confidence,
      verification_status,
      reference_source,
      needs_manual_review,
      review_reason
    )
    SELECT
      v_report_id,
      v_user_id,
      COALESCE(NULLIF(item.value ->> 'position', '')::integer, (item.ordinality - 1)::integer),
      COALESCE(NULLIF(item.value ->> 'medicine_name', ''), NULLIF(item.value ->> 'active_ingredient', ''), 'Unreadable Medicine'),
      item.value ->> 'generic_name',
      item.value ->> 'active_ingredient',
      item.value ->> 'strength',
      item.value ->> 'dosage_form',
      item.value ->> 'manufacturer',
      item.value ->> 'expiry_text',
      NULLIF(item.value ->> 'expiry_date', '')::date,
      COALESCE(item.value -> 'other_information', '[]'::jsonb),
      item.value ->> 'general_uses',
      COALESCE(item.value -> 'common_side_effects', '[]'::jsonb),
      COALESCE(item.value -> 'warnings', '[]'::jsonb),
      item.value ->> 'storage_info',
      item.value ->> 'prescription_instructions',
      NULLIF(item.value ->> 'identification_confidence', '')::numeric,
      COALESCE(item.value ->> 'verification_status', 'UNVERIFIED'),
      item.value ->> 'reference_source',
      COALESCE((item.value ->> 'needs_manual_review')::boolean, true),
      item.value ->> 'review_reason'
    FROM jsonb_array_elements(v_medicines) WITH ORDINALITY AS item(value, ordinality);
  END IF;

  DELETE FROM public.doctor_questions WHERE report_id = v_report_id AND user_id = v_user_id;
  IF jsonb_typeof(p_doctor_questions) = 'array' AND jsonb_array_length(p_doctor_questions) > 0 THEN
    INSERT INTO public.doctor_questions (report_id, user_id, position, question)
    SELECT v_report_id, v_user_id, (q.ordinality - 1)::integer, q.value #>> '{}'
    FROM jsonb_array_elements(p_doctor_questions) WITH ORDINALITY AS q(value, ordinality)
    WHERE length(trim(q.value #>> '{}')) > 0;
  END IF;

  RETURN v_report_id;
END;
$$;

REVOKE ALL ON FUNCTION public.save_medical_analysis(JSONB, JSONB, JSONB, JSONB, JSONB, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_medical_analysis(JSONB, JSONB, JSONB, JSONB, JSONB, JSONB) TO authenticated;

COMMIT;



-- MediLens Migration 005: Google OAuth & Phone OTP Profile Trigger Fallback (Idempotent)
-- Safely preserves all existing rows/policies while giving Phone-only and Google OAuth signups
-- a clean fallback display name inside public.profiles.

CREATE OR REPLACE FUNCTION private.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, preferred_language)
  VALUES (
    NEW.id,
    COALESCE(
      NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
      NULLIF(trim(NEW.raw_user_meta_data ->> 'name'), ''),
      NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''),
      CASE
        WHEN NEW.phone IS NOT NULL AND length(trim(NEW.phone)) > 0
          THEN 'User ' || right(trim(NEW.phone), 4)
        ELSE 'MediLens User'
      END
    ),
    'en'
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_preferences (user_id, language, voice_enabled, large_text, high_contrast)
  VALUES (NEW.id, 'en', true, false, false)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;



