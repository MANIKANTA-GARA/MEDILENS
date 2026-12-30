# MediLens

**Tagline:** *Your Medical Reports, Understood in Your Language.*

MediLens is an educational, AI-assisted multilingual healthcare information explanation platform built with React, Vite, TypeScript, Tailwind CSS, Node.js, Express, Supabase PostgreSQL (with Row Level Security), and the official Google Gemini SDK (`@google/genai`).

> **Medical Safety Notice:** MediLens is strictly an educational information assistant. It never diagnoses diseases, never interprets raw X-ray/CT/MRI pixels as a diagnosis, never invents missing laboratory reference ranges, and never prescribes medications or dosages.

---

## Core Capabilities

- **Supabase Authentication & Data Isolation**: Email/password signup, login, logout, password reset, protected dashboard routes, and PostgreSQL Row Level Security (`auth.uid()`).
- **Secure Document Upload & Processing**: Supports PDF, JPG/JPEG, PNG, and WebP files with magic-byte validation, executable blocking, Sharp image preprocessing, PDF text extraction (`pdf-parse`), and configurable OCR (`tesseract.js` local default or `ocr_space`). Original uploads are processed in temporary storage and deleted immediately in `finally` blocks.
- **Laboratory Report Analysis**: Extracts test values, units, and printed reference ranges, runs deterministic range comparison (`NORMAL`, `HIGH`, `LOW`, `OUT_OF_RANGE`, `UNKNOWN`, `NEEDS_REVIEW`), preserves `"Reference range not provided"` when missing, and generates plain-language explanations.
- **Written Radiology Report Explanation**: Explains typed X-ray, CT, MRI, and ultrasound findings/impressions with a terminology glossary while blocking raw imaging diagnosis.
- **Medicine Recognition & Prescriptions**: Extracts readable brand name, active ingredient, strength, dosage form, manufacturer, expiry, and verbatim prescription instructions with clear verification badges and pharmacist confirmation reminders.
- **Multilingual Explanations & Voice Playback**: Instant translation across 8 languages (`English`, `Telugu`, `Hindi`, `Tamil`, `Kannada`, `Malayalam`, `Bengali`, `Marathi`) without re-uploading, plus Web Speech API playback controls (`Play`, `Pause`, `Resume`, `Stop`, speed selector, and section replay) with text fallback.
- **Context-Aware Follow-Up Chat & Doctor Questions**: Report-grounded Q&A assistant and printable/copyable doctor consultation questions.
- **Accessibility**: Large text mode, high-contrast dark mode, keyboard navigation, semantic landmarks, and screen-reader labels.

---

## Project Structure

```text
medilens/
├── frontend/                  # React + Vite + TypeScript + Tailwind + TanStack Query UI
├── backend/                   # Express + TypeScript + @google/genai + OCR + Multer API
├── database/
│   ├── migrations/            # Ordered PostgreSQL DDL, triggers, RPC, and RLS migrations
│   ├── policies/              # Reference Row Level Security SQL policies
│   └── seed.sql               # Synthetic demo data template
├── docs/
│   ├── API.md                 # REST API endpoints and schemas
│   ├── SETUP.md               # Local & Supabase setup instructions
│   └── SECURITY.md            # Security, privacy, and clinical safety architecture
├── sample-documents/          # 7 synthetic demo files for end-to-end verification
├── .env.example
└── package.json
```

---

## Quick Start

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy the example files and fill in your credentials:
- `backend/.env.example` -> `backend/.env`
- `frontend/.env.example` -> `frontend/.env`

See [`docs/SETUP.md`](docs/SETUP.md) for Supabase database migration instructions and credential details.

### 3. Run Development Servers
Start both backend (`http://localhost:5000`) and frontend (`http://localhost:5173`):
```bash
npm run dev
```

Or run them separately:
```bash
npm run dev:backend
npm run dev:frontend
```

### 4. Build & Test
```bash
npm run typecheck
npm run build
npm test
```
