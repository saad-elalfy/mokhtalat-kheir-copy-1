import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  Loader2,
  X,
} from 'lucide-react';
import { Button } from './Button';

export function Card({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-2xl border border-border-subtle bg-surface-card p-4 sm:p-5 ${className}`}
    >
      {children}
    </div>
  );
}

export function CollapsibleSection({
  title,
  defaultOpen = false,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-xl border border-border-subtle bg-surface-bg/60">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="flex w-full min-h-[44px] items-center justify-between px-3.5 py-2.5 text-sm font-semibold text-text-secondary hover:text-text-primary cursor-pointer"
      >
        <span>{title}</span>
        {open ? (
          <ChevronUp className="h-4 w-4 shrink-0" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
        )}
      </button>
      {open && <div className="border-t border-border-subtle p-3.5 space-y-3">{children}</div>}
    </div>
  );
}

export type Tone = 'success' | 'warning' | 'error' | 'info' | 'neutral';

export function StatusBadge({ label, tone = 'neutral' }: { label: string; tone?: Tone }) {
  const styles: Record<Tone, string> = {
    success: 'bg-status-success-soft text-status-success border-status-success/25',
    warning: 'bg-status-warning-soft text-status-warning border-status-warning/25',
    error: 'bg-status-error-soft text-status-error border-status-error/25',
    info: 'bg-brand-primary-soft text-brand-primary border-brand-primary/25',
    neutral: 'bg-surface-bg text-text-secondary border-border-subtle',
  };
  return (
    <span
      className={`inline-flex items-center rounded-lg border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${styles[tone]}`}
    >
      {label}
    </span>
  );
}

export function FeedbackBanner({
  tone,
  title,
  message,
  onDismiss,
}: {
  tone: Exclude<Tone, 'neutral'>;
  title?: string;
  message: string;
  onDismiss?: () => void;
}) {
  const styles: Record<Exclude<Tone, 'neutral'>, string> = {
    success: 'bg-status-success-soft border-status-success/30 text-status-success',
    warning: 'bg-status-warning-soft border-status-warning/30 text-status-warning',
    error: 'bg-status-error-soft border-status-error/30 text-status-error',
    info: 'bg-brand-primary-soft border-brand-primary/30 text-brand-primary',
  };
  const Icon =
    tone === 'success' ? CheckCircle2 : tone === 'error' || tone === 'warning' ? AlertCircle : Info;

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-sm ${styles[tone]}`}
    >
      <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
      <div className="flex-1 min-w-0">
        {title && <p className="font-bold">{title}</p>}
        <p className="text-text-primary leading-relaxed">{message}</p>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="إغلاق الرسالة"
          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-black/5 cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export function LoadingState({ label = 'جاري التحميل...' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-border-subtle bg-surface-card p-8 text-text-secondary"
    >
      <Loader2 className="h-6 w-6 animate-spin text-brand-primary" aria-hidden="true" />
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border-subtle bg-surface-card p-8 text-center">
      <p className="text-base font-bold text-text-primary">{title}</p>
      {description && <p className="max-w-md text-sm text-text-secondary">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = 'إلغاء',
  danger = false,
  loading = false,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, loading, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      onClick={() => !loading && onClose()}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-border-subtle bg-surface-card p-5 shadow-lg space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="space-y-1.5">
          <h2 id="confirm-modal-title" className="text-lg font-bold text-text-primary">
            {title}
          </h2>
          <p className="text-sm text-text-secondary leading-relaxed">{description}</p>
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-start">
          <Button
            variant={danger ? 'danger' : 'primary'}
            loading={loading}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
          <Button variant="secondary" disabled={loading} onClick={onClose}>
            {cancelLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
