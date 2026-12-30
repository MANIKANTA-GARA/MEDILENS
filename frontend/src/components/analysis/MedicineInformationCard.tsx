import { AlertTriangle, CheckCircle2, Pill, ShieldCheck, Volume2 } from 'lucide-react';
import type { SupportedLanguage } from '../../schemas/medical.schemas';
import type { MedicineAnalysisData } from '../../types/api';
import { isDateInPast } from '../../utils/labels';

export function MedicineInformationCard({
  medicine,
  language = 'en',
  translatedSummary,
  translatedSideEffects,
  translatedWarnings,
  translatedStorage,
  onReplay,
}: {
  medicine: MedicineAnalysisData;
  language?: SupportedLanguage;
  translatedSummary?: string;
  translatedSideEffects?: string[];
  translatedWarnings?: string[];
  translatedStorage?: string;
  onReplay?: () => void;
}) {
  const isMatched =
    medicine.verification_status === 'REFERENCE_MATCHED' ||
    medicine.verification_status === 'VERIFIED';
  const isUncertain = medicine.needs_manual_review || !isMatched;
  const isExpired = isDateInPast(medicine.expiry_date);

  const sideEffects =
    translatedSideEffects && translatedSideEffects.length > 0
      ? translatedSideEffects
      : medicine.common_side_effects;
  const warnings =
    translatedWarnings && translatedWarnings.length > 0
      ? translatedWarnings
      : medicine.warnings;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-card)] p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--ml-border)] bg-[var(--ml-bg-subtle)] text-teal-700">
              <Pill className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h3 className="heading-5">{medicine.medicine_name}</h3>
              <p className="body-6 ml-text-secondary">
                {medicine.active_ingredient ||
                  medicine.generic_name ||
                  'Active ingredient not clearly readable'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 caption-3 ${
                !isUncertain
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                  : 'border-amber-300 bg-amber-50 text-amber-950'
              }`}
            >
              {!isUncertain ? (
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{medicine.verification_status.replace(/_/g, ' ')}</span>
            </span>

            {onReplay && (
              <button type="button" onClick={onReplay} className="ml-btn-secondary button-sm no-print">
                <Volume2 className="h-4 w-4" aria-hidden="true" />
                <span>Listen</span>
              </button>
            )}
          </div>
        </div>

        {medicine.verification_status === 'REFERENCE_MATCHED' && medicine.reference_source && (
          <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 caption-2 text-emerald-950">
            Active ingredient matched in <strong>{medicine.reference_source}</strong>. Always confirm
            the exact physical pack with a pharmacist.
          </div>
        )}

        {isExpired && (
          <div role="alert" className="rounded-xl border border-red-400 bg-red-50 p-4 text-red-950 space-y-1">
            <p className="body-4 font-semibold">The printed expiry date appears to have passed</p>
            <p className="body-6">
              Expiry printed as {medicine.expiry_text || medicine.expiry_date}. Ask a pharmacist
              before using this medicine and how to dispose of expired packs safely.
            </p>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { label: 'Brand name', value: medicine.medicine_name },
            {
              label: 'Generic / active ingredient',
              value: medicine.active_ingredient || medicine.generic_name || 'Not readable',
            },
            { label: 'Strength', value: medicine.strength || 'Not readable' },
            { label: 'Dosage form', value: medicine.dosage_form || 'Not readable' },
            { label: 'Manufacturer', value: medicine.manufacturer || 'Not readable' },
            {
              label: 'Expiry date',
              value:
                medicine.expiry_text && medicine.expiry_date
                  ? `${medicine.expiry_text} (${medicine.expiry_date})`
                  : medicine.expiry_date || medicine.expiry_text || 'Not clearly visible',
            },
          ].map((field) => (
            <div
              key={field.label}
              className="rounded-xl border border-[var(--ml-border)] bg-[var(--ml-bg-subtle)] p-3"
            >
              <p className="caption-4 ml-text-muted">{field.label}</p>
              <p className="body-4 font-semibold mt-0.5 break-words">{field.value}</p>
            </div>
          ))}
        </div>

        {medicine.other_information && medicine.other_information.length > 0 && (
          <div className="rounded-xl border border-[var(--ml-border)] bg-[var(--ml-bg-subtle)] p-3 space-y-1">
            <p className="caption-4 ml-text-muted">Additional printed text</p>
            <ul className="list-disc pl-5 caption-2 ml-text-secondary">
              {medicine.other_information.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </div>
        )}

        {medicine.prescription_instructions && (
          <div className="rounded-xl border border-teal-300 bg-teal-50 p-4 text-teal-950 space-y-1">
            <p className="caption-3 uppercase tracking-wider">
              Instructions written on uploaded prescription (extracted verbatim)
            </p>
            <p className="body-5">{medicine.prescription_instructions}</p>
          </div>
        )}

        <div className="space-y-2">
          <h4 className="title-3 font-semibold">General educational information</h4>
          <p lang={language} className="body-6 ml-text-secondary">
            {translatedSummary ||
              medicine.general_uses ||
              'Medicine purpose could not be verified automatically from this upload. Ask a pharmacist to confirm.'}
          </p>
        </div>

        {sideEffects && sideEffects.length > 0 && (
          <div className="space-y-2">
            <h4 className="title-3 font-semibold">Commonly reported side effects</h4>
            <ul lang={language} className="list-disc pl-5 space-y-1 body-6 ml-text-secondary">
              {sideEffects.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>
        )}

        {(translatedStorage || medicine.storage_info) && (
          <p lang={language} className="caption-2 ml-text-secondary">
            <strong className="font-semibold text-[var(--ml-text-primary)]">Storage noted:</strong>{' '}
            {translatedStorage || medicine.storage_info}
          </p>
        )}

        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950 space-y-2">
          <div className="flex items-center gap-2 font-semibold body-4">
            <ShieldCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>Pharmacist and doctor confirmation required</span>
          </div>
          <ul lang={language} className="list-disc pl-5 space-y-1 body-6">
            {warnings.map((w, idx) => (
              <li key={idx}>{w}</li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
