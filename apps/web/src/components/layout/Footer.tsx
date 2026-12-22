import { Link, useLocation, useNavigate } from 'react-router-dom';
import { usePreferences } from '../../lib/preferences.js';

export function Footer() {
  const { reducedMotion, toggleReducedMotion } = usePreferences();
  const location = useLocation();
  const navigate = useNavigate();

  const handleScheduleJump = () => {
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
    <footer className="no-print border-t border-[var(--on-dark-border)] bg-[var(--carbon)] text-[var(--paper)]">
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12 py-12 sm:py-16">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-10 lg:gap-12">
          {/* Column 1: Brand & manifesto */}
          <div className="space-y-4">
            <div className="flex flex-col gap-1.5">
              <Link
                to="/"
                className="font-display text-[32px] leading-none tracking-[-0.03em] text-[var(--paper)] w-fit"
              >
                PALCO<span className="text-[var(--vermilion)]">.</span>
              </Link>
              <span className="font-mono-tabular text-[11px] uppercase tracking-[0.16em] text-[var(--on-dark-muted)]">
                CINEMA · COSTA RICA
              </span>
            </div>
            <p className="text-[15px] text-[var(--on-dark-secondary)] max-w-xs leading-relaxed">
              El cine se vive antes de entrar.
            </p>
          </div>

          {/* Column 2: Exploration links */}
          <div className="space-y-3.5">
            <h2 className="font-mono-tabular text-[11px] uppercase tracking-[0.16em] text-[var(--on-dark-muted)]">
              Explorar
            </h2>
            <nav aria-label="Navegación de pie de página" className="flex flex-col gap-1">
              <Link
                to="/"
                className="inline-flex items-center min-h-[44px] text-[15px] text-[var(--paper)] hover:text-[var(--vermilion)] transition-colors w-fit"
              >
                Cartelera
              </Link>
              <button
                type="button"
                onClick={handleScheduleJump}
                className="inline-flex items-center min-h-[44px] text-[15px] text-[var(--paper)] hover:text-[var(--vermilion)] transition-colors w-fit cursor-pointer text-left"
              >
                Programación y horarios
              </button>
              <Link
                to="/entrada"
                className="inline-flex items-center min-h-[44px] text-[15px] text-[var(--paper)] hover:text-[var(--vermilion)] transition-colors w-fit"
              >
                Mis entradas
              </Link>
            </nav>
          </div>

          {/* Column 3: Operational info & accessibility control */}
          <div className="space-y-4 sm:col-span-2 lg:col-span-1">
            <h2 className="font-mono-tabular text-[11px] uppercase tracking-[0.16em] text-[var(--on-dark-muted)]">
              Información de taquilla
            </h2>
            <dl className="space-y-2 text-[14px]">
              <div className="flex items-center justify-between border-b border-[var(--on-dark-border)] pb-2">
                <dt className="text-[var(--on-dark-muted)]">Moneda</dt>
                <dd className="font-mono-tabular text-[var(--paper)]">CRC (₡)</dd>
              </div>
              <div className="flex items-center justify-between border-b border-[var(--on-dark-border)] pb-2">
                <dt className="text-[var(--on-dark-muted)]">Zona horaria</dt>
                <dd className="font-mono-tabular text-[var(--paper)]">UTC-6 · Costa Rica</dd>
              </div>
            </dl>

            <div className="pt-1">
              <button
                type="button"
                aria-pressed={reducedMotion}
                onClick={toggleReducedMotion}
                className={`inline-flex items-center justify-between gap-4 min-h-[44px] px-4 rounded-[var(--radius-sm)] border text-[13px] font-medium transition-colors cursor-pointer ${
                  reducedMotion
                    ? 'border-[var(--vermilion)] bg-[var(--vermilion)]/15 text-[var(--paper)]'
                    : 'border-[var(--on-dark-border-strong)] bg-[var(--elevated)] text-[var(--on-dark-secondary)] hover:text-[var(--paper)] hover:border-[var(--paper)]'
                }`}
              >
                <span>Reducir animaciones</span>
                <span className="font-mono-tabular text-[11px] uppercase tracking-[0.1em]">
                  {reducedMotion ? 'Activo' : 'Normal'}
                </span>
              </button>
            </div>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-[var(--on-dark-border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-[12px] text-[var(--on-dark-muted)]">
          <p className="font-mono-tabular">
            © {new Date().getFullYear()} PALCO · The Cinema Edit
          </p>
          <p>Precios en colones costarricenses (₡). Horarios en hora local de Costa Rica.</p>
        </div>
      </div>
    </footer>
  );
}
