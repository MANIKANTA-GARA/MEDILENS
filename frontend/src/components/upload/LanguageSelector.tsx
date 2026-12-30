import { Globe2 } from 'lucide-react';
import { LANGUAGE_LIST, type SupportedLanguage } from '../../schemas/medical.schemas';

export function LanguageSelector({
  value,
  onChange,
  id = 'language-selector',
  label = 'Explanation language',
  disabled,
}: {
  value: SupportedLanguage;
  onChange: (lang: SupportedLanguage) => void;
  id?: string;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="body-5 flex items-center gap-2 font-medium">
        <Globe2 className="h-4 w-4 text-teal-700" aria-hidden="true" />
        <span>{label}</span>
      </label>
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value as SupportedLanguage)}
        className="w-full rounded-lg border border-[var(--ml-border-strong)] bg-[var(--ml-bg-card)] px-3 py-2 body-5 focus:outline-none focus:ring-2 focus:ring-teal-600"
      >
        {LANGUAGE_LIST.map((lang) => (
          <option key={lang.code} value={lang.code}>
            {lang.nativeName} ({lang.name})
          </option>
        ))}
      </select>
    </div>
  );
}
