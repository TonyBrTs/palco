import { Skeleton } from '../ui/Skeleton.js';

/**
 * Editorial skeleton mirroring the exact rhythm of PALCO — The Cinema Edit:
 * 1. Dark full-bleed Hero placeholder
 * 2. Dark 5-column Now Showing poster grid
 * 3. Light Cinema Paper Screening Schedule filters & rows
 */
export function CatalogSkeleton() {
  const cards = [0, 1, 2, 3, 4];
  const rows = [0, 1, 2, 3];

  return (
    <div role="status" aria-live="polite" className="w-full">
      <span className="sr-only">Cargando cartelera y funciones de PALCO...</span>

      {/* 1. Hero skeleton */}
      <div className="bg-[var(--carbon)] border-b border-[var(--on-dark-border)]">
        <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12 min-h-[580px] lg:min-h-[76vh] flex flex-col justify-end pb-12 pt-36">
          <div className="max-w-2xl space-y-5">
            <Skeleton className="h-3.5 w-44" />
            <Skeleton className="h-14 sm:h-20 w-4/5" />
            <Skeleton className="h-4 w-72" />
            <div className="space-y-2 max-w-xl">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
            </div>
            <div className="pt-2 flex gap-3">
              <Skeleton className="h-12 w-44" />
              <Skeleton className="h-12 w-36" />
            </div>
          </div>
        </div>
      </div>

      {/* 2. Now Showing skeleton */}
      <div className="bg-[var(--carbon)] py-16 sm:py-24">
        <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
          <div className="space-y-3 pb-10 border-b border-[var(--on-dark-border)]">
            <Skeleton className="h-3.5 w-36" />
            <Skeleton className="h-10 w-64" />
          </div>
          <div className="mt-10 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-x-4 gap-y-8 sm:gap-x-6">
            {cards.map((idx) => (
              <div key={idx} className="space-y-3">
                <Skeleton className="aspect-[2/3] w-full" />
                <Skeleton className="h-5 w-4/5" />
                <Skeleton className="h-3.5 w-2/3" />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 3. Cinema Paper Screening Schedule skeleton */}
      <div className="surface-paper bg-[var(--paper)] py-16 sm:py-24 border-y border-[var(--on-light-border-strong)]">
        <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12 space-y-8">
          <div className="space-y-3">
            <Skeleton className="h-3.5 w-44" />
            <Skeleton className="h-10 w-72" />
          </div>
          <div className="flex flex-wrap gap-2 pb-5 border-b border-[var(--on-light-border)]">
            <Skeleton className="h-11 w-36" />
            <Skeleton className="h-11 w-28" />
            <Skeleton className="h-11 w-24" />
            <Skeleton className="h-11 w-24" />
          </div>
          <div className="divide-y divide-[var(--on-light-border)] border-t border-[var(--on-light-border-strong)]">
            {rows.map((idx) => (
              <div key={idx} className="py-5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <Skeleton className="w-12 sm:w-14 aspect-[2/3]" />
                  <div className="space-y-2">
                    <Skeleton className="h-6 w-48" />
                    <Skeleton className="h-4 w-36" />
                  </div>
                </div>
                <Skeleton className="h-11 w-11" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
