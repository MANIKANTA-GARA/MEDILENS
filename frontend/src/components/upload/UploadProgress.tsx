export function UploadProgress({
  progress,
  stageLabel,
}: {
  progress: number;
  stageLabel: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(progress)));

  return (
    <div className="rounded-xl border border-[var(--ml-border)] bg-[var(--ml-bg-subtle)] p-4 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="body-5 font-medium">{stageLabel}</span>
        <span className="font-mono caption-1 font-semibold">{clamped}%</span>
      </div>
      <div
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={stageLabel}
        className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--ml-bg-elevated)]"
      >
        <div
          style={{ width: `${clamped}%` }}
          className="h-full rounded-full bg-teal-700 transition-all duration-300 ease-medilens"
        />
      </div>
    </div>
  );
}
