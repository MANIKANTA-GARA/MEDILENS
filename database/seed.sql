-- MediLens Synthetic Demo Seed Script (seed.sql)
-- NOTE: Run ONLY in local/staging development after creating a synthetic test user in Supabase Auth.
-- Replace '<DEMO_USER_UUID>' with a real auth.users.id UUID before executing.
-- Never use real patient data in seed files.

/*
DO $$
DECLARE
  v_demo_user UUID := '<DEMO_USER_UUID>'::uuid;
  v_lab_report_id UUID := gen_random_uuid();
  v_imaging_report_id UUID := gen_random_uuid();
BEGIN
  INSERT INTO public.profiles (id, full_name, preferred_language)
  VALUES (v_demo_user, 'Synthetic Demo Patient', 'en')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_preferences (user_id, language, voice_enabled, large_text, high_contrast)
  VALUES (v_demo_user, 'en', true, false, false)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.medical_reports (
    id, user_id, document_name, document_type, selected_language, processing_status,
    extracted_text, extraction_confidence, user_consented, summary, overall_note
  )
  VALUES (
    v_lab_report_id,
    v_demo_user,
    'Synthetic Complete Blood Count Sample.pdf',
    'LAB_REPORT',
    'en',
    'COMPLETED',
    'SYNTHETIC SAMPLE REPORT - Hemoglobin: 10.5 g/dL (Ref: 12-16 g/dL), WBC: 7200 /uL (Ref: 4000-11000 /uL)',
    0.97,
    true,
    'Your synthetic sample report shows two blood count measurements compared against the ranges printed on the document.',
    'This explanation is generated to help you understand medical information. It is not a medical diagnosis or a substitute for professional medical advice.'
  );

  INSERT INTO public.lab_results (
    report_id, user_id, test_name, measured_value, unit, reference_range,
    lower_reference_value, upper_reference_value, status, explanation, confidence
  )
  VALUES
  (
    v_lab_report_id, v_demo_user, 'Hemoglobin', 10.5, 'g/dL', '12-16 g/dL',
    12, 16, 'LOW',
    'Your hemoglobin value is below the reference range printed on this report. Hemoglobin is a protein in red blood cells that carries oxygen throughout your body.',
    0.98
  ),
  (
    v_lab_report_id, v_demo_user, 'WBC Count', 7200, '/uL', '4000-11000 /uL',
    4000, 11000, 'NORMAL',
    'Your white blood cell count is within the reference range printed on this report.',
    0.96
  );
END $$;
*/
