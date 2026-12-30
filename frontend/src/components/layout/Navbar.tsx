import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, Stethoscope, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';

export function Navbar() {
  const { user } = useAuth();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const isHeroTop = location.pathname === '/' && !scrolled && !mobileOpen;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let rafId = 0;

    const update = () => {
      rafId = 0;
      setScrolled(window.scrollY > 36);
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [location.pathname]);

  const navLinks = [
    { label: 'How it works', to: '/#how-it-works' },
    { label: 'Features', to: '/#features' },
    { label: 'Privacy', to: '/privacy' },
    { label: 'Disclaimer', to: '/disclaimer' },
  ];

  const isActive = (to: string) =>
    to.startsWith('/#')
      ? location.pathname === '/' && location.hash === to.slice(1)
      : location.pathname === to;

  return (
    <header className="fixed inset-x-0 top-3 z-50 px-4">
      <nav
        aria-label="Primary navigation"
        className={`mx-auto flex max-w-6xl items-center justify-between gap-4 rounded-2xl border px-4 py-2 backdrop-blur-md transition-all duration-500 ease-medilens ${
          isHeroTop
            ? 'border-white/15 bg-[#10213B]/75 text-white shadow-[0_12px_32px_-12px_rgba(16,33,59,0.55)]'
            : 'border-[var(--ml-border)] bg-[var(--ml-bg-card)]/92 text-[var(--ml-text-primary)] shadow-sm'
        }`}
      >
        <Link
          to="/"
          className="inline-flex items-center gap-2 rounded-lg px-2 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D8B52F]"
        >
          <span
            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors duration-300 ease-medilens ${
              isHeroTop ? 'bg-[#D8B52F] text-[#10213B]' : 'bg-[#102A52] text-[#D8B52F]'
            }`}
          >
            <Stethoscope className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="title-3 font-semibold tracking-tight">MediLens</span>
        </Link>

        <div className="hidden items-center gap-4 md:flex">
          {navLinks.map((item) => {
            const active = isActive(item.to);
            return item.to.startsWith('/#') && location.pathname === '/' ? (
              <a
                key={item.to}
                href={item.to.slice(1)}
                className={`body-5 rounded-lg px-2 py-1 transition-colors duration-300 ease-medilens focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D8B52F] ${
                  isHeroTop
                    ? active
                      ? 'text-[#D8B52F] font-semibold'
                      : 'text-slate-200 hover:text-[#D8B52F]'
                    : active
                      ? 'text-[#102A52] font-semibold'
                      : 'ml-text-secondary hover:text-[#102A52]'
                }`}
              >
                {item.label}
              </a>
            ) : (
              <Link
                key={item.to}
                to={item.to}
                className={`body-5 rounded-lg px-2 py-1 transition-colors duration-300 ease-medilens focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D8B52F] ${
                  isHeroTop
                    ? active
                      ? 'text-[#D8B52F] font-semibold'
                      : 'text-slate-200 hover:text-[#D8B52F]'
                    : active
                      ? 'text-[#102A52] font-semibold'
                      : 'ml-text-secondary hover:text-[#102A52]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </div>

        <div className="hidden items-center gap-3 md:flex">
          {user ? (
            <Link to="/dashboard" className="ml-btn-gold button-sm">
              Open Dashboard
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className={`button-sm rounded-lg px-3 py-2 transition-colors duration-300 ease-medilens focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D8B52F] ${
                  isHeroTop
                    ? 'text-white hover:bg-white/10'
                    : isActive('/login')
                      ? 'bg-[var(--ml-bg-elevated)] text-[var(--ml-text-primary)]'
                      : 'text-[var(--ml-text-primary)] hover:bg-[var(--ml-bg-elevated)]'
                }`}
              >
                Sign in
              </Link>
              <Link to="/register" className="ml-btn-gold button-sm">
                Get Started
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border transition-transform duration-300 ease-medilens active:scale-[0.98] md:hidden ${
            isHeroTop
              ? 'border-white/20 bg-white/10 text-white'
              : 'border-[var(--ml-border)] bg-[var(--ml-bg-card)] text-[var(--ml-text-primary)]'
          }`}
        >
          {mobileOpen ? (
            <X className="h-5 w-5 transition-transform duration-300 ease-medilens" />
          ) : (
            <Menu className="h-5 w-5 transition-transform duration-300 ease-medilens" />
          )}
        </button>
      </nav>

      {/* Full height mobile menu drawer with staggered entrance */}
      {mobileOpen && (
        <div
          role="dialog"
          aria-label="Mobile menu"
          className="fixed inset-0 top-0 z-40 flex flex-col justify-between bg-[#10213B]/95 p-6 pt-24 text-white backdrop-blur-lg md:hidden"
        >
          <div className="flex flex-col gap-3">
            {[
              { label: 'Home', to: '/' },
              ...navLinks,
              ...(user
                ? [{ label: 'Dashboard', to: '/dashboard' }]
                : [
                    { label: 'Sign in', to: '/login' },
                    { label: 'Get Started', to: '/register' },
                  ]),
            ].map((item, idx) => {
              const itemClass =
                'heading-5 rounded-xl border border-white/15 bg-[#1C3B68]/45 px-4 py-3 text-white transition-all duration-500 ease-medilens hover:border-[#D8B52F]/60';
              const style = {
                transitionDelay: `${Math.min(idx * 60, 360)}ms`,
              };
              return item.to.startsWith('/#') && location.pathname === '/' ? (
                <a
                  key={item.to}
                  href={item.to.slice(1)}
                  onClick={() => setMobileOpen(false)}
                  style={style}
                  className={itemClass}
                >
                  {item.label}
                </a>
              ) : (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  style={style}
                  className={itemClass}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="w-full rounded-xl border border-white/25 bg-white/10 px-4 py-3 button-md text-white transition-colors duration-300 ease-medilens hover:bg-white/15"
          >
            Close menu
          </button>
        </div>
      )}
    </header>
  );
}
