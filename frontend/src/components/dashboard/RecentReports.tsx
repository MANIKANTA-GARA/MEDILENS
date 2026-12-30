import { ArrowRight, Clock, FileText } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { ReportListItem } from '../../types/api';

export function getAnalysisRoute(item: { id: string; document_type: string }): string {
  if (item.document_type === 'IMAGING_REPORT') return `/imaging/${item.id}`;
  if (item.document_type === 'MEDICINE_PACKAGING' || item.document_type === 'PRESCRIPTION') {
    return `/medicine/${item.id}`;
  }
  return `/analysis/${item.id}`;
}

export function RecentReports({
  reports,
  temporaryReports = [],
}: {
  reports: ReportListItem[];
  temporaryReports?: ReportListItem[];
}) {
  const combined = [...temporaryReports, ...reports];

  return (
    <section className="rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-card)] p-6 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="heading-6 font-semibold">Recent analyses</h3>
        <Link to="/history" className="body-5 text-teal-700 hover:underline">
          View all history
        </Link>
      </div>

      {combined.length === 0 ? (
        <div className="rounded-xl border border-[var(--ml-border)] bg-[var(--ml-bg-subtle)] p-6 text-center space-y-3">
          <FileText className="mx-auto h-8 w-8 ml-text-muted" aria-hidden="true" />
          <div className="space-y-1">
            <p className="title-3 font-semibold">No reports analyzed yet</p>
            <p className="body-6 ml-text-secondary">
              Upload your first medical report or medicine photo and choose to save its summary when
              ready.
            </p>
          </div>
          <Link to="/upload" className="ml-btn-primary button-sm">
            Upload a document
          </Link>
        </div>
      ) : (
        <div className="divide-y divide-[var(--ml-border)]">
          {combined.slice(0, 6).map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
            >
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="body-4 font-semibold truncate">{item.document_name}</p>
                  {item.is_ephemeral && (
                    <span className="inline-flex items-center gap-1 rounded border border-slate-300 bg-slate-100 px-2 py-0.5 caption-5 text-slate-800">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      <span>Not saved</span>
                    </span>
                  )}
                </div>
                <p className="caption-2 ml-text-muted">
                  {item.document_type.replace(/_/g, ' ')} ·{' '}
                  {new Date(item.created_at).toLocaleDateString()} · Language:{' '}
                  {item.selected_language.toUpperCase()}
                </p>
              </div>
              <Link to={getAnalysisRoute(item)} className="ml-btn-secondary button-sm">
                <span>View explanation</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
