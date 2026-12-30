import { useState } from 'react';
import { Globe2 } from 'lucide-react';
import { useIntersectionReveal } from '../../hooks/useIntersectionReveal';
import { LANGUAGE_LIST, type SupportedLanguage } from '../../schemas/medical.schemas';

export function SupportedLanguages() {
  const { ref, visible } = useIntersectionReveal();
  const [activeCode, setActiveCode] = useState<SupportedLanguage>('en');

  return (
    <section className="relative overflow-hidden ml-surface-navy py-20 sm:py-24">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 left-12 h-72 w-72 rounded-full bg-[#1C3B68]/50 blur-3xl ml-glow-drift"
      />

      <div
        ref={ref}
        className={`relative mx-auto max-w-6xl px-4 sm:px-6 transition-all duration-700 ease-medilens ${
          visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'
        }`}
      >
        <div className="grid items-center gap-12 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1">
              <Globe2 className="h-3.5 w-3.5 text-[#D8B52F]" aria-hidden="true" />
              <span className="caption-3 uppercase tracking-widest text-[#D8B52F]">
                Multilingual Access
              </span>
            </div>

            <h2 className="heading-2 text-white">
              Switch languages anytime without reuploading
            </h2>

            <p className="body-3 text-slate-300">
              Every medical measurement, unit, reference range, and medicine name stays intact
              while the explanation translates into your family language and plays aloud through
              ElevenLabs or device speech.
            </p>
          </div>

          <div
            className="grid gap-4 sm:grid-cols-2 lg:col-span-7"
            role="list"
            aria-label="Supported languages"
          >
            {LANGUAGE_LIST.map((lang, idx) => {
              const isSelected = activeCode === lang.code;
              return (
                <button
                  key={lang.code}
                  type="button"
                  lang={lang.code}
                  onClick={() => setActiveCode(lang.code)}
                  style={{ transitionDelay: `${idx * 50}ms` }}
                  className={`text-left rounded-2xl border p-4 space-y-2 transition-all duration-300 ease-medilens hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D8B52F] ${
                    isSelected
                      ? 'border-[#D8B52F]/70 bg-[#253C63]/90 shadow-[0_12px_30px_-14px_rgba(216,181,47,0.35)]'
                      : 'border-white/10 bg-[#172E54]/75 hover:border-white/30 hover:bg-[#1C3763]/80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`title-3 font-semibold ${
                        isSelected ? 'text-[#D8B52F]' : 'text-white'
                      }`}
                    >
                      {lang.nativeName}
                    </span>
                    <span className="caption-4 text-[#9FB0C7]">{lang.name}</span>
                  </div>
                  <p className="caption-2 text-slate-300">{lang.sampleLine}</p>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
