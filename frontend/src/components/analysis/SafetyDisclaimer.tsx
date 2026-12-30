import { ShieldAlert } from 'lucide-react';
import { SAFETY_DISCLAIMER_TEXT } from '../../schemas/medical.schemas';

export function SafetyDisclaimer({ customNote }: { customNote?: string | null }) {
  return (
    <aside
      aria-label="Medical safety disclaimer"
      className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950 space-y-2"
    >
      <div className="flex items-start gap-3">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-800" aria-hidden="true" />
        <div className="space-y-1">
          <p className="body-4 font-semibold">Educational Information Notice</p>
          <p className="body-6">{SAFETY_DISCLAIMER_TEXT}</p>
          {customNote && customNote !== SAFETY_DISCLAIMER_TEXT && (
            <p className="caption-2 text-amber-900">{customNote}</p>
          )}
        </div>
      </div>
    </aside>
  );
}
