import { Camera, FileUp, History, UserCog } from 'lucide-react';
import { Link } from 'react-router-dom';

export function QuickActions() {
  const actions = [
    {
      title: 'Upload PDF or photo',
      description: 'Analyze a blood report or written radiology report.',
      to: '/upload',
      icon: FileUp,
    },
    {
      title: 'Scan medicine strip',
      description: 'Capture packaging with your camera for ingredient details.',
      to: '/upload?category=MEDICINE_PACKAGING',
      icon: Camera,
    },
    {
      title: 'Browse report history',
      description: 'Search, review, or delete your saved analyses.',
      to: '/history',
      icon: History,
    },
    {
      title: 'Accessibility settings',
      description: 'Enable large text, high contrast, or voice options.',
      to: '/profile',
      icon: UserCog,
    },
  ];

  return (
    <section aria-label="Quick actions" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {actions.map((act) => {
        const Icon = act.icon;
        return (
          <Link
            key={act.title}
            to={act.to}
            className="rounded-2xl border border-[var(--ml-border)] bg-[var(--ml-bg-card)] p-4 space-y-2 transition-colors duration-300 ease-medilens hover:bg-[var(--ml-bg-subtle)]"
          >
            <Icon className="h-5 w-5 text-teal-700" aria-hidden="true" />
            <p className="body-4 font-semibold">{act.title}</p>
            <p className="caption-2 ml-text-secondary">{act.description}</p>
          </Link>
        );
      })}
    </section>
  );
}
