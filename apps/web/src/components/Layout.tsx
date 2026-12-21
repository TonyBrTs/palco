import { useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { usePreferences } from '../lib/preferences.js';

interface LayoutProps {
  children: ReactNode;
  wide?: boolean;
  flushTop?: boolean;
}

function PalcoMark() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        x="1.5"
        y="4"
        width="25"
        height="20"
        rx="4"
        stroke="var(--accent-gold)"
        strokeWidth="1.5"
      />
      <path
        d="M6.5 10.5C10.5 8.8 17.5 8.8 21.5 10.5"
        stroke="var(--accent-gold)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx="9.5" cy="17.5" r="1.6" fill="var(--accent-gold)" />
      <circle cx="14" cy="17.5" r="1.6" fill="var(--accent-gold)" />
      <circle cx="18.5" cy="17.5" r="1.6" fill="var(--accent-gold)" />
    </svg>
  );
}

export function Layout({ children, wide = false, flushTop = false }: LayoutProps) {
  const { reducedMotion, toggleReducedMotion } = usePreferences();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `inline-flex items-center min-h-[44px] px-3.5 rounded-[var(--radius-md)] text-[15px] font-medium transition-colors ${
      isActive
        ? 'text-[var(--accent-gold)] bg-[var(--surface-1)] border border-[var(--border-subtle)]'
        : 'text-[var(--text-secondary)] border border-transparent hover:text-[var(--text-primary)] hover:bg-[var(--surface-1)]/60'
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-base)] text-[var(--text-primary)]">
      <a href="#main-content" className="skip-link">
        Saltar al contenido principal
      </a>

      <header className="no-print sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[#0c0d11]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 h-[72px]">
          <Link
            to="/"
            onClick={() => setMobileMenuOpen(false)}
            className="inline-flex items-center gap-3 py-2 group"
          >
            <PalcoMark />
            <div className="flex items-baseline gap-2.5">
              <span className="font-display text-2xl font-semibold tracking-[0.08em] text-[var(--text-primary)] group-hover:text-[var(--accent-gold)] transition-colors">
                PALCO
              </span>
              <span className="hidden sm:inline font-mono-tabular text-xs uppercase tracking-[0.14em] text-[var(--text-muted)]">
                Cine · CR
              </span>
            </div>
          </Link>

          {/* Desktop navigation */}
          <nav aria-label="Navegación principal" className="hidden md:flex items-center gap-2">
            <NavLink to="/" end className={navLinkClass}>
              Cartelera
            </NavLink>
            <NavLink to="/entrada" className={navLinkClass}>
              Mis entradas
            </NavLink>
            <span aria-hidden="true" className="mx-1.5 h-5 w-px bg-[var(--border-subtle)]" />
            <button
              type="button"
              aria-pressed={reducedMotion}
              onClick={toggleReducedMotion}
              className={`inline-flex items-center gap-2 min-h-[44px] px-3 rounded-[var(--radius-md)] border text-sm transition-colors cursor-pointer ${
                reducedMotion
                  ? 'border-[var(--accent-gold-border)] bg-[var(--accent-gold-muted)] text-[var(--accent-gold)]'
                  : 'border-[var(--border-subtle)] bg-[var(--surface-1)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
              }`}
              title="Activar o desactivar animaciones reducidas"
            >
              <span>{reducedMotion ? 'Animación reducida' : 'Reducir animaciones'}</span>
            </button>
          </nav>

          {/* Mobile menu trigger */}
          <button
            type="button"
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-nav-panel"
            aria-label={mobileMenuOpen ? 'Cerrar menú' : 'Abrir menú de navegación'}
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="md:hidden inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-1)] text-sm font-medium text-[var(--text-primary)] cursor-pointer"
          >
            {mobileMenuOpen ? '✕' : 'Menú'}
          </button>
        </div>

        {/* Mobile slide-down navigation */}
        {mobileMenuOpen && (
          <div
            id="mobile-nav-panel"
            className="md:hidden border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-4 space-y-2"
          >
            <nav aria-label="Navegación móvil" className="flex flex-col gap-1.5">
              <NavLink
                to="/"
                end
                onClick={() => setMobileMenuOpen(false)}
                className={navLinkClass}
              >
                Cartelera
              </NavLink>
              <NavLink
                to="/entrada"
                onClick={() => setMobileMenuOpen(false)}
                className={navLinkClass}
              >
                Mis entradas
              </NavLink>
              <button
                type="button"
                aria-pressed={reducedMotion}
                onClick={toggleReducedMotion}
                className={`mt-2 inline-flex items-center justify-between min-h-[44px] px-3.5 rounded-[var(--radius-md)] border text-sm font-medium cursor-pointer ${
                  reducedMotion
                    ? 'border-[var(--accent-gold-border)] bg-[var(--accent-gold-muted)] text-[var(--accent-gold)]'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-1)] text-[var(--text-secondary)]'
                }`}
              >
                <span>Reducir animaciones</span>
                <span className="font-mono-tabular text-xs uppercase">
                  {reducedMotion ? 'Activo' : 'Normal'}
                </span>
              </button>
            </nav>
          </div>
        )}
      </header>

      <main
        id="main-content"
        className={`flex-1 w-full mx-auto px-4 sm:px-6 ${
          flushTop ? 'pt-0 pb-10 sm:pb-14' : 'py-6 sm:py-10'
        } ${wide ? 'max-w-[1440px]' : 'max-w-7xl'}`}
      >
        {children}
      </main>

      <footer className="no-print border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)] mt-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8 flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5">
              <PalcoMark />
              <span className="font-display text-lg font-semibold tracking-[0.08em] text-[var(--text-primary)]">
                PALCO
              </span>
            </div>
            <p className="text-sm text-[var(--text-secondary)] max-w-md">
              Cartelera digital y selección de asientos en sala 3D. Precios en colones costarricenses (₡) y horarios oficiales de Costa Rica.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-sm">
            <Link
              to="/"
              className="text-[var(--text-secondary)] hover:text-[var(--accent-gold)] transition-colors py-1"
            >
              Cartelera
            </Link>
            <Link
              to="/entrada"
              className="text-[var(--text-secondary)] hover:text-[var(--accent-gold)] transition-colors py-1"
            >
              Mis entradas
            </Link>
            <button
              type="button"
              onClick={toggleReducedMotion}
              className="text-[var(--text-secondary)] hover:text-[var(--accent-gold)] transition-colors py-1 cursor-pointer"
            >
              {reducedMotion ? 'Activar animaciones' : 'Reducir animaciones'}
            </button>
            <span className="font-mono-tabular text-xs text-[var(--text-muted)] border-l border-[var(--border-subtle)] pl-4">
              CRC (₡) · UTC-6
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
