import { Volume2 } from 'lucide-react';
import type { SupportedLanguage } from '../../schemas/medical.schemas';
import type { LabResultRow } from '../../types/api';
import { LabResultCard } from './LabResultCard';
import { RangeBar } from './RangeBar';
import { StatusIndicator } from './StatusIndicator';

const SEVERITY_ORDER: Record<string, number> = {
  NEEDS_REVIEW: 0,
  HIGH: 1,
  LOW: 1,
  OUT_OF_RANGE: 1,
  UNKNOWN: 2,
  NORMAL: 3,
};

export function LabResultsTable({
  results,
  language = 'en',
  translatedMap,
  untranslatedKeys = [],
  onReplayItem,
}: {
  results: LabResultRow[];
  language?: SupportedLanguage;
  translatedMap: Map<string, { text: string; note?: string }>;
  untranslatedKeys?: string[];
  onReplayItem: (item: LabResultRow, text: string) => void;
}) {
  if (results.length === 0) {
    return (
      <div className="rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-card)] p-6 text-center space-y-2">
        <p className="title-3 font-semibold">No laboratory rows extracted</p>
        <p className="body-6 ml-text-secondary">
          The uploaded file did not contain clearly readable test values. Please upload a sharper
          photo or verify the extracted text.
        </p>
      </div>
    );
  }

  const fallbackSet = new Set(untranslatedKeys.map((k) => k.toLowerCase()));
  const prioritized = [...results].sort(
    (a, b) => (SEVERITY_ORDER[a.status] ?? 4) - (SEVERITY_ORDER[b.status] ?? 4)
  );

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="heading-6 font-semibold">Laboratory values and printed ranges</h3>
        <span className="caption-2 ml-text-muted">{results.length} tests extracted</span>
      </div>

      {/* Desktop Table (printed order) */}
      <div className="hidden overflow-x-auto rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-card)] md:block">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[var(--ml-border)] bg-[var(--ml-bg-subtle)]">
              <th className="px-4 py-3 caption-3">Test Name</th>
              <th className="px-4 py-3 caption-3">Measured Value</th>
              <th className="px-4 py-3 caption-3">Printed Reference Range</th>
              <th className="px-4 py-3 caption-3">Status</th>
              <th className="px-4 py-3 caption-3">Simple Explanation</th>
              <th className="px-4 py-3 caption-3 text-right no-print">Audio</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--ml-border)]">
            {results.map((row, idx) => {
              const t = translatedMap.get(row.test_name.toLowerCase());
              const rawVal = row.measured_value_text?.trim();
              const displayValue = rawVal
                ? `${rawVal}${row.unit && !rawVal.includes(row.unit) ? ` ${row.unit}` : ''}`
                : row.measured_value !== null
                  ? `${row.measured_value}${row.unit ? ` ${row.unit}` : ''}`
                  : 'Unclear';
              const explanation = t?.text || row.explanation || '';
              const isFallback = fallbackSet.has(row.test_name.toLowerCase());

              return (
                <tr key={row.id || `${row.test_name}-${idx}`} className="align-top">
                  <td className="px-4 py-3 body-4 font-semibold">{row.test_name}</td>
                  <td className="px-4 py-3 font-mono body-4 font-semibold whitespace-nowrap">
                    {displayValue}
                  </td>
                  <td className="px-4 py-3 font-mono caption-2 ml-text-secondary">
                    <div>{row.reference_range || 'Reference range not provided'}</div>
                    <div className="mt-2 min-w-[140px]">
                      <RangeBar item={row} />
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <StatusIndicator status={row.status} language={language} />
                  </td>
                  <td className="px-4 py-3 body-6 ml-text-secondary max-w-md">
                    <p lang={isFallback ? 'en' : language}>{explanation}</p>
                    {isFallback && (
                      <p className="caption-5 ml-text-muted mt-1">
                        Shown in English to protect numeric accuracy.
                      </p>
                    )}
                    {row.review_reason && (
                      <p className="caption-4 text-amber-800 mt-1">{row.review_reason}</p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right no-print">
                    <button
                      type="button"
                      aria-label={`Play audio explanation for ${row.test_name}`}
                      onClick={() =>
                        onReplayItem(
                          row,
                          `${row.test_name}. Measured value: ${displayValue}. Status: ${row.status}. ${explanation}`
                        )
                      }
                      className="rounded-lg border border-[var(--ml-border)] bg-[var(--ml-bg-subtle)] p-2 hover:bg-[var(--ml-bg-elevated)]"
                    >
                      <Volume2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Cards (prioritized so items needing attention appear first) */}
      <div className="grid gap-4 md:hidden">
        {prioritized.map((row, idx) => {
          const t = translatedMap.get(row.test_name.toLowerCase());
          const rawVal = row.measured_value_text?.trim();
          const displayValue = rawVal
            ? `${rawVal}${row.unit && !rawVal.includes(row.unit) ? ` ${row.unit}` : ''}`
            : row.measured_value !== null
              ? `${row.measured_value}${row.unit ? ` ${row.unit}` : ''}`
              : 'Unclear';
          const explanation = t?.text || row.explanation || '';

          return (
            <LabResultCard
              key={row.id || `${row.test_name}-${idx}`}
              item={row}
              language={language}
              translatedExplanation={t?.text}
              translatedNote={t?.note}
              isEnglishFallback={fallbackSet.has(row.test_name.toLowerCase())}
              onReplay={() =>
                onReplayItem(
                  row,
                  `${row.test_name}. Measured value: ${displayValue}. Status: ${row.status}. ${explanation}`
                )
              }
            />
          );
        })}
      </div>
    </section>
  );
}
