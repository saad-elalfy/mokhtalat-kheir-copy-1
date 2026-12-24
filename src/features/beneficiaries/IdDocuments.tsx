import React, { useCallback, useEffect, useState } from 'react';
import { Camera, Eye, Lock, ShieldAlert, Trash2, Upload, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../auth/AuthContext';
import { useCampaigns } from '../campaigns/CampaignContext';
import { canClientOfferIdView } from '../../lib/beneficiary';
import { formatCairoDateTime } from '../../lib/normalize';
import { isMissingDbObjectError, PENDING_INC3_MIGRATION_MSG_AR } from '../../lib/supabaseErrors';
import {
  ID_SIDE_LABELS_AR,
  type BeneficiaryIdDocumentMeta,
  type IdDocumentSide,
} from '../../types/domain';
import {
  requestSignedBeneficiaryIdUrl,
  uploadAndRegisterBeneficiaryId,
} from './idDocumentStorage';
import { Button } from '../../components/ui/Button';
import { FeedbackBanner, LoadingState, StatusBadge } from '../../components/ui/Primitives';

interface IdDocumentsProps {
  campaignId: string;
  beneficiaryId: string;
  beneficiaryName: string;
  onChanged?: () => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} بايت`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} ك.ب`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} م.ب`;
}

export function IdDocuments({
  campaignId,
  beneficiaryId,
  beneficiaryName,
  onChanged,
}: IdDocumentsProps) {
  const { isSystemAdmin } = useAuth();
  const { isCampaignAdmin, selectedRole, selectedMembership } = useCampaigns();

  const canViewIds = canClientOfferIdView(
    isSystemAdmin,
    isCampaignAdmin,
    selectedRole,
    selectedMembership?.grant_id_view
  );

  const [docs, setDocs] = useState<BeneficiaryIdDocumentMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploadingSide, setUploadingSide] = useState<IdDocumentSide | null>(null);
  const [viewingDocId, setViewingDocId] = useState<string | null>(null);
  const [signedViewer, setSignedViewer] = useState<{
    url: string;
    label: string;
    secondsLeft: number;
  } | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error' | 'info'; message: string } | null>(
    null
  );

  const loadDocs = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    try {
      const { data, error } = await supabase.rpc('list_beneficiary_id_documents', {
        p_campaign_id: campaignId,
        p_beneficiary_id: beneficiaryId,
      });
      if (error) {
        setDocs([]);
        setFeedback({
          tone: isMissingDbObjectError(error) ? 'info' : 'error',
          message: isMissingDbObjectError(error)
            ? PENDING_INC3_MIGRATION_MSG_AR
            : 'تعذر تحميل سجل مستندات الهوية.',
        });
      } else {
        setDocs(Array.isArray(data) ? (data as BeneficiaryIdDocumentMeta[]) : []);
      }
    } catch {
      setDocs([]);
      setFeedback({ tone: 'error', message: 'تعذر الاتصال بالخادم لقراءة مستندات الهوية.' });
    }
    setLoading(false);
  }, [campaignId, beneficiaryId]);

  useEffect(() => {
    void loadDocs();
  }, [loadDocs]);

  // Auto-expire short-lived signed image viewer (60s)
  useEffect(() => {
    if (!signedViewer) return;
    const timer = window.setInterval(() => {
      setSignedViewer((prev) => {
        if (!prev) return null;
        if (prev.secondsLeft <= 1) return null;
        return { ...prev, secondsLeft: prev.secondsLeft - 1 };
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [signedViewer]);

  const handleFileSelected = async (side: IdDocumentSide, file: File | undefined) => {
    if (!file) return;
    setFeedback(null);
    setUploadingSide(side);
    const res = await uploadAndRegisterBeneficiaryId(campaignId, beneficiaryId, side, file);
    setUploadingSide(null);

    if (res.error) {
      setFeedback({ tone: 'error', message: res.error });
      return;
    }

    setFeedback({
      tone: 'success',
      message: `تم رفع ${ID_SIDE_LABELS_AR[side]} بأمان في المخزن الخاص. (ملاحظة: الرفع لا يمنح صلاحية العرض تلقائياً.)`,
    });
    await loadDocs();
    onChanged?.();
  };

  const handleOpenView = async (doc: BeneficiaryIdDocumentMeta) => {
    if (!canViewIds || !doc.can_view) return;
    setFeedback(null);
    setViewingDocId(doc.id);
    const res = await requestSignedBeneficiaryIdUrl(campaignId, doc.id);
    setViewingDocId(null);

    if (res.error || !res.signedUrl) {
      setFeedback({ tone: 'error', message: res.error ?? 'تعذر عرض صورة البطاقة.' });
      return;
    }

    setSignedViewer({
      url: res.signedUrl,
      label: `${beneficiaryName} — ${ID_SIDE_LABELS_AR[doc.side]}`,
      secondsLeft: res.expiresInSeconds ?? 60,
    });
  };

  return (
    <div className="space-y-3 rounded-xl border border-border-subtle bg-surface-bg/70 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Lock className="h-4 w-4 text-brand-primary shrink-0" aria-hidden="true" />
          <h3 className="text-sm font-bold text-text-primary">صور البطاقة القومية (اختياري وخاص)</h3>
        </div>
        <StatusBadge
          label={canViewIds ? 'مصرح لك بالعرض المسجّل' : 'رفع فقط — العرض مقيد'}
          tone={canViewIds ? 'info' : 'warning'}
        />
      </div>

      <p className="text-xs text-text-secondary leading-relaxed">
        لا يُحفظ أي رابط عام أو بيانات صورة داخل قاعدة البيانات أو السجلات. صلاحية الرفع منفصلة عن
        العرض، وأي مشاهدة تُسجّل في سجل الوصول الحساس. يُمنع استخدام صور بطاقات حقيقية في بيئة التطوير.
      </p>

      {feedback && (
        <FeedbackBanner
          tone={feedback.tone}
          message={feedback.message}
          onDismiss={() => setFeedback(null)}
        />
      )}

      {/* Upload / Replace controls (available to A / S / M) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {(['front', 'back'] as const).map((side) => {
          const current = docs.find((d) => d.side === side && d.is_current);
          const inputId = `id-upload-${beneficiaryId}-${side}`;
          const isBusy = uploadingSide === side;
          return (
            <div
              key={side}
              className="rounded-xl border border-border-subtle bg-surface-card p-3 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-text-primary">
                  {ID_SIDE_LABELS_AR[side]}
                </span>
                <StatusBadge
                  label={current ? 'مرفوعة' : 'غير مرفوعة'}
                  tone={current ? 'success' : 'neutral'}
                />
              </div>

              {current && (
                <p className="text-xs text-text-secondary">
                  آخر رفع: {current.uploaded_by_name} · {formatFileSize(current.file_size_bytes)} ·{' '}
                  {formatCairoDateTime(current.created_at)}
                </p>
              )}

              <div className="flex flex-wrap gap-2">
                <label
                  htmlFor={inputId}
                  className={`inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-border-subtle bg-surface-bg px-3 text-xs font-semibold text-text-primary hover:bg-brand-primary-soft hover:border-brand-primary/30 ${
                    isBusy ? 'opacity-60 pointer-events-none' : 'cursor-pointer'
                  }`}
                >
                  {current ? (
                    <Upload className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Camera className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>
                    {isBusy
                      ? 'جاري الرفع...'
                      : current
                        ? 'استبدال الصورة'
                        : 'تصوير / رفع'}
                  </span>
                </label>
                <input
                  id={inputId}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="environment"
                  className="sr-only"
                  disabled={isBusy}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    void handleFileSelected(side, file);
                  }}
                />

                {current && canViewIds && current.can_view && (
                  <Button
                    type="button"
                    variant="secondary"
                    loading={viewingDocId === current.id}
                    onClick={() => void handleOpenView(current)}
                  >
                    <Eye className="h-4 w-4" aria-hidden="true" />
                    عرض (مؤقت)
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Replacement History + Deferred OQ-06 Delete Guard */}
      {loading ? (
        <LoadingState label="جاري تحميل بيانات المستندات..." />
      ) : (
        docs.length > 0 && (
          <div className="space-y-2 pt-1">
            <p className="text-xs font-semibold text-text-secondary">سجل النسخ والاستبدال</p>
            <div className="space-y-1.5">
              {docs.map((doc) => (
                <div
                  key={doc.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-subtle bg-surface-card px-3 py-2 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-text-primary">
                        {ID_SIDE_LABELS_AR[doc.side]}
                      </span>
                      <StatusBadge
                        label={doc.is_current ? 'النسخة الحالية' : 'مستبدلة'}
                        tone={doc.is_current ? 'success' : 'neutral'}
                      />
                    </div>
                    <p className="text-text-secondary">
                      {doc.uploaded_by_name} · {formatCairoDateTime(doc.created_at)} ·{' '}
                      {formatFileSize(doc.file_size_bytes)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {canViewIds && doc.can_view && !doc.is_current && (
                      <Button
                        type="button"
                        variant="ghost"
                        loading={viewingDocId === doc.id}
                        onClick={() => void handleOpenView(doc)}
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        عرض
                      </Button>
                    )}
                    <button
                      type="button"
                      disabled
                      title="الحذف معطّل لحين اعتماد سياسة الاحتفاظ والحذف (OQ-06)"
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-border-subtle px-2.5 text-[11px] font-medium text-text-secondary/70 cursor-not-allowed"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      حذف (مؤجل)
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )
      )}

      <div className="flex items-start gap-2 rounded-lg bg-status-warning-soft/70 border border-status-warning/25 p-2.5 text-xs text-text-primary">
        <ShieldAlert className="h-4 w-4 text-status-warning shrink-0 mt-0.5" aria-hidden="true" />
        <span>
          حذف صور البطاقات القومية <strong>معطّل مؤقتاً</strong> لحين اعتماد صاحب المشروع لسياسة
          الاحتفاظ والحذف الإلزامية قبل التشغيل الفعلي (<strong>OQ-06</strong>).
        </span>
      </div>

      {/* Short-lived Signed URL Modal (auto-closes on TTL expiry) */}
      {signedViewer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="عرض صورة البطاقة القومية المؤقت"
          onClick={() => setSignedViewer(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-surface-card p-4 space-y-3 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-bold text-text-primary truncate">{signedViewer.label}</p>
                <p className="text-xs text-status-warning tabular-nums">
                  ينتهي الرابط المؤقت خلال {signedViewer.secondsLeft} ثانية (العرض مسجل في سجل التدقيق)
                </p>
              </div>
              <button
                type="button"
                aria-label="إغلاق العرض"
                onClick={() => setSignedViewer(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-surface-bg cursor-pointer"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="overflow-hidden rounded-xl border border-border-subtle bg-surface-bg flex items-center justify-center max-h-[65vh]">
              <img
                src={signedViewer.url}
                alt={`صورة بطاقة ${signedViewer.label}`}
                className="max-h-[65vh] w-auto object-contain select-none"
                draggable={false}
                referrerPolicy="no-referrer"
              />
            </div>
            <Button variant="secondary" fullWidth onClick={() => setSignedViewer(null)}>
              إغلاق الآن
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
