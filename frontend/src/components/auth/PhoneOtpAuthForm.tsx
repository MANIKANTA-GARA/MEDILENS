import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Loader2, RefreshCw, ShieldCheck, Smartphone } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { ApiError } from '../../services/apiClient';
import { formatAuthError } from '../../utils/authErrors';
import {
  DEFAULT_PHONE_COUNTRY,
  PHONE_COUNTRIES,
  maskPhoneNumber,
  normalizeToE164,
  sanitizePhoneDigits,
} from '../../utils/phone';

export function PhoneOtpAuthForm({
  mode,
  providerEnabled,
}: {
  mode: 'login' | 'register';
  providerEnabled?: boolean;
}) {
  const { sendPhoneOtp, verifyPhoneOtp, configured } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [countryCode, setCountryCode] = useState<string>(DEFAULT_PHONE_COUNTRY.dialCode);
  const [localNumber, setLocalNumber] = useState<string>('');
  const [fullName, setFullName] = useState<string>('');
  const [acceptedTerms, setAcceptedTerms] = useState<boolean>(false);

  const [normalizedPhone, setNormalizedPhone] = useState<string>('');
  const [otpCode, setOtpCode] = useState<string>('');
  const [countdown, setCountdown] = useState<number>(0);

  const [sending, setSending] = useState<boolean>(false);
  const [verifying, setVerifying] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [accountMissing, setAccountMissing] = useState<boolean>(false);

  const otpInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = window.setInterval(() => {
      setCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [countdown]);

  useEffect(() => {
    if (step === 'otp') {
      otpInputRef.current?.focus();
    }
  }, [step]);

  const selectedCountry =
    PHONE_COUNTRIES.find((c) => c.dialCode === countryCode) ?? DEFAULT_PHONE_COUNTRY;

  async function requestOtp(targetE164: string, isResend = false) {
    setErrorMsg(null);
    setInfoMsg(null);
    setAccountMissing(false);
    setSending(true);

    try {
      const res = await sendPhoneOtp({
        phone: targetE164,
        mode,
        ...(mode === 'register' && fullName.trim() ? { fullName: fullName.trim() } : {}),
      });
      setNormalizedPhone(targetE164);
      setStep('otp');
      setOtpCode('');
      setCountdown(res.cooldownSeconds || 60);
      setInfoMsg(
        isResend
          ? 'A new 6-digit verification code has been sent.'
          : res.message || 'A 6-digit verification code has been sent to your mobile number.'
      );
    } catch (err) {
      if (err instanceof ApiError && err.code === 'ACCOUNT_NOT_FOUND') {
        setAccountMissing(true);
      }
      if (err instanceof ApiError && err.details && typeof err.details === 'object') {
        const retryAfter = (err.details as { retryAfterSeconds?: unknown }).retryAfterSeconds;
        if (typeof retryAfter === 'number' && retryAfter > 0) {
          setCountdown(Math.ceil(retryAfter));
        }
      }
      setErrorMsg(formatAuthError(err, 'otp_send'));
    } finally {
      setSending(false);
    }
  }

  async function handleSendOtpSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (!configured) {
      setErrorMsg('Supabase authentication credentials are not configured yet in frontend/.env.');
      return;
    }

    if (mode === 'register') {
      if (fullName.trim().length > 0 && fullName.trim().length < 2) {
        setErrorMsg('Enter at least 2 characters for your full name.');
        return;
      }
      if (!acceptedTerms) {
        setErrorMsg('Please accept the Privacy Policy and Medical Disclaimer to create an account.');
        return;
      }
    }

    const { e164, error } = normalizeToE164(countryCode, localNumber);
    if (error || !e164) {
      setErrorMsg(error || 'Enter a valid mobile number.');
      return;
    }

    await requestOtp(e164, false);
  }

  async function handleVerifyOtpSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const cleanCode = sanitizePhoneDigits(otpCode);
    if (!/^\d{6}$/.test(cleanCode)) {
      setErrorMsg('Enter the complete 6-digit verification code.');
      return;
    }

    setVerifying(true);
    try {
      await verifyPhoneOtp({ phone: normalizedPhone, token: cleanCode });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.details && typeof err.details === 'object') {
        const retryAfter = (err.details as { retryAfterSeconds?: unknown }).retryAfterSeconds;
        if (typeof retryAfter === 'number' && retryAfter > 0) {
          setCountdown(Math.ceil(retryAfter));
        }
      }
      setErrorMsg(formatAuthError(err, 'otp_verify'));
    } finally {
      setVerifying(false);
    }
  }

  if (step === 'otp') {
    return (
      <form onSubmit={handleVerifyOtpSubmit} className="space-y-4" noValidate>
        <div className="rounded-xl border border-[var(--ml-border)] bg-[var(--ml-bg-subtle)] p-3.5 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 body-5 font-medium">
              <ShieldCheck className="h-4 w-4 text-teal-700" aria-hidden="true" />
              <span>Verify mobile number</span>
            </span>
            <button
              type="button"
              onClick={() => {
                setStep('phone');
                setOtpCode('');
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className="inline-flex items-center gap-1 caption-2 text-teal-700 hover:underline"
            >
              <ArrowLeft className="h-3 w-3" aria-hidden="true" />
              <span>Change number</span>
            </button>
          </div>
          <p className="caption-2 ml-text-secondary">
            Sending 6-digit SMS code to <span className="font-mono font-medium">{maskPhoneNumber(normalizedPhone)}</span>
          </p>
        </div>

        {infoMsg && (
          <div role="status" className="rounded-xl border border-teal-300 bg-teal-50 p-3 caption-2 text-teal-950">
            {infoMsg}
          </div>
        )}

        {errorMsg && (
          <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 body-6 text-red-900">
            {errorMsg}
          </div>
        )}

        <div className="space-y-1">
          <label htmlFor="phone-otp-input" className="body-5 block font-medium">
            6-digit verification code
          </label>
          <input
            ref={otpInputRef}
            id="phone-otp-input"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={otpCode}
            onChange={(e) => setOtpCode(sanitizePhoneDigits(e.target.value).slice(0, 6))}
            placeholder="••••••"
            className="w-full h-12 rounded-lg border border-[var(--ml-border-strong)] bg-[var(--ml-bg-card)] px-4 text-center font-mono text-xl tracking-[0.45em] focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
        </div>

        <button type="submit" disabled={verifying || otpCode.length !== 6} className="ml-btn-primary w-full">
          {verifying ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Verifying code...</span>
            </>
          ) : mode === 'register' ? (
            'Verify & Create Account'
          ) : (
            'Verify & Sign In'
          )}
        </button>

        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="caption-2 ml-text-muted">Didn&apos;t receive the SMS?</span>
          <button
            type="button"
            disabled={countdown > 0 || sending}
            onClick={() => void requestOtp(normalizedPhone, true)}
            className="inline-flex items-center gap-1.5 caption-1 text-teal-700 hover:underline disabled:opacity-50 disabled:no-underline"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${sending ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>
              {sending
                ? 'Sending...'
                : countdown > 0
                  ? `Resend OTP in ${countdown}s`
                  : 'Resend OTP'}
            </span>
          </button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={handleSendOtpSubmit} className="space-y-4" noValidate>
      {!configured && (
        <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-3 caption-2 text-amber-950">
          Supabase authentication credentials are not configured yet in frontend/.env.
        </div>
      )}

      {providerEnabled === false && !errorMsg && (
        <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-3 caption-2 text-amber-950">
          Phone OTP requires enabling the Phone provider &amp; SMS provider (e.g. Twilio) in Supabase Dashboard → Authentication → Providers.
        </div>
      )}

      {errorMsg && (
        <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 body-6 text-red-900 space-y-2">
          <p>{errorMsg}</p>
          {accountMissing && mode === 'login' && (
            <Link to="/register?method=phone" className="inline-block font-semibold text-teal-800 underline">
              Create an account with Phone Number
            </Link>
          )}
        </div>
      )}

      {mode === 'register' && (
        <div className="space-y-1">
          <label htmlFor="phone-reg-name" className="body-5 block font-medium">
            Full name (optional)
          </label>
          <input
            id="phone-reg-name"
            type="text"
            autoComplete="name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Ananya Rao"
            className="w-full rounded-lg border border-[var(--ml-border-strong)] bg-[var(--ml-bg-card)] px-3 py-2 body-3 focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
        </div>
      )}

      <div className="space-y-1">
        <label htmlFor="phone-number-input" className="body-5 block font-medium">
          Mobile number
        </label>
        <div className="flex gap-2">
          <select
            id="phone-country-code"
            aria-label="Country code"
            value={countryCode}
            onChange={(e) => setCountryCode(e.target.value)}
            className="w-36 shrink-0 rounded-lg border border-[var(--ml-border-strong)] bg-[var(--ml-bg-card)] px-2.5 py-2 body-5 focus:outline-none focus:ring-2 focus:ring-teal-600"
          >
            {PHONE_COUNTRIES.map((c) => (
              <option key={c.iso} value={c.dialCode}>
                {c.label}
              </option>
            ))}
          </select>

          <input
            id="phone-number-input"
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            value={localNumber}
            onChange={(e) => setLocalNumber(sanitizePhoneDigits(e.target.value).slice(0, 14))}
            placeholder={selectedCountry.example}
            className="w-full rounded-lg border border-[var(--ml-border-strong)] bg-[var(--ml-bg-card)] px-3 py-2 font-mono body-3 focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
        </div>
        <p className="caption-4 ml-text-muted">
          We will send a 6-digit one-time verification code via SMS.
        </p>
      </div>

      {mode === 'register' && (
        <label className="flex items-start gap-2 cursor-pointer">
          <input
            id="phone-reg-terms"
            type="checkbox"
            checked={acceptedTerms}
            onChange={(e) => setAcceptedTerms(e.target.checked)}
            className="mt-1 h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
          />
          <span className="caption-2 ml-text-secondary">
            I have read and accept the{' '}
            <Link to="/privacy" className="font-semibold text-teal-700 hover:underline">
              Privacy Policy
            </Link>{' '}
            and{' '}
            <Link to="/disclaimer" className="font-semibold text-teal-700 hover:underline">
              Medical Disclaimer
            </Link>
            .
          </span>
        </label>
      )}

      <button type="submit" disabled={sending || countdown > 0} className="ml-btn-primary w-full">
        {sending ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>Sending OTP...</span>
          </>
        ) : (
          <>
            <Smartphone className="h-4 w-4" aria-hidden="true" />
            <span>{countdown > 0 ? `Wait ${countdown}s to resend` : 'Send OTP'}</span>
          </>
        )}
      </button>

      {mode === 'login' ? (
        <p className="text-center body-6 ml-text-secondary">
          New to MediLens?{' '}
          <Link to="/register?method=phone" className="font-semibold text-teal-700 hover:underline">
            Create an account
          </Link>
        </p>
      ) : (
        <p className="text-center body-6 ml-text-secondary">
          Already have an account?{' '}
          <Link to="/login?method=phone" className="font-semibold text-teal-700 hover:underline">
            Sign in
          </Link>
        </p>
      )}
    </form>
  );
}
