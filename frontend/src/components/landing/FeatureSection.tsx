import { FileText, MessageSquareHeart, Pill, ScanLine, Volume2 } from 'lucide-react';
import { useIntersectionReveal } from '../../hooks/useIntersectionReveal';

const FEATURES = [
  {
    icon: FileText,
    badgeClass: 'bg-sky-500/15 border-sky-400/30 text-sky-300',
    title: 'Laboratory report clarity',
    description:
      'Compares every extracted value directly against the reference range printed on your report without inventing numbers.',
  },
  {
    icon: ScanLine,
    badgeClass: 'bg-violet-500/15 border-violet-400/30 text-violet-300',
    title: 'Written radiology explanations',
    description:
      'Turns complex X-ray, CT, MRI, and ultrasound radiologist impressions into calm terminology definitions.',
  },
  {
    icon: Pill,
    badgeClass: 'bg-amber-500/15 border-amber-400/30 text-[#D8B52F]',
    title: 'Medicine strip and prescription details',
    description:
      'Reads brand name, active ingredient, strength, and warnings while reminding you to verify with a pharmacist.',
  },
  {
    icon: Volume2,
    badgeClass: 'bg-emerald-500/15 border-emerald-400/30 text-emerald-300',
    title: 'Multilingual text and voice playback',
    description:
      'Switch between English, Telugu, Hindi, Tamil, Kannada, Malayalam, Bengali, and Marathi instantly with audio controls.',
  },
  {
    icon: MessageSquareHeart,
    badgeClass: 'bg-amber-500/15 border-amber-400/30 text-[#D8B52F]',
    title: 'Doctor visit preparation',
    description:
      'Ask context aware follow up questions and get a ready list of practical questions for your consultation.',
  },
];

const CATEGORIES = [
  {
    title: 'Laboratory Reports',
    items: ['Complete Blood Count', 'Blood Glucose and HbA1c', 'Lipid and Thyroid Profile', 'Liver and Kidney Tests'],
  },
  {
    title: 'Written Imaging Reports',
    items: ['X-Ray Written Reports', 'CT Scan Reports', 'MRI Reports', 'Ultrasound Reports'],
  },
  {
    title: 'Medicines and Prescriptions',
    items: ['Medicine Strip Photos', 'Tablet and Capsule Boxes', 'Written Prescriptions', 'Active Ingredient Checks'],
  },
];

export function FeatureSection() {
  const { ref, visible } = useIntersectionReveal();

  return (
    <section id="features" className="relative overflow-hidden ml-surface-navy py-20 sm:py-24">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 right-0 h-80 w-80 rounded-full bg-[#1C3B68]/45 blur-3xl ml-glow-drift"
      />

      <div
        ref={ref}
        className={`relative mx-auto max-w-6xl px-4 sm:px-6 space-y-16 transition-all duration-700 ease-medilens ${
          visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'
        }`}
      >
        <div className="max-w-2xl mx-auto text-center space-y-3">
          <p className="caption-3 uppercase tracking-widest text-[#D8B52F]">Platform Capabilities</p>
          <h2 className="heading-2 text-white">
            Designed for patients, elders, and family caregivers
          </h2>
          <p className="body-3 text-slate-300">
            Every explanation stays anchored to the text printed in your uploaded document while
            preserving clinical units and safety boundaries.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feat, idx) => {
            const Icon = feat.icon;
            return (
              <article
                key={feat.title}
                style={{ transitionDelay: `${idx * 70}ms` }}
                className={`group rounded-2xl border border-white/10 bg-[#172F56]/70 p-6 space-y-4 transition-all duration-500 ease-medilens hover:-translate-y-1 hover:border-[#D8B52F]/40 hover:bg-[#1C3B68]/75 ${
                  visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'
                }`}
              >
                <span
                  className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border transition-transform duration-300 ease-medilens group-hover:scale-105 ${feat.badgeClass}`}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <h3 className="title-2 font-semibold text-white">{feat.title}</h3>
                <p className="body-6 text-slate-300">{feat.description}</p>
              </article>
            );
          })}

          <div
            style={{ transitionDelay: '350ms' }}
            className={`flex flex-col items-center justify-center rounded-2xl border border-[#D8B52F]/35 bg-[#1D355B]/80 p-6 text-center space-y-2 transition-all duration-500 ease-medilens hover:-translate-y-1 hover:border-[#D8B52F]/60 ${
              visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'
            }`}
          >
            <span className="text-5xl font-semibold text-[#D8B52F]">8</span>
            <h3 className="title-2 font-semibold text-white">Languages</h3>
            <p className="body-6 text-slate-300">With voice playback included</p>
          </div>
        </div>

        <div className="space-y-6 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="heading-5 text-white">Supported medical document categories</h3>
            <span className="caption-4 uppercase tracking-wider text-[#D8B52F]">
              Written reports and labels
            </span>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            {CATEGORIES.map((cat) => (
              <div
                key={cat.title}
                className="rounded-2xl border border-white/10 bg-[#152B4F]/80 p-6 space-y-3 transition-colors duration-300 ease-medilens hover:border-white/25"
              >
                <h4 className="title-2 font-semibold text-white">{cat.title}</h4>
                <ul className="space-y-2 body-6 text-slate-300">
                  {cat.items.map((item) => (
                    <li key={item} className="flex items-center gap-2">
                      <span
                        className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#D8B52F]"
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
