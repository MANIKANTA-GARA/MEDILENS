import dotenv from 'dotenv';
import path from 'node:path';
import { z } from 'zod';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const optionalTrimmed = z
  .string()
  .trim()
  .optional()
  .transform((v) => v || undefined);

const EnvSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  FRONTEND_URL: z.string().default('http://localhost:5173'),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
  SUPABASE_URL: z.string().optional().default(''),
  SUPABASE_ANON_KEY: z.string().optional().default(''),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional().default(''),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().trim().min(1).default('gemini-3.5-flash-lite'),
  GEMINI_BASE_URL: optionalTrimmed,
  GEMINI_TIMEOUT_MS: z.coerce.number().int().min(1000).default(45_000),
  ELEVENLABS_API_KEY: z.string().optional().default(''),
  ELEVENLABS_MODEL_ID: z.string().trim().min(1).default('eleven_v3'),
  ELEVENLABS_VOICE_ID: z.string().trim().default('JBFqnCBsd6RMkjVDRZzb'),
  ELEVENLABS_VOICE_MAP: z.string().optional().default(''),
  ELEVENLABS_OUTPUT_FORMAT: z.string().trim().min(1).default('mp3_44100_128'),
  ELEVENLABS_TIMEOUT_MS: z.coerce.number().int().min(1000).default(60_000),
  OCR_PROVIDER: z
    .enum(['tesseract', 'gemini', 'google_vision', 'ocr_space', 'none'])
    .default('tesseract'),
  OCR_API_KEY: z.string().optional().default(''),
  MEDICINE_REFERENCE: z.enum(['openfda', 'none']).default('openfda'),
  MEDICINE_REFERENCE_URL: z.string().trim().default('https://api.fda.gov'),
  MAX_UPLOAD_SIZE_MB: z.coerce.number().min(1).max(25).default(10),
  MAX_PDF_PAGES: z.coerce.number().int().min(1).max(30).default(10),
  AI_REQUESTS_PER_15_MIN: z.coerce.number().int().min(1).default(60),
  REPORT_RETENTION_MODE: z.enum(['TEMPORARY_ONLY', 'CONSENT_BASED']).default('TEMPORARY_ONLY'),
  TEMP_REPORT_TTL_MINUTES: z.coerce.number().int().min(5).max(1440).default(60),
});

const parsed = EnvSchema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
  throw new Error(`Invalid environment configuration: ${issues}`);
}

export const env = parsed.data;

export interface IntegrationStatus {
  supabaseConfigured: boolean;
  geminiConfigured: boolean;
  ttsProvider: 'elevenlabs' | 'web_speech';
  ttsConfigured: boolean;
  ocrProvider: string;
  ocrConfigured: boolean;
  medicineReference: string;
  missingVariables: string[];
}

export function getIntegrationStatus(): IntegrationStatus {
  const missing: string[] = [];
  if (!env.SUPABASE_URL) missing.push('SUPABASE_URL');
  if (!env.SUPABASE_ANON_KEY) missing.push('SUPABASE_ANON_KEY');
  if (!env.SUPABASE_SERVICE_ROLE_KEY) missing.push('SUPABASE_SERVICE_ROLE_KEY');
  if (!env.GEMINI_API_KEY) missing.push('GEMINI_API_KEY');
  if ((env.OCR_PROVIDER === 'ocr_space' || env.OCR_PROVIDER === 'google_vision') && !env.OCR_API_KEY) {
    missing.push('OCR_API_KEY');
  }

  const ocrNeedsKey = env.OCR_PROVIDER === 'ocr_space' || env.OCR_PROVIDER === 'google_vision';
  const ocrNeedsGemini = env.OCR_PROVIDER === 'gemini';

  return {
    supabaseConfigured: Boolean(env.SUPABASE_URL && env.SUPABASE_ANON_KEY && env.SUPABASE_SERVICE_ROLE_KEY),
    geminiConfigured: Boolean(env.GEMINI_API_KEY),
    ttsProvider: env.ELEVENLABS_API_KEY ? 'elevenlabs' : 'web_speech',
    ttsConfigured: Boolean(env.ELEVENLABS_API_KEY && env.ELEVENLABS_VOICE_ID),
    ocrProvider: env.OCR_PROVIDER,
    ocrConfigured:
      (!ocrNeedsKey || Boolean(env.OCR_API_KEY)) && (!ocrNeedsGemini || Boolean(env.GEMINI_API_KEY)),
    medicineReference: env.MEDICINE_REFERENCE,
    missingVariables: missing,
  };
}

export function validateStartupEnvironment(): void {
  const status = getIntegrationStatus();
  if (env.NODE_ENV === 'production' && status.missingVariables.length > 0) {
    throw new Error(
      `Missing required production environment variables: ${status.missingVariables.join(', ')}`
    );
  }
  if (env.NODE_ENV !== 'test' && status.missingVariables.length > 0) {
    console.warn(
      `[MediLens] External credentials not yet configured: ${status.missingVariables.join(', ')}. ` +
        'Dependent endpoints will return 503 with setup instructions until configured.'
    );
  }
}

function normalizeOriginUrl(raw?: string): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return withScheme.replace(/\/+$/, '');
}

export function getAllowedOrigins(): string[] {
  const configured = env.FRONTEND_URL.split(',')
    .map((origin) => normalizeOriginUrl(origin))
    .filter((origin): origin is string => Boolean(origin));

  const vercelOrigins = [
    process.env.VERCEL_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
  ]
    .map((host) => normalizeOriginUrl(host))
    .filter((origin): origin is string => Boolean(origin));

  return [...new Set([...configured, ...vercelOrigins])];
}
