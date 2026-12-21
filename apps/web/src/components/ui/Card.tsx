import type { HTMLAttributes, ReactNode } from 'react';

export type CardVariant = 'default' | 'elevated' | 'interactive';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
  padded?: boolean;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<CardVariant, string> = {
  default: 'bg-[var(--surface-1)] border border-[var(--border-subtle)]',
  elevated:
    'bg-[var(--surface-1)] border border-[var(--border-strong)] shadow-[var(--shadow-card)]',
  interactive:
    'bg-[var(--surface-1)] border border-[var(--border-subtle)] transition-colors hover:border-[var(--accent-gold-border)] hover:bg-[#171920]',
};

export function Card({
  variant = 'default',
  padded = true,
  className = '',
  children,
  ...rest
}: CardProps) {
  return (
    <div
      className={`rounded-[var(--radius-lg)] ${VARIANT_CLASSES[variant]} ${padded ? 'p-5 sm:p-6' : ''} ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  className = '',
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`border-b border-[var(--border-subtle)] pb-4 mb-4 flex items-start justify-between gap-3 ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}

export function CardFooter({
  className = '',
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`border-t border-[var(--border-subtle)] pt-4 mt-4 flex flex-wrap items-center justify-between gap-3 ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}
