-- MediLens Row Level Security Policies (policies/rls_policies.sql)
-- Also applied in migration 003_rls_policies.sql so running migrations enables all policies automatically.

-- Ensure authenticated role has required table access (RLS still isolates rows per user)
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;

-- 1. profiles
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS profiles_select_own ON public.profiles;
CREATE POLICY profiles_select_own ON public.profiles
  FOR SELECT TO authenticated
  USING ((select auth.uid()) = id);

DROP POLICY IF EXISTS profiles_insert_own ON public.profiles;
CREATE POLICY profiles_insert_own ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = id);

DROP POLICY IF EXISTS profiles_update_own ON public.profiles;
CREATE POLICY profiles_update_own ON public.profiles
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = id)
  WITH CHECK ((select auth.uid()) = id);

-- 2. medical_reports
ALTER TABLE public.medical_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS medical_reports_select_own ON public.medical_reports;
CREATE POLICY medical_reports_select_own ON public.medical_reports
  FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS medical_reports_insert_own ON public.medical_reports;
CREATE POLICY medical_reports_insert_own ON public.medical_reports
  FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS medical_reports_update_own ON public.medical_reports;
CREATE POLICY medical_reports_update_own ON public.medical_reports
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS medical_reports_delete_own ON public.medical_reports;
CREATE POLICY medical_reports_delete_own ON public.medical_reports
  FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);

-- 3. lab_results (ownership + parent report ownership check)
ALTER TABLE public.lab_results ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS lab_results_select_own ON public.lab_results;
CREATE POLICY lab_results_select_own ON public.lab_results
  FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS lab_results_insert_own ON public.lab_results;
CREATE POLICY lab_results_insert_own ON public.lab_results
  FOR INSERT TO authenticated
  WITH CHECK (
    (select auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.medical_reports mr
      WHERE mr.id = report_id AND mr.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS lab_results_update_own ON public.lab_results;
CREATE POLICY lab_results_update_own ON public.lab_results
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK (
    (select auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.medical_reports mr
      WHERE mr.id = report_id AND mr.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS lab_results_delete_own ON public.lab_results;
CREATE POLICY lab_results_delete_own ON public.lab_results
  FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);

-- 4. imaging_reports (ownership + parent report ownership check)
ALTER TABLE public.imaging_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS imaging_reports_select_own ON public.imaging_reports;
CREATE POLICY imaging_reports_select_own ON public.imaging_reports
  FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS imaging_reports_insert_own ON public.imaging_reports;
CREATE POLICY imaging_reports_insert_own ON public.imaging_reports
  FOR INSERT TO authenticated
  WITH CHECK (
    (select auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.medical_reports mr
      WHERE mr.id = report_id AND mr.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS imaging_reports_update_own ON public.imaging_reports;
CREATE POLICY imaging_reports_update_own ON public.imaging_reports
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK (
    (select auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.medical_reports mr
      WHERE mr.id = report_id AND mr.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS imaging_reports_delete_own ON public.imaging_reports;
CREATE POLICY imaging_reports_delete_own ON public.imaging_reports
  FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);

-- 5. medicine_analyses (ownership + parent report ownership check)
ALTER TABLE public.medicine_analyses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS medicine_analyses_select_own ON public.medicine_analyses;
CREATE POLICY medicine_analyses_select_own ON public.medicine_analyses
  FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS medicine_analyses_insert_own ON public.medicine_analyses;
CREATE POLICY medicine_analyses_insert_own ON public.medicine_analyses
  FOR INSERT TO authenticated
  WITH CHECK (
    (select auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.medical_reports mr
      WHERE mr.id = report_id AND mr.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS medicine_analyses_update_own ON public.medicine_analyses;
CREATE POLICY medicine_analyses_update_own ON public.medicine_analyses
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK (
    (select auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.medical_reports mr
      WHERE mr.id = report_id AND mr.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS medicine_analyses_delete_own ON public.medicine_analyses;
CREATE POLICY medicine_analyses_delete_own ON public.medicine_analyses
  FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);

-- 6. conversations (ownership + parent report ownership check)
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS conversations_select_own ON public.conversations;
CREATE POLICY conversations_select_own ON public.conversations
  FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS conversations_insert_own ON public.conversations;
CREATE POLICY conversations_insert_own ON public.conversations
  FOR INSERT TO authenticated
  WITH CHECK (
    (select auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.medical_reports mr
      WHERE mr.id = report_id AND mr.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS conversations_update_own ON public.conversations;
CREATE POLICY conversations_update_own ON public.conversations
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK (
    (select auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.medical_reports mr
      WHERE mr.id = report_id AND mr.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS conversations_delete_own ON public.conversations;
CREATE POLICY conversations_delete_own ON public.conversations
  FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);

-- 7. chat_messages (ownership + parent conversation ownership check)
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS chat_messages_select_own ON public.chat_messages;
CREATE POLICY chat_messages_select_own ON public.chat_messages
  FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS chat_messages_insert_own ON public.chat_messages;
CREATE POLICY chat_messages_insert_own ON public.chat_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    (select auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id AND c.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS chat_messages_delete_own ON public.chat_messages;
CREATE POLICY chat_messages_delete_own ON public.chat_messages
  FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);

-- 8. doctor_questions (ownership + parent report ownership check)
ALTER TABLE public.doctor_questions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS doctor_questions_select_own ON public.doctor_questions;
CREATE POLICY doctor_questions_select_own ON public.doctor_questions
  FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS doctor_questions_insert_own ON public.doctor_questions;
CREATE POLICY doctor_questions_insert_own ON public.doctor_questions
  FOR INSERT TO authenticated
  WITH CHECK (
    (select auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.medical_reports mr
      WHERE mr.id = report_id AND mr.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS doctor_questions_delete_own ON public.doctor_questions;
CREATE POLICY doctor_questions_delete_own ON public.doctor_questions
  FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id);

-- 9. user_preferences
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_preferences_select_own ON public.user_preferences;
CREATE POLICY user_preferences_select_own ON public.user_preferences
  FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS user_preferences_insert_own ON public.user_preferences;
CREATE POLICY user_preferences_insert_own ON public.user_preferences
  FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS user_preferences_update_own ON public.user_preferences;
CREATE POLICY user_preferences_update_own ON public.user_preferences
  FOR UPDATE TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);
