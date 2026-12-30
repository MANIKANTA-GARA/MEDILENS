import { AlertTriangle } from 'lucide-react';
import { SAFETY_DISCLAIMER_TEXT } from '../../schemas/medical.schemas';

export function MedicalDisclaimerBanner() {
  return (
    <section className="ml-surface-cream py-12">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="rounded-2xl border border-[#E7D8A0] bg-[#FAF4DF] p-6 text-[#12233F]">
          <div className="flex items-start gap-4">
            <AlertTriangle className="mt-1 h-6 w-6 shrink-0 text-[#B9941B]" aria-hidden="true" />
            <div className="space-y-2">
              <h2 className="title-2 font-semibold">Medical Safety Notice</h2>
              <p className="body-6 text-[#4E5D75]">{SAFETY_DISCLAIMER_TEXT}</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
