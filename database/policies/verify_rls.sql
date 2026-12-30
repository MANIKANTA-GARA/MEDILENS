-- Run in the Supabase SQL Editor after running migrations 001 through 004.
-- Raises an exception if any table has RLS disabled, anon access, or policies missing auth.uid().
DO $$
DECLARE
  problem text;
BEGIN
  SELECT string_agg(relname, ', ') INTO problem
  FROM pg_class
  WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' AND NOT relrowsecurity;
  IF problem IS NOT NULL THEN
    RAISE EXCEPTION 'Row level security is off for: %', problem;
  END IF;

  SELECT string_agg(c.relname, ', ') INTO problem
  FROM pg_class c
  WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
    AND (
      has_table_privilege('anon', c.oid, 'select')
      OR has_table_privilege('anon', c.oid, 'insert')
      OR has_table_privilege('anon', c.oid, 'update')
      OR has_table_privilege('anon', c.oid, 'delete')
    );
  IF problem IS NOT NULL THEN
    RAISE EXCEPTION 'Signed-out visitors (anon) can reach: %', problem;
  END IF;

  SELECT string_agg(tablename || '.' || policyname, ', ') INTO problem
  FROM pg_policies
  WHERE schemaname = 'public' AND coalesce(qual, with_check) NOT LIKE '%auth.uid()%';
  IF problem IS NOT NULL THEN
    RAISE EXCEPTION 'Policies without an auth.uid() owner check: %', problem;
  END IF;

  RAISE NOTICE 'Row level security is enabled on all public tables and every policy enforces auth.uid().';
END $$;

SELECT tablename, policyname, cmd, qual, with_check
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, cmd;
