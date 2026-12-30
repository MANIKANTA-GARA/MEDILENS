import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff } from 'lucide-react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Navbar } from '../components/layout/Navbar';
import { Footer } from '../components/layout/Footer';
import { LoadingScreen } from '../components/layout/LoadingScreen';
import { useAuth } from '../contexts/AuthContext';
import { ResetPasswordSchema } from '../schemas/medical.schemas';

export function ResetPasswordPage() {
  const { session, loading, updatePassword } = useAuth();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<{ password: string; confirmPassword: string }>({
    resolver: zodResolver(ResetPasswordSchema),
  });

  if (loading) {
    return (
      <div className="min-h-screen ml-surface-base pt-24">
        <LoadingScreen label="Verifying reset link" />
      </div>
    );
  }

  async function onSubmit(values: { password: string; confirmPassword: string }) {
    setServerError(null);
    try {
      await updatePassword(values.password);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Unable to update password.');
    }
  }

  return (
    <div className="min-h-screen flex flex-col ml-surface-base">
      <Navbar />

      <main className="flex flex-1 items-center justify-center px-4 pt-28 pb-16">
        <div className="w-full max-w-md rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-card)] p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <h1 className="heading-4">Set a new password</h1>
            <p className="body-6 ml-text-secondary">
              Choose a strong password containing at least 8 characters, one letter, and one number.
            </p>
          </div>

          {!session ? (
            <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950 space-y-3">
              <p className="body-6">
                This password reset link is missing or expired. Please request a fresh reset email.
              </p>
              <Link to="/forgot-password" className="ml-btn-primary button-sm">
                Request new reset link
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              {serverError && (
                <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 body-6 text-red-900">
                  {serverError}
                </div>
              )}

              <div className="space-y-1">
                <label htmlFor="new-password" className="body-5 block font-medium">
                  New password
                </label>
                <div className="relative">
                  <input
                    id="new-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    className="w-full rounded-lg border border-[var(--ml-border-strong)] bg-[var(--ml-bg-card)] px-3 py-2 pr-10 body-3 focus:outline-none focus:ring-2 focus:ring-teal-600"
                    {...register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 ml-text-muted"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {errors.password && (
                  <p className="caption-2 text-red-700" role="alert">
                    {errors.password.message}
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <label htmlFor="confirm-new-password" className="body-5 block font-medium">
                  Confirm new password
                </label>
                <input
                  id="confirm-new-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  className="w-full rounded-lg border border-[var(--ml-border-strong)] bg-[var(--ml-bg-card)] px-3 py-2 body-3 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  {...register('confirmPassword')}
                />
                {errors.confirmPassword && (
                  <p className="caption-2 text-red-700" role="alert">
                    {errors.confirmPassword.message}
                  </p>
                )}
              </div>

              <button type="submit" disabled={isSubmitting} className="ml-btn-primary w-full">
                {isSubmitting ? 'Saving password...' : 'Update password'}
              </button>
            </form>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}

export function ForgotPasswordPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="min-h-screen flex flex-col ml-surface-base">
      <Navbar />
      <main className="flex flex-1 items-center justify-center px-4 pt-28 pb-16">
        <div className="w-full max-w-md rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-card)] p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <h1 className="heading-4">Reset your password</h1>
            <p className="body-6 ml-text-secondary">
              Enter your account email and we will send a password recovery link.
            </p>
          </div>
          <Link to="/login" className="ml-btn-secondary button-sm" onClick={(e) => { e.preventDefault(); navigate('/login', { state: { forgot: true } }); }}>
            Continue on sign in page
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
