import { AlertTriangle, Volume2 } from 'lucide-react';

export function DocumentSummary({
  summary,
  missingInformation,
  onReplay,
}: {
  summary: string;
  missingInformation?: string[];
  onReplay?: () => void;
}) {
  return (
    <section className="rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-card)] p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="heading-6 font-semibold">Plain language summary</h3>
        {onReplay && (
          <button type="button" onClick={onReplay} className="ml-btn-secondary button-sm">
            <Volume2 className="h-4 w-4" aria-hidden="true" />
            <span>Replay summary</span>
          </button>
        )}
      </div>

      <p className="body-3 ml-text-secondary whitespace-pre-line">{summary}</p>

      {missingInformation && missingInformation.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950 space-y-2">
          <div className="flex items-center gap-2 font-semibold body-5">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Information noted as missing or requiring review</span>
          </div>
          <ul className="list-disc pl-5 space-y-1 caption-2">
            {missingInformation.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
