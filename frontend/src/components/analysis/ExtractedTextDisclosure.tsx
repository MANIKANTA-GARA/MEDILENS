import { ChevronDown, FileText } from 'lucide-react';

export function ExtractedTextDisclosure({
  extractedText,
  isSaved,
}: {
  extractedText?: string | null;
  isSaved: boolean;
}) {
  if (!extractedText?.trim()) return null;

  return (
    <details className="group rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-card)] p-5 no-print">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2 title-3 font-semibold">
          <FileText className="h-4 w-4 text-teal-700" aria-hidden="true" />
          <span>Text read from your document</span>
        </span>
        <ChevronDown
          className="h-4 w-4 ml-text-muted transition-transform duration-300 ease-medilens group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <p className="caption-2 ml-text-muted mt-2">
        {isSaved
          ? 'Only the clinical passages used to generate this explanation were saved.'
          : 'Compare these extracted lines against your original printout.'}
      </p>
      <pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-[var(--ml-border)] bg-[var(--ml-bg-subtle)] p-4 font-mono caption-2">
        {extractedText}
      </pre>
    </details>
  );
}
