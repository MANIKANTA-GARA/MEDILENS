import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { LoginSchema } from '../../schemas/medical.schemas';

type LoginValues = {
  email: string;
  password: string;
};

export function LoginForm({ onForgotPassword }: { onForgotPassword: () => void }) {
  const { signIn, configured } = useAuth();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(LoginSchema),
  });

  async function onSubmit(values: LoginValues) {
    setServerError(null);
    try {
      await signIn(values.email, values.password);
      navigate('/dashboard');
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Unable to sign in. Please try again.');
    }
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
        <label htmlFor="login-email" className="body-5 block font-medium">
          Email address
        </label>
        <input
          id="login-email"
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
        <div className="flex items-center justify-between">
          <label htmlFor="login-password" className="body-5 block font-medium">
            Password
          </label>
          <button
            type="button"
            onClick={onForgotPassword}
            className="caption-2 text-teal-700 hover:underline"
          >
            Forgot password?
          </button>
        </div>
        <div className="relative">
          <input
            id="login-password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            className="w-full rounded-lg border border-[var(--ml-border-strong)] bg-[var(--ml-bg-card)] px-3 py-2 pr-10 body-3 focus:outline-none focus:ring-2 focus:ring-teal-600"
            placeholder="Enter your password"
            {...register('password')}
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 ml-text-muted hover:text-[var(--ml-text-primary)]"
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

      <button type="submit" disabled={isSubmitting} className="ml-btn-primary w-full">
        {isSubmitting ? 'Signing in...' : 'Sign in'}
      </button>

      <p className="text-center body-6 ml-text-secondary">
        New to MediLens?{' '}
        <Link to="/register" className="font-semibold text-teal-700 hover:underline">
          Create an account
        </Link>
      </p>
    </form>
  );
}
