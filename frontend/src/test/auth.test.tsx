import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProtectedRoute } from '../components/layout/ProtectedRoute';
import { Sidebar } from '../components/layout/Sidebar';
import { AccessibilityProvider } from '../contexts/AccessibilityContext';
import { AuthProvider } from '../contexts/AuthContext';
import { AuthCallbackPage } from '../pages/AuthCallbackPage';
import { LoginPage } from '../pages/LoginPage';
import { RegisterPage } from '../pages/RegisterPage';
import * as supabaseModule from '../services/supabaseClient';
import { maskPhoneNumber, normalizeToE164 } from '../utils/phone';

function renderWithRoutes(initialEntry: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return {
    client,
    ...render(
      <QueryClientProvider client={client}>
        <AuthProvider>
          <AccessibilityProvider>
            <MemoryRouter initialEntries={[initialEntry]}>
              <Routes>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/auth/callback" element={<AuthCallbackPage />} />
                <Route
                  path="/dashboard"
                  element={
                    <ProtectedRoute>
                      <div>
                        <h1>Dashboard Loaded</h1>
                        <Sidebar />
                      </div>
                    </ProtectedRoute>
                  }
                />
              </Routes>
            </MemoryRouter>
          </AccessibilityProvider>
        </AuthProvider>
      </QueryClientProvider>
    ),
  };
}

