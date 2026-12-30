import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { RegisterSchema } from '../../schemas/medical.schemas';

type RegisterValues = {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
  acceptedTerms: true;
};

export function RegisterForm() {
  const { signUp, configured } = useAuth();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [confirmationSent, setConfirmationSent] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(RegisterSchema),
  });

  async function onSubmit(values: RegisterValues) {
    setServerError(null);
    try {
      const result = await signUp(values.email, values.password, values.fullName);
      if (result.needsEmailConfirmation) {
        setConfirmationSent(true);
      } else {
        navigate('/dashboard');
      }
    } catch (err) {
      setServerError(
        err instanceof Error ? err.message : 'Registration failed. Please try again.'
      );
    }
  }

  if (confirmationSent) {
    return (
      <div className="space-y-4 rounded-xl border border-teal-300 bg-teal-50 p-4 text-teal-950">
        <h2 className="title-2 font-semibold">Check your email inbox</h2>
        <p className="body-6">
          Your MediLens account has been created. Please confirm your email address using the link
          we sent, then sign in.
        </p>
        <Link to="/login" className="ml-btn-primary w-full">
          Go to sign in
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      {!configured && (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 p-3 caption-2 text-amber-950"
        >
          Supabase authentication credentials are not configured yet in frontend/.env.
        </div>
      )}

      {serverError && (
        <div
          role="alert"
          className="rounded-xl border border-red-300 bg-red-50 p-3 body-6 text-red-900"
        >
          {serverError}
        </div>
      )}

      <div className="space-y-1">
        <label htmlFor="reg-name" className="body-5 block font-medium">
          Full name
        </label>
        <input
          id="reg-name"
          type="text"
          autoComplete="name"
          className="w-full rounded-lg border border-[var(--ml-border-strong)] bg-[var(--ml-bg-card)] px-3 py-2 body-3 focus:outline-none focus:ring-2 focus:ring-teal-600"
          placeholder="Ananya Rao"
          {...register('fullName')}
        />
        {errors.fullName && (
          <p className="caption-2 text-red-700" role="alert">
            {errors.fullName.message}
          </p>
        )}
      </div>

      <div className="space-y-1">
        <label htmlFor="reg-email" className="body-5 block font-medium">
          Email address
        </label>
        <input
          id="reg-email"
          type="email"
          autoComplete="email"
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

      <div className="space-y-1">
        <label htmlFor="reg-password" className="body-5 block font-medium">
          Password
        </label>
        <div className="relative">
          <input
            id="reg-password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            className="w-full rounded-lg border border-[var(--ml-border-strong)] bg-[var(--ml-bg-card)] px-3 py-2 pr-10 body-3 focus:outline-none focus:ring-2 focus:ring-teal-600"
            placeholder="At least 8 characters"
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
        <label htmlFor="reg-confirm" className="body-5 block font-medium">
          Confirm password
        </label>
        <input
          id="reg-confirm"
          type={showPassword ? 'text' : 'password'}
          autoComplete="new-password"
          className="w-full rounded-lg border border-[var(--ml-border-strong)] bg-[var(--ml-bg-card)] px-3 py-2 body-3 focus:outline-none focus:ring-2 focus:ring-teal-600"
          placeholder="Reenter password"
          {...register('confirmPassword')}
        />
        {errors.confirmPassword && (
          <p className="caption-2 text-red-700" role="alert">
            {errors.confirmPassword.message}
          </p>
        )}
      </div>

      <div className="space-y-1">
        <label className="flex items-start gap-2 cursor-pointer">
          <input
            type="checkbox"
            className="mt-1 h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
            {...register('acceptedTerms')}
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
        {errors.acceptedTerms && (
          <p className="caption-2 text-red-700" role="alert">
            {errors.acceptedTerms.message}
          </p>
        )}
      </div>

      <button type="submit" disabled={isSubmitting} className="ml-btn-primary w-full">
        {isSubmitting ? 'Creating account...' : 'Create account'}
      </button>

      <p className="text-center body-6 ml-text-secondary">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-teal-700 hover:underline">
          Sign in
        </Link>
      </p>
    </form>
  );
}
