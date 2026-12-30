import { Type } from 'lucide-react';
import { useAccessibility } from '../../contexts/AccessibilityContext';

export function FontSizeControl() {
  const { largeText, setLargeText } = useAccessibility();

  return (
    <button
      type="button"
      onClick={() => setLargeText(!largeText)}
      aria-pressed={largeText}
      title="Toggle large text mode for easier reading"
      className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 button-xsm transition-colors duration-300 ease-medilens focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
        largeText
          ? 'border-teal-700 bg-teal-700 text-white'
          : 'border-[var(--ml-border)] bg-[var(--ml-bg-card)] hover:bg-[var(--ml-bg-elevated)]'
      }`}
    >
      <Type className="h-3.5 w-3.5" aria-hidden="true" />
      <span>Large text</span>
    </button>
  );
}
