import React from 'react';
import { sanitizeDecimalInput } from '../../lib/normalize';

export interface FieldProps {
  id: string;
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}

export function Field({ id, label, required, hint, error, children }: FieldProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold text-text-primary">
        {label}
        {required && (
          <span className="text-status-error ms-1" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-text-secondary">{hint}</p>}
      {error && (
        <p role="alert" className="text-xs font-medium text-status-error">
          {error}
        </p>
      )}
    </div>
  );
}

const inputBaseClass =
  'w-full min-h-[44px] rounded-xl border border-border-subtle bg-surface-card px-3.5 py-2.5 text-base text-text-primary placeholder:text-text-secondary/70 transition-colors focus:border-brand-primary focus:outline-none disabled:bg-surface-bg disabled:text-text-secondary';

export interface TextInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  hint?: string;
  error?: string;
}

export function TextInput({
  id,
  label,
  required,
  hint,
  error,
  className = '',
  ...props
}: TextInputProps) {
  return (
    <Field id={id} label={label} required={required} hint={hint} error={error}>
      <input
        id={id}
        required={required}
        aria-invalid={Boolean(error)}
        className={`${inputBaseClass} ${error ? 'border-status-error' : ''} ${className}`}
        {...props}
      />
    </Field>
  );
}

export interface NumericInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> {
  id: string;
  label: string;
  /** Always pass "" when empty — never initialize editable numeric inputs with "0" (P03/NFR-004). */
  value: string;
  onValueChange: (normalizedValue: string) => void;
  hint?: string;
  error?: string;
  suffix?: string;
}

export function NumericInput({
  id,
  label,
  required,
  hint,
  error,
  value,
  onValueChange,
  suffix,
  className = '',
  placeholder = 'مثال: 500',
  ...props
}: NumericInputProps) {
  return (
    <Field id={id} label={label} required={required} hint={hint} error={error}>
      <div className="relative flex items-center">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          dir="ltr"
          required={required}
          value={value}
          placeholder={placeholder}
          aria-invalid={Boolean(error)}
          onChange={(e) => onValueChange(sanitizeDecimalInput(e.target.value))}
          className={`${inputBaseClass} tabular-nums text-right ${suffix ? 'pe-14' : ''} ${error ? 'border-status-error' : ''} ${className}`}
          {...props}
        />
        {suffix && (
          <span className="pointer-events-none absolute end-3.5 text-sm font-medium text-text-secondary">
            {suffix}
          </span>
        )}
      </div>
    </Field>
  );
}

export interface TextAreaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  id: string;
  label: string;
  hint?: string;
  error?: string;
}

export function TextArea({
  id,
  label,
  required,
  hint,
  error,
  className = '',
  rows = 3,
  ...props
}: TextAreaProps) {
  return (
    <Field id={id} label={label} required={required} hint={hint} error={error}>
      <textarea
        id={id}
        required={required}
        rows={rows}
        aria-invalid={Boolean(error)}
        className={`${inputBaseClass} resize-y ${error ? 'border-status-error' : ''} ${className}`}
        {...props}
      />
    </Field>
  );
}

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  options: SelectOption[];
}

export function Select({
  id,
  label,
  required,
  hint,
  error,
  options,
  className = '',
  ...props
}: SelectProps) {
  return (
    <Field id={id} label={label} required={required} hint={hint} error={error}>
      <select
        id={id}
        required={required}
        aria-invalid={Boolean(error)}
        className={`${inputBaseClass} ${error ? 'border-status-error' : ''} ${className}`}
        {...props}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value} disabled={opt.disabled}>
            {opt.label}
          </option>
        ))}
      </select>
    </Field>
  );
}
