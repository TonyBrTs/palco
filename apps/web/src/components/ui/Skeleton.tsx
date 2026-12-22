interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className = '' }: SkeletonProps) {
  return <div aria-hidden="true" className={`palco-skeleton rounded-[var(--radius-sm)] ${className}`} />;
}

export { CatalogSkeleton } from '../home/CatalogSkeleton.js';
