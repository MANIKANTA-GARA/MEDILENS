import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import {
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
} from '../../schemas/medical.schemas.js';
import { AppError, ServiceUnavailableError } from '../../utils/errors.js';
import { log } from '../../utils/logger.js';

export interface ElevenLabsVoiceOption {
  voice_id: string;
  name: string;
  source: 'configured' | 'elevenlabs_account';
}

export interface ElevenLabsSynthesisResult {
  audioBuffer: Buffer;
  contentType: string;
  modelId: string;
  voiceId: string;
  language: SupportedLanguage;
  cacheHit: boolean;
}

export interface TtsStatusSummary {
  provider: 'elevenlabs' | 'web_speech';
  configured: boolean;
  modelId: string;
  defaultVoiceId: string;
  outputFormat: string;
  supportedLanguages: readonly SupportedLanguage[];
  voices: ElevenLabsVoiceOption[];
  catalogAvailable: boolean;
  voiceMap: Partial<Record<SupportedLanguage, string>>;
}

const VOICE_ID_REGEX = /^[A-Za-z0-9_-]{8,120}$/;
const MAX_AUDIO_CACHE_ITEMS = 24;
const AUDIO_CACHE_TTL_MS = 15 * 60 * 1000;
const VOICES_CACHE_TTL_MS = 10 * 60 * 1000;

const MODEL_LANGUAGE_SUPPORT: Record<string, readonly SupportedLanguage[]> = {
  eleven_v3: SUPPORTED_LANGUAGES,
  eleven_v4: SUPPORTED_LANGUAGES,
  eleven_v4_turbo: SUPPORTED_LANGUAGES,
  eleven_multilingual_v2: ['en', 'hi', 'ta'],
  eleven_flash_v2_5: ['en', 'hi', 'ta'],
  eleven_turbo_v2_5: ['en', 'hi', 'ta'],
};

interface CachedAudioEntry {
  buffer: Buffer;
  contentType: string;
  modelId: string;
  voiceId: string;
  language: SupportedLanguage;
  expiresAt: number;
}

const audioCache = new Map<string, CachedAudioEntry>();
const inFlightSyntheses = new Map<string, Promise<Omit<ElevenLabsSynthesisResult, 'cacheHit'>>>();
let cachedAccountVoices: {
  keySignature: string;
  voices: ElevenLabsVoiceOption[];
  catalogAvailable: boolean;
  expiresAt: number;
} | null = null;

export function clearTtsCaches(): void {
  audioCache.clear();
  inFlightSyntheses.clear();
  cachedAccountVoices = null;
}

export function getSupportedLanguagesForModel(modelId: string): readonly SupportedLanguage[] {
  return MODEL_LANGUAGE_SUPPORT[modelId] ?? SUPPORTED_LANGUAGES;
}

export function parseConfiguredVoiceMap(raw = env.ELEVENLABS_VOICE_MAP): Partial<Record<SupportedLanguage, string>> {
  const trimmed = raw.trim();
  if (!trimmed) return {};
  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    const map: Partial<Record<SupportedLanguage, string>> = {};
    for (const lang of SUPPORTED_LANGUAGES) {
      const candidate = parsed[lang];
      if (typeof candidate === 'string' && VOICE_ID_REGEX.test(candidate.trim())) {
        map[lang] = candidate.trim();
      }
    }
    return map;
  } catch {
    if (env.NODE_ENV !== 'test') {
      log.warn('elevenlabs_voice_map_invalid_json');
    }
    return {};
  }
}

export function resolveVoiceId(language: SupportedLanguage, requestedVoiceId?: string): string {
  if (requestedVoiceId && VOICE_ID_REGEX.test(requestedVoiceId.trim())) {
    return requestedVoiceId.trim();
  }
  const map = parseConfiguredVoiceMap();
  if (map[language]) {
    return map[language]!;
  }
  if (env.ELEVENLABS_VOICE_ID && VOICE_ID_REGEX.test(env.ELEVENLABS_VOICE_ID)) {
    return env.ELEVENLABS_VOICE_ID;
  }
  throw new ServiceUnavailableError(
    'ElevenLabs voice ID is not configured on the server. Set ELEVENLABS_VOICE_ID in backend/.env.',
    'TTS_VOICE_NOT_CONFIGURED',
    { fallbackAvailable: true }
  );
}

function buildCacheKey(params: {
  text: string;
  language: SupportedLanguage;
  voiceId: string;
  modelId: string;
  outputFormat: string;
}): string {
  return crypto
    .createHash('sha256')
    .update(
      `${params.modelId}|${params.voiceId}|${params.language}|${params.outputFormat}|${params.text.trim()}`
    )
    .digest('hex');
}

function pruneAudioCache(): void {
  const now = Date.now();
  for (const [k, entry] of audioCache.entries()) {
    if (entry.expiresAt <= now) {
      audioCache.delete(k);
    }
  }
  while (audioCache.size > MAX_AUDIO_CACHE_ITEMS) {
    const oldestKey = audioCache.keys().next().value;
    if (!oldestKey) break;
    audioCache.delete(oldestKey);
  }
}

