import { AlertOctagon } from 'lucide-react';

export function UrgentNoticeBanner({ urgentNotice }: { urgentNotice?: string | null }) {
  if (!urgentNotice) return null;

  return (
    <div
      role="alert"
      className="rounded-2xl border border-red-400 bg-red-50 p-5 text-red-950 space-y-2"
    >
      <div className="flex items-start gap-3">
        <AlertOctagon className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
        <div className="space-y-1.5">
          <p className="title-3 font-semibold">
            This document includes urgent or critical wording from the issuer
          </p>
          <blockquote className="rounded-lg border border-red-200 bg-white px-3 py-2 body-5 font-semibold text-red-950">
            “{urgentNotice}”
          </blockquote>
          <p className="body-6">
            These words appear in your uploaded document. Please contact your ordering doctor,
            clinic, or laboratory promptly. If you feel seriously unwell, seek emergency care
            immediately.
          </p>
        </div>
      </div>
    </div>
  );
}
