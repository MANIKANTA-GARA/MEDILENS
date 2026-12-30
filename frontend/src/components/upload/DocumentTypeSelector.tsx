export type CategoryOption =
  | 'AUTO'
  | 'LAB_REPORT'
  | 'IMAGING_REPORT'
  | 'PRESCRIPTION'
  | 'MEDICINE_PACKAGING';

const OPTIONS: Array<{ value: CategoryOption; label: string; description: string }> = [
  {
    value: 'AUTO',
    label: 'Auto detect document',
    description: 'Let MediLens classify the document and ask you if uncertain.',
  },
  {
    value: 'LAB_REPORT',
    label: 'Laboratory report',
    description: 'Blood count, glucose, lipid, thyroid, liver, kidney, or vitamin reports.',
  },
  {
    value: 'IMAGING_REPORT',
    label: 'Written radiology report',
    description: 'Typed X-ray, CT scan, MRI, or ultrasound radiologist reports.',
  },
  {
    value: 'MEDICINE_PACKAGING',
    label: 'Medicine strip or box',
    description: 'Tablet strip, capsule pack, syrup label, or ointment packaging.',
  },
  {
    value: 'PRESCRIPTION',
    label: 'Written prescription',
    description: 'Doctor prescription listing medication names and written instructions.',
  },
];

export function DocumentTypeSelector({
  value,
  onChange,
  disabled,
}: {
  value: CategoryOption;
  onChange: (next: CategoryOption) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset className="space-y-2" disabled={disabled}>
      <legend className="body-4 font-semibold">Document category</legend>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {OPTIONS.map((option) => {
          const selected = value === option.value;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => onChange(option.value)}
              aria-pressed={selected}
              className={`rounded-xl border p-3 text-left transition-colors duration-300 ease-medilens ${
                selected
                  ? 'border-teal-700 bg-[var(--ml-accent-soft)]'
                  : 'border-[var(--ml-border)] bg-[var(--ml-bg-card)] hover:bg-[var(--ml-bg-subtle)]'
              }`}
            >
              <p className="body-4 font-semibold">{option.label}</p>
              <p className="caption-5 ml-text-secondary mt-1">{option.description}</p>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
