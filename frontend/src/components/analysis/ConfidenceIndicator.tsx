import { AlertCircle, CheckCircle2 } from 'lucide-react';

export function ConfidenceIndicator({
  confidence,
  needsReview,
}: {
  confidence: number | null;
  needsReview?: boolean;
}) {
  const pct = confidence !== null ? Math.round(confidence * 100) : null;
  const isUncertain = needsReview || (confidence !== null && confidence < 0.72);

  return (
    <div
      className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 caption-3 ${
        isUncertain
          ? 'border-amber-300 bg-amber-50 text-amber-950'
          : 'border-[var(--ml-border)] bg-[var(--ml-bg-subtle)] ml-text-secondary'
      }`}
    >
      {isUncertain ? (
        <AlertCircle className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
      ) : (
        <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
      )}
      <span>
        Extraction confidence: <strong className="font-mono">{pct !== null ? `${pct}%` : 'N/A'}</strong>
        {isUncertain ? ' · Manual confirmation recommended' : ''}
      </span>
    </div>
  );
}
