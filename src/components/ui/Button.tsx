import React from 'react';
import { Loader2 } from 'lucide-react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'md' | 'lg';
  loading?: boolean;
  fullWidth?: boolean;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  fullWidth = false,
  disabled,
  className = '',
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-55 min-h-[44px] px-4 select-none';

  const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
    primary: 'bg-brand-primary text-white hover:bg-brand-primary-hover',
    secondary:
      'bg-surface-card text-text-primary border border-border-subtle hover:bg-surface-bg',
    ghost: 'bg-transparent text-text-secondary hover:bg-surface-bg hover:text-text-primary',
    danger: 'bg-status-error text-white hover:opacity-90',
  };

  const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
    md: 'text-sm min-h-[44px] px-4',
    lg: 'text-base min-h-[48px] px-5',
  };

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`${base} ${variants[variant]} ${sizes[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />}
      {children}
    </button>
  );
}
