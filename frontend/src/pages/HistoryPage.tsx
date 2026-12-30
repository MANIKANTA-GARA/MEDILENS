import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Clock, MessageCircle, Search, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getAnalysisRoute } from '../components/dashboard/RecentReports';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { LoadingScreen } from '../components/layout/LoadingScreen';
import { api } from '../services/apiClient';

const FILTER_OPTIONS = [
  { value: 'ALL', label: 'All documents' },
  { value: 'LAB_REPORT', label: 'Laboratory' },
  { value: 'IMAGING_REPORT', label: 'Imaging' },
  { value: 'MEDICINE_PACKAGING', label: 'Medicine' },
  { value: 'PRESCRIPTION', label: 'Prescription' },
];

export function HistoryPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const reportsQuery = useQuery({
    queryKey: ['reports', search, categoryFilter],
    queryFn: () => api.listReports({ search, type: categoryFilter, limit: 100 }),
    retry: false,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.deleteReport(id),
    onSuccess: () => {
      setConfirmDeleteId(null);
      queryClient.invalidateQueries({ queryKey: ['reports'] });
    },
  });

  const temporary = reportsQuery.data?.temporary ?? [];
  const savedItems = reportsQuery.data?.items ?? [];

  return (
    <DashboardLayout
      title="Report History"
      subtitle="View or permanently delete your consented saved report summaries"
      actions={
        <Link to="/upload" className="ml-btn-primary button-sm">
          Upload report
        </Link>
      }
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-card)] p-4">
          <div className="relative flex-1 min-w-[240px]">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 ml-text-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search saved reports by document name..."
              aria-label="Search saved reports"
              className="w-full rounded-lg border border-[var(--ml-border-strong)] bg-[var(--ml-bg-subtle)] py-2 pl-9 pr-3 body-5 focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setCategoryFilter(opt.value)}
                className={`rounded-lg border px-3 py-1.5 caption-1 transition-colors duration-300 ease-medilens ${
                  categoryFilter === opt.value
                    ? 'border-teal-700 bg-teal-700 text-white'
                    : 'border-[var(--ml-border)] bg-[var(--ml-bg-subtle)] hover:bg-[var(--ml-bg-elevated)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {reportsQuery.isLoading ? (
          <LoadingScreen label="Loading report history" />
        ) : reportsQuery.error ? (
          <div role="alert" className="rounded-2xl border border-red-300 bg-red-50 p-4 body-6 text-red-900">
            {reportsQuery.error instanceof Error
              ? reportsQuery.error.message
              : 'Unable to load history.'}
          </div>
        ) : (
          <div className="space-y-8">
            {reportsQuery.data?.database_notice && (
              <div
                role="status"
                className="rounded-2xl border border-amber-300 bg-amber-50 p-4 body-6 text-amber-950"
              >
                {reportsQuery.data.database_notice}
              </div>
            )}

            {!search.trim() && categoryFilter === 'ALL' && temporary.length > 0 && (
              <section aria-label="Temporary session reports" className="space-y-3">
                <div>
                  <h2 className="heading-6 font-semibold">Not saved (current session only)</h2>
                  <p className="caption-2 ml-text-muted">
                    These explanations stay in server memory briefly and expire automatically unless
                    you choose to save them.
                  </p>
                </div>

                {temporary.map((item) => (
                  <article
                    key={item.id}
                    className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-amber-950 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 rounded border border-amber-400 bg-white px-2 py-0.5 caption-4 text-amber-900">
                            <Clock className="h-3 w-3" aria-hidden="true" />
                            <span>
                              Unsaved
                              {item.expires_at
                                ? ` · clears ${new Date(item.expires_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                                : ''}
                            </span>
                          </span>
                          <span className="rounded border border-amber-300 bg-white px-2 py-0.5 caption-4">
                            {item.document_type.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <h3 className="title-2 font-semibold truncate">{item.document_name}</h3>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Link to={getAnalysisRoute(item)} className="ml-btn-primary button-sm">
                          <span>Open &amp; save</span>
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => deleteMutation.mutate(item.id)}
                          className="ml-btn-secondary button-sm text-red-700"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                          <span>Discard</span>
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </section>
            )}

            <section aria-label="Saved reports" className="space-y-3">
              <h2 className="heading-6 font-semibold">Saved history</h2>
              {savedItems.length === 0 ? (
                <div className="rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-card)] p-8 text-center space-y-3">
                  <h3 className="title-2 font-semibold">No saved reports match your filter</h3>
                  <p className="body-6 ml-text-secondary">
                    Only reports where you explicitly agreed to storage are saved in your account.
                  </p>
                  <Link to="/upload" className="ml-btn-primary button-sm">
                    Analyze a new document
                  </Link>
                </div>
              ) : (
                <div className="space-y-3">
                  {savedItems.map((item) => (
                    <article
                      key={item.id}
                      className="rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-card)] p-5 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded border border-[var(--ml-border)] bg-[var(--ml-bg-subtle)] px-2 py-0.5 caption-4">
                              {item.document_type.replace(/_/g, ' ')}
                            </span>
                            <span className="rounded border border-[var(--ml-border)] bg-[var(--ml-bg-subtle)] px-2 py-0.5 caption-4">
                              {item.processing_status}
                            </span>
                            <span className="caption-4 ml-text-muted">
                              Language: {item.selected_language.toUpperCase()}
                            </span>
                          </div>
                          <h3 className="title-2 font-semibold truncate">{item.document_name}</h3>
                          <p className="caption-2 ml-text-muted">
                            Saved on {new Date(item.created_at).toLocaleString()}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <Link to={getAnalysisRoute(item)} className="ml-btn-primary button-sm">
                            <span>View explanation</span>
                            <ArrowRight className="h-4 w-4" aria-hidden="true" />
                          </Link>
                          <Link to={`/chat/${item.id}`} className="ml-btn-secondary button-sm">
                            <MessageCircle className="h-4 w-4" aria-hidden="true" />
                            <span>Chat</span>
                          </Link>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            className="ml-btn-secondary button-sm text-red-700"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </div>

                      {confirmDeleteId === item.id && (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-300 bg-red-50 p-3 text-red-950">
                          <p className="caption-1">
                            Permanently delete this report and its follow up conversation?
                          </p>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={deleteMutation.isPending}
                              onClick={() => deleteMutation.mutate(item.id)}
                              className="rounded-lg bg-red-700 px-3 py-1.5 caption-3 text-white hover:bg-red-800"
                            >
                              {deleteMutation.isPending ? 'Deleting...' : 'Confirm delete'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-lg border border-red-300 bg-white px-3 py-1.5 caption-3 text-slate-900"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
