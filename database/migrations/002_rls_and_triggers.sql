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
