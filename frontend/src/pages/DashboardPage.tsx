import { useQuery } from '@tanstack/react-query';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { LoadingScreen } from '../components/layout/LoadingScreen';
import { QuickActions } from '../components/dashboard/QuickActions';
import { RecentReports } from '../components/dashboard/RecentReports';
import { StatisticsCards } from '../components/dashboard/StatisticsCards';
import { WelcomeCard } from '../components/dashboard/WelcomeCard';
import { SafetyDisclaimer } from '../components/analysis/SafetyDisclaimer';
import { useAccessibility } from '../contexts/AccessibilityContext';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../services/apiClient';

export function DashboardPage() {
  const { user } = useAuth();
  const { language, setLanguage } = useAccessibility();

  const profileQuery = useQuery({
    queryKey: ['profile', user?.id],
    queryFn: () => api.getProfile(),
    enabled: Boolean(user),
    retry: false,
  });

  const reportsQuery = useQuery({
    queryKey: ['reports', user?.id],
    queryFn: () => api.listReports({ limit: 50 }),
    enabled: Boolean(user),
    retry: false,
  });

  const displayName =
    profileQuery.data?.profile.full_name ||
    (typeof user?.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : '') ||
    (typeof user?.user_metadata?.name === 'string' ? user.user_metadata.name : '') ||
    user?.email?.split('@')[0] ||
    (user?.phone ? (user.phone.startsWith('+') ? user.phone : `+${user.phone}`) : '') ||
    'Patient';

  return (
    <DashboardLayout
      title="Dashboard"
      subtitle="Overview of your medical report explanations and language settings"
    >
      {reportsQuery.isLoading ? (
        <LoadingScreen label="Loading dashboard" />
      ) : (
        <div className="space-y-6">
          {(reportsQuery.error || reportsQuery.data?.database_notice) && (
            <div
              role={reportsQuery.error ? 'alert' : 'status'}
              className="rounded-xl border border-amber-300 bg-amber-50 p-4 body-6 text-amber-950"
            >
              {reportsQuery.error instanceof Error
                ? reportsQuery.error.message
                : reportsQuery.data?.database_notice ||
                  'Unable to load saved reports right now. Verify backend and Supabase credentials.'}
            </div>
          )}

          <WelcomeCard
            fullName={displayName}
            language={language}
            onLanguageChange={setLanguage}
          />

          <StatisticsCards
            counts={
              reportsQuery.data?.counts ?? {
                lab: 0,
                imaging: 0,
                medicine: 0,
              }
            }
          />

          <QuickActions />

          <RecentReports
            reports={reportsQuery.data?.items ?? []}
            temporaryReports={reportsQuery.data?.temporary ?? []}
          />

          <SafetyDisclaimer />
        </div>
      )}
    </DashboardLayout>
  );
}
