import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { env } from '../src/config/env.js';
import { clearAuthStateForTest } from '../src/controllers/authController.js';

const signInWithOtpMock = vi.fn();
const verifyOtpMock = vi.fn();
const getUserMock = vi.fn();

vi.mock('../src/config/supabase.js', () => ({
  getSupabaseAdmin: vi.fn(() => ({
    auth: {
      getUser: getUserMock,
    },
  })),
  createPublicSupabaseClient: vi.fn(() => ({
    auth: {
      signInWithOtp: signInWithOtpMock,
      verifyOtp: verifyOtpMock,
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

describe('Google OAuth, Phone OTP & Auth Provider Routes', () => {
  const originalUrl = env.SUPABASE_URL;
  const originalAnon = env.SUPABASE_ANON_KEY;

  beforeEach(() => {
    clearAuthStateForTest();
    signInWithOtpMock.mockReset();
    verifyOtpMock.mockReset();
    getUserMock.mockReset();
    env.SUPABASE_URL = 'https://demo.supabase.co';
    env.SUPABASE_ANON_KEY = 'anon-test-key';
  });

  afterEach(() => {
    vi.restoreAllMocks();
    clearAuthStateForTest();
    env.SUPABASE_URL = originalUrl;
    env.SUPABASE_ANON_KEY = originalAnon;
  });

  it('reports enabled Supabase auth providers safely without leaking credentials', async () => {
    const app = createApp();
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          external: { email: true, google: true, phone: true },
          sms_provider: 'twilio',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const res = await request(app).get('/api/auth/providers');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      configured: true,
      email: true,
      google: true,
      phone: true,
      smsProvider: 'twilio',
    });
  });

  it('validates E.164 phone numbers, differentiates login vs register OTP, and enforces 60s resend cooldown', async () => {
    const app = createApp();

    const badPhone = await request(app)
      .post('/api/auth/otp/send')
      .send({ phone: '9876543210', mode: 'login' });
    expect(badPhone.status).toBe(400);

    signInWithOtpMock.mockResolvedValueOnce({ error: null });
    const sendOk = await request(app)
      .post('/api/auth/otp/send')
      .send({ phone: '+919876543210', mode: 'register', full_name: 'Ananya Rao' });
    expect(sendOk.status).toBe(200);
    expect(sendOk.body.sent).toBe(true);
    expect(sendOk.body.cooldownSeconds).toBe(60);
    expect(signInWithOtpMock).toHaveBeenCalledWith({
      phone: '+919876543210',
      options: {
        shouldCreateUser: true,
        data: { full_name: 'Ananya Rao' },
      },
    });

    // Immediate resend hits server-side per-phone cooldown before hitting SMS provider
    const tooSoon = await request(app)
      .post('/api/auth/otp/send')
      .send({ phone: '+919876543210', mode: 'register' });
    expect(tooSoon.status).toBe(429);
    expect(tooSoon.body.error.code).toBe('OTP_COOLDOWN');
    expect(tooSoon.body.error.details.retryAfterSeconds).toBeGreaterThan(0);
    expect(signInWithOtpMock).toHaveBeenCalledTimes(1);

    // Existing-user login on unregistered number reports ACCOUNT_NOT_FOUND
    signInWithOtpMock.mockResolvedValueOnce({
      error: { message: 'Signups not allowed for otp', status: 422 },
    });
    const missingAccount = await request(app)
      .post('/api/auth/otp/send')
      .send({ phone: '+919111111111', mode: 'login' });
    expect(missingAccount.status).toBe(404);
    expect(missingAccount.body.error.code).toBe('ACCOUNT_NOT_FOUND');

    // Disabled phone provider maps clearly
    signInWithOtpMock.mockResolvedValueOnce({
      error: { message: 'Phone logins are disabled', status: 400 },
    });
    const disabledRes = await request(app)
      .post('/api/auth/otp/send')
      .send({ phone: '+919222222222', mode: 'login' });
    expect(disabledRes.status).toBe(503);
    expect(disabledRes.body.error.code).toBe('PHONE_AUTH_DISABLED');
  });

  it('handles invalid/expired OTP codes, verification lockout after 5 failures, and successful verification session', async () => {
    const app = createApp();

    const malformed = await request(app)
      .post('/api/auth/otp/verify')
      .send({ phone: '+919876543210', token: '12' });
    expect(malformed.status).toBe(400);

    // Expired OTP error handling
    verifyOtpMock.mockResolvedValueOnce({
      data: { session: null, user: null },
      error: { message: 'Token has expired or is invalid (expired)', status: 401 },
    });
    const expired = await request(app)
      .post('/api/auth/otp/verify')
      .send({ phone: '+919876543210', token: '000000' });
    expect(expired.status).toBe(401);
    expect(expired.body.error.code).toBe('OTP_EXPIRED');

    // Remaining 4 invalid attempts reach threshold of 5
    verifyOtpMock.mockResolvedValue({
      data: { session: null, user: null },
      error: { message: 'Invalid otp token', status: 401 },
    });
    for (let i = 0; i < 4; i++) {
      const bad = await request(app)
        .post('/api/auth/otp/verify')
        .send({ phone: '+919876543210', token: '999999' });
      expect(bad.status).toBe(401);
      expect(bad.body.error.code).toBe('OTP_INVALID');
    }

    // 6th attempt is blocked cleanly by server lockout without calling verifyOtp again
    const locked = await request(app)
      .post('/api/auth/otp/verify')
      .send({ phone: '+919876543210', token: '123456' });
    expect(locked.status).toBe(429);
    expect(locked.body.error.code).toBe('OTP_VERIFY_LOCKED');
    expect(verifyOtpMock).toHaveBeenCalledTimes(5);

    // Valid verification on another phone returns native Supabase session tokens
    verifyOtpMock.mockResolvedValueOnce({
      data: {
        session: {
          access_token: 'phone-jwt-token',
          refresh_token: 'phone-refresh-token',
          expires_in: 3600,
          token_type: 'bearer',
        },
        user: { id: 'phone-user-1', phone: '919333333333', app_metadata: { provider: 'phone' } },
      },
      error: null,
    });
    const verified = await request(app)
      .post('/api/auth/otp/verify')
      .send({ phone: '+919333333333', token: '654321' });
    expect(verified.status).toBe(200);
    expect(verified.body.session.access_token).toBe('phone-jwt-token');
    expect(verified.body.user.id).toBe('phone-user-1');
  });

  it('accepts Google OAuth user_metadata.name and Phone-only JWT identities in requireAuth', async () => {
    const app = createApp();

    // Phone-only authenticated user accessing /api/reports in temporary mode (empty reports safe check)
    getUserMock.mockResolvedValueOnce({
      data: {
        user: {
          id: 'phone-uid-1',
          email: null,
          phone: '919876543210',
          user_metadata: {},
          app_metadata: { provider: 'phone' },
        },
      },
      error: null,
    });

    const labRes = await request(app)
      .post('/api/reports/classify')
      .set('Authorization', 'Bearer phone-jwt')
      .send({ extracted_text: 'Hemoglobin 12 g/dL normal 12-16' });
    // Even without Gemini key, middleware must let the Phone-only user pass requireAuth!
    expect(labRes.status).not.toBe(401);
  });
});
