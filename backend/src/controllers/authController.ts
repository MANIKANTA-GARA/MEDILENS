import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { createPublicSupabaseClient } from '../config/supabase.js';
import {
  PhoneOtpSendRequestSchema,
  PhoneOtpVerifyRequestSchema,
} from '../schemas/medical.schemas.js';
import { AppError, ServiceUnavailableError, UnauthorizedError } from '../utils/errors.js';
import { log } from '../utils/logger.js';

const OTP_COOLDOWN_MS = 60_000;
const VERIFY_LOCKOUT_MS = 10 * 60_000;
const MAX_FAILED_VERIFY_ATTEMPTS = 5;

const otpCooldownByPhoneHash = new Map<string, number>();
const verifyFailureByPhoneHash = new Map<string, { count: number; lockUntil: number }>();

let cachedProviderStatus: {
  expiresAt: number;
  data: {
    configured: boolean;
    email: boolean;
    google: boolean;
    phone: boolean;
    smsProvider: string | null;
  };
} | null = null;

export function clearAuthStateForTest(): void {
  otpCooldownByPhoneHash.clear();
  verifyFailureByPhoneHash.clear();
  cachedProviderStatus = null;
}

function hashPhone(phone: string): string {
  return crypto.createHash('sha256').update(phone).digest('hex');
}

function pruneSecurityMaps(): void {
  const now = Date.now();
  for (const [k, until] of otpCooldownByPhoneHash.entries()) {
    if (until <= now) otpCooldownByPhoneHash.delete(k);
  }
  for (const [k, state] of verifyFailureByPhoneHash.entries()) {
    if (state.lockUntil && state.lockUntil <= now) {
      verifyFailureByPhoneHash.delete(k);
    }
  }
}

export async function getAuthProviders(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) {
      res.status(200).json({
        configured: false,
        email: false,
        google: false,
        phone: false,
        smsProvider: null,
      });
      return;
    }

    if (cachedProviderStatus && cachedProviderStatus.expiresAt > Date.now()) {
      res.status(200).json(cachedProviderStatus.data);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
      const settingsRes = await fetch(`${env.SUPABASE_URL.replace(/\/+$/, '')}/auth/v1/settings`, {
        headers: { apikey: env.SUPABASE_ANON_KEY },
        signal: controller.signal,
      });
      if (!settingsRes.ok) {
        res.status(200).json({
          configured: true,
          email: true,
          google: false,
          phone: false,
          smsProvider: null,
        });
        return;
      }
      const settings = (await settingsRes.json()) as {
        external?: { email?: boolean; google?: boolean; phone?: boolean };
        sms_provider?: string;
      };
      const data = {
        configured: true,
        email: Boolean(settings.external?.email ?? true),
        google: Boolean(settings.external?.google),
        phone: Boolean(settings.external?.phone),
        smsProvider: settings.sms_provider || null,
      };
      cachedProviderStatus = { data, expiresAt: Date.now() + 60_000 };
      res.status(200).json(data);
    } catch {
      res.status(200).json({
        configured: true,
        email: true,
        google: false,
        phone: false,
        smsProvider: null,
      });
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    next(err);
  }
}

