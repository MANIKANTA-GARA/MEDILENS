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
