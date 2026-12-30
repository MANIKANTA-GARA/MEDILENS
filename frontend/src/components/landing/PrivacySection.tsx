import { FileCheck2, Lock, Trash2 } from 'lucide-react';
import { useIntersectionReveal } from '../../hooks/useIntersectionReveal';

const GUARANTEES = [
  {
    icon: Trash2,
    iconBg: 'bg-[#FAF2D1] text-[#102A52]',
    title: 'Temporary upload processing',
    description:
      'Original PDFs and images are processed in server memory during extraction and cleared in every success and error path.',
  },
  {
    icon: Lock,
    iconBg: 'bg-[#DFECFF] text-[#102A52]',
    title: 'Strict row level isolation',
    description:
      'Your saved explanations and follow up chats are isolated with PostgreSQL Row Level Security tied directly to your authenticated account.',
  },
  {
    icon: FileCheck2,
    iconBg: 'bg-[#D7F5E8] text-[#102A52]',
    title: 'Consent before saving history',
    description:
      'Analyses remain temporary by default unless you opt in to Report History, and you can delete individual reports or your entire account anytime.',
  },
];

export function PrivacySection() {
  const { ref, visible } = useIntersectionReveal();

  return (
    <section className="relative overflow-hidden ml-surface-cream py-20 sm:py-24 border-b border-[#E7E3D5]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-12 right-16 h-56 w-56 rounded-full bg-[#EEEADF]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-16 left-10 h-48 w-48 rounded-full bg-[#EEEADF]/70"
      />

      <div
        ref={ref}
        className={`relative mx-auto max-w-6xl px-4 sm:px-6 space-y-12 transition-all duration-700 ease-medilens ${
          visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'
        }`}
      >
        <div className="max-w-2xl mx-auto text-center space-y-3">
          <p className="caption-3 uppercase tracking-widest text-[#B9941B]">Privacy Architecture</p>
          <h2 className="heading-2 text-[#12233F]">Built for sensitive medical information</h2>
          <p className="body-3 text-[#5E6C80]">
            Transparent controls engineered around temporary extraction and explicit patient consent.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {GUARANTEES.map((item, idx) => {
            const Icon = item.icon;
            return (
              <article
                key={item.title}
                style={{ transitionDelay: `${idx * 90}ms` }}
                className={`flex h-full flex-col items-center rounded-2xl border border-[#EAE6D9] bg-white p-8 text-center shadow-[0_14px_38px_-16px_rgba(16,33,59,0.1)] transition-all duration-500 ease-medilens hover:-translate-y-1 hover:shadow-[0_20px_44px_-16px_rgba(16,33,59,0.16)] space-y-4 ${
                  visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'
                }`}
              >
                <span
                  className={`inline-flex h-14 w-14 items-center justify-center rounded-xl ${item.iconBg}`}
                >
                  <Icon className="h-6 w-6" aria-hidden="true" />
                </span>
                <h3 className="heading-6 text-[#12233F]">{item.title}</h3>
                <p className="body-6 text-[#5E6C80]">{item.description}</p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
