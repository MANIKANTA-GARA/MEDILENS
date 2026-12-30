export function LoadingScreen({ label = 'Loading clinical workspace' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-label={label}
      className="mx-auto w-full max-w-5xl space-y-6 p-6"
    >
      <div className="h-8 w-56 animate-pulse rounded-lg bg-[var(--ml-bg-elevated)]" />
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="h-28 animate-pulse rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-elevated)]" />
        <div className="h-28 animate-pulse rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-elevated)]" />
        <div className="h-28 animate-pulse rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-elevated)]" />
      </div>
      <div className="h-64 animate-pulse rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-elevated)]" />
    </div>
  );
}
