import { useRef } from 'react';

export interface TabOption<T extends string> {
  value: T;
  label: string;
  sublabel?: string;
}

export interface TabsProps<T extends string> {
  label: string;
  options: Array<TabOption<T>>;
  value: T;
  onChange: (value: T) => void;
  panelId?: string;
  className?: string;
}

export function Tabs<T extends string>({
  label,
  options,
  value,
  onChange,
  panelId,
  className = '',
}: TabsProps<T>) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (options.length === 0) return;
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % options.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + options.length) % options.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = options.length - 1;
    if (nextIdx === null) return;

    e.preventDefault();
    onChange(options[nextIdx].value);
    refs.current[nextIdx]?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label={label}
      className={`flex flex-wrap gap-2 ${className}`}
    >
      {options.map((opt, idx) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              refs.current[idx] = el;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls={panelId}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(opt.value)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={`min-h-[44px] px-4 py-2 rounded-[var(--radius-md)] border text-left transition-colors cursor-pointer ${
              active
                ? 'border-[var(--accent-gold)] bg-[#231d13] text-[var(--text-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--surface-1)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span className="block text-sm font-semibold capitalize leading-snug">
              {opt.label}
            </span>
            {opt.sublabel && (
              <span className="block text-xs text-[var(--text-secondary)] mt-0.5">
                {opt.sublabel}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
