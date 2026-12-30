import { Link } from 'react-router-dom';

export function ConsentCheckbox({
  aiConsent,
  onAiConsentChange,
  saveHistory,
  onSaveHistoryChange,
  historyAvailable = true,
}: {
  aiConsent: boolean;
  onAiConsentChange: (checked: boolean) => void;
  saveHistory: boolean;
  onSaveHistoryChange: (checked: boolean) => void;
  historyAvailable?: boolean;
}) {
  return (
    <div className="space-y-3 rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-subtle)] p-4">
      <label className="flex items-start gap-3 cursor-pointer">
        <input
          type="checkbox"
          checked={aiConsent}
          onChange={(e) => onAiConsentChange(e.target.checked)}
          className="mt-1 h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
        />
        <span className="body-6">
          <strong className="font-semibold">Required:</strong> I understand MediLens processes my
          uploaded text temporarily through secure server side AI to generate an educational
          explanation, and that original files are deleted immediately after extraction. Read our{' '}
          <Link to="/privacy" className="text-teal-700 underline">
            Privacy Policy
          </Link>
          .
        </span>
      </label>

      <label
        className={`flex items-start gap-3 ${historyAvailable ? 'cursor-pointer' : 'cursor-not-allowed opacity-75'}`}
      >
        <input
          type="checkbox"
          checked={historyAvailable ? saveHistory : false}
          disabled={!historyAvailable}
          onChange={(e) => onSaveHistoryChange(e.target.checked)}
          className="mt-1 h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
        />
        <span className="body-6 ml-text-secondary">
          <strong className="font-semibold text-[var(--ml-text-primary)]">Optional:</strong> Save
          only the extracted summary and explanation to my private Report History so I can revisit it
          and ask follow up questions later.
          {!historyAvailable && (
            <span className="block caption-2 text-amber-800 mt-1">
              Permanent Report History is waiting for database migrations (001–004) in Supabase SQL
              Editor. Temporary 60-minute analysis still works right now without saving to the
              database.
            </span>
          )}
        </span>
      </label>
    </div>
  );
}
