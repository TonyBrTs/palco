import type { ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';

interface LayoutProps {
  children: ReactNode;
  wide?: boolean;
}

export function Layout({ children, wide = false }: LayoutProps) {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-base)] text-[var(--text-primary)]">
      <header className="no-print sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[#0f0f11]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 sm:px-6 h-16">
          <Link
            to="/"
            className="font-display text-2xl font-semibold tracking-[0.08em] text-[var(--text-primary)] hover:text-[var(--accent-gold)] transition-colors py-2"
          >
            PALCO
          </Link>

          <nav aria-label="Navegación principal" className="flex items-center gap-2 sm:gap-4">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `inline-flex items-center min-h-[44px] px-3 rounded-md text-sm font-medium transition-colors ${
                  isActive
                    ? 'text-[var(--accent-gold)] bg-[var(--surface-1)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`
              }
            >
              Cartelera
            </NavLink>
            <NavLink
              to="/entrada"
              className={({ isActive }) =>
                `inline-flex items-center min-h-[44px] px-3 rounded-md text-sm font-medium transition-colors ${
                  isActive
                    ? 'text-[var(--accent-gold)] bg-[var(--surface-1)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`
              }
            >
              Buscar entrada
            </NavLink>
          </nav>
        </div>
      </header>

      <main className={`flex-1 w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 ${wide ? 'max-w-[1440px]' : 'max-w-7xl'}`}>
        {children}
      </main>

      <footer className="no-print border-t border-[var(--border-subtle)] py-5 mt-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
          <span>Palco · Selección de campos en 3D</span>
          <span className="font-mono-tabular">Precios en colones (CRC) · Modo de prueba Fase 1</span>
        </div>
      </footer>
    </div>
  );
}
