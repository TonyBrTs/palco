import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { frameElementInView } from '../../lib/scrollFrame.js';

export interface DropdownOption {
  value: string;
  label: string;
  meta?: string;
  disabled?: boolean;
}

export interface DropdownProps {
  id?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  value: string;
  options: DropdownOption[];
  placeholder?: string;
  disabled?: boolean;
  size?: 'md' | 'sm';
  tone?: 'dark' | 'elevated';
  align?: 'left' | 'right';
  className?: string;
  onChange: (value: string) => void;
}

export function Dropdown({
  id,
  ariaLabel,
  ariaLabelledBy,
  value,
  options,
  placeholder = 'Seleccionar',
  disabled = false,
  size = 'md',
  tone = 'dark',
  align = 'left',
  className = '',
  onChange,
}: DropdownProps) {
  const autoId = useId();
  const buttonId = id ?? `palco-dd-${autoId}`;
  const listboxId = `${buttonId}-listbox`;

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const optionRefs = useRef<Array<HTMLLIElement | null>>([]);

  const [open, setOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number>(0);

  const selectedIndex = useMemo(
    () => options.findIndex((o) => o.value === value),
    [options, value]
  );
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : null;

  const openMenu = () => {
    if (disabled || options.length === 0) return;

    // Decide open direction based on available viewport room
    const triggerRect = triggerRef.current?.getBoundingClientRect();
    if (triggerRect) {
      const estimatedMenuHeight = Math.min(272, options.length * 46 + 12);
      const spaceBelow = window.innerHeight - triggerRect.bottom - 16;
      const spaceAbove = triggerRect.top - 84;
      setOpenUpward(spaceBelow < estimatedMenuHeight && spaceAbove > spaceBelow);
    } else {
      setOpenUpward(false);
    }

    const startIdx = selectedIndex >= 0 ? selectedIndex : options.findIndex((o) => !o.disabled);
    setActiveIndex(Math.max(0, startIdx));
    setOpen(true);
  };

  const closeMenu = (restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) {
      window.requestAnimationFrame(() => triggerRef.current?.focus());
    }
  };

  const commitIndex = (idx: number) => {
    const opt = options[idx];
    if (!opt || opt.disabled) return;
    onChange(opt.value);
    closeMenu(true);
  };

  // Frame the open menu cleanly in view and scroll active option into the listbox
  useEffect(() => {
    if (!open) return;

    frameElementInView(menuRef.current, { mode: 'ensure', bottomPadding: 20 });
    optionRefs.current[activeIndex]?.scrollIntoView({ block: 'nearest' });

    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        closeMenu(false);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeMenu(true);
      }
    };

    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, activeIndex]);

  const moveActive = (delta: number) => {
    if (options.length === 0) return;
    let next = activeIndex;
    for (let i = 0; i < options.length; i += 1) {
      next = (next + delta + options.length) % options.length;
      if (!options[next].disabled) {
        setActiveIndex(next);
        return;
      }
    }
  };

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) openMenu();
      else moveActive(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) openMenu();
      else moveActive(-1);
    } else if (e.key === 'Home' && open) {
      e.preventDefault();
      const first = options.findIndex((o) => !o.disabled);
      if (first >= 0) setActiveIndex(first);
    } else if (e.key === 'End' && open) {
      e.preventDefault();
      for (let i = options.length - 1; i >= 0; i -= 1) {
        if (!options[i].disabled) {
          setActiveIndex(i);
          break;
        }
      }
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!open) openMenu();
      else commitIndex(activeIndex);
    } else if (e.key === 'Tab' && open) {
      closeMenu(false);
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const char = e.key.toLowerCase();
      const match = options.findIndex(
        (o) => !o.disabled && o.label.toLowerCase().startsWith(char)
      );
      if (match >= 0) {
        if (open) setActiveIndex(match);
        else onChange(options[match].value);
      }
    }
  };

  const triggerSurface =
    tone === 'elevated'
      ? 'bg-[var(--elevated)] border-[var(--on-dark-border-strong)]'
      : 'bg-[var(--carbon)] border-[var(--on-dark-border-strong)]';

  const triggerSizing =
    size === 'sm' ? 'min-h-[44px] px-3 text-[13px]' : 'min-h-[46px] px-3.5 text-[14px]';

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        ref={triggerRef}
        id={buttonId}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-activedescendant={open ? `${listboxId}-opt-${activeIndex}` : undefined}
        disabled={disabled}
        onClick={() => (open ? closeMenu(false) : openMenu())}
        onKeyDown={handleTriggerKeyDown}
        className={`w-full inline-flex items-center justify-between gap-3 rounded-[var(--radius-sm)] border text-left text-[var(--paper)] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${triggerSurface} ${triggerSizing} ${
          open
            ? 'border-[var(--vermilion)] ring-1 ring-[var(--vermilion)]/40'
            : 'hover:border-[var(--paper)]/70'
        }`}
      >
        <span className="flex items-baseline gap-2 min-w-0 truncate">
          <span className={`truncate ${selectedOption ? 'text-[var(--paper)]' : 'text-[var(--on-dark-muted)]'}`}>
            {selectedOption ? selectedOption.label : placeholder}
          </span>
          {selectedOption?.meta && (
            <span className="font-mono-tabular text-[11px] text-[var(--on-dark-secondary)] shrink-0">
              {selectedOption.meta}
            </span>
          )}
        </span>

        <svg
          width="15"
          height="15"
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
          className={`shrink-0 text-[var(--on-dark-secondary)] transition-transform duration-200 ${
            open ? 'rotate-180 text-[var(--vermilion-on-dark)]' : ''
          }`}
        >
          <path
            d="M3.5 6L8 10.5L12.5 6"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="square"
          />
        </svg>
      </button>

      {open && (
        <ul
          ref={menuRef}
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel ?? 'Opciones'}
          className={`palco-pop absolute z-50 min-w-full max-h-[268px] overflow-y-auto rounded-[var(--radius-sm)] border border-[var(--on-dark-border-strong)] bg-[#1A1A17] p-1 shadow-2xl ${
            openUpward ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          } ${align === 'right' ? 'right-0' : 'left-0'}`}
        >
          {options.map((opt, idx) => {
            const isSelected = opt.value === value;
            const isHighlighted = idx === activeIndex;
            return (
              <li
                key={opt.value}
                ref={(el) => {
                  optionRefs.current[idx] = el;
                }}
                id={`${listboxId}-opt-${idx}`}
                role="option"
                aria-selected={isSelected}
                aria-disabled={opt.disabled || undefined}
                onMouseEnter={() => !opt.disabled && setActiveIndex(idx)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  commitIndex(idx);
                }}
                className={`min-h-[44px] px-3 py-2 rounded-[var(--radius-sm)] flex items-center justify-between gap-3 text-[13px] sm:text-[14px] transition-colors ${
                  opt.disabled
                    ? 'opacity-40 cursor-not-allowed text-[var(--on-dark-muted)]'
                    : isSelected
                      ? 'bg-[var(--vermilion)]/18 text-[var(--paper)] font-medium cursor-pointer'
                      : isHighlighted
                        ? 'bg-[var(--elevated)] text-[var(--paper)] cursor-pointer'
                        : 'text-[var(--on-dark-secondary)] hover:bg-[var(--elevated)] hover:text-[var(--paper)] cursor-pointer'
                }`}
              >
                <span className="flex flex-col sm:flex-row sm:items-baseline gap-0.5 sm:gap-2 min-w-0">
                  <span className="truncate">{opt.label}</span>
                  {opt.meta && (
                    <span className="font-mono-tabular text-[11px] text-[var(--on-dark-muted)] shrink-0">
                      {opt.meta}
                    </span>
                  )}
                </span>

                {isSelected && (
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 16 16"
                    fill="none"
                    aria-hidden="true"
                    className="shrink-0 text-[var(--vermilion-on-dark)]"
                  >
                    <path
                      d="M3 8.5L6.5 12L13 4.5"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="square"
                    />
                  </svg>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
