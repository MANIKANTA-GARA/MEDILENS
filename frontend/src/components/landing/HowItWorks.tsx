import { FileUp, Globe2, Languages, Lock, Search, SearchCheck } from 'lucide-react';
import { useIntersectionReveal } from '../../hooks/useIntersectionReveal';

const STEPS = [
  {
    number: '01',
    icon: FileUp,
    badgeIcon: Lock,
    title: 'Upload or capture your document',
    description:
      'PDF laboratory reports, written radiology reports, prescriptions, or medicine photos up to 10 MB.',
  },
  {
    number: '02',
    icon: SearchCheck,
    badgeIcon: Search,
    title: 'Extract and verify printed details',
    description:
      'OCR and PDF parsing check every value against the reference ranges printed on your report so you can confirm unclear text.',
  },
  {
    number: '03',
    icon: Languages,
    badgeIcon: Globe2,
    title: 'Read, listen, and understand clearly',
    description:
      'Switch between 8 Indian languages instantly, listen with built in voice playback, and bring questions to your doctor visit.',
  },
];

export function HowItWorks() {
  const { ref, visible } = useIntersectionReveal();

  return (
    <section
      id="how-it-works"
      className="relative overflow-hidden ml-surface-cream py-20 sm:py-24 border-b border-[#E7E3D5]"
    >
      {/* Subtle warm ambient accents */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-16 right-12 h-64 w-64 rounded-full bg-[#EEEADF]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-16 left-8 h-48 w-48 rounded-full bg-[#EEEADF]/70"
      />

      <div
        ref={ref}
        className={`relative mx-auto max-w-6xl px-4 sm:px-6 space-y-12 transition-all duration-700 ease-medilens ${
          visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'
        }`}
      >
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <p className="caption-3 uppercase tracking-widest text-[#B9941B]">
            Simple Three Step Flow
          </p>
          <h2 className="heading-2 text-[#12233F]">How MediLens works</h2>
        </div>

        <div className="relative grid gap-6 md:grid-cols-3 md:gap-8">
          {/* Desktop connector arrows between step cards */}
          <div
            aria-hidden="true"
            className={`pointer-events-none hidden md:flex items-center justify-center absolute top-1/2 left-[31.8%] -translate-y-1/2 w-8 transition-all duration-700 ease-medilens ${
              visible ? 'opacity-100 scale-x-100' : 'opacity-0 scale-x-0'
            }`}
            style={{ transitionDelay: '260ms' }}
          >
            <div className="h-px w-full bg-[#D8B52F]" />
            <span className="ml-0.5 h-0 w-0 border-y-4 border-y-transparent border-l-[6px] border-l-[#D8B52F]" />
          </div>
          <div
            aria-hidden="true"
            className={`pointer-events-none hidden md:flex items-center justify-center absolute top-1/2 left-[65.2%] -translate-y-1/2 w-8 transition-all duration-700 ease-medilens ${
              visible ? 'opacity-100 scale-x-100' : 'opacity-0 scale-x-0'
            }`}
            style={{ transitionDelay: '380ms' }}
          >
            <div className="h-px w-full bg-[#D8B52F]" />
            <span className="ml-0.5 h-0 w-0 border-y-4 border-y-transparent border-l-[6px] border-l-[#D8B52F]" />
          </div>

          {STEPS.map((step, idx) => {
            const Icon = step.icon;
            const CornerIcon = step.badgeIcon;
            return (
              <article
                key={step.number}
                style={{ transitionDelay: `${idx * 90}ms` }}
                className={`flex h-full flex-col rounded-2xl border border-[#EAE6D9] bg-white p-6 text-center shadow-[0_14px_38px_-16px_rgba(16,33,59,0.1)] transition-all duration-500 ease-medilens hover:-translate-y-1 hover:shadow-[0_20px_44px_-16px_rgba(16,33,59,0.16)] ${
                  visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono caption-3 text-[#C29B1B]">Step {step.number}</span>
                  <CornerIcon className="h-4 w-4 text-[#D8C78A]" aria-hidden="true" />
                </div>

                <div className="mx-auto my-6 inline-flex h-16 w-16 items-center justify-center rounded-xl bg-[#FAF4DE] text-[#102A52]">
                  <Icon className="h-6 w-6" aria-hidden="true" />
                </div>

                <h3 className="heading-6 text-[#12233F] mb-2">{step.title}</h3>
                <p className="body-6 text-[#5E6C80]">{step.description}</p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
