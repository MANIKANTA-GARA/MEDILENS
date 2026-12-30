import { Volume2 } from 'lucide-react';
import type { SupportedLanguage } from '../../schemas/medical.schemas';
import type { LabResultRow } from '../../types/api';
import { RangeBar } from './RangeBar';
import { StatusIndicator } from './StatusIndicator';

export function LabResultCard({
  item,
  language = 'en',
  translatedExplanation,
  translatedNote,
  isEnglishFallback,
  onReplay,
}: {
  item: LabResultRow;
  language?: SupportedLanguage;
  translatedExplanation?: string;
  translatedNote?: string;
  isEnglishFallback?: boolean;
  onReplay?: () => void;
}) {
  const displayValue =
    item.measured_value_text?.trim() ||
    (item.measured_value !== null
      ? `${item.measured_value}${item.unit ? ` ${item.unit}` : ''}`
      : 'Not clearly readable');

  return (
    <article className="rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-card)] p-5 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="title-2 font-semibold">{item.test_name}</h4>
          <p className="caption-2 ml-text-muted">
            Printed range:{' '}
            <span className="font-mono">
              {item.reference_range || 'Reference range not provided'}
            </span>
          </p>
        </div>
        <StatusIndicator status={item.status} language={language} />
      </div>

      <div className="flex items-baseline justify-between gap-4 rounded-xl border border-[var(--ml-border)] bg-[var(--ml-bg-subtle)] px-4 py-3">
        <span className="caption-1 ml-text-secondary">Measured value</span>
        <span className="font-mono heading-5 font-semibold">
          {displayValue}
          {item.measured_value_text && item.unit && !displayValue.includes(item.unit)
            ? ` ${item.unit}`
            : ''}
        </span>
      </div>

      <RangeBar item={item} />

      <p lang={isEnglishFallback ? 'en' : language} className="body-6 ml-text-secondary">
        {translatedExplanation || item.explanation || 'Explanation unavailable.'}
      </p>

      {isEnglishFallback && (
        <p className="caption-4 ml-text-muted">
          Shown in English to preserve the exact numerical measurement.
        </p>
      )}

      {item.review_reason && (
        <p className="caption-3 text-amber-800">{item.review_reason}</p>
      )}

      {(translatedNote || item.important_note) && (
        <p lang={isEnglishFallback ? 'en' : language} className="caption-2 ml-text-muted border-t border-[var(--ml-border)] pt-2">
          {translatedNote || item.important_note}
        </p>
      )}

      {onReplay && (
        <button type="button" onClick={onReplay} className="ml-btn-secondary button-sm no-print">
          <Volume2 className="h-4 w-4" aria-hidden="true" />
          <span>Listen to {item.test_name}</span>
        </button>
      )}
    </article>
  );
}
