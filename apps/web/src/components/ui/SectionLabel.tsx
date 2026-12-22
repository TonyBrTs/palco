export interface SectionLabelProps {
  index?: string;
  children: string;
  tone?: 'dark' | 'light' | 'vermilion';
  className?: string;
}

export function SectionLabel({
  index,
  children,
  tone = 'dark',
  className = '',
}: SectionLabelProps) {
  const textTone =
    tone === 'light'
      ? 'text-[var(--on-light-muted)]'
      : tone === 'vermilion'
        ? 'text-[#FAF8F4]/85'
        : 'text-[var(--on-dark-muted)]';

  const accentTone =
    tone === 'vermilion' ? 'bg-[#FAF8F4]' : 'bg-[var(--vermilion)]';

  return (
    <p
      className={`editorial-kicker inline-flex items-center gap-2.5 ${textTone} ${className}`}
    >
      <span
        aria-hidden="true"
        className={`inline-block h-1.5 w-1.5 shrink-0 rounded-[1px] ${accentTone}`}
      />
      <span>{index ? `${index} / ${children}` : children}</span>
    </p>
  );
}
