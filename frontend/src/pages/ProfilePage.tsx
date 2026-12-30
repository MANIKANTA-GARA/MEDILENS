import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { AccessibilitySettings } from '../components/accessibility/AccessibilitySettings';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { LanguageSelector } from '../components/upload/LanguageSelector';
import { useAccessibility } from '../contexts/AccessibilityContext';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../services/apiClient';

export function ProfilePage() {
  const { user, signOut } = useAuth();
  const { language, setLanguage } = useAccessibility();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [fullName, setFullName] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [showDeleteBox, setShowDeleteBox] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const profileQuery = useQuery({
    queryKey: ['profile', user?.id],
    queryFn: () => api.getProfile(),
    enabled: Boolean(user),
    retry: false,
  });

  useEffect(() => {
    if (profileQuery.data?.profile.full_name) {
      setFullName(profileQuery.data.profile.full_name);
    } else if (!fullName && user) {
      const fallback =
        (typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : '') ||
        (typeof user.user_metadata?.name === 'string' ? user.user_metadata.name : '') ||
        user.email?.split('@')[0] ||
        (user.phone ? `User ${user.phone.slice(-4)}` : '');
      if (fallback) setFullName(fallback);
    }
  }, [profileQuery.data, user, fullName]);

  const updateProfileMutation = useMutation({
    mutationFn: () =>
      api.updateProfile({
        full_name: fullName.trim(),
        preferred_language: language,
      }),
    onSuccess: () => {
      setErrorMsg(null);
      setSavedNotice(true);
      queryClient.invalidateQueries({ queryKey: ['profile'] });
      setTimeout(() => setSavedNotice(false), 3000);
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save profile.');
    },
  });

  const deleteAccountMutation = useMutation({
    mutationFn: () => api.deleteAccount(),
    onSuccess: async () => {
      await signOut();
      navigate('/');
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete account.');
    },
  });

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!fullName.trim()) {
      setErrorMsg('Please enter your name.');
      return;
    }
    updateProfileMutation.mutate();
  }

  return (
    <DashboardLayout
      title="Profile and Accessibility"
      subtitle="Manage your personal information, language, visual accessibility, and account deletion"
    >
      <div className="mx-auto max-w-3xl space-y-6">
        {profileQuery.error && (
          <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-4 body-6 text-amber-950">
            {profileQuery.error instanceof Error
              ? profileQuery.error.message
              : 'Profile storage is waiting for Supabase migrations.'}{' '}
            Local accessibility settings below remain active.
          </div>
        )}

        {errorMsg && (
          <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 body-6 text-red-900">
            {errorMsg}
          </div>
        )}

        {savedNotice && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-teal-300 bg-teal-50 p-4 body-6 text-teal-950"
          >
            <CheckCircle2 className="h-5 w-5 text-teal-700" aria-hidden="true" />
            <span>Profile and language preferences updated.</span>
          </div>
        )}

        <form
          onSubmit={handleSave}
          className="rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-card)] p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="heading-6 font-semibold">Account details</h2>
            {typeof user?.app_metadata?.provider === 'string' && (
              <span className="rounded border border-[var(--ml-border)] bg-[var(--ml-bg-subtle)] px-2.5 py-0.5 caption-4 ml-text-muted">
                Signed in via{' '}
                {user.app_metadata.provider === 'google'
                  ? 'Google'
                  : user.app_metadata.provider === 'phone'
                    ? 'Phone OTP'
                    : 'Email'}
              </span>
            )}
          </div>

          {user?.email && (
            <div className="space-y-1">
              <label htmlFor="profile-email" className="body-5 block font-medium">
                Email address
              </label>
              <input
                id="profile-email"
                type="email"
                disabled
                value={user.email}
                className="w-full rounded-lg border border-[var(--ml-border)] bg-[var(--ml-bg-subtle)] px-3 py-2 body-5 ml-text-muted"
              />
            </div>
          )}

          {user?.phone && (
            <div className="space-y-1">
              <label htmlFor="profile-phone" className="body-5 block font-medium">
                Verified mobile number
              </label>
              <input
                id="profile-phone"
                type="text"
                disabled
                value={user.phone.startsWith('+') ? user.phone : `+${user.phone}`}
                className="w-full rounded-lg border border-[var(--ml-border)] bg-[var(--ml-bg-subtle)] px-3 py-2 font-mono body-5 ml-text-muted"
              />
            </div>
          )}

          <div className="space-y-1">
            <label htmlFor="profile-name" className="body-5 block font-medium">
              Full name
            </label>
            <input
              id="profile-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-lg border border-[var(--ml-border-strong)] bg-[var(--ml-bg-card)] px-3 py-2 body-5 focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>

          <LanguageSelector
            id="profile-language"
            label="Default explanation language"
            value={language}
            onChange={setLanguage}
          />

          <button
            type="submit"
            disabled={updateProfileMutation.isPending}
            className="ml-btn-primary"
          >
            {updateProfileMutation.isPending ? 'Saving...' : 'Save profile changes'}
          </button>
        </form>

        <section className="rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-card)] p-6 space-y-4">
          <h2 className="heading-6 font-semibold">Accessibility preferences</h2>
          <AccessibilitySettings />
        </section>

        <section className="rounded-2xl border border-red-300 bg-red-50 p-6 text-red-950 space-y-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
            <div className="space-y-1">
              <h2 className="title-2 font-semibold">Account deletion</h2>
              <p className="body-6">
                Requesting account deletion permanently removes your profile, preferences, saved
                medical report summaries, and conversation history.
              </p>
            </div>
          </div>

          {!showDeleteBox ? (
            <button
              type="button"
              onClick={() => setShowDeleteBox(true)}
              className="rounded-lg border border-red-400 bg-white px-3 py-2 button-sm text-red-800 hover:bg-red-100 inline-flex items-center gap-2"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>Request account deletion</span>
            </button>
          ) : (
            <div className="space-y-3 rounded-xl border border-red-300 bg-white p-4 text-slate-900">
              <label htmlFor="delete-confirm-input" className="body-5 block font-medium">
                Type <span className="font-mono font-semibold">DELETE</span> to permanently erase your account
              </label>
              <input
                id="delete-confirm-input"
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                className="w-full rounded-lg border border-red-300 px-3 py-2 font-mono body-5"
                placeholder="DELETE"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={deleteConfirmText !== 'DELETE' || deleteAccountMutation.isPending}
                  onClick={() => deleteAccountMutation.mutate()}
                  className="rounded-lg bg-red-700 px-3 py-2 button-sm text-white hover:bg-red-800 disabled:opacity-50"
                >
                  {deleteAccountMutation.isPending
                    ? 'Deleting account...'
                    : 'Permanently delete account'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowDeleteBox(false);
                    setDeleteConfirmText('');
                  }}
                  className="ml-btn-secondary button-sm"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </DashboardLayout>
  );
}
