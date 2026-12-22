import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { usePreferences } from '../../lib/preferences.js';

interface HeaderProps {
  mobileMenuOpen: boolean;
  onToggleMobileMenu: () => void;
  onCloseMobileMenu: () => void;
}

export function Header({
  mobileMenuOpen,
  onToggleMobileMenu,
  onCloseMobileMenu,
}: HeaderProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { reducedMotion } = usePreferences();

  const handleScheduleJump = () => {
    onCloseMobileMenu();
    if (location.pathname === '/') {
      const target = document.getElementById('programacion');
      if (target) {
        const prefersReduced =
          reducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        target.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' });
        return;
      }
    }
    navigate('/#programacion');
  };

  return (
    <header className="no-print sticky top-0 z-40 border-b border-[var(--on-dark-border)] bg-[var(--carbon)]">
      <div className="mx-auto flex h-16 md:h-[76px] max-w-[1440px] items-center justify-between gap-4 px-5 sm:px-8 lg:px-12">
        {/* Brand identity */}
        <Link
          to="/"
          onClick={onCloseMobileMenu}
          className="inline-flex items-center gap-3.5 min-h-[44px] group shrink-0"
        >
          <span className="font-display text-[26px] sm:text-[30px] leading-none tracking-[-0.03em] text-[var(--paper)] transition-colors group-hover:text-white">
            PALCO<span className="text-[var(--vermilion)]">.</span>
          </span>
          <span
            aria-hidden="true"
            className="hidden sm:inline-block h-5 w-px bg-[var(--on-dark-border)]"
          />
          <span className="hidden sm:inline-block font-mono-tabular text-[11px] uppercase tracking-[0.16em] text-[var(--on-dark-muted)]">
            CINEMA · COSTA RICA
          </span>
        </Link>

        {/* Desktop navigation + primary ticket access */}
        <div className="hidden md:flex items-center gap-8">
          <nav aria-label="Navegación principal" className="flex items-center gap-7">
            <NavLink to="/" end className="min-h-[44px] inline-flex items-center">
              {({ isActive }) => (
                <span
                  data-active={isActive ? 'true' : 'false'}
                  className={`palco-nav-link inline-flex items-center gap-2 py-1 text-[15px] font-medium transition-colors ${
                    isActive
                      ? 'text-[var(--paper)]'
                      : 'text-[var(--on-dark-secondary)] hover:text-[var(--paper)]'
                  }`}
                >
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-[var(--vermilion)]"
                    />
                  )}
                  Cartelera
                </span>
              )}
            </NavLink>

            <NavLink to="/entrada" className="min-h-[44px] inline-flex items-center">
              {({ isActive }) => (
                <span
                  data-active={isActive ? 'true' : 'false'}
                  className={`palco-nav-link inline-flex items-center gap-2 py-1 text-[15px] font-medium transition-colors ${
                    isActive
                      ? 'text-[var(--paper)]'
                      : 'text-[var(--on-dark-secondary)] hover:text-[var(--paper)]'
                  }`}
                >
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-[var(--vermilion)]"
                    />
                  )}
                  Mis entradas
                </span>
              )}
            </NavLink>
          </nav>

          <button
            type="button"
            onClick={handleScheduleJump}
            className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-[var(--radius-sm)] bg-[var(--vermilion)] hover:bg-[var(--vermilion-hover)] text-[#FAF8F4] text-[14px] font-bold tracking-[0.04em] uppercase transition-colors cursor-pointer"
          >
            Comprar entradas
          </button>
        </div>

        {/* Mobile actions */}
        <div className="flex md:hidden items-center gap-2">
          <button
            type="button"
            onClick={handleScheduleJump}
            className="inline-flex items-center justify-center min-h-[44px] px-3.5 rounded-[var(--radius-sm)] bg-[var(--vermilion)] text-[#FAF8F4] text-[12px] font-bold tracking-[0.05em] uppercase cursor-pointer"
          >
            Horarios
          </button>

          <button
            type="button"
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-nav-panel"
            aria-label={mobileMenuOpen ? 'Cerrar menú' : 'Abrir menú de navegación'}
            onClick={onToggleMobileMenu}
            className="inline-flex items-center justify-center h-11 w-11 rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--elevated)] text-[var(--paper)] hover:border-[var(--vermilion)] transition-colors cursor-pointer"
          >
            {mobileMenuOpen ? (
              <svg
                width="20"
                height="20"
                viewBox="0 0 20 20"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M4.5 4.5L15.5 15.5M15.5 4.5L4.5 15.5"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="square"
                />
              </svg>
            ) : (
              <svg
                width="20"
                height="20"
                viewBox="0 0 20 20"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M3 5.5H17M3 10H17M3 14.5H17"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="square"
                />
              </svg>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
