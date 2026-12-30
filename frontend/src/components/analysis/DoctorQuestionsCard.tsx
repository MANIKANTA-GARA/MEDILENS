import { useState } from 'react';
import { Check, Copy, HelpCircle, RefreshCw, Volume2 } from 'lucide-react';

export function DoctorQuestionsCard({
  questions,
  onRegenerate,
  regenerating,
  onReplay,
}: {
  questions: string[];
  onRegenerate?: () => void;
  regenerating?: boolean;
  onReplay?: (text: string) => void;
}) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    if (!questions.length) return;
    try {
      await navigator.clipboard.writeText(questions.map((q, i) => `${i + 1}. ${q}`).join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  }

  return (
    <section className="rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-card)] p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <HelpCircle className="h-5 w-5 text-teal-700" aria-hidden="true" />
          <h3 className="heading-6 font-semibold">Questions to ask your doctor</h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onReplay && questions.length > 0 && (
            <button
              type="button"
              onClick={() => onReplay(questions.join('. '))}
              className="ml-btn-secondary button-sm"
            >
              <Volume2 className="h-4 w-4" aria-hidden="true" />
              <span>Listen</span>
            </button>
          )}
          <button
            type="button"
            disabled={questions.length === 0}
            onClick={handleCopy}
            className="ml-btn-secondary button-sm"
          >
            {copied ? <Check className="h-4 w-4 text-teal-700" /> : <Copy className="h-4 w-4" />}
            <span>{copied ? 'Copied' : 'Copy list'}</span>
          </button>
          {onRegenerate && (
            <button
              type="button"
              disabled={regenerating}
              onClick={onRegenerate}
              className="ml-btn-secondary button-sm"
            >
              <RefreshCw className={`h-4 w-4 ${regenerating ? 'animate-spin' : ''}`} />
              <span>{regenerating ? 'Refreshing...' : 'Refresh questions'}</span>
            </button>
          )}
        </div>
      </div>

      {questions.length === 0 ? (
        <p className="body-6 ml-text-secondary">
          Generate tailored educational questions to bring to your consultation.
        </p>
      ) : (
        <ol className="space-y-2 list-decimal pl-5 body-3">
          {questions.map((q, idx) => (
            <li key={idx} className="pl-1">
              {q}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
