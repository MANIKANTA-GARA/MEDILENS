import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { ForgotPasswordSchema } from '../../schemas/medical.schemas';

export function ForgotPasswordForm({ onBack }: { onBack: () => void }) {
  const { resetPassword } = useAuth();
  const [sent, setSent] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<{ email: string }>({
    resolver: zodResolver(ForgotPasswordSchema),
  });

  async function onSubmit(values: { email: string }) {
    setErrorMsg(null);
    try {
      await resetPassword(values.email);
      setSent(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send password reset email.');
    }
  }

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1 body-5 text-teal-700 hover:underline"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Back to sign in</span>
      </button>

      {sent ? (
        <div className="rounded-xl border border-teal-300 bg-teal-50 p-4 text-teal-950 body-6">
          If an account exists for that email address, a password reset link has been sent.
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {errorMsg && (
            <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 body-6 text-red-900">
              {errorMsg}
            </div>
          )}

          <div className="space-y-1">
            <label htmlFor="reset-email" className="body-5 block font-medium">
              Account email address
            </label>
            <input
              id="reset-email"
              type="email"
              className="w-full rounded-lg border border-[var(--ml-border-strong)] bg-[var(--ml-bg-card)] px-3 py-2 body-3 focus:outline-none focus:ring-2 focus:ring-teal-600"
              placeholder="you@example.com"
              {...register('email')}
            />
            {errors.email && (
              <p className="caption-2 text-red-700" role="alert">
                {errors.email.message}
              </p>
            )}
          </div>

          <button type="submit" disabled={isSubmitting} className="ml-btn-primary w-full">
            {isSubmitting ? 'Sending reset link...' : 'Send reset link'}
          </button>
        </form>
      )}
    </div>
  );
}
