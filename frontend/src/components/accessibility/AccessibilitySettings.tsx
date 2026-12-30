import { Volume2 } from 'lucide-react';
import { useAccessibility } from '../../contexts/AccessibilityContext';

export function AccessibilitySettings() {
  const { largeText, setLargeText, highContrast, setHighContrast, voiceEnabled, setVoiceEnabled } =
    useAccessibility();

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4 rounded-xl border border-[var(--ml-border)] bg-[var(--ml-bg-subtle)] p-4">
        <div>
          <p className="body-4 font-semibold">Large text mode</p>
          <p className="caption-2 ml-text-secondary">
            Increases base font size across reports, tables, and explanations.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={largeText}
          onClick={() => setLargeText(!largeText)}
          className={`rounded-lg border px-3 py-2 button-sm transition-colors duration-300 ease-medilens ${
            largeText
              ? 'border-teal-700 bg-teal-700 text-white'
              : 'border-[var(--ml-border-strong)] bg-[var(--ml-bg-card)]'
          }`}
        >
          {largeText ? 'Enabled' : 'Disabled'}
        </button>
      </div>

      <div className="flex items-center justify-between gap-4 rounded-xl border border-[var(--ml-border)] bg-[var(--ml-bg-subtle)] p-4">
        <div>
          <p className="body-4 font-semibold">High contrast mode</p>
          <p className="caption-2 ml-text-secondary">
            Switches to dark high contrast surfaces for sensitive vision.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={highContrast}
          onClick={() => setHighContrast(!highContrast)}
          className={`rounded-lg border px-3 py-2 button-sm transition-colors duration-300 ease-medilens ${
            highContrast
              ? 'border-white bg-white text-black'
              : 'border-[var(--ml-border-strong)] bg-[var(--ml-bg-card)]'
          }`}
        >
          {highContrast ? 'Enabled' : 'Disabled'}
        </button>
      </div>

      <div className="flex items-center justify-between gap-4 rounded-xl border border-[var(--ml-border)] bg-[var(--ml-bg-subtle)] p-4">
        <div className="flex items-start gap-3">
          <Volume2 className="mt-0.5 h-5 w-5 text-teal-700" aria-hidden="true" />
          <div>
            <p className="body-4 font-semibold">Voice assistance</p>
            <p className="caption-2 ml-text-secondary">
              Shows audio playback controls on laboratory, imaging, and medicine pages.
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={voiceEnabled}
          onClick={() => setVoiceEnabled(!voiceEnabled)}
          className={`rounded-lg border px-3 py-2 button-sm transition-colors duration-300 ease-medilens ${
            voiceEnabled
              ? 'border-teal-700 bg-teal-700 text-white'
              : 'border-[var(--ml-border-strong)] bg-[var(--ml-bg-card)]'
          }`}
        >
          {voiceEnabled ? 'Enabled' : 'Disabled'}
        </button>
      </div>
    </div>
  );
}