function parseUpstreamDetail(rawBody: string): { statusCode?: string; message?: string } {
  try {
    const parsed = JSON.parse(rawBody) as {
      detail?: { status?: string; message?: string; code?: string } | string;
    };
    if (parsed.detail && typeof parsed.detail === 'object') {
      return {
        statusCode: parsed.detail.status || parsed.detail.code,
        message: parsed.detail.message,
      };
    }
    if (typeof parsed.detail === 'string') {
      return { message: parsed.detail };
    }
  } catch {
    // Non-JSON upstream error body
  }
  return {};
}

export async function getTtsStatus(): Promise<TtsStatusSummary> {
  const voiceMap = parseConfiguredVoiceMap();
  const configuredVoices = new Map<string, ElevenLabsVoiceOption>();

  if (env.ELEVENLABS_VOICE_ID && VOICE_ID_REGEX.test(env.ELEVENLABS_VOICE_ID)) {
    configuredVoices.set(env.ELEVENLABS_VOICE_ID, {
      voice_id: env.ELEVENLABS_VOICE_ID,
      name:
        env.ELEVENLABS_VOICE_ID === 'JBFqnCBsd6RMkjVDRZzb'
          ? 'George (Default)'
          : `Configured (${env.ELEVENLABS_VOICE_ID.slice(0, 6)}...)`,
      source: 'configured',
    });
  }

  for (const [lang, vid] of Object.entries(voiceMap)) {
    if (vid && !configuredVoices.has(vid)) {
      configuredVoices.set(vid, {
        voice_id: vid,
        name: `Configured (${lang.toUpperCase()})`,
        source: 'configured',
      });
    }
  }

  const configured = Boolean(env.ELEVENLABS_API_KEY && env.ELEVENLABS_VOICE_ID);
  let accountVoices: ElevenLabsVoiceOption[] = [];
  let catalogAvailable = false;

  if (env.ELEVENLABS_API_KEY) {
    const keySig = crypto.createHash('sha256').update(env.ELEVENLABS_API_KEY).digest('hex');
    if (cachedAccountVoices && cachedAccountVoices.keySignature === keySig && cachedAccountVoices.expiresAt > Date.now()) {
      accountVoices = cachedAccountVoices.voices;
      catalogAvailable = cachedAccountVoices.catalogAvailable;
    } else {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), Math.min(env.ELEVENLABS_TIMEOUT_MS, 8000));
      try {
        const res = await fetch('https://api.elevenlabs.io/v1/voices', {
          headers: { 'xi-api-key': env.ELEVENLABS_API_KEY },
          signal: controller.signal,
        });
        if (res.ok) {
          const data = (await res.json()) as {
            voices?: Array<{ voice_id?: string; name?: string }>;
          };
          accountVoices = (data.voices ?? [])
            .filter((v): v is { voice_id: string; name?: string } => Boolean(v.voice_id && VOICE_ID_REGEX.test(v.voice_id)))
            .slice(0, 20)
            .map((v) => ({
              voice_id: v.voice_id,
              name: v.name?.trim() || v.voice_id,
              source: 'elevenlabs_account' as const,
            }));
          catalogAvailable = true;
        }
      } catch {
        // Gracefully skip dynamic catalog when offline or lacking voices_read permission
      } finally {
        clearTimeout(timer);
      }
      cachedAccountVoices = {
        keySignature: keySig,
        voices: accountVoices,
        catalogAvailable,
        expiresAt: Date.now() + VOICES_CACHE_TTL_MS,
      };
    }
  }

  for (const v of accountVoices) {
    if (!configuredVoices.has(v.voice_id)) {
      configuredVoices.set(v.voice_id, v);
    } else if (v.source === 'elevenlabs_account') {
      configuredVoices.set(v.voice_id, v);
    }
  }

  return {
    provider: env.ELEVENLABS_API_KEY ? 'elevenlabs' : 'web_speech',
    configured,
    modelId: env.ELEVENLABS_MODEL_ID,
    defaultVoiceId: env.ELEVENLABS_VOICE_ID,
    outputFormat: env.ELEVENLABS_OUTPUT_FORMAT,
    supportedLanguages: getSupportedLanguagesForModel(env.ELEVENLABS_MODEL_ID),
    voices: [...configuredVoices.values()],
    catalogAvailable,
    voiceMap,
  };
}

