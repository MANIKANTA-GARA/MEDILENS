import type { LabStatus, SupportedLanguage } from '../../schemas/medical.schemas';
import { localizedStatusLabel } from '../../utils/labels';

const STATUS_STYLE_MAP: Record<LabStatus, string> = {
  NORMAL: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  HIGH: 'border-red-300 bg-red-50 text-red-900',
  LOW: 'border-amber-300 bg-amber-50 text-amber-950',
  OUT_OF_RANGE: 'border-red-300 bg-red-50 text-red-900',
  UNKNOWN: 'border-slate-300 bg-slate-100 text-slate-800',
  NEEDS_REVIEW: 'border-amber-300 bg-amber-50 text-amber-950',
};

export function StatusIndicator({
  status,
  language = 'en',
}: {
  status: LabStatus | string;
  language?: SupportedLanguage;
}) {
  const key = (status in STATUS_STYLE_MAP ? status : 'UNKNOWN') as LabStatus;
  const classes = STATUS_STYLE_MAP[key];

  return (
    <span
      lang={language}
      className={`inline-flex items-center rounded-lg border px-2 py-0.5 font-mono caption-3 ${classes}`}
    >
      {localizedStatusLabel(key, language)}
    </span>
  );
}
