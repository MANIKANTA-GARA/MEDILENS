# MediLens REST API Reference

Base URL: `http://localhost:5000/api`

All endpoints except `GET /api/health` require `Authorization: Bearer <supabase_access_token>`.

## Health & Authentication
- `GET /api/health` — Returns API status, database connectivity status, Gemini configuration readiness, ElevenLabs TTS readiness, OCR readiness, and openFDA reference mode.
- `GET /api/auth/providers` — Public read-only status of enabled Supabase Auth providers (`email`, `google`, `phone`, `smsProvider`).
- `POST /api/auth/otp/send` — Rate-limited Phone OTP dispatch (`{ phone, mode, full_name? }`) via Supabase Auth `signInWithOtp` with 60-second cooldown and E.164 validation.
- `POST /api/auth/otp/verify` — Rate-limited Phone OTP verification (`{ phone, token }`) via Supabase Auth `verifyOtp` with failed-attempt lockout and no plaintext OTP logging.

## Profile & Preferences
- `GET /api/profile` — Fetch authenticated user's profile.
- `PUT /api/profile` — Update `full_name` and `preferred_language`.
- `DELETE /api/profile` — Permanently delete user account, clear in-memory session reports/media, and cascade all associated database records.
- `GET /api/profile/preferences` — Fetch language, voice, large-text, and high-contrast settings.
- `PUT /api/profile/preferences` — Update accessibility and language preferences (mirrored to `profiles` by DB trigger).

## Documents & History
- `POST /api/reports/upload` — Multipart upload (`file`, `ai_consent` or `consent`, optional `hint_category`). Processed strictly in memory (`multer.memoryStorage()`), validates magic bytes, file size, and PDF page limits, runs PDF/OCR extraction (rendering scanned PDFs if needed), blocks raw imaging scan pixels (`422 RAW_MEDICAL_IMAGE`), detects verbatim urgent notices, runs hybrid AI + keyword classification, and zeros the upload buffer immediately in `finally`.
- `POST /api/reports/classify` — Classifies extracted text into `LAB_REPORT`, `IMAGING_REPORT`, `PRESCRIPTION`, `MEDICINE_PACKAGING`, or `UNKNOWN`.
- `GET /api/reports` — Lists consented saved reports (`items`, `counts`) and active temporary session reports (`temporary`) for the authenticated user (`?search=&type=&limit=`).
- `GET /api/reports/:id` — Returns full report bundle (`report`, `lab_results`, `imaging_report`, `medicine_analysis`, `medicine_analyses`, `doctor_questions`). Supports both UUIDs and session-scoped `temp-*` IDs.
- `PUT /api/reports/:id/category` — Updates category for an unclassified report.
- `PUT /api/reports/:id/confirm` (alias `PUT /api/reports/:id/extraction`) — Saves user-confirmed edits for uncertain lab rows (including `value_text`), imaging findings/impression, or single/multi-medicine details, and re-runs deterministic calculations.
- `POST /api/reports/:id/save` — Persists a temporary (`temp-*`) analysis (and any temporary chat turns) into Supabase PostgreSQL with explicit consent (`{ "user_consented": true }`).
- `DELETE /api/reports/:id` — Deletes a temporary or saved report and all child records.

## AI Analysis & Translation
- `POST /api/analysis/lab` — Extracts laboratory rows grounded against source text, deterministically verifies statuses against printed reference ranges (refusing OCR decimal-loss artifacts and multi-tier ambiguities), generates plain-language explanations, and filters diagnostic/invented claims.
- `POST /api/analysis/imaging` — Explains written radiology report findings/impressions and terminology while refusing raw image diagnosis.
- `POST /api/analysis/medicine` — Extracts readable details for one or multiple medicines, checks active ingredients against openFDA drug labels when enabled (`REFERENCE_MATCHED` vs `UNVERIFIED` vs `NEEDS_REVIEW`), preserves prescription instructions verbatim, and attaches pharmacist confirmation guidance.
- `POST /api/analysis/translate` — Translates report summaries, items, overall notes, and doctor questions across supported languages (`en`, `te`, `hi`, `ta`, `kn`, `ml`, `bn`, `mr`) while verifying all numbers (including Indic digits) survive unchanged, falling back to English per item if needed.

## Follow-Up Chat & Doctor Questions
- `GET /api/chat/:reportId` — Loads or initializes the report's follow-up conversation.
- `POST /api/chat` — Sends a contextual follow-up question grounded in the analyzed report with non-diagnostic safety guardrails.
- `POST /api/doctor-questions/generate` — Generates or refreshes educational doctor consultation questions.

## Text-to-Speech (ElevenLabs + Browser Fallback)
- `GET /api/tts/status` — Returns active TTS provider mode (`elevenlabs` or `web_speech`), configured model ID (`ELEVENLABS_MODEL_ID`), supported languages, and configurable voices without exposing secrets.
- `POST /api/tts/speak` — Accepts `{ text, language, voice_id?, model_id? }`, proxies synthesis server-side to ElevenLabs (`POST /v1/text-to-speech/:voice_id`) with request deduplication and short-lived caching, and returns `audio/mpeg` bytes (or structured `503` / `422` errors with `fallbackAvailable: true` so the client falls back cleanly to browser Web Speech synthesis).
