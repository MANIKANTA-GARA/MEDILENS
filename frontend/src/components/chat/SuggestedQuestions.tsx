const DEFAULT_SUGGESTIONS = [
  'Why is a value marked outside the printed range?',
  'What does this medical term mean in everyday words?',
  'Can you summarize the main points simply?',
  'What questions should I ask my doctor about this?',
];

export function SuggestedQuestions({
  questions = DEFAULT_SUGGESTIONS,
  onSelect,
  disabled,
}: {
  questions?: string[];
  onSelect: (question: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className="space-y-2">
      <p className="caption-3 ml-text-muted">Suggested follow up questions</p>
      <div className="flex flex-wrap gap-2">
        {questions.map((q) => (
          <button
            key={q}
            type="button"
            disabled={disabled}
            onClick={() => onSelect(q)}
            className="rounded-xl border border-[var(--ml-border)] bg-[var(--ml-bg-subtle)] px-3 py-1.5 caption-2 text-left transition-colors duration-300 ease-medilens hover:bg-[var(--ml-bg-elevated)] disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </div>
    </div>
  );
}
