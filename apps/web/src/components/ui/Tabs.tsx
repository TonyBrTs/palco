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
      className={`flex flex-nowrap overflow-x-auto ${className}`}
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
            className={`shrink-0 min-h-[44px] px-2.5 sm:px-4 py-2 border-r border-[var(--tinta)] text-left transition-colors cursor-pointer whitespace-nowrap ${
              active
                ? 'bg-[var(--cobalto)] text-white'
                : 'bg-[var(--papel)] text-[var(--tinta)] hover:bg-[var(--surface-2)]'
            }`}
          >
            <span className="font-tabular text-[14px] sm:text-[16px] font-bold leading-snug">
              {opt.label}
              {opt.sublabel ? ` ${opt.sublabel}` : ''}
            </span>
          </button>
        );
      })}
    </div>
  );
}
