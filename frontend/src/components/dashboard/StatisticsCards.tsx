import { FileText, Pill, ScanLine } from 'lucide-react';

export function StatisticsCards({
  counts,
}: {
  counts: { lab: number; imaging: number; medicine: number };
}) {
  const cards = [
    {
      label: 'Laboratory reports',
      value: counts.lab,
      icon: FileText,
      hint: 'Blood, glucose, thyroid, lipid, and organ panels',
    },
    {
      label: 'Imaging reports',
      value: counts.imaging,
      icon: ScanLine,
      hint: 'Written X-ray, CT, MRI, and ultrasound explanations',
    },
    {
      label: 'Medicine analyses',
      value: counts.medicine,
      icon: Pill,
      hint: 'Recognized medicine labels and prescriptions',
    },
  ];

  return (
    <section aria-label="Saved report statistics" className="grid gap-4 sm:grid-cols-3">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.label}
            className="rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-card)] p-5 space-y-2"
          >
            <div className="flex items-center justify-between">
              <span className="body-5 ml-text-secondary">{card.label}</span>
              <Icon className="h-5 w-5 text-teal-700" aria-hidden="true" />
            </div>
            <p className="font-mono heading-3 font-semibold">{card.value}</p>
            <p className="caption-5 ml-text-muted">{card.hint}</p>
          </div>
        );
      })}
    </section>
  );
}
