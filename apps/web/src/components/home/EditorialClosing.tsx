import { Link } from 'react-router-dom';
import { Button, SectionLabel } from '../ui/index.js';

interface EditorialClosingProps {
  onExploreSchedule: () => void;
}

export function EditorialClosing({ onExploreSchedule }: EditorialClosingProps) {
  return (
    <section
      aria-labelledby="editorial-closing-heading"
      className="bg-[var(--vermilion)] text-[#FAF8F4] py-16 sm:py-24"
    >
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-end">
          <div className="lg:col-span-7 space-y-5">
            <SectionLabel tone="vermilion">PALCO · CINEMA COSTA RICA</SectionLabel>
            <h2
              id="editorial-closing-heading"
              className="editorial-closing-title text-[#FAF8F4]"
            >
              Las mejores historias merecen una gran pantalla.
            </h2>
          </div>

          <div className="lg:col-span-5 space-y-5 lg:pb-1">
            <p className="text-[16px] leading-[1.6] text-[#FAF8F4]/92">
              Encuentra tu próxima función, elige tu lugar exacto en la sala 3D y recibe tu boleto digital al instante.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="dark"
                size="lg"
                onClick={onExploreSchedule}
                className="uppercase tracking-[0.06em] text-[13px] whitespace-nowrap"
              >
                Explorar cartelera
              </Button>
              <Link
                to="/entrada"
                className="inline-flex items-center justify-center min-h-[48px] px-5 rounded-[var(--radius-sm)] border border-[#FAF8F4]/60 text-[#FAF8F4] hover:bg-[#FAF8F4]/12 text-[13px] font-bold uppercase tracking-[0.06em] transition-colors whitespace-nowrap"
              >
                Mis entradas
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