describe('Google OAuth, Phone OTP & Session Auth UI', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('normalizes India (+91) and international phone numbers to E.164 and masks display', () => {
    expect(normalizeToE164('+91', '98765 43210')).toEqual({ e164: '+919876543210', error: null });
    expect(normalizeToE164('+91', '09876543210')).toEqual({ e164: '+919876543210', error: null });
    expect(normalizeToE164('+91', '+919876543210')).toEqual({ e164: '+919876543210', error: null });
    expect(normalizeToE164('+91', '12345').e164).toBeNull();
    expect(normalizeToE164('+1', '202-555-0143')).toEqual({ e164: '+12025550143', error: null });
    expect(maskPhoneNumber('+919876543210')).toBe('+91 ••••••3210');
  });

  it('renders Google + Phone + Email options on LoginPage and initiates Google OAuth cleanly', async () => {
    const sb = supabaseModule.supabase!;
    vi.spyOn(sb.auth, 'getSession').mockResolvedValue({ data: { session: null }, error: null });
    const oauthSpy = vi.spyOn(sb.auth, 'signInWithOAuth').mockResolvedValue({
      data: { provider: 'google', url: 'https://accounts.google.com/o/oauth2/auth' },
      error: null,
    });
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ configured: true, email: true, google: true, phone: true, smsProvider: 'twilio' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    renderWithRoutes('/login');

    const googleBtn = await screen.findByRole('button', { name: /Continue with Google/i });
    expect(screen.getByRole('tab', { name: /Email/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Continue with Phone Number/i })).toBeInTheDocument();

    fireEvent.click(googleBtn);
    await waitFor(() =>
      expect(oauthSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          provider: 'google',
          options: expect.objectContaining({
            redirectTo: `${window.location.origin}/auth/callback`,
          }),
        })
      )
    );
  });

  it('handles Google OAuth cancellation gracefully on /auth/callback and redirects authenticated sessions to /dashboard', async () => {
    const sb = supabaseModule.supabase!;
    vi.spyOn(sb.auth, 'getSession').mockResolvedValue({ data: { session: null }, error: null });

    renderWithRoutes('/auth/callback?error=access_denied&error_description=User+denied+access');
    expect(await screen.findByText(/Google sign-in was cancelled/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Back to sign in/i })).toBeInTheDocument();
    cleanup();

    vi.spyOn(sb.auth, 'getSession').mockResolvedValue({
      data: {
        session: {
          access_token: 'google-jwt',
          refresh_token: 'google-refresh',
          user: { id: 'g-1', email: 'ananya@gmail.com', user_metadata: { name: 'Ananya' } },
        } as never,
      },
      error: null,
    });
    renderWithRoutes('/auth/callback?code=pkce-auth-code');
    expect(await screen.findByText(/Dashboard Loaded/i)).toBeInTheDocument();
  });

  it('completes Phone OTP login flow (default +91 -> Send OTP -> countdown -> invalid OTP -> verify -> Dashboard -> Sign out)', async () => {
    const sb = supabaseModule.supabase!;
    vi.spyOn(sb.auth, 'getSession').mockResolvedValue({ data: { session: null }, error: null });
    const setSessionSpy = vi.spyOn(sb.auth, 'setSession').mockResolvedValue({
      data: {
        session: {
          access_token: 'phone-jwt',
          refresh_token: 'phone-refresh',
          user: { id: 'p-1', email: '', phone: '919876543210', user_metadata: {} },
        } as never,
        user: { id: 'p-1', email: '', phone: '919876543210', user_metadata: {} } as never,
      },
      error: null,
    });
    const signOutSpy = vi.spyOn(sb.auth, 'signOut').mockResolvedValue({ error: null });

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const u = String(url);
      if (u.endsWith('/auth/providers')) {
        return new Response(
          JSON.stringify({ configured: true, email: true, google: true, phone: true, smsProvider: 'twilio' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (u.endsWith('/auth/otp/send')) {
        return new Response(
          JSON.stringify({ sent: true, cooldownSeconds: 60, message: 'A 6-digit verification code has been sent.' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (u.endsWith('/auth/otp/verify')) {
        return new Response(
          JSON.stringify({
            session: { access_token: 'phone-jwt', refresh_token: 'phone-refresh', expires_in: 3600, token_type: 'bearer' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response('{}', { status: 404 });
    });

    renderWithRoutes('/login?method=phone');

    // India (+91) is default country code
    const countrySelect = await screen.findByLabelText(/Country code/i);
    expect((countrySelect as HTMLSelectElement).value).toBe('+91');

    fireEvent.change(screen.getByLabelText(/Mobile number/i), { target: { value: '9876543210' } });
    fireEvent.click(screen.getByRole('button', { name: /Send OTP/i }));

    // Advances to OTP verification screen with masked phone and countdown timer
    expect(await screen.findByText(/\+91 ••••••3210/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Resend OTP in/i })).toBeDisabled();

    fireEvent.change(screen.getByLabelText(/6-digit verification code/i), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: /Verify & Sign In/i }));

    await waitFor(() =>
      expect(setSessionSpy).toHaveBeenCalledWith({
        access_token: 'phone-jwt',
        refresh_token: 'phone-refresh',
      })
    );
    expect(await screen.findByText(/Dashboard Loaded/i)).toBeInTheDocument();
    expect(screen.getByText('+919876543210')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Sign out/i }));
    await waitFor(() => expect(signOutSpy).toHaveBeenCalledWith({ scope: 'local' }));
  });

  it('requires terms acceptance for Phone OTP registration and handles invalid OTP error clearly', async () => {
    const sb = supabaseModule.supabase!;
    vi.spyOn(sb.auth, 'getSession').mockResolvedValue({ data: { session: null }, error: null });

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const u = String(url);
      if (u.endsWith('/auth/providers')) {
        return new Response(
          JSON.stringify({ configured: true, email: true, google: true, phone: true, smsProvider: 'twilio' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (u.endsWith('/auth/otp/send')) {
        return new Response(
          JSON.stringify({ sent: true, cooldownSeconds: 60, message: 'Code sent.' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (u.endsWith('/auth/otp/verify')) {
        return new Response(
          JSON.stringify({ error: { code: 'OTP_INVALID', message: 'Invalid verification code.' } }),
          { status: 401, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response('{}', { status: 404 });
    });

    renderWithRoutes('/register?method=phone');

    fireEvent.change(await screen.findByLabelText(/Mobile number/i), { target: { value: '9876543210' } });
    fireEvent.click(screen.getByRole('button', { name: /Send OTP/i }));
    expect(await screen.findByText(/accept the Privacy Policy and Medical Disclaimer/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /Send OTP/i }));

    expect(await screen.findByLabelText(/6-digit verification code/i)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/6-digit verification code/i), { target: { value: '000000' } });
    fireEvent.click(screen.getByRole('button', { name: /Verify & Create Account/i }));

    expect(await screen.findByText(/Invalid verification code/i)).toBeInTheDocument();
  });
});
