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
