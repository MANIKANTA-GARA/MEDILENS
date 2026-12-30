import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { FontSizeControl } from '../accessibility/FontSizeControl';
import { HighContrastToggle } from '../accessibility/HighContrastToggle';
import { Sidebar } from './Sidebar';

export function DashboardLayout({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className="min-h-screen ml-surface-base">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-teal-700 focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to main content
      </a>

      <div className="flex min-h-screen">
        <div className="hidden w-64 shrink-0 lg:block">
          <div className="sticky top-0 h-screen">
            <Sidebar />
          </div>
        </div>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 border-b border-[var(--ml-border)] bg-[var(--ml-bg-base)]/95 px-4 py-3 backdrop-blur-md sm:px-6">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  aria-label="Open navigation drawer"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--ml-border)] bg-[var(--ml-bg-card)] lg:hidden"
                >
                  <Menu className="h-5 w-5" />
                </button>
                <div>
                  <h1 className="heading-6 font-semibold">{title}</h1>
                  {subtitle && <p className="caption-2 ml-text-secondary">{subtitle}</p>}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <FontSizeControl />
                <HighContrastToggle />
                {actions}
              </div>
            </div>
          </header>

          <main id="main-content" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
            {children}
          </main>
        </div>
      </div>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50"
            aria-hidden="true"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative z-10 h-full w-72 max-w-[85vw]">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close navigation drawer"
              className="absolute right-3 top-3 rounded-lg border border-[var(--ml-border)] bg-[var(--ml-bg-card)] p-2"
            >
              <X className="h-4 w-4" />
            </button>
            <Sidebar onNavigate={() => setDrawerOpen(false)} />
          </div>
        </div>
      )}
    </div>
  );
}
