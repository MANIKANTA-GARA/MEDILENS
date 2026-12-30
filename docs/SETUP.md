# MediLens Setup Guide

## 1. Prerequisites
- Node.js 20+ (verified with Node v24.20.0)
- A Supabase project (PostgreSQL + Authentication)
- A Google Gemini API key from Google AI Studio (`GEMINI_API_KEY`)

## 2. Database Setup (Supabase PostgreSQL)
Run the SQL migration files in `database/migrations/` in numeric order inside your Supabase **SQL Editor** (or via Supabase CLI):

1. `database/migrations/001_initial_schema.sql` — Creates all 9 tables, constraints, indexes, and `updated_at` triggers.
2. `database/migrations/002_rls_and_triggers.sql` — Installs the automatic new-user trigger (`private.handle_new_user`) and transactional `public.save_medical_analysis` RPC function.
3. `database/migrations/003_rls_policies.sql` — Enables Row Level Security and creates user-ownership policies across all 9 tables.
4. `database/migrations/004_unified_enhancements.sql` — Adds idempotent enhancements for multi-medicine rows (`position`), `urgent_notice`, `user_confirmed`, composite tenant foreign keys, `mirror_preferences` trigger, and the upgraded `save_medical_analysis` RPC.

Then run `database/policies/verify_rls.sql` in the SQL Editor to verify RLS and `auth.uid()` enforcement across every table.

In Supabase **Authentication > URL Configuration**, set your Site URL (e.g. `http://localhost:5173`) and add `http://localhost:5173/auth/callback`, `http://localhost:5173/reset-password`, and `http://localhost:5173/dashboard` to allowed Redirect URLs so Google OAuth and password recovery work end-to-end.

In Supabase **Authentication > Sign In / Providers**:
- Enable **Google** with your Google Cloud OAuth Client ID and Client Secret (authorized redirect URI: `https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback`).
- Enable **Phone** and configure an SMS provider (e.g. Twilio / MessageBird / Vonage / TextLocal) for Phone OTP verification.

## 3. Environment Configuration

### Backend (`backend/.env`)
```env
PORT=5000
NODE_ENV=development
FRONTEND_URL=http://localhost:5173
TRUST_PROXY_HOPS=0

SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR_SUPABASE_SERVICE_ROLE_KEY

GEMINI_API_KEY=YOUR_GEMINI_API_KEY
GEMINI_MODEL=gemini-3.5-flash-lite
GEMINI_TIMEOUT_MS=45000

ELEVENLABS_API_KEY=YOUR_ELEVENLABS_API_KEY
ELEVENLABS_MODEL_ID=eleven_v3
ELEVENLABS_VOICE_ID=JBFqnCBsd6RMkjVDRZzb
ELEVENLABS_VOICE_MAP=
ELEVENLABS_OUTPUT_FORMAT=mp3_44100_128
ELEVENLABS_TIMEOUT_MS=60000

OCR_PROVIDER=tesseract
OCR_API_KEY=
MEDICINE_REFERENCE=openfda

MAX_UPLOAD_SIZE_MB=10
MAX_PDF_PAGES=10
AI_REQUESTS_PER_15_MIN=60
REPORT_RETENTION_MODE=TEMPORARY_ONLY
TEMP_REPORT_TTL_MINUTES=60
```

### Frontend (`frontend/.env`)
```env
VITE_API_BASE_URL=http://localhost:5000/api
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
```

> **Security Warning:** Never put `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, or `ELEVENLABS_API_KEY` into `VITE_` variables or commit `.env` files.

## 4. Running Locally
```bash
npm install
npm run dev
```
- Frontend UI: `http://localhost:5173`
- Backend API: `http://localhost:5000`
- Health check: `http://localhost:5000/api/health`

## 5. Synthetic Sample Documents
Inspect or regenerate the synthetic test documents in `sample-documents/`:
```bash
cd backend
npx tsx scripts/generateSyntheticSamples.ts
```
