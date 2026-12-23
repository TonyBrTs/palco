import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { usePreferences } from '../../lib/preferences.js';

const HALL_DIRECTORY = [
  {
    code: 'SALA 01',
    name: 'Estándar',
    spec: '2D y 3D · Fila VIP en cuero',
  },
  {
    code: 'SALA 02',
    name: 'Gran Formato',
    spec: 'IMAX y 3D · Proyección ampliada',
  },
  {
    code: 'SALA 03',
    name: 'Estadio XL',
    spec: '245 butacas · Silla de ruedas y acompañante',
  },
] as const;

export function Footer() {
  const { reducedMotion, toggleReducedMotion } = usePreferences();
  const location = useLocation();
  const navigate = useNavigate();
  const [quickCode, setQuickCode] = useState('');

  const scrollToSection = (sectionId: string) => {
    const prefersReduced =
      reducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const behavior: ScrollBehavior = prefersReduced ? 'auto' : 'smooth';

    if (location.pathname === '/') {
      const target = document.getElementById(sectionId);
      if (target) {
        target.scrollIntoView({ behavior, block: 'start' });
        return;
      }
    }
    navigate(`/#${sectionId}`);
  };

  const handleScrollTop = () => {
    const prefersReduced =
      reducedMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' });
  };

  const handleQuickLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = quickCode.trim().toUpperCase();
    if (cleaned) {
      navigate(`/entrada?code=${encodeURIComponent(cleaned)}`);
      setQuickCode('');
      return;
    }
    navigate('/entrada');
  };

  return (
    <footer className="no-print border-t border-[var(--on-dark-border-strong)] bg-[var(--carbon)] text-[var(--paper)]">
      {/* Top editorial band: brand identity + quick ticket lookup */}
      <div className="border-b border-[var(--on-dark-border)]">
        <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12 py-12 sm:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-end">
            <div className="lg:col-span-7 space-y-4">
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <Link
                  to="/"
                  className="font-display text-[40px] sm:text-[52px] leading-none tracking-[-0.03em] text-[var(--paper)] hover:text-white transition-colors"
                >
                  PALCO<span className="text-[var(--vermilion)]">.</span>
                </Link>
                <span className="font-mono-tabular text-[11px] uppercase tracking-[0.16em] text-[var(--on-dark-muted)]">
                  CINEMA · COSTA RICA
                </span>
              </div>
              <p className="text-[16px] sm:text-[18px] text-[var(--on-dark-secondary)] max-w-xl leading-relaxed">
                El cine se vive antes de entrar. Recorre cada sala en 3D, elige tu perspectiva real y recibe tu entrada digital con código QR.
              </p>
            </div>

            {/* Functional quick lookup form leading directly to /entrada */}
            <form
              onSubmit={handleQuickLookup}
              className="lg:col-span-5 rounded-[var(--radius-sm)] border border-[var(--on-dark-border)] bg-[var(--elevated)] p-4 sm:p-5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="footer-ticket-code"
                  className="font-mono-tabular text-[11px] uppercase tracking-[0.14em] text-[var(--paper)]"
                >
                  Recuperar entrada
                </label>
                <span className="font-mono-tabular text-[11px] text-[var(--on-dark-muted)]">
                  Código PLC
                </span>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="footer-ticket-code"
                  type="text"
                  value={quickCode}
                  onChange={(e) => setQuickCode(e.target.value)}
                  placeholder="Ej. PLC-7K3M9Q"
                  aria-label="Código de reserva"
                  className="flex-1 min-h-[44px] rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[var(--carbon)] px-3.5 font-mono-tabular text-[14px] uppercase text-[var(--paper)] placeholder:text-[var(--on-dark-muted)]"
                />
                <button
                  type="submit"
                  className="btn-primary w-full sm:w-auto text-[12px] uppercase tracking-[0.06em] whitespace-nowrap"
                >
                  Buscar entrada
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* Main asymmetric editorial directory (3 distinct content blocks) */}
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12 py-12 sm:py-16">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 lg:gap-12">
          {/* Block 1: Real site navigation (3 cols) */}
          <div className="md:col-span-3 space-y-4">
            <h2 className="font-mono-tabular text-[11px] uppercase tracking-[0.16em] text-[var(--vermilion-on-dark)]">
              Navegación
            </h2>
            <nav aria-label="Navegación de pie de página" className="flex flex-col">
              <Link
                to="/"
                className="inline-flex items-center min-h-[44px] text-[15px] text-[var(--paper)] hover:text-[var(--vermilion)] transition-colors w-fit"
              >
                Cartelera
              </Link>
              <button
                type="button"
                onClick={() => scrollToSection('programacion')}
                className="inline-flex items-center min-h-[44px] text-[15px] text-[var(--paper)] hover:text-[var(--vermilion)] transition-colors w-fit cursor-pointer text-left"
              >
                Programación y horarios
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('experiencia')}
                className="inline-flex items-center min-h-[44px] text-[15px] text-[var(--paper)] hover:text-[var(--vermilion)] transition-colors w-fit cursor-pointer text-left"
              >
                La experiencia PALCO
              </button>
              <Link
                to="/entrada"
                className="inline-flex items-center min-h-[44px] text-[15px] text-[var(--paper)] hover:text-[var(--vermilion)] transition-colors w-fit"
              >
                Mis entradas
              </Link>
              <Link
                to="/admin"
                className="inline-flex items-center min-h-[44px] text-[15px] text-[var(--on-dark-secondary)] hover:text-[var(--vermilion)] transition-colors w-fit"
              >
                Panel de administración
              </Link>
            </nav>
          </div>

          {/* Block 2: Real halls directory (5 cols) */}
          <div className="md:col-span-5 space-y-4">
            <h2 className="font-mono-tabular text-[11px] uppercase tracking-[0.16em] text-[var(--vermilion-on-dark)]">
              Nuestras salas
            </h2>
            <ul className="divide-y divide-[var(--on-dark-border)] border-y border-[var(--on-dark-border)]">
              {HALL_DIRECTORY.map((hall) => (
                <li
                  key={hall.code}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 sm:gap-4"
                >
                  <div className="flex items-baseline gap-2.5">
                    <span className="font-mono-tabular text-[11px] text-[var(--on-dark-muted)]">
                      {hall.code}
                    </span>
                    <span className="text-[15px] font-semibold text-[var(--paper)]">
                      {hall.name}
                    </span>
                  </div>
                  <span className="text-[13px] text-[var(--on-dark-secondary)] sm:text-right">
                    {hall.spec}
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-[13px] text-[var(--on-dark-secondary)] leading-relaxed">
              Todas las funciones muestran disponibilidad en vivo mediante actualización automática y vista previa de butaca en 3D o mapa 2D.
            </p>
          </div>

          <div className="md:col-span-4 space-y-4">
            <h2 className="font-mono-tabular text-[11px] uppercase tracking-[0.16em] text-[var(--vermilion-on-dark)]">
              Tarifas y acceso
            </h2>
            <dl className="space-y-2.5 text-[14px]">
              <div className="flex items-center justify-between gap-3 border-b border-[var(--on-dark-border)] pb-2.5">
                <dt className="text-[var(--on-dark-secondary)]">Niños y adultos mayores</dt>
                <dd className="font-mono-tabular text-[var(--paper)]">20% descuento</dd>
              </div>
              <div className="flex items-center justify-between gap-3 border-b border-[var(--on-dark-border)] pb-2.5">
                <dt className="text-[var(--on-dark-secondary)]">Formatos</dt>
                <dd className="font-mono-tabular text-[var(--paper)]">2D · 3D · IMAX</dd>
              </div>
              <div className="flex items-center justify-between gap-3 border-b border-[var(--on-dark-border)] pb-2.5">
                <dt className="text-[var(--on-dark-secondary)]">Ingreso a sala</dt>
                <dd className="font-mono-tabular text-[var(--paper)]">Boleto digital QR</dd>
              </div>
              <div className="flex items-center justify-between gap-3 border-b border-[var(--on-dark-border)] pb-2.5">
                <dt className="text-[var(--on-dark-secondary)]">Moneda y hora</dt>
                <dd className="font-mono-tabular text-[var(--paper)]">CRC (₡) · UTC-6</dd>
              </div>
            </dl>

            <div className="pt-1 flex flex-col sm:flex-row md:flex-col gap-2.5">
              <button
                type="button"
                aria-pressed={reducedMotion}
                onClick={toggleReducedMotion}
                className={`w-full inline-flex items-center justify-between gap-4 min-h-[44px] px-4 rounded-[var(--radius-sm)] border text-[13px] font-medium transition-colors cursor-pointer ${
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

              <button
                type="button"
                onClick={handleScrollTop}
                className="w-full inline-flex items-center justify-between gap-4 min-h-[44px] px-4 rounded-[var(--radius-sm)] border border-[var(--on-dark-border)] bg-transparent text-[13px] font-medium text-[var(--on-dark-secondary)] hover:text-[var(--paper)] hover:border-[var(--on-dark-border-strong)] transition-colors cursor-pointer"
              >
                <span>Volver arriba</span>
                <span aria-hidden="true" className="font-mono-tabular text-[12px]">
                  ↑
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Bottom colophon */}
        <div className="mt-12 pt-6 border-t border-[var(--on-dark-border)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-[12px] text-[var(--on-dark-secondary)]">
          <p className="font-mono-tabular">
            © {new Date().getFullYear()} PALCO · The Cinema Edit
          </p>
          <p>Precios en colones costarricenses (₡). Horarios en hora local de Costa Rica.</p>
        </div>
      </div>
    </footer>
  );
}