export async function sendPhoneOtp(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const body = PhoneOtpSendRequestSchema.parse(req.body);
    const supabase = createPublicSupabaseClient();
    if (!supabase) {
      throw new ServiceUnavailableError(
        'Supabase authentication is not configured on the server.',
        'SUPABASE_NOT_CONFIGURED'
      );
    }

    pruneSecurityMaps();
    const phoneKey = hashPhone(body.phone);
    const now = Date.now();
    const cooldownUntil = otpCooldownByPhoneHash.get(phoneKey) ?? 0;
    if (cooldownUntil > now) {
      const remainingSeconds = Math.max(1, Math.ceil((cooldownUntil - now) / 1000));
      throw new AppError(
        `Please wait ${remainingSeconds} seconds before requesting another verification code.`,
        429,
        'OTP_COOLDOWN',
        { retryAfterSeconds: remainingSeconds }
      );
    }

    const cleanName = body.full_name?.trim();
    const { error } = await supabase.auth.signInWithOtp({
      phone: body.phone,
      options: {
        shouldCreateUser: body.mode === 'register',
        ...(cleanName ? { data: { full_name: cleanName } } : {}),
      },
    });

    if (error) {
      const msg = error.message || '';
      const lower = msg.toLowerCase();
      log.warn('phone_otp_send_failed', { mode: body.mode, status: error.status ?? 400 });

      if (error.status === 0 || lower.includes('fetch failed') || lower.includes('network')) {
        throw new ServiceUnavailableError(
          'Unable to reach Supabase authentication right now. Please try again shortly.',
          'AUTH_NETWORK_ERROR'
        );
      }
      if (lower.includes('disabled') || lower.includes('unsupported phone provider') || lower.includes('sms provider')) {
        throw new ServiceUnavailableError(
          'Phone OTP login is not enabled in Supabase Auth yet. Enable the Phone provider and SMS provider (such as Twilio) in Supabase Dashboard → Authentication → Providers.',
          'PHONE_AUTH_DISABLED'
        );
      }
      if (lower.includes('signups not allowed for otp') || lower.includes('user not found')) {
        throw new AppError(
          'No MediLens account exists for this phone number. Use Create Account with Phone Number to register.',
          404,
          'ACCOUNT_NOT_FOUND'
        );
      }
      if (error.status === 429 || lower.includes('rate limit') || lower.includes('seconds')) {
        throw new AppError(
          'Too many OTP requests right now. Please wait a minute before trying again.',
          429,
          'OTP_RATE_LIMITED',
          { retryAfterSeconds: 60 }
        );
      }
      throw new AppError(msg || 'Unable to send OTP right now.', 400, 'OTP_SEND_FAILED');
    }

    otpCooldownByPhoneHash.set(phoneKey, now + OTP_COOLDOWN_MS);
    verifyFailureByPhoneHash.delete(phoneKey);
    log.info('phone_otp_sent', { mode: body.mode });

    res.status(200).json({
      sent: true,
      cooldownSeconds: 60,
      message: 'A 6-digit verification code has been sent to your mobile number.',
    });
  } catch (err) {
    next(err);
  }
}

export async function verifyPhoneOtp(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const body = PhoneOtpVerifyRequestSchema.parse(req.body);
    const supabase = createPublicSupabaseClient();
    if (!supabase) {
      throw new ServiceUnavailableError(
        'Supabase authentication is not configured on the server.',
        'SUPABASE_NOT_CONFIGURED'
      );
    }

    pruneSecurityMaps();
    const phoneKey = hashPhone(body.phone);
    const now = Date.now();
    const failState = verifyFailureByPhoneHash.get(phoneKey);
    if (failState && failState.lockUntil > now) {
      const waitSeconds = Math.ceil((failState.lockUntil - now) / 1000);
      throw new AppError(
        `Too many invalid verification attempts. Please try again in ${Math.ceil(waitSeconds / 60)} minute(s) or request a new OTP.`,
        429,
        'OTP_VERIFY_LOCKED',
        { retryAfterSeconds: waitSeconds }
      );
    }

    // Never log or store body.token
    const { data, error } = await supabase.auth.verifyOtp({
      phone: body.phone,
      token: body.token,
      type: 'sms',
    });

    if (error || !data?.session || !data?.user) {
      const msg = error?.message || 'Verification failed';
      const lower = msg.toLowerCase();
      log.warn('phone_otp_verify_failed', { status: error?.status ?? 401 });

      if (error?.status === 0 || lower.includes('fetch failed') || lower.includes('network')) {
        throw new ServiceUnavailableError(
          'Unable to reach Supabase authentication right now. Please try again shortly.',
          'AUTH_NETWORK_ERROR'
        );
      }
      if (lower.includes('disabled') || lower.includes('unsupported phone')) {
        throw new ServiceUnavailableError(
          'Phone OTP verification is not enabled in Supabase Auth yet.',
          'PHONE_AUTH_DISABLED'
        );
      }

      const nextCount = (failState?.count ?? 0) + 1;
      verifyFailureByPhoneHash.set(phoneKey, {
        count: nextCount,
        lockUntil: nextCount >= MAX_FAILED_VERIFY_ATTEMPTS ? now + VERIFY_LOCKOUT_MS : 0,
      });

      if (lower.includes('expired')) {
        throw new UnauthorizedError(
          'This verification code has expired. Please request a new OTP.',
          'OTP_EXPIRED'
        );
      }
      if (error?.status === 429 || lower.includes('rate limit')) {
        throw new AppError(
          'Too many verification attempts. Please wait a minute before trying again.',
          429,
          'OTP_RATE_LIMITED'
        );
      }
      throw new UnauthorizedError(
        'Invalid or expired verification code. Please check the 6-digit SMS code and try again.',
        'OTP_INVALID'
      );
    }

    verifyFailureByPhoneHash.delete(phoneKey);
    log.info('phone_otp_verified');

    res.status(200).json({
      session: {
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
        expires_in: data.session.expires_in,
        token_type: data.session.token_type,
      },
      user: data.user,
    });
  } catch (err) {
    next(err);
  }
}
