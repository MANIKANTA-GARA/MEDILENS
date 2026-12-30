import type { LabResultRow } from '../../types/api';

/** Visualizes where the patient's numeric value sits relative to the printed lower and upper bounds. */
export function RangeBar({ item }: { item: LabResultRow }) {
  const val = item.measured_value;
  const lo = item.lower_reference_value;
  const hi = item.upper_reference_value;

  if (
    val === null ||
    lo === null ||
    hi === null ||
    hi <= lo ||
    !['LOW', 'HIGH', 'NORMAL'].includes(item.status)
  ) {
    return null;
  }

  const pct = Math.min(96, Math.max(4, 25 + ((val - lo) / (hi - lo)) * 50));
  const dotColor =
    item.status === 'HIGH'
      ? 'bg-red-600'
      : item.status === 'LOW'
        ? 'bg-amber-600'
        : 'bg-emerald-600';

  return (
    <div
      className="pt-1"
      role="img"
      aria-label={`Measured value ${val} relative to printed range ${lo} to ${hi}`}
    >
      <div className="relative h-2.5 w-full rounded-full bg-[var(--ml-border)]">
        <span className="absolute inset-y-0 left-1/4 right-1/4 rounded-full bg-emerald-500/30" />
        <span
          className={`absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-sm ${dotColor}`}
          style={{ left: `${pct}%` }}
        />
      </div>
      <div className="relative mt-1 h-4 font-mono caption-5 ml-text-muted">
        <span className="absolute left-1/4 -translate-x-1/2">{lo.toLocaleString('en-IN')}</span>
        <span className="absolute left-3/4 -translate-x-1/2">{hi.toLocaleString('en-IN')}</span>
      </div>
    </div>
  );
}
