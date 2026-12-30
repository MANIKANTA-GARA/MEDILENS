import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { formatAuthError } from '../../utils/authErrors';

function GoogleLogoMark() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6a5.64 5.64 0 0 1-2.45 3.7v3.07h3.96c2.32-2.14 3.635-5.29 3.635-9.21z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.3 0 6.07-1.09 8.1-2.96l-3.96-3.07c-1.1.74-2.5 1.18-4.14 1.18-3.18 0-5.88-2.15-6.84-5.04H1.07v3.17A12.22 12.22 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.16 14.11a7.3 7.3 0 0 1 0-4.22V6.72H1.07a12.22 12.22 0 0 0 0 10.56l4.09-3.17z"
      />
      <path
        fill="#EA4335"
        d="M12 4.85c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.06 1.19 15.3 0 12 0A12.22 12.22 0 0 0 1.07 6.72l4.09 3.17C6.12 7 8.82 4.85 12 4.85z"
      />
    </svg>
  );
}

export function GoogleAuthButton({
  configured = true,
  providerEnabled,
  disabled,
  label = 'Continue with Google',
}: {
  configured?: boolean;
  providerEnabled?: boolean;
  disabled?: boolean;
  label?: string;
}) {
  const { signInWithGoogle } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleClick() {
    setError(null);
    if (!configured) {
      setError('Supabase authentication credentials are not configured yet in frontend/.env.');
      return;
    }
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(formatAuthError(err, 'google'));
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        disabled={disabled || busy}
        onClick={handleClick}
        className="w-full inline-flex items-center justify-center gap-2.5 rounded-xl border border-[var(--ml-border-strong)] bg-[var(--ml-bg-card)] px-4 py-2.5 body-4 font-medium hover:bg-[var(--ml-bg-subtle)] transition-colors duration-300 ease-medilens focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 disabled:opacity-60"
      >
        {busy ? (
          <Loader2 className="h-4 w-4 animate-spin text-teal-700" aria-hidden="true" />
        ) : (
          <GoogleLogoMark />
        )}
        <span>{busy ? 'Redirecting to Google...' : label}</span>
      </button>

      {providerEnabled === false && !error && (
        <p className="caption-4 ml-text-muted text-center">
          Requires Google provider enabled in Supabase Authentication → Providers.
        </p>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 caption-2 text-red-900">
          {error}
        </div>
      )}
    </div>
  );
}
