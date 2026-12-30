import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../services/apiClient';
import { isSupabaseConfigured, supabase } from '../services/supabaseClient';

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  loading: boolean;
  configured: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, fullName: string) => Promise<{ needsEmailConfirmation: boolean }>;
  signInWithGoogle: () => Promise<void>;
  sendPhoneOtp: (params: {
    phone: string;
    mode: 'login' | 'register';
    fullName?: string;
  }) => Promise<{ cooldownSeconds: number; message: string }>;
  verifyPhoneOtp: (params: { phone: string; token: string }) => Promise<void>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const previousUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        const nextSession = data.session ?? null;
        previousUserIdRef.current = nextSession?.user.id ?? null;
        setSession(nextSession);
        setUser(nextSession?.user ?? null);
        setLoading(false);
      })
      .catch(() => {
        if (!mounted) return;
        setSession(null);
        setUser(null);
        setLoading(false);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === 'INITIAL_SESSION' && !nextSession && previousUserIdRef.current) {
        setLoading(false);
        return;
      }
      const nextUid = nextSession?.user.id ?? null;
      // Never retain cached medical reports when switching users or signing out
      if (previousUserIdRef.current && previousUserIdRef.current !== nextUid) {
        queryClient.clear();
      }
      previousUserIdRef.current = nextUid;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      setLoading(false);
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [queryClient]);

  async function signIn(email: string, password: string) {
    if (!supabase) {
      throw new Error('Supabase credentials are not configured in frontend/.env.');
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);
  }

  async function signUp(email: string, password: string, fullName: string) {
    if (!supabase) {
      throw new Error('Supabase credentials are not configured in frontend/.env.');
    }
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
        },
        emailRedirectTo: `${window.location.origin}/dashboard`,
      },
    });
    if (error) throw new Error(error.message);
    return { needsEmailConfirmation: !data.session };
  }

  async function signInWithGoogle() {
    if (!supabase) {
      throw new Error('Supabase credentials are not configured in frontend/.env.');
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
        queryParams: {
          prompt: 'select_account',
        },
      },
    });
    if (error) throw new Error(error.message);
  }

  async function sendPhoneOtp(params: {
    phone: string;
    mode: 'login' | 'register';
    fullName?: string;
  }) {
    if (!supabase) {
      throw new Error('Supabase credentials are not configured in frontend/.env.');
    }
    return api.sendPhoneOtp({
      phone: params.phone,
      mode: params.mode,
      ...(params.fullName?.trim() ? { full_name: params.fullName.trim() } : {}),
    });
  }

  async function verifyPhoneOtp(params: { phone: string; token: string }) {
    if (!supabase) {
      throw new Error('Supabase credentials are not configured in frontend/.env.');
    }
    const res = await api.verifyPhoneOtp({ phone: params.phone, token: params.token });
    const { data, error } = await supabase.auth.setSession({
      access_token: res.session.access_token,
      refresh_token: res.session.refresh_token,
    });
    if (error || !data.session) {
      throw new Error(error?.message || 'Unable to establish authenticated session.');
    }
    previousUserIdRef.current = data.session.user.id;
    setSession(data.session);
    setUser(data.session.user);
  }

  async function signOut() {
    queryClient.clear();
    if (!supabase) return;
    await supabase.auth.signOut({ scope: 'local' });
  }

  async function resetPassword(email: string) {
    if (!supabase) {
      throw new Error('Supabase credentials are not configured in frontend/.env.');
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) throw new Error(error.message);
  }

  async function updatePassword(newPassword: string) {
    if (!supabase) {
      throw new Error('Supabase credentials are not configured in frontend/.env.');
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw new Error(error.message);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        loading,
        configured: isSupabaseConfigured,
        signIn,
        signUp,
        signInWithGoogle,
        sendPhoneOtp,
        verifyPhoneOtp,
        signOut,
        resetPassword,
        updatePassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
