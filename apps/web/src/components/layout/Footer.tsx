import { Link, useLocation, useNavigate } from 'react-router-dom';
import { usePreferences } from '../../lib/preferences.js';

export function Footer() {
  const { reducedMotion } = usePreferences();
  const location = useLocation();
  const navigate = useNavigate();

  const jumpToSection = (sectionId: string) => {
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

  const linkClass =
    'inline-flex items-center min-h-[40px] sm:min-h-[34px] text-[14px] text-[#3D3C38] hover:text-[var(--vermilion-dark)] transition-colors w-fit cursor-pointer text-left';

  return (
    <footer className="no-print border-t border-[var(--on-light-border-strong)] bg-[var(--paper)] text-[var(--carbon)]">
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12 py-12 sm:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-start">
          {/* Left: Clean PALCO brand mark */}
          <div className="lg:col-span-3 flex items-center lg:pt-6">
            <Link
              to="/"
              aria-label="PALCO, ir al inicio"
              className="font-display text-[36px] sm:text-[40px] leading-none tracking-[-0.03em] text-[var(--vermilion)] hover:text-[var(--vermilion-hover)] transition-colors"
            >
              PALCO<span className="text-[var(--carbon)]">.</span>
            </Link>
          </div>

          {/* Right: 4 clean columns tailored strictly to PALCO */}
          <div className="lg:col-span-9 grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-8 lg:gap-x-10">
            <div>
              <h2 className="font-display text-[13px] tracking-[0.04em] uppercase text-[var(--carbon)] pb-3 border-b border-[var(--on-light-border-strong)]">
                Programación
              </h2>
              <nav aria-label="Programación" className="mt-3 flex flex-col">
                <Link to="/" className={linkClass}>
                  Cartelera
                </Link>
                <button type="button" onClick={() => jumpToSection('programacion')} className={linkClass}>
                  Horarios y funciones
                </button>
                <button type="button" onClick={() => jumpToSection('experiencia')} className={linkClass}>
                  La experiencia
                </button>
              </nav>
            </div>

            <div>
              <h2 className="font-display text-[13px] tracking-[0.04em] uppercase text-[var(--carbon)] pb-3 border-b border-[var(--on-light-border-strong)]">
                Salas y formatos
              </h2>
              <nav aria-label="Salas y formatos" className="mt-3 flex flex-col">
                <Link to="/info/formatos-y-salas" className={linkClass}>
                  Formatos 2D, 3D e IMAX
                </Link>
                <Link to="/info/formatos-y-salas" className={linkClass}>
                  Nuestras salas
                </Link>
                <Link to="/info/formatos-y-salas" className={linkClass}>
                  Accesibilidad en sala
                </Link>
              </nav>
            </div>

            <div>
              <h2 className="font-display text-[13px] tracking-[0.04em] uppercase text-[var(--carbon)] pb-3 border-b border-[var(--on-light-border-strong)]">
                Entradas
              </h2>
              <nav aria-label="Entradas" className="mt-3 flex flex-col">
                <Link to="/entrada" className={linkClass}>
                  Mis entradas
                </Link>
                <Link to="/info/terminos" className={linkClass}>
                  Tarifas y condiciones
                </Link>
                <Link to="/info/eventos-privados" className={linkClass}>
                  Funciones privadas
                </Link>
              </nav>
            </div>

            <div>
              <h2 className="font-display text-[13px] tracking-[0.04em] uppercase text-[var(--carbon)] pb-3 border-b border-[var(--on-light-border-strong)]">
                PALCO
              </h2>
              <nav aria-label="PALCO" className="mt-3 flex flex-col">
                <Link to="/info/quienes-somos" className={linkClass}>
                  Quiénes somos
                </Link>
                <Link to="/info/contacto" className={linkClass}>
                  Contacto
                </Link>
                <Link to="/admin" className={linkClass}>
                  Panel Admin
                </Link>
              </nav>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
