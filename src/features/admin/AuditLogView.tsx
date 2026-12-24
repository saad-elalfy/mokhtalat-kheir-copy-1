import React, { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../auth/AuthContext';
import { formatCairoDateTime } from '../../lib/normalize';
import type { AuditLogEntry } from '../../types/domain';
import { Card, EmptyState, FeedbackBanner, LoadingState, StatusBadge } from '../../components/ui/Primitives';

export function AuditLogView() {
  const { isSystemAdmin } = useAuth();
  const [entries, setEntries] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase || !isSystemAdmin) {
      setLoading(false);
      return;
    }

    supabase
      .from('audit_log')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50)
      .then(({ data, error: fetchError }) => {
        if (fetchError) {
          setError('تعذر قراءة سجل التدقيق.');
        } else {
          setEntries((data as AuditLogEntry[] | null) ?? []);
        }
        setLoading(false);
      });
  }, [isSystemAdmin]);

  if (!isSystemAdmin) {
    return (
      <FeedbackBanner
        tone="error"
        title="غير مصرح بالوصول"
        message="عرض سجل التدقيق متاح لمدير النظام فقط (PM #41)."
      />
    );
  }

  if (loading) return <LoadingState label="جاري تحميل سجل التدقيق..." />;

  return (
    <Card className="space-y-4">
      <div className="space-y-0.5">
        <h2 className="text-lg font-bold text-text-primary">سجل التدقيق (للقراءة فقط)</h2>
        <p className="text-xs text-text-secondary">
          سجل غير قابل للتعديل أو الحذف (PM #42). يعرض آخر 50 عملية بتوقيت القاهرة.
        </p>
      </div>

      {error && <FeedbackBanner tone="error" message={error} />}

      {entries.length === 0 ? (
        <EmptyState title="لا توجد أحداث مسجلة بعد" />
      ) : (
        <div className="space-y-2">
          {entries.map((entry) => (
            <div
              key={entry.id}
              className="rounded-xl border border-border-subtle bg-surface-bg/60 p-3 space-y-1 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatusBadge label={entry.action} tone="info" />
                <span className="tabular-nums text-text-secondary">
                  {formatCairoDateTime(entry.created_at)}
                </span>
              </div>
              <p className="text-text-primary font-medium">
                الكيان: {entry.entity_type}
                {entry.reason ? ` · السبب: ${entry.reason}` : ''}
              </p>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
