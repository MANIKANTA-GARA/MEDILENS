import { Link } from 'react-router-dom';
import { ShieldAlert, Stethoscope } from 'lucide-react';

export function Footer() {
  return (
    <footer className="border-t border-[var(--ml-border)] bg-[var(--ml-bg-subtle)] py-12">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid gap-8 md:grid-cols-3">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#102A52] text-[#D8B52F]">
                <Stethoscope className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="title-2 font-semibold text-[var(--ml-text-primary)]">MediLens</span>
            </div>
            <p className="body-6 ml-text-secondary">
              Educational medical information assistant helping patients understand laboratory
              reports, written radiology reports, and medicine details across 8 languages.
            </p>
          </div>

          <div className="space-y-3">
            <h3 className="title-4 font-semibold text-[var(--ml-text-primary)]">Platform</h3>
            <ul className="space-y-2 body-6 ml-text-secondary">
              <li>
                <Link to="/upload" className="hover:underline">
                  Upload medical report
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:underline">
                  Patient sign in
                </Link>
              </li>
              <li>
                <Link to="/register" className="hover:underline">
                  Create account
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h3 className="title-4 font-semibold text-[var(--ml-text-primary)]">
              Trust and Safety
            </h3>
            <ul className="space-y-2 body-6 ml-text-secondary">
              <li>
                <Link to="/privacy" className="hover:underline">
                  Privacy policy
                </Link>
              </li>
              <li>
                <Link to="/disclaimer" className="hover:underline">
                  Medical safety disclaimer
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-card)] p-4">
          <div className="flex items-start gap-3">
            <ShieldAlert
              className="mt-0.5 h-5 w-5 shrink-0 text-[#102A52]"
              aria-hidden="true"
            />
            <p className="caption-2 ml-text-secondary">
              MediLens provides educational explanations of medical documents only. It does not
              diagnose conditions, interpret raw medical imaging scans, or prescribe medications.
              Always consult a qualified doctor or pharmacist for clinical decisions.
            </p>
          </div>
        </div>

        <p className="mt-6 caption-4 ml-text-muted">
          Copyright {new Date().getFullYear()} MediLens. Built for clear, multilingual patient
          understanding.
        </p>
      </div>
    </footer>
  );
}
