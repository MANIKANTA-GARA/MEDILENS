import { Contrast } from 'lucide-react';
import { useAccessibility } from '../../contexts/AccessibilityContext';

export function HighContrastToggle() {
  const { highContrast, setHighContrast } = useAccessibility();

  return (
    <button
      type="button"
      onClick={() => setHighContrast(!highContrast)}
      aria-pressed={highContrast}
      title="Toggle high contrast visual mode"
      className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 button-xsm transition-colors duration-300 ease-medilens focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
        highContrast
          ? 'border-white bg-white text-black'
          : 'border-[var(--ml-border)] bg-[var(--ml-bg-card)] hover:bg-[var(--ml-bg-elevated)]'
      }`}
    >
      <Contrast className="h-3.5 w-3.5" aria-hidden="true" />
      <span>High contrast</span>
    </button>
  );
}