export async function synthesizeSpeechWithElevenLabs(params: {
  text: string;
  language: SupportedLanguage;
  voiceId?: string;
  modelId?: string;
}): Promise<ElevenLabsSynthesisResult> {
  if (!env.ELEVENLABS_API_KEY) {
    throw new ServiceUnavailableError(
      'ElevenLabs TTS is not configured on the server. Using browser speech fallback.',
      'TTS_NOT_CONFIGURED',
      { fallbackAvailable: true }
    );
  }

  const modelId = params.modelId?.trim() || env.ELEVENLABS_MODEL_ID;
  const supportedLanguages = getSupportedLanguagesForModel(modelId);
  if (!supportedLanguages.includes(params.language)) {
    throw new AppError(
      `Language "${params.language}" is not supported by ElevenLabs model "${modelId}". Switching to browser speech fallback.`,
      422,
      'TTS_LANGUAGE_UNSUPPORTED',
      {
        fallbackAvailable: true,
        modelId,
        language: params.language,
        supportedLanguages,
      }
    );
  }

  const voiceId = resolveVoiceId(params.language, params.voiceId);
  const outputFormat = env.ELEVENLABS_OUTPUT_FORMAT;
  const cleanText = params.text.trim();
  const cacheKey = buildCacheKey({
    text: cleanText,
    language: params.language,
    voiceId,
    modelId,
    outputFormat,
  });

  pruneAudioCache();
  const cached = audioCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return {
      audioBuffer: cached.buffer,
      contentType: cached.contentType,
      modelId: cached.modelId,
      voiceId: cached.voiceId,
      language: cached.language,
      cacheHit: true,
    };
  }

  const existingInFlight = inFlightSyntheses.get(cacheKey);
  if (existingInFlight) {
    const shared = await existingInFlight;
    return { ...shared, cacheHit: true };
  }

  const runPromise = (async (): Promise<Omit<ElevenLabsSynthesisResult, 'cacheHit'>> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), env.ELEVENLABS_TIMEOUT_MS);
    const startedAt = Date.now();

    try {
      const endpoint = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=${encodeURIComponent(outputFormat)}`;
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'xi-api-key': env.ELEVENLABS_API_KEY,
          'Content-Type': 'application/json',
          Accept: 'audio/mpeg',
        },
        body: JSON.stringify({
          text: cleanText,
          model_id: modelId,
          language_code: params.language,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        const detail = parseUpstreamDetail(errBody);
        log.warn('elevenlabs_tts_failed', {
          status: response.status,
          code: detail.statusCode || 'unknown',
          model: modelId,
          language: params.language,
        });

        if (response.status === 401 || response.status === 403) {
          const isPerm =
            detail.statusCode === 'missing_permissions' ||
            (detail.message?.toLowerCase().includes('missing the permission') ?? false);
          throw new ServiceUnavailableError(
            isPerm
              ? 'ElevenLabs API key is missing Text-to-Speech permission. Using browser speech fallback.'
              : 'ElevenLabs API authentication failed. Using browser speech fallback.',
            isPerm ? 'TTS_PERMISSION_ERROR' : 'TTS_AUTH_ERROR',
            { fallbackAvailable: true, upstreamStatus: response.status }
          );
        }

        if (response.status === 429) {
          throw new ServiceUnavailableError(
            'ElevenLabs quota or rate limit reached. Using browser speech fallback.',
            'TTS_RATE_LIMITED',
            { fallbackAvailable: true, upstreamStatus: 429 }
          );
        }

        if (response.status === 400 || response.status === 404 || response.status === 422) {
          throw new AppError(
            detail.message ||
              'Selected ElevenLabs voice or language request was rejected. Using browser speech fallback.',
            422,
            'TTS_REJECTED',
            { fallbackAvailable: true, upstreamStatus: response.status }
          );
        }

        throw new ServiceUnavailableError(
          'ElevenLabs voice service is temporarily unavailable. Using browser speech fallback.',
          'TTS_UNAVAILABLE',
          { fallbackAvailable: true, upstreamStatus: response.status }
        );
      }

      const arrayBuf = await response.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);
      if (buffer.length === 0) {
        throw new ServiceUnavailableError(
          'ElevenLabs returned empty audio. Using browser speech fallback.',
          'TTS_EMPTY_AUDIO',
          { fallbackAvailable: true }
        );
      }

      const contentType = response.headers.get('content-type') || 'audio/mpeg';
      audioCache.set(cacheKey, {
        buffer,
        contentType,
        modelId,
        voiceId,
        language: params.language,
        expiresAt: Date.now() + AUDIO_CACHE_TTL_MS,
      });
      pruneAudioCache();

      log.info('elevenlabs_tts_ok', {
        model: modelId,
        language: params.language,
        chars: cleanText.length,
        bytes: buffer.length,
        duration_ms: Date.now() - startedAt,
      });

      return {
        audioBuffer: buffer,
        contentType,
        modelId,
        voiceId,
        language: params.language,
      };
    } catch (err) {
      if (err instanceof AppError) {
        throw err;
      }
      if (err instanceof Error && err.name === 'AbortError') {
        throw new ServiceUnavailableError(
          'ElevenLabs audio generation timed out. Using browser speech fallback.',
          'TTS_TIMEOUT',
          { fallbackAvailable: true }
        );
      }
      throw new ServiceUnavailableError(
        'Unable to reach ElevenLabs voice service right now. Using browser speech fallback.',
        'TTS_NETWORK_ERROR',
        { fallbackAvailable: true }
      );
    } finally {
      clearTimeout(timer);
      inFlightSyntheses.delete(cacheKey);
    }
  })();

  inFlightSyntheses.set(cacheKey, runPromise);
  const result = await runPromise;
  return { ...result, cacheHit: false };
}
