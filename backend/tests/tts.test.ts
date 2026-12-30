import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { env } from '../src/config/env.js';
import { clearTtsCaches } from '../src/services/tts/elevenLabsService.js';

vi.mock('../src/config/supabase.js', () => ({
  getSupabaseAdmin: vi.fn(() => ({
    auth: {
      getUser: vi.fn(async (token: string) => {
        if (token === 'valid-tts-user') {
          return {
            data: { user: { id: 'tts-user-1', email: 'tts@example.com', user_metadata: {} } },
            error: null,
          };
        }
        return { data: { user: null }, error: { message: 'Invalid JWT' } };
      }),
    },
  })),
  createUserSupabaseClient: vi.fn(() => null),
  checkDatabaseHealth: vi.fn(async () => ({
    connected: false,
    configured: false,
    message: 'Test mock',
  })),
}));

const { createApp } = await import('../src/app.js');

describe('ElevenLabs TTS Backend Routes & Service', () => {
  const originalKey = env.ELEVENLABS_API_KEY;
  const originalModel = env.ELEVENLABS_MODEL_ID;
  const originalVoice = env.ELEVENLABS_VOICE_ID;
  const originalMap = env.ELEVENLABS_VOICE_MAP;

  beforeEach(() => {
    clearTtsCaches();
    env.ELEVENLABS_API_KEY = 'sk_test_only_never_real_key_value';
    env.ELEVENLABS_MODEL_ID = 'eleven_v3';
    env.ELEVENLABS_VOICE_ID = 'JBFqnCBsd6RMkjVDRZzb';
    env.ELEVENLABS_VOICE_MAP = '';
  });

  afterEach(() => {
    vi.restoreAllMocks();
    clearTtsCaches();
    env.ELEVENLABS_API_KEY = originalKey;
    env.ELEVENLABS_MODEL_ID = originalModel;
    env.ELEVENLABS_VOICE_ID = originalVoice;
    env.ELEVENLABS_VOICE_MAP = originalMap;
  });

  it('requires authentication on TTS endpoints and never exposes API keys', async () => {
    const app = createApp();

    const unauthStatus = await request(app).get('/api/tts/status');
    expect(unauthStatus.status).toBe(401);

    const unauthSpeak = await request(app)
      .post('/api/tts/speak')
      .send({ text: 'Hello', language: 'en' });
    expect(unauthSpeak.status).toBe(401);

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ voices: [{ voice_id: 'EXAVITQu4vr4xnSDxMaL', name: 'Sarah' }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    const statusRes = await request(app)
      .get('/api/tts/status')
      .set('Authorization', 'Bearer valid-tts-user');
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.provider).toBe('elevenlabs');
    expect(statusRes.body.configured).toBe(true);
    expect(statusRes.body.supportedLanguages).toContain('te');
    expect(statusRes.body.supportedLanguages).toContain('hi');
    expect(statusRes.body.supportedLanguages).toContain('en');
    expect(JSON.stringify(statusRes.body)).not.toContain('sk_test_only');
  });

  it('synthesizes English, Hindi, and Telugu speech and caches/deduplicates identical requests', async () => {
    const app = createApp();
    const fakeMp3 = Buffer.from([0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00]);

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
      const hdrs = init?.headers as Record<string, string>;
      expect(hdrs['xi-api-key']).toBe('sk_test_only_never_real_key_value');
      return new Response(fakeMp3, {
        status: 200,
        headers: { 'Content-Type': 'audio/mpeg' },
      });
    });

    for (const [lang, text] of [
      ['en', 'Your hemoglobin value is slightly below the printed range.'],
      ['hi', 'आपका हीमोग्लोबिन मान मुद्रित सीमा से थोड़ा कम है।'],
      ['te', 'మీ హిమోగ్లోబిన్ విలువ ముద్రించిన పరిధి కంటే కొంచెం తక్కువగా ఉంది.'],
    ] as const) {
      const res = await request(app)
        .post('/api/tts/speak')
        .set('Authorization', 'Bearer valid-tts-user')
        .send({ text, language: lang });

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('audio/mpeg');
      expect(res.headers['x-tts-provider']).toBe('elevenlabs');
      expect(res.headers['x-tts-cache']).toBe('MISS');
      expect(Buffer.isBuffer(res.body)).toBe(true);
    }

    expect(fetchSpy).toHaveBeenCalledTimes(3);

    // Repeat Telugu request -> served directly from cache with 0 extra upstream fetch calls
    const cachedRes = await request(app)
      .post('/api/tts/speak')
      .set('Authorization', 'Bearer valid-tts-user')
      .send({
        text: 'మీ హిమోగ్లోబిన్ విలువ ముద్రించిన పరిధి కంటే కొంచెం తక్కువగా ఉంది.',
        language: 'te',
      });
    expect(cachedRes.status).toBe(200);
    expect(cachedRes.headers['x-tts-cache']).toBe('HIT');
    expect(fetchSpy).toHaveBeenCalledTimes(3);

    // Concurrent identical requests coalesce into ONE upstream API call
    const [p1, p2] = await Promise.all([
      request(app)
        .post('/api/tts/speak')
        .set('Authorization', 'Bearer valid-tts-user')
        .send({ text: 'Concurrent explanation audio check.', language: 'en' }),
      request(app)
        .post('/api/tts/speak')
        .set('Authorization', 'Bearer valid-tts-user')
        .send({ text: 'Concurrent explanation audio check.', language: 'en' }),
    ]);
    expect(p1.status).toBe(200);
    expect(p2.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(4);
  });

  it('rejects malformed voice IDs, unsupported model+language pairs, and maps permission errors safely', async () => {
    const app = createApp();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    const badVoice = await request(app)
      .post('/api/tts/speak')
      .set('Authorization', 'Bearer valid-tts-user')
      .send({ text: 'Hello', language: 'en', voice_id: '../hack' });
    expect(badVoice.status).toBe(400);

    const unsupportedLang = await request(app)
      .post('/api/tts/speak')
      .set('Authorization', 'Bearer valid-tts-user')
      .send({ text: 'నమస్కారం', language: 'te', model_id: 'eleven_multilingual_v2' });
    expect(unsupportedLang.status).toBe(422);
    expect(unsupportedLang.body.error.code).toBe('TTS_LANGUAGE_UNSUPPORTED');
    expect(unsupportedLang.body.error.details.fallbackAvailable).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();

    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          detail: {
            status: 'missing_permissions',
            message: 'The API key you used is missing the permission text_to_speech to execute this operation.',
          },
        }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const permErr = await request(app)
      .post('/api/tts/speak')
      .set('Authorization', 'Bearer valid-tts-user')
      .send({ text: 'Test permission error handling', language: 'en' });
    expect(permErr.status).toBe(503);
    expect(permErr.body.error.code).toBe('TTS_PERMISSION_ERROR');
    expect(permErr.body.error.details.fallbackAvailable).toBe(true);
    expect(JSON.stringify(permErr.body)).not.toContain('sk_test_only');
  });
});
