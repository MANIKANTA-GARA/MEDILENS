import { LANGUAGE_LIST, type SupportedLanguage } from '../../schemas/medical.schemas';

export function VoiceLanguageSelector({
  value,
  onChange,
}: {
  value: SupportedLanguage;
  onChange: (lang: SupportedLanguage) => void;
}) {
  return (
    <select
      aria-label="Voice playback language"
      value={value}
      onChange={(e) => onChange(e.target.value as SupportedLanguage)}
      className="rounded-lg border border-[var(--ml-border-strong)] bg-[var(--ml-bg-card)] px-3 py-2 caption-1 focus:outline-none focus:ring-2 focus:ring-teal-600"
    >
      {LANGUAGE_LIST.map((lang) => (
        <option key={lang.code} value={lang.code}>
          {lang.nativeName} ({lang.name})
        </option>
      ))}
    </select>
  );
}
