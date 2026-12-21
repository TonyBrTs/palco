import { useId, type InputHTMLAttributes, type SelectHTMLAttributes } from 'react';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  helperText?: string;
  error?: string | null;
}

export function Input({
  label,
  helperText,
  error,
  id,
  className = '',
  ...rest
}: InputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const helperId = `${inputId}-helper`;
  const errorId = `${inputId}-error`;
  const describedBy = error ? errorId : helperText ? helperId : undefined;

  return (
    <div className="space-y-1.5">
      <label
        htmlFor={inputId}
        className="block text-sm font-medium text-[var(--text-primary)]"
      >
        {label}
      </label>
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={`w-full min-h-[44px] rounded-[var(--radius-md)] border bg-[var(--surface-2)] px-3.5 text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors ${
          error
            ? 'border-[var(--status-error)] focus-visible:outline-[var(--status-error)]'
            : 'border-[var(--border-strong)] hover:border-[#565c70]'
        } ${className}`}
        {...rest}
      />
      {error ? (
        <p id={errorId} role="alert" className="text-sm text-[var(--status-error)]">
          {error}
        </p>
      ) : helperText ? (
        <p id={helperId} className="text-sm text-[var(--text-secondary)]">
          {helperText}
        </p>
      ) : null}
    </div>
  );
}

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  options: SelectOption[];
  helperText?: string;
  error?: string | null;
  hideLabel?: boolean;
}

export function Select({
  label,
  options,
  helperText,
  error,
  hideLabel = false,
  id,
  className = '',
  ...rest
}: SelectProps) {
  const autoId = useId();
  const selectId = id ?? autoId;
  const helperId = `${selectId}-helper`;
  const errorId = `${selectId}-error`;
  const describedBy = error ? errorId : helperText ? helperId : undefined;

  return (
    <div className="space-y-1.5">
      <label
        htmlFor={selectId}
        className={hideLabel ? 'sr-only' : 'block text-sm font-medium text-[var(--text-primary)]'}
      >
        {label}
      </label>
      <select
        id={selectId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={`w-full min-h-[44px] rounded-[var(--radius-md)] border bg-[var(--surface-2)] px-3.5 text-[15px] text-[var(--text-primary)] transition-colors cursor-pointer ${
          error
            ? 'border-[var(--status-error)]'
            : 'border-[var(--border-strong)] hover:border-[#565c70]'
        } ${className}`}
        {...rest}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {error ? (
        <p id={errorId} role="alert" className="text-sm text-[var(--status-error)]">
          {error}
        </p>
      ) : helperText ? (
        <p id={helperId} className="text-sm text-[var(--text-secondary)]">
          {helperText}
        </p>
      ) : null}
    </div>
  );
}
