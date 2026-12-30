import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { Footer } from '../components/layout/Footer';
import { LoadingScreen } from '../components/layout/LoadingScreen';
import { Navbar } from '../components/layout/Navbar';
import { useAuth } from '../contexts/AuthContext';
import { formatAuthError } from '../utils/authErrors';

export function AuthCallbackPage() {
  const { user, loading } = useAuth();
  const location = useLocation();
  const [timedOut, setTimedOut] = useState(false);

  const searchParams = new URLSearchParams(location.search);
  const hashParams = new URLSearchParams(location.hash.replace(/^#/, ''));
  const rawErrorParts = [
    searchParams.get('error'),
    searchParams.get('error_description'),
    hashParams.get('error'),
    hashParams.get('error_description'),
  ].filter(Boolean);
  const rawError = rawErrorParts.length > 0 ? rawErrorParts.join(' ') : null;

  useEffect(() => {
    if (loading || user || rawError) return;
    const t = window.setTimeout(() => setTimedOut(true), 8000);
    return () => window.clearTimeout(t);
  }, [loading, user, rawError]);

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="min-h-screen flex flex-col ml-surface-base">
      <Navbar />

      <main className="flex flex-1 items-center justify-center px-4 pt-28 pb-16">
        {rawError ? (
          <div className="w-full max-w-md rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-card)] p-6 sm:p-8 space-y-5">
            <h1 className="heading-5">Sign-in was not completed</h1>
            <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-4 body-6 text-amber-950">
              {formatAuthError(rawError, 'google')}
            </div>
            <Link to="/login" className="ml-btn-primary w-full">
              Back to sign in
            </Link>
          </div>
        ) : timedOut ? (
          <div className="w-full max-w-md rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-card)] p-6 sm:p-8 space-y-5">
            <h1 className="heading-5">Session could not be verified</h1>
            <p className="body-6 ml-text-secondary">
              The sign-in callback expired or was cancelled before creating a session. Please try signing in again.
            </p>
            <Link to="/login" className="ml-btn-primary w-full">
              Back to sign in
            </Link>
          </div>
        ) : (
          <div className="w-full max-w-md">
            <LoadingScreen label="Completing Google sign-in" />
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
