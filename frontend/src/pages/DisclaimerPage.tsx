import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowLeft } from 'lucide-react';
import { Navbar } from '../components/layout/Navbar';
import { Footer } from '../components/layout/Footer';
import { SAFETY_DISCLAIMER_TEXT } from '../schemas/medical.schemas';

const LIMITATIONS = [
  {
    title: 'Educational Information Only',
    body: 'MediLens converts technical medical terminology into plain language so patients and families can prepare better questions for healthcare visits. It is not a medical device and does not provide medical diagnosis.',
  },
  {
    title: 'No Raw Radiology Image Diagnosis',
    body: 'MediLens explains written radiologist reports such as typed X-ray, CT, MRI, or ultrasound reports. It does not inspect raw medical scan pixels to diagnose diseases.',
  },
  {
    title: 'No Medication Prescribing or Dosage Changes',
    body: 'MediLens never prescribes medication, recommends starting or stopping treatment, or invents dosage schedules. Always confirm medicine names, strengths, and instructions with a licensed pharmacist or physician.',
  },
  {
    title: 'Laboratory Reference Range Integrity',
    body: 'Test statuses are calculated solely against the reference ranges printed on your uploaded report. When reference ranges or units are missing or unclear, MediLens displays UNKNOWN or requests manual confirmation.',
  },
  {
    title: 'Urgent or Critical Situations',
    body: 'If you are experiencing severe symptoms or your report highlights an urgent or critical medical finding, contact a qualified doctor, hospital, or emergency service immediately without waiting for an AI summary.',
  },
];

export function DisclaimerPage() {
  return (
    <div className="min-h-screen flex flex-col ml-surface-base">
      <Navbar />

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 pt-28 pb-16 space-y-8">
        <Link to="/" className="inline-flex items-center gap-2 body-5 text-teal-700 hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to home</span>
        </Link>

        <div className="space-y-3">
          <h1 className="heading-2">Medical Safety Disclaimer</h1>
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-amber-950 flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <p className="body-5">{SAFETY_DISCLAIMER_TEXT}</p>
          </div>
        </div>

        <div className="space-y-4">
          {LIMITATIONS.map((item) => (
            <section
              key={item.title}
              className="rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-card)] p-6 space-y-2"
            >
              <h2 className="title-2 font-semibold">{item.title}</h2>
              <p className="body-6 ml-text-secondary">{item.body}</p>
            </section>
          ))}
        </div>
      </main>

      <Footer />
    </div>
  );
}
