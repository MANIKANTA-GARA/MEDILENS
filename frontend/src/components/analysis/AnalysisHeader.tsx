import { useState } from 'react';
import { BookmarkPlus, Clock, MessageCircle, Printer, Trash2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import type { SupportedLanguage } from '../../schemas/medical.schemas';
import { api } from '../../services/apiClient';
import type { ReportBundle } from '../../types/api';
import { LanguageSelector } from '../upload/LanguageSelector';
import { ConfidenceIndicator } from './ConfidenceIndicator';
import { SaveHistoryModal } from './SaveHistoryModal';

const TYPE_LABELS: Record<string, string> = {
  LAB_REPORT: 'Laboratory Report',
  IMAGING_REPORT: 'Written Imaging Report',
  PRESCRIPTION: 'Prescription',
  MEDICINE_PACKAGING: 'Medicine Packaging',
  UNKNOWN: 'Document',
};

export function AnalysisHeader({
  bundle,
  activeLanguage,
  onLanguageChange,
  translating,
  onSaveToHistory,
  savingHistory,
  saveError,
  translationVerified,
}: {
  bundle: ReportBundle;
  activeLanguage: SupportedLanguage;
  onLanguageChange: (lang: SupportedLanguage) => void;
  translating: boolean;
  onSaveToHistory?: () => void;
  savingHistory?: boolean;
  saveError?: string | null;
  translationVerified?: boolean;
}) {
  const { report } = bundle;
  const navigate = useNavigate();
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function handleDelete() {
    setDeleting(true);
    try {
      await api.deleteReport(report.id);
      navigate('/history', { replace: true });
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-card)] p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-lg border border-teal-300 bg-teal-50 px-2.5 py-1 caption-3 text-teal-900">
              {TYPE_LABELS[report.document_type] || report.document_type}
            </span>
            {report.category && (
              <span className="rounded-lg border border-[var(--ml-border)] bg-[var(--ml-bg-subtle)] px-2.5 py-1 caption-3 ml-text-secondary">
                {report.category}
              </span>
            )}
            {report.is_ephemeral && (
              <span className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-100 px-2.5 py-1 caption-3 text-slate-800">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  Temporary session
                  {report.expires_at
                    ? ` · clears ${new Date(report.expires_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                    : ''}
                </span>
              </span>
            )}
          </div>
          <h2 className="heading-4 break-words">{report.document_name}</h2>
          <p className="caption-2 ml-text-muted">
            Analyzed on {new Date(report.created_at).toLocaleString()}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          {report.is_ephemeral && onSaveToHistory && (
            <button
              type="button"
              disabled={savingHistory}
              onClick={() => setSaveDialogOpen(true)}
              className="ml-btn-secondary button-sm"
            >
              <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
              <span>{savingHistory ? 'Saving...' : 'Save to history'}</span>
            </button>
          )}
          <Link to={`/chat/${report.id}`} className="ml-btn-primary button-sm">
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            <span>Ask follow up questions</span>
          </Link>
          <button
            type="button"
            onClick={() => window.print()}
            className="ml-btn-secondary button-sm"
            aria-label="Print this explanation"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>Print</span>
          </button>
          <button
            type="button"
            onClick={() => setConfirmDelete((prev) => !prev)}
            className="ml-btn-secondary button-sm text-red-700"
            aria-label="Delete this report"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {confirmDelete && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-300 bg-red-50 p-3 text-red-950 no-print">
          <p className="caption-1">
            Delete this explanation and its follow-up chat permanently?
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={deleting}
              onClick={() => void handleDelete()}
              className="rounded-lg bg-red-700 px-3 py-1.5 caption-3 text-white hover:bg-red-800"
            >
              {deleting ? 'Deleting...' : 'Confirm delete'}
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="rounded-lg border border-red-300 bg-white px-3 py-1.5 caption-3 text-slate-900"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {translationVerified === false && (
        <div
          role="status"
          className="rounded-xl border border-amber-300 bg-amber-50 p-3 caption-2 text-amber-950"
        >
          Some passages were kept in English because numeric values needed strict verification.
        </div>
      )}

      <div className="flex flex-wrap items-end justify-between gap-4 border-t border-[var(--ml-border)] pt-4">
        <ConfidenceIndicator
          confidence={report.extraction_confidence}
          needsReview={report.requires_manual_review}
        />

        <div className="w-full sm:w-64 no-print">
          <LanguageSelector
            id="analysis-lang-switch"
            label={translating ? 'Translating explanation...' : 'Explanation language'}
            value={activeLanguage}
            onChange={onLanguageChange}
            disabled={translating}
          />
        </div>
      </div>

      {onSaveToHistory && (
        <SaveHistoryModal
          open={saveDialogOpen}
          saving={Boolean(savingHistory)}
          error={saveError}
          onClose={() => setSaveDialogOpen(false)}
          onConfirmSave={() => {
            onSaveToHistory();
            setSaveDialogOpen(false);
          }}
        />
      )}
    </div>
  );
}
