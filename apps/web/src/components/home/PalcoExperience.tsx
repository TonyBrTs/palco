import { useState } from 'react';
import { EXPERIENCE_MEDIA } from '../../lib/movieMedia.js';
import { SectionLabel } from '../ui/index.js';

const PILLARS = [
  {
    code: '01 — YOUR SEAT',
    title: 'Elige dónde vivirla.',
    description:
      'Recorre la sala en 3D o consulta el plano en 2D para verificar tu perspectiva frente a la pantalla antes de confirmar tu butaca.',
  },
  {
    code: '02 — YOUR FORMAT',
    title: 'A tu manera.',
    description:
      'Funciones calibradas en 2D, 3D e IMAX con disponibilidad en tiempo real para que escojas el formato exacto que pide cada película.',
  },
  {
    code: '03 — YOUR TICKET',
    title: 'Tu entrada, digital.',
    description:
      'Boleto digital con código QR firmado criptográficamente, listo para descargar, imprimir o recuperar en cualquier momento desde Mis entradas.',
  },
] as const;

export function PalcoExperience() {
  const [auditoriumFailed, setAuditoriumFailed] = useState(false);
  const [projectionFailed, setProjectionFailed] = useState(false);

  return (
    <section
      id="experiencia"
      aria-labelledby="palco-experience-heading"
      className="scroll-mt-20 md:scroll-mt-24 bg-[var(--carbon)] text-[var(--paper)] py-20 sm:py-28"
    >
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
        {/* Editorial headline */}
        <div className="max-w-3xl space-y-4 mb-12 sm:mb-16">
          <SectionLabel index="04">THE EXPERIENCE</SectionLabel>
          <h2
            id="palco-experience-heading"
            className="editorial-section-title text-[var(--paper)]"
          >
            No es solo ver una película.
            <br />
            <span className="text-[var(--muted-paper)]">Es vivirla.</span>
          </h2>
        </div>

        {/* Asymmetric editorial visual composition */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start">
          {/* Primary architectural auditorium image (7 cols on desktop) */}
          <figure className="lg:col-span-7 space-y-3">
            <div className="aspect-[16/10] w-full overflow-hidden rounded-[var(--radius-sm)] border border-[var(--on-dark-border)] bg-[var(--elevated)]">
              {!auditoriumFailed ? (
                <img
                  src={EXPERIENCE_MEDIA.auditorium}
                  alt="Sala principal de PALCO con gradería oscura y pantalla de gran formato"
                  loading="lazy"
                  onError={() => setAuditoriumFailed(true)}
                  className="h-full w-full object-cover block"
                />
              ) : (
                <div className="h-full w-full flex items-center justify-center p-8 text-center">
                  <p className="font-mono-tabular text-xs uppercase tracking-[0.14em] text-[var(--on-dark-muted)]">
                    Sala PALCO · Proyección de gran formato
                  </p>
                </div>
              )}
            </div>
            <figcaption className="flex items-center justify-between gap-4 font-mono-tabular text-[11px] uppercase tracking-[0.12em] text-[var(--on-dark-muted)]">
              <span>Sala 1 Estándar · Sala 2 Gran Formato</span>
              <span>Selección 3D en vivo</span>
            </figcaption>
          </figure>

          {/* Right asymmetric column: narrative + secondary atmospheric frame (5 cols) */}
          <div className="lg:col-span-5 flex flex-col gap-6 lg:pt-8">
            <p className="text-[16px] sm:text-[17px] leading-[1.65] text-[var(--on-dark-secondary)]">
              Cada detalle del recorrido —desde el ángulo de tu butaca hasta el acceso digital en taquilla— está pensado para respetar el ritual del cine en sala oscura.
            </p>

            <figure className="space-y-2.5">
              <div className="aspect-[4/3] w-full overflow-hidden rounded-[var(--radius-sm)] border border-[var(--on-dark-border)] bg-[var(--elevated)]">
                {!projectionFailed ? (
                  <img
                    src={EXPERIENCE_MEDIA.projection}
                    alt="Haz de proyección iluminando la sala oscura de PALCO"
                    loading="lazy"
                    onError={() => setProjectionFailed(true)}
                    className="h-full w-full object-cover block"
                  />
                ) : (
                  <div className="h-full w-full flex items-center justify-center p-6 text-center">
                    <p className="font-mono-tabular text-xs uppercase tracking-[0.14em] text-[var(--on-dark-muted)]">
                      Cabina de proyección · PALCO
                    </p>
                  </div>
                )}
              </div>
              <figcaption className="font-mono-tabular text-[11px] uppercase tracking-[0.12em] text-[var(--on-dark-muted)]">
                Cabina y acústica calibrada · 2D / 3D / IMAX
              </figcaption>
            </figure>
          </div>
        </div>

        {/* Three editorial pillars — structured horizontal ledger, not identical SaaS cards */}
        <div className="mt-14 sm:mt-20 border-t border-[var(--on-dark-border)] divide-y divide-[var(--on-dark-border)]">
          {PILLARS.map((pillar) => (
            <div
              key={pillar.code}
              className="py-7 sm:py-9 grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-8 items-baseline"
            >
              <p className="md:col-span-3 font-mono-tabular text-[12px] uppercase tracking-[0.14em] text-[var(--vermilion)] font-medium">
                {pillar.code}
              </p>
              <h3 className="md:col-span-4 font-display text-[22px] sm:text-[26px] leading-[1.08] text-[var(--paper)]">
                {pillar.title}
              </h3>
              <p className="md:col-span-5 text-[15px] leading-[1.6] text-[var(--on-dark-secondary)]">
                {pillar.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
