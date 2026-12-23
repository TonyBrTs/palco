import { useEffect } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { usePreferences } from '../../lib/preferences.js';

interface MobileMenuProps {
  open: boolean;
  onClose: () => void;
}

export function MobileMenu({ open, onClose }: MobileMenuProps) {
  const { reducedMotion, toggleReducedMotion } = usePreferences();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleScheduleJump = () => {
    onClose();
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
    <div className="no-print md:hidden fixed inset-x-0 top-16 bottom-0 z-40">
      <div
        aria-hidden="true"
        onClick={onClose}
        className="palco-backdrop-enter absolute inset-0 bg-black/65"
      />
      <div
        id="mobile-nav-panel"
        role="dialog"
        aria-modal="true"
        aria-label="Menú de navegación móvil"
        className="palco-slide-down relative border-b border-[var(--on-dark-border-strong)] bg-[var(--carbon)] px-5 py-6"
      >
      <div className="mb-4 pb-3 border-b border-[var(--on-dark-border)]">
        <p className="font-mono-tabular text-[11px] uppercase tracking-[0.16em] text-[var(--on-dark-muted)]">
          CINEMA · COSTA RICA
        </p>
      </div>

      <nav aria-label="Navegación móvil" className="flex flex-col gap-1">
        <NavLink
          to="/"
          end
          onClick={onClose}
          className={({ isActive }) =>
            `flex items-center justify-between min-h-[48px] px-3 rounded-[var(--radius-sm)] text-[17px] font-medium transition-colors ${
              isActive
                ? 'bg-[var(--elevated)] text-[var(--paper)] border-l-2 border-[var(--vermilion)]'
                : 'text-[var(--on-dark-secondary)] hover:bg-[var(--elevated)] hover:text-[var(--paper)]'
            }`
          }
        >
          <span>Cartelera</span>
          <span aria-hidden="true" className="font-mono-tabular text-xs text-[var(--on-dark-muted)]">
            01
          </span>
        </NavLink>

        <button
          type="button"
          onClick={handleScheduleJump}
          className="flex items-center justify-between min-h-[48px] px-3 rounded-[var(--radius-sm)] text-[17px] font-medium text-[var(--on-dark-secondary)] hover:bg-[var(--elevated)] hover:text-[var(--paper)] transition-colors text-left cursor-pointer"
        >
          <span>Programación y horarios</span>
          <span aria-hidden="true" className="font-mono-tabular text-xs text-[var(--on-dark-muted)]">
            02
          </span>
        </button>

        <NavLink
          to="/entrada"
          onClick={onClose}
          className={({ isActive }) =>
            `flex items-center justify-between min-h-[48px] px-3 rounded-[var(--radius-sm)] text-[17px] font-medium transition-colors ${
              isActive
                ? 'bg-[var(--elevated)] text-[var(--paper)] border-l-2 border-[var(--vermilion)]'
                : 'text-[var(--on-dark-secondary)] hover:bg-[var(--elevated)] hover:text-[var(--paper)]'
            }`
          }
        >
          <span>Mis entradas</span>
          <span aria-hidden="true" className="font-mono-tabular text-xs text-[var(--on-dark-muted)]">
            03
          </span>
        </NavLink>
      </nav>

      <div className="mt-5 pt-4 border-t border-[var(--on-dark-border)]">
        <button
          type="button"
          aria-pressed={reducedMotion}
          onClick={toggleReducedMotion}
          className={`w-full inline-flex items-center justify-between min-h-[44px] px-3.5 rounded-[var(--radius-sm)] border text-[13px] font-medium transition-colors cursor-pointer ${
            reducedMotion
              ? 'border-[var(--vermilion)] bg-[var(--vermilion)]/15 text-[var(--paper)]'
              : 'border-[var(--on-dark-border-strong)] bg-[var(--elevated)] text-[var(--on-dark-secondary)]'
          }`}
        >
          <span>Movimiento reducido</span>
          <span className="font-mono-tabular text-[12px] uppercase tracking-[0.08em]">
            {reducedMotion ? 'Activo' : 'Normal'}
          </span>
        </button>
      </div>
      </div>
    </div>
  );
}
