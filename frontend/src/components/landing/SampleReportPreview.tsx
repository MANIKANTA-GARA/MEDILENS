import { useState } from 'react';
import { Globe2 } from 'lucide-react';
import { useIntersectionReveal } from '../../hooks/useIntersectionReveal';
import { LANGUAGE_LIST, type SupportedLanguage } from '../../schemas/medical.schemas';
import { localizedStatusLabel } from '../../utils/labels';
import { SAMPLE_CBC_TRANSLATIONS } from './HeroSection';

export function SampleReportPreview() {
  const { ref, visible } = useIntersectionReveal();
  const [selectedLang, setSelectedLang] = useState<SupportedLanguage>('en');

  return (
    <section
      aria-label="Interactive laboratory report demonstration"
      className="relative overflow-hidden ml-surface-cream py-20 sm:py-24 border-b border-[#E7E3D5]"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-10 right-16 h-56 w-56 rounded-full bg-[#EEEADF]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-12 left-12 h-40 w-40 rounded-full bg-[#EEEADF]/70"
      />

      <div
        ref={ref}
        className={`relative mx-auto max-w-2xl px-4 sm:px-6 transition-all duration-700 ease-medilens ${
          visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'
        }`}
      >
        <div className="rounded-2xl border border-[#EAE6D9] bg-white p-6 sm:p-8 shadow-[0_20px_50px_-18px_rgba(16,33,59,0.12)] transition-transform duration-300 ease-medilens hover:-translate-y-0.5 space-y-6">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="caption-2 text-[#64748B]">Sample Laboratory Preview</p>
              <h2 className="heading-4 text-[#12233F]">Complete Blood Count</h2>
            </div>

            <span
              lang={selectedLang}
              className="rounded-full bg-rose-100 px-3 py-1 caption-3 uppercase tracking-wide text-rose-700"
            >
              {localizedStatusLabel('LOW', selectedLang)}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 rounded-xl border border-[#E5E7EB] bg-[#FAFAFA] p-4 sm:grid-cols-3">
            <div>
              <p className="caption-4 uppercase tracking-wider text-[#8793A5]">Test</p>
              <p className="body-1 text-[#12233F]">Hemoglobin</p>
            </div>
            <div>
              <p className="caption-4 uppercase tracking-wider text-[#8793A5]">Measured</p>
              <p className="font-mono body-1 text-[#12233F]">
                10.5 <span className="body-6 text-[#64748B]">g/dL</span>
              </p>
            </div>
            <div>
              <p className="caption-4 uppercase tracking-wider text-[#8793A5]">Printed Range</p>
              <p className="font-mono body-1 text-[#12233F]">
                12 to 16 <span className="body-6 text-[#64748B]">g/dL</span>
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 caption-1 text-[#B9941B]">
              <Globe2 className="h-4 w-4" aria-hidden="true" />
              <span>Instant language switch</span>
            </div>

            <div className="flex flex-wrap gap-2" role="group" aria-label="Sample preview language">
              {LANGUAGE_LIST.map((item) => (
                <button
                  key={item.code}
                  type="button"
                  lang={item.code}
                  aria-label={`${item.name} sample preview`}
                  aria-pressed={selectedLang === item.code}
                  onClick={() => setSelectedLang(item.code)}
                  className={`rounded-full px-3 py-1 caption-4 transition-all duration-300 ease-medilens focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#102A52] ${
                    selectedLang === item.code
                      ? 'bg-[#D8B52F] font-semibold text-[#10213B] shadow-sm'
                      : 'border border-[#E5E2D7] bg-[#F8F7F1] text-[#4E5D75] hover:bg-[#EEEBE0]'
                  }`}
                >
                  {item.nativeName}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-stretch gap-3 rounded-xl border border-[#F2E6BD] bg-[#FAF4DF] p-4">
            <span aria-hidden="true" className="w-[3px] shrink-0 rounded-full bg-[#D8B52F]" />
            <p lang={selectedLang} className="body-6 text-[#12233F]">
              {SAMPLE_CBC_TRANSLATIONS[selectedLang]}
            </p>
          </div>

          <div className="border-t border-[#EFECE2] pt-3">
            <p className="caption-5 text-[#64748B]">
              Educational demonstration only. Never treats sample values as personal clinical
              results; discuss real values with a doctor.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
