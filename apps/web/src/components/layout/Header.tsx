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
      <div className="mx-auto flex h-16 md:h-[76px] max-w-[1440px] items-center justify-between gap-3 sm:gap-4 px-4 sm:px-8 lg:px-12">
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
            className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-[var(--radius-sm)] bg-[var(--vermilion)] hover:bg-[var(--vermilion-hover)] text-white text-[14px] font-bold tracking-[0.04em] uppercase transition-colors cursor-pointer"
          >
            Comprar entradas
          </button>
        </div>

        <div className="flex md:hidden items-center gap-2">
          <button
            type="button"
            onClick={handleScheduleJump}
            className="inline-flex items-center justify-center min-h-[44px] px-3 rounded-[var(--radius-sm)] bg-[var(--vermilion)] hover:bg-[var(--vermilion-hover)] active:scale-[0.98] text-white text-[12px] font-bold tracking-[0.05em] uppercase transition-all cursor-pointer"
          >
            Horarios
          </button>

          <button
            type="button"
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-nav-panel"
            aria-label={mobileMenuOpen ? 'Cerrar menú' : 'Abrir menú de navegación'}
            onClick={onToggleMobileMenu}
            className={`inline-flex items-center justify-center h-11 w-11 rounded-[var(--radius-sm)] border transition-colors cursor-pointer ${
              mobileMenuOpen
                ? 'border-[var(--vermilion)] bg-[var(--elevated)] text-[var(--paper)]'
                : 'border-[var(--on-dark-border-strong)] bg-[var(--elevated)] text-[var(--paper)] hover:border-[var(--vermilion)]'
            }`}
          >
            <span className="relative flex h-4 w-5 flex-col items-center justify-center" aria-hidden="true">
              <span
                className={`absolute h-[1.75px] w-5 bg-current transition-transform duration-200 ${
                  mobileMenuOpen ? 'translate-y-0 rotate-45' : '-translate-y-[5.5px]'
                }`}
              />
              <span
                className={`h-[1.75px] w-5 bg-current transition-opacity duration-150 ${
                  mobileMenuOpen ? 'opacity-0' : 'opacity-100'
                }`}
              />
              <span
                className={`absolute h-[1.75px] w-5 bg-current transition-transform duration-200 ${
                  mobileMenuOpen ? 'translate-y-0 -rotate-45' : 'translate-y-[5.5px]'
                }`}
              />
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
