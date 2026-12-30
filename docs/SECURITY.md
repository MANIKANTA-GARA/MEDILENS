# MediLens Security, Privacy & Clinical Safety Architecture

## 1. Authentication & Authorization
- Authentication is powered by Supabase Auth (Email/Password, Google OAuth PKCE via `/auth/callback`, and Phone OTP SMS); the backend verifies every Bearer JWT via `supabaseAdmin.auth.getUser(token)`.
- Phone OTP endpoints (`/api/auth/otp/send` & `/api/auth/otp/verify`) apply IP rate limits, 60-second per-phone-hash resend cooldowns, and failed-verification lockouts, and never log plaintext phone numbers or OTP codes.
- Unlinked sign-ins (e.g. Google OAuth and Phone OTP) do not auto-merge without explicit identity verification.
- Database queries execute through user-scoped Supabase clients carrying the caller's JWT so PostgreSQL Row Level Security (`(select auth.uid()) = user_id`) enforces strict tenant isolation at the database layer.
- Child tables (`lab_results`, `imaging_reports`, `medicine_analyses`, `conversations`, `chat_messages`, `doctor_questions`) validate parent `report_id`/`conversation_id` ownership in RLS policies and composite `(report_id, user_id)` foreign keys.
- Switching accounts or signing out clears React Query memory caches in the browser (`queryClient.clear()`).
- `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, and `ELEVENLABS_API_KEY` remain strictly server-side.

## 2. File Handling & Memory-Only Processing
- Uploads use `multer.memoryStorage()` — original medical files are never written to disk and are zeroed (`buffer.fill(0)`) immediately in `finally` blocks after text extraction.
- Magic-byte inspection validates PDF, JPEG, PNG, and WebP signatures while blocking Windows executables (`MZ`), ELF binaries, shell scripts (`#!`), ZIP archives (`PK`), active HTML/SVG/Script payloads, oversized files (`MAX_UPLOAD_SIZE_MB`), and excessive PDF page counts (`MAX_PDF_PAGES`).
- Image preprocessing strips EXIF metadata (such as GPS coordinates) via Sharp before OCR or multimodal inspection.
- Temporary session reports stay in server memory only until `TEMP_REPORT_TTL_MINUTES` expires, unless explicitly saved with separate user consent. When saved to Supabase, only minimal clinical passages used in explanations are stored.

## 3. AI Prompt-Injection & Schema Safety
- Extracted text and user questions are sanitized (`sanitizeUntrustedText`) and fenced with unpredictable per-call cryptographic boundaries (`fence()`).
- Gemini structured outputs enforce JSON Schema (`responseJsonSchema`) on the model side and strict Zod schema validation on the backend before reaching controllers or the UI.
- Structured JSON logs (`logger.ts`) record request IDs, status codes, timings, and token counts only — never medical document text, clinical answers, user emails, or raw exception messages.

## 4. Clinical Safety Guardrails
- **Source Grounding & Deterministic Lab Verification**: Extracted lab tests, values, ranges, imaging findings, and prescription instructions are cross-checked against the document text. `labStatus.ts` computes `LOW`, `HIGH`, `NORMAL`, `OUT_OF_RANGE`, `UNKNOWN`, and `NEEDS_REVIEW` deterministically, refusing leading-zero OCR decimal-loss artifacts (`04`), multi-tier qualitative tables, unit mismatches, and conflicting laboratory flags.
- **Post-Generation Safety Filtering**: `safety.ts` strips diagnostic sentences (`"You have..."`), treatment/dosage directives, and invented measurements absent from the source data.
- **Urgent Wording Guard**: `findUrgentNotice` surfaces verbatim urgent/critical lines only when printed in the document itself (ignoring negations and boilerplate).
- **No Raw Imaging Diagnosis**: Raw scan images without written radiologist reports are refused (`422 RAW_MEDICAL_IMAGE` or explicit fallback notice).
- **Medicine Verification**: Active ingredients can be cross-checked against openFDA (`MEDICINE_REFERENCE=openfda`) without sending patient details; matches show `REFERENCE_MATCHED`, unconfirmed items show `UNVERIFIED` / `NEEDS_REVIEW`, expired dates surface warnings, and pharmacist/doctor confirmation is always required.
- **Numeric Translation Integrity**: Translations convert Indic digits and verify all numbers match before accepting translated text; any segment whose numbers changed is retried and safely kept in English rather than risking corrupted numbers.
