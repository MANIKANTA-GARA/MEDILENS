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
