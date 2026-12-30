import { BookOpen } from 'lucide-react';
import type { SupportedLanguage } from '../../schemas/medical.schemas';
import type { MedicalTermEntry } from '../../types/api';

export function MedicalGlossary({
  terms,
  language = 'en',
  translatedMeanings,
}: {
  terms: MedicalTermEntry[];
  language?: SupportedLanguage;
  translatedMeanings?: Map<string, string>;
}) {
  if (!terms || terms.length === 0) return null;

  return (
    <section className="rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-card)] p-6 space-y-4">
      <div className="flex items-center gap-2">
        <BookOpen className="h-5 w-5 text-teal-700" aria-hidden="true" />
        <h3 className="heading-6 font-semibold">Medical terminology glossary</h3>
      </div>

      <dl className="grid gap-4 sm:grid-cols-2">
        {terms.map((item, idx) => (
          <div
            key={`${item.term}-${idx}`}
            className="rounded-xl border border-[var(--ml-border)] bg-[var(--ml-bg-subtle)] p-4 space-y-1"
          >
            <dt className="body-4 font-semibold">{item.term}</dt>
            <dd lang={language} className="body-6 ml-text-secondary">
              {translatedMeanings?.get(`term.${idx}`) || item.simple_meaning}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
