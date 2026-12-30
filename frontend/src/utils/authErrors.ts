export function formatAuthError(
  error: unknown,
  context: 'google' | 'otp_send' | 'otp_verify' | 'general' = 'general'
): string {
  const raw = error instanceof Error ? error.message : String(error || '');
  const lower = raw.toLowerCase();

  if (
    lower.includes('access_denied') ||
    lower.includes('user denied') ||
    lower.includes('denied access') ||
    lower.includes('cancelled') ||
    lower.includes('canceled')
  ) {
    return 'Google sign-in was cancelled. You can try again or sign in with Phone or Email.';
  }

  if (
    lower.includes('provider is not enabled') ||
    lower.includes('unsupported provider') ||
    (context === 'google' && lower.includes('oauth'))
  ) {
    return 'Google sign-in is not enabled in your Supabase Auth settings yet. Enable the Google provider in Supabase Dashboard → Authentication → Providers.';
  }

  if (
    lower.includes('phone logins are disabled') ||
    lower.includes('unsupported phone') ||
    lower.includes('sms provider')
  ) {
    return 'Phone OTP authentication is not enabled in Supabase Auth yet. Enable the Phone provider and configure an SMS provider in Supabase Dashboard → Authentication → Providers.';
  }

  if (lower.includes('signups not allowed for otp')) {
    return 'No MediLens account exists for this phone number yet. Switch to Create Account to register with Phone OTP.';
  }

  if (lower.includes('expired')) {
    return 'This verification code has expired. Click Resend OTP to receive a fresh 6-digit code.';
  }

  if (
    context === 'otp_verify' &&
    (lower.includes('invalid') || lower.includes('token') || lower.includes('mismatch'))
  ) {
    return 'Invalid verification code. Please check the 6-digit code sent to your phone and try again.';
  }

  if (lower.includes('rate limit') || lower.includes('too many') || lower.includes('429')) {
    return raw || 'Too many attempts. Please wait a minute before trying again.';
  }

  return raw || 'Authentication failed. Please try again.';
}
