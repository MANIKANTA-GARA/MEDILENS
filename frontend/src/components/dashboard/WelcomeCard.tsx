import { FileUp } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { SupportedLanguage } from '../../schemas/medical.schemas';
import { LanguageSelector } from '../upload/LanguageSelector';

export function WelcomeCard({
  fullName,
  language,
  onLanguageChange,
}: {
  fullName: string;
  language: SupportedLanguage;
  onLanguageChange: (lang: SupportedLanguage) => void;
}) {
  return (
    <section className="rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-card)] p-6">
      <div className="flex flex-wrap items-center justify-between gap-6">
        <div className="space-y-2 max-w-xl">
          <p className="caption-3 uppercase tracking-wider text-teal-700">Patient Workspace</p>
          <h2 className="heading-4">Welcome back, {fullName}</h2>
          <p className="body-6 ml-text-secondary">
            Upload a laboratory report, written radiology report, or medicine strip photograph to
            receive clear multilingual text and voice explanations.
          </p>
          <div className="pt-2">
            <Link to="/upload" className="ml-btn-primary">
              <FileUp className="h-4 w-4" aria-hidden="true" />
              <span>Upload new report</span>
            </Link>
          </div>
        </div>

        <div className="w-full sm:w-64">
          <LanguageSelector
            id="dashboard-language"
            label="Preferred explanation language"
            value={language}
            onChange={onLanguageChange}
          />
        </div>
      </div>
    </section>
  );
}
