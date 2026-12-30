import { AlertTriangle, ScanLine, Volume2 } from 'lucide-react';
import type { SupportedLanguage } from '../../schemas/medical.schemas';
import type { ImagingReportData } from '../../types/api';

export function ImagingFindingsCard({
  imaging,
  language = 'en',
  translatedExplanation,
  translatedSections,
  onReplay,
}: {
  imaging: ImagingReportData;
  language?: SupportedLanguage;
  translatedExplanation?: string;
  translatedSections?: {
    findings?: string;
    impression?: string;
    recommendations?: string;
  };
  onReplay?: () => void;
}) {
  return (
    <div className="space-y-6">
      {imaging.is_raw_image_without_report && (
        <div
          role="alert"
          className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-amber-950 space-y-2"
        >
          <div className="flex items-center gap-2 font-semibold title-3">
            <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>Written radiology report required</span>
          </div>
          <p className="body-6">
            MediLens supports explaining written radiology reports and cannot diagnose medical
            conditions directly from raw X-ray, CT, MRI, or ultrasound scan images.
          </p>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-card)] p-6 space-y-4">
          <div className="flex items-center gap-2">
            <ScanLine className="h-5 w-5 text-teal-700" aria-hidden="true" />
            <h3 className="heading-6 font-semibold">
              The radiologist&apos;s words ({imaging.imaging_type})
            </h3>
          </div>

          <div className="space-y-3">
            <div className="rounded-xl border border-[var(--ml-border)] bg-[var(--ml-bg-subtle)] p-4 space-y-1">
              <p className="caption-3 uppercase tracking-wider ml-text-muted">Findings</p>
              <p className="body-6 whitespace-pre-line">{imaging.findings}</p>
            </div>

            {imaging.impression && (
              <div className="rounded-xl border border-[var(--ml-border)] bg-[var(--ml-bg-subtle)] p-4 space-y-1">
                <p className="caption-3 uppercase tracking-wider ml-text-muted">Impression</p>
                <p className="body-6 whitespace-pre-line">{imaging.impression}</p>
              </div>
            )}

            {imaging.recommendations && (
              <div className="rounded-xl border border-[var(--ml-border)] bg-[var(--ml-bg-subtle)] p-4 space-y-1">
                <p className="caption-3 uppercase tracking-wider ml-text-muted">
                  Extracted Recommendations
                </p>
                <p className="body-6 whitespace-pre-line">{imaging.recommendations}</p>
              </div>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-card)] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="heading-6 font-semibold">Simple explanation</h3>
            {onReplay && (
              <button type="button" onClick={onReplay} className="ml-btn-secondary button-sm no-print">
                <Volume2 className="h-4 w-4" aria-hidden="true" />
                <span>Listen</span>
              </button>
            )}
          </div>

          <p lang={language} className="body-3 ml-text-secondary whitespace-pre-line">
            {translatedExplanation || imaging.simple_explanation}
          </p>

          {(translatedSections?.findings ||
            translatedSections?.impression ||
            translatedSections?.recommendations) && (
            <div lang={language} className="space-y-3 border-t border-[var(--ml-border)] pt-4">
              {translatedSections.findings && (
                <div>
                  <p className="caption-3 uppercase tracking-wider ml-text-muted">Findings in simple words</p>
                  <p className="body-6 ml-text-secondary mt-1">{translatedSections.findings}</p>
                </div>
              )}
              {translatedSections.impression && (
                <div>
                  <p className="caption-3 uppercase tracking-wider ml-text-muted">Impression in simple words</p>
                  <p className="body-6 ml-text-secondary mt-1">{translatedSections.impression}</p>
                </div>
              )}
              {translatedSections.recommendations && (
                <div>
                  <p className="caption-3 uppercase tracking-wider ml-text-muted">Recommendations</p>
                  <p className="body-6 ml-text-secondary mt-1">{translatedSections.recommendations}</p>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
