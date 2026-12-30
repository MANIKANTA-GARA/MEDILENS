import { Link } from 'react-router-dom';
import { Activity, ArrowRight, ChevronDown, FileCheck2, FileText, HeartPulse } from 'lucide-react';
import { Navbar } from '../components/layout/Navbar';
import { Footer } from '../components/layout/Footer';
import { HeroSection } from '../components/landing/HeroSection';
import { HowItWorks } from '../components/landing/HowItWorks';
import { SampleReportPreview } from '../components/landing/SampleReportPreview';
import { FeatureSection } from '../components/landing/FeatureSection';
import { WordRevealTagline } from '../components/landing/WordRevealTagline';
import { SupportedLanguages } from '../components/landing/SupportedLanguages';
import { PrivacySection } from '../components/landing/PrivacySection';
import { MedicalDisclaimerBanner } from '../components/landing/MedicalDisclaimerBanner';
import { useAuth } from '../contexts/AuthContext';
import { useIntersectionReveal } from '../hooks/useIntersectionReveal';

const FAQS = [
  {
    q: 'Does MediLens diagnose medical conditions or diseases?',
    a: 'No. MediLens is an educational information assistant. It explains medical terminology, compares laboratory values against the reference ranges printed on your report, and suggests questions for your doctor.',
  },
  {
    q: 'Can MediLens analyze raw X-ray, CT, or MRI scan images?',
    a: 'No. MediLens explains written radiology reports typed by a radiologist. If a raw scan image is uploaded without a written report, MediLens clearly informs you and asks for the written report.',
  },
  {
    q: 'How are my uploaded PDFs and photos handled?',
    a: 'Uploaded files are validated in server memory during extraction and cleared immediately when extraction finishes, including if an error occurs. Original raw files are never permanently saved.',
  },
  {
    q: 'Which languages are supported for explanations and voice?',
    a: 'MediLens supports English, Telugu, Hindi, Tamil, Kannada, Malayalam, Bengali, and Marathi. You can switch languages anytime after analysis without reuploading your document.',
  },
  {
    q: 'What if a laboratory report does not print a reference range?',
    a: 'MediLens never invents missing reference ranges. When a range is unavailable on the report, it displays Reference range not provided and marks the status as UNKNOWN.',
  },
  {
    q: 'Should I rely on MediLens for medicine dosage?',
    a: 'No. MediLens never generates or recommends dosages. If a prescription explicitly prints dosage instructions, MediLens displays them verbatim as written on the prescription and reminds you to confirm with a pharmacist or doctor.',
  },
];

export function LandingPage() {
  const { user } = useAuth();
  const ctaReveal = useIntersectionReveal();

  return (
    <div className="min-h-screen ml-surface-base">
      <a
        href="#landing-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[#D8B52F] focus:px-4 focus:py-2 focus:font-semibold focus:text-[#10213B]"
      >
        Skip to content
      </a>

      <Navbar />

      <main id="landing-main">
        <HeroSection />
        <HowItWorks />
        <SampleReportPreview />
        <FeatureSection />
        <WordRevealTagline />
        <SupportedLanguages />
        <PrivacySection />

        <section className="ml-surface-cream py-16 sm:py-24">
          <div className="mx-auto max-w-4xl px-4 sm:px-6 space-y-8">
            <div className="space-y-2 text-center">
              <p className="caption-3 uppercase tracking-widest text-[#B9941B]">Common Questions</p>
              <h2 className="heading-3 text-[#12233F]">Frequently asked questions</h2>
            </div>

            <div className="space-y-3">
              {FAQS.map((item) => (
                <details
                  key={item.q}
                  className="group rounded-2xl border border-[#EAE6D9] bg-white p-5 shadow-sm transition-colors duration-300 ease-medilens hover:border-[#D4CFC0]"
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 title-3 font-semibold text-[#12233F]">
                    <span>{item.q}</span>
                    <ChevronDown
                      className="h-5 w-5 shrink-0 text-[#8793A5] transition-transform duration-300 ease-medilens group-open:rotate-180"
                      aria-hidden="true"
                    />
                  </summary>
                  <p className="body-6 text-[#5E6C80] mt-3">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <MedicalDisclaimerBanner />

        <section className="relative overflow-hidden ml-surface-navy py-20 sm:py-28">
          {/* Subtle animated orbital rings & ambient medical background icons matching 06-cta-banner-v2 */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -left-16 h-80 w-80 rounded-full border border-white/[0.06] ml-float-gentle"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 -right-12 h-96 w-96 rounded-full border border-white/[0.06] ml-float-gentle"
            style={{ animationDelay: '2s' }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-12 left-20 hidden text-white/[0.07] md:block ml-float-gentle"
            style={{ animationDelay: '1s' }}
          >
            <HeartPulse className="h-8 w-8" />
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-14 right-24 hidden text-white/[0.07] md:block ml-float-gentle"
            style={{ animationDelay: '2.5s' }}
          >
            <Activity className="h-8 w-8" />
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-10 right-20 hidden text-white/[0.07] md:block ml-float-gentle"
            style={{ animationDelay: '3.2s' }}
          >
            <FileText className="h-8 w-8" />
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-1/3 top-0 h-48 rounded-full bg-[#1C3B68]/50 blur-3xl ml-glow-drift"
          />

          <div
            ref={ctaReveal.ref}
            className={`relative mx-auto max-w-4xl px-4 sm:px-6 text-center space-y-6 transition-all duration-700 ease-medilens ${
              ctaReveal.visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'
            }`}
          >
            <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-[#D8B52F]">
              <FileCheck2 className="h-6 w-6" aria-hidden="true" />
            </div>

            <h2 className="heading-1 text-white max-w-[680px] mx-auto">
              Understand your next report with confidence
            </h2>

            <p className="body-2 text-slate-300 mx-auto max-w-[600px]">
              Create your free MediLens account to upload reports, switch languages, listen to
              voice summaries, and prepare for your doctor visit.
            </p>

            <div className="flex justify-center pt-2">
              <Link to={user ? '/upload' : '/register'} className="ml-btn-gold">
                <span>Get Started</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
