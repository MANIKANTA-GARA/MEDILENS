import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Mail, Smartphone } from 'lucide-react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { GoogleAuthButton } from '../components/auth/GoogleAuthButton';
import { PhoneOtpAuthForm } from '../components/auth/PhoneOtpAuthForm';
import { RegisterForm } from '../components/auth/RegisterForm';
import { Footer } from '../components/layout/Footer';
import { Navbar } from '../components/layout/Navbar';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../services/apiClient';

export function RegisterPage() {
  const { user, configured } = useAuth();
  const [searchParams] = useSearchParams();
  const [method, setMethod] = useState<'email' | 'phone'>(() =>
    searchParams.get('method') === 'phone' ? 'phone' : 'email'
  );

  const providersQuery = useQuery({
    queryKey: ['auth-providers'],
    queryFn: () => api.getAuthProviders(),
    enabled: configured,
    staleTime: 60_000,
    retry: false,
  });

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="min-h-screen flex flex-col ml-surface-base">
      <Navbar />

      <main className="flex flex-1 items-center justify-center px-4 pt-28 pb-16">
        <div className="w-full max-w-md rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-card)] p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <h1 className="heading-4">Create your MediLens account</h1>
            <p className="body-6 ml-text-secondary">
              Understand laboratory reports, radiology summaries, and medicine details in your
              preferred language.
            </p>
          </div>

          <div className="space-y-5">
            <div className="space-y-2">
              <GoogleAuthButton
                configured={configured}
                providerEnabled={providersQuery.data?.google}
              />
              <p className="caption-4 ml-text-muted text-center">
                By continuing with Google, you agree to the{' '}
                <Link to="/privacy" className="text-teal-700 hover:underline">
                  Privacy Policy
                </Link>{' '}
                and{' '}
                <Link to="/disclaimer" className="text-teal-700 hover:underline">
                  Medical Disclaimer
                </Link>
                .
              </p>
            </div>

            <div className="relative flex items-center justify-center">
              <span className="w-full border-t border-[var(--ml-border)]" />
              <span className="bg-[var(--ml-bg-card)] px-3 caption-4 ml-text-muted shrink-0">
                or register with
              </span>
              <span className="w-full border-t border-[var(--ml-border)]" />
            </div>

            <div
              role="tablist"
              aria-label="Registration method"
              className="grid grid-cols-2 gap-2 rounded-xl border border-[var(--ml-border)] bg-[var(--ml-bg-subtle)] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={method === 'email'}
                onClick={() => setMethod('email')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 caption-1 transition-colors duration-300 ease-medilens ${
                  method === 'email'
                    ? 'bg-[var(--ml-bg-card)] font-semibold text-teal-700 shadow-sm border border-[var(--ml-border)]'
                    : 'ml-text-secondary hover:text-[var(--ml-text-primary)]'
                }`}
              >
                <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Email</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={method === 'phone'}
                onClick={() => setMethod('phone')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 caption-1 transition-colors duration-300 ease-medilens ${
                  method === 'phone'
                    ? 'bg-[var(--ml-bg-card)] font-semibold text-teal-700 shadow-sm border border-[var(--ml-border)]'
                    : 'ml-text-secondary hover:text-[var(--ml-text-primary)]'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Continue with Phone Number</span>
              </button>
            </div>

            {method === 'phone' ? (
              <PhoneOtpAuthForm
                mode="register"
                providerEnabled={providersQuery.data?.phone}
              />
            ) : (
              <RegisterForm />
            )}
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
