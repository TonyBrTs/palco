export interface DividerProps {
  tone?: 'dark' | 'light';
  className?: string;
}

export function Divider({ tone = 'dark', className = '' }: DividerProps) {
  return (
    <hr
      className={`border-0 border-t ${
        tone === 'light'
          ? 'border-[var(--on-light-border)]'
          : 'border-[var(--on-dark-border)]'
      } ${className}`}
    />
  );
}
