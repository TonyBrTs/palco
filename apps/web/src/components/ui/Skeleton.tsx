interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className = '' }: SkeletonProps) {
  return <div aria-hidden="true" className={`palco-skeleton rounded-[var(--radius-md)] ${className}`} />;
}

export function CatalogSkeleton() {
  return (
    <div role="status" aria-live="polite" className="space-y-8">
      <span className="sr-only">Cargando cartelera y funciones disponibles...</span>
      <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6">
        <div className="space-y-4">
          <Skeleton className="h-5 w-44" />
          <Skeleton className="h-12 w-3/4" />
          <Skeleton className="h-5 w-full max-w-xl" />
          <Skeleton className="h-5 w-2/3 max-w-lg" />
          <div className="flex gap-3 pt-2">
            <Skeleton className="h-12 w-44" />
            <Skeleton className="h-12 w-36" />
          </div>
        </div>
        <Skeleton className="h-64 w-full" />
      </div>

      <div className="grid grid-cols-1 gap-5">
        {[0, 1].map((idx) => (
          <div
            key={idx}
            className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 grid grid-cols-1 md:grid-cols-[200px_1fr] gap-6"
          >
            <Skeleton className="aspect-[5/7] w-full max-w-[200px] mx-auto md:mx-0" />
            <div className="space-y-4">
              <Skeleton className="h-5 w-52" />
              <Skeleton className="h-8 w-64" />
              <Skeleton className="h-4 w-full max-w-xl" />
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2">
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
