import { useState } from 'react';
import { BookmarkPlus, X } from 'lucide-react';

export function SaveHistoryModal({
  open,
  saving,
  error,
  onClose,
  onConfirmSave,
}: {
  open: boolean;
  saving: boolean;
  error?: string | null;
  onClose: () => void;
  onConfirmSave: () => void;
}) {
  const [agreed, setAgreed] = useState(false);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-history-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <div className="w-full max-w-md rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-card)] p-6 space-y-4 shadow-lg">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <BookmarkPlus className="h-5 w-5 text-teal-700" aria-hidden="true" />
            <h2 id="save-history-dialog-title" className="heading-6 font-semibold">
              Save summary to your history?
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              setAgreed(false);
              onClose();
            }}
            aria-label="Close save dialog"
            className="rounded-lg border border-[var(--ml-border)] p-1.5 hover:bg-[var(--ml-bg-elevated)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="body-6 ml-text-secondary">
          MediLens will store the extracted results, simplified explanation, doctor questions, and
          only the passages the explanation relies on. Your original uploaded file is never saved,
          and you can delete this record anytime.
        </p>

        <label className="flex items-start gap-3 rounded-xl border border-[var(--ml-border)] bg-[var(--ml-bg-subtle)] p-3 cursor-pointer">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            className="mt-1 h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
          />
          <span className="body-6">
            I agree to MediLens storing this health summary privately in my account history.
          </span>
        </label>

        {error && (
          <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 caption-2 text-red-900">
            {error}
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={() => {
              setAgreed(false);
              onClose();
            }}
            className="ml-btn-secondary button-sm"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!agreed || saving}
            onClick={onConfirmSave}
            className="ml-btn-primary button-sm"
          >
            {saving ? 'Saving...' : 'Save to history'}
          </button>
        </div>
      </div>
    </div>
  );
}
