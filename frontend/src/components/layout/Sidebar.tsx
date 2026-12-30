import { Link, useLocation } from 'react-router-dom';
import {
  FileUp,
  History,
  LayoutDashboard,
  LogOut,
  ShieldAlert,
  Stethoscope,
  UserCog,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const location = useLocation();
  const { signOut, user } = useAuth();

  const items = [
    { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
    { label: 'Upload report', to: '/upload', icon: FileUp },
    { label: 'Report history', to: '/history', icon: History },
    { label: 'Profile and access', to: '/profile', icon: UserCog },
  ];

  return (
    <aside className="flex h-full flex-col justify-between border-r border-[var(--ml-border)] bg-[var(--ml-bg-subtle)] p-4">
      <div className="space-y-6">
        <Link
          to="/dashboard"
          onClick={onNavigate}
          className="flex items-center gap-2 rounded-xl px-2 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
        >
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-teal-700 text-white">
            <Stethoscope className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="title-2 font-semibold">MediLens</span>
        </Link>

        <nav aria-label="Workspace navigation" className="space-y-1">
          {items.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={onNavigate}
                aria-current={active ? 'page' : undefined}
                className={`flex items-center gap-3 rounded-xl px-3 py-2 body-5 transition-colors duration-300 ease-medilens focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                  active
                    ? 'border border-[var(--ml-border)] bg-[var(--ml-bg-card)] font-semibold text-teal-700'
                    : 'ml-text-secondary hover:bg-[var(--ml-bg-elevated)]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="rounded-xl border border-[var(--ml-border)] bg-[var(--ml-bg-card)] p-3">
          <div className="flex items-start gap-2">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
            <p className="caption-5 ml-text-secondary">
              Educational tool only. Never a substitute for medical diagnosis or prescription care.
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-3 border-t border-[var(--ml-border)] pt-4">
        <div className="px-2">
          <p className="caption-4 ml-text-muted">Signed in as</p>
          <p className="body-5 truncate font-medium">
            {(typeof user?.user_metadata?.full_name === 'string' && user.user_metadata.full_name) ||
              (typeof user?.user_metadata?.name === 'string' && user.user_metadata.name) ||
              user?.email ||
              (user?.phone ? (user.phone.startsWith('+') ? user.phone : `+${user.phone}`) : '') ||
              'Patient'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => signOut()}
          className="ml-btn-secondary w-full justify-start button-sm"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>Sign out</span>
        </button>
      </div>
    </aside>
  );
}
