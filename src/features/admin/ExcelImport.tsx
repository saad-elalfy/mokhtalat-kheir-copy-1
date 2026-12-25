import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Download, FileSpreadsheet, History, Upload, XCircle } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { isMissingDbObjectError, PENDING_INC5_MIGRATION_MSG_AR } from '../../lib/supabaseErrors';
import { useAuth } from '../auth/AuthContext';
import { useCampaigns } from '../campaigns/CampaignContext';
import { formatCairoDateTime, formatEgp } from '../../lib/normalize';
import {
  IMPORT_BATCH_STATUS_LABELS_AR,
  IMPORT_DOMAIN_LABELS_AR,
  IMPORT_DUP_STATUS_LABELS_AR,
  type ImportBatchRecord,
  type ImportDomain,
  type ImportRowDecision,
  type ImportStagedRowRecord,
} from '../../types/domain';
import { downloadImportTemplate } from '../excel/exportExcel';
import {
  buildStagedRows,
  IMPORT_FIELDS_BY_DOMAIN,
  parseExcelUpload,
  suggestColumnMapping,
  type ParsedWorkbook,
} from '../excel/importExcel';
import { parseExcelMoney2 } from '../excel/sanitize';
import { Button } from '../../components/ui/Button';
import { Card, EmptyState, FeedbackBanner, LoadingState, StatusBadge } from '../../components/ui/Primitives';

export function ExcelImport() {
  const { profile } = useAuth();
  const { selectedCampaign, selectedCampaignId, isCampaignAdmin } = useCampaigns();

  const [domain, setDomain] = useState<ImportDomain>('donations');
  const [workbook, setWorkbook] = useState<ParsedWorkbook | null>(null);
  const [sheetIdx, setSheetIdx] = useState(0);
  const [mapping, setMapping] = useState<Record<string, number | null>>({});
  const [expectedTotalRaw, setExpectedTotalRaw] = useState('');

  const [activeBatchId, setActiveBatchId] = useState<string | null>(null);
  const [stagedRows, setStagedRows] = useState<ImportStagedRowRecord[]>([]);
  const [decisions, setDecisions] = useState<Record<string, ImportRowDecision>>({});
  const [history, setHistory] = useState<ImportBatchRecord[]>([]);

  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [pendingInc5, setPendingInc5] = useState(false);

  const loadHistory = useCallback(async () => {
    if (!supabase || !selectedCampaignId || !isCampaignAdmin) {
      setHistory([]);
      return;
    }
    setLoading(true);
    setPendingInc5(false);
    const { data, error: rpcErr } = await supabase.rpc('list_import_batches', {
      p_campaign_id: selectedCampaignId,
    });
    if (rpcErr) {
      setHistory([]);
      if (isMissingDbObjectError(rpcErr)) setPendingInc5(true);
    } else {
      setHistory((data as ImportBatchRecord[]) ?? []);
    }
    setLoading(false);
  }, [selectedCampaignId, isCampaignAdmin]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const loadBatchRows = useCallback(async (batchId: string) => {
    if (!supabase) return;
    setBusy(true);
    setError(null);
    const { data, error: rpcErr } = await supabase.rpc('get_import_batch_rows', {
      p_batch_id: batchId,
    });
    if (rpcErr) {
      setError(rpcErr.message || 'تعذر تحميل صفوف الدفعة.');
      setBusy(false);
      return;
    }
    const rows = (data as ImportStagedRowRecord[]) ?? [];
    setStagedRows(rows);
    const initDec: Record<string, ImportRowDecision> = {};
    rows.forEach((r) => {
      initDec[r.id] = r.reviewer_decision;
    });
    setDecisions(initDec);
    setActiveBatchId(batchId);
    setBusy(false);
  }, []);

  if (!selectedCampaign) {
    return (
      <EmptyState
        title="لا توجد حملة مختارة"
        description="اختر حملة نشطة من الشريط العلوي لبدء استيراد Excel."
      />
    );
  }

  if (!isCampaignAdmin) {
    return (
      <FeedbackBanner
        tone="error"
        title="غير مصرح بالاستيراد"
        message="استيراد ملفات Excel التاريخية متاح لمدير الحملة فقط."
      />
    );
  }

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError(null);
    setSuccess(null);
    setBusy(true);
    try {
      const parsed = await parseExcelUpload(file);
      setWorkbook(parsed);
      setSheetIdx(0);
      setMapping(suggestColumnMapping(domain, parsed.sheets[0].headers));
    } catch (err) {
      setWorkbook(null);
      setError(err instanceof Error ? err.message : 'تعذر قراءة ملف Excel.');
    }
    setBusy(false);
  };

  const handleDomainChange = (nextDomain: ImportDomain) => {
    setDomain(nextDomain);
    setExpectedTotalRaw('');
    if (workbook?.sheets[sheetIdx]) {
      setMapping(suggestColumnMapping(nextDomain, workbook.sheets[sheetIdx].headers));
    }
  };

  const handleStage = async () => {
    if (!supabase || !selectedCampaignId || !profile?.id || !workbook) return;
    const sheet = workbook.sheets[sheetIdx];
    if (!sheet) return;

    setBusy(true);
    setError(null);
    setSuccess(null);

    try {
      const candidates = buildStagedRows(domain, sheet, mapping, profile.id);
      if (candidates.length === 0) {
        setError('لا توجد صفوف بيانات داخل الورقة المختارة.');
        setBusy(false);
        return;
      }

      const expected = expectedTotalRaw.trim() ? parseExcelMoney2(expectedTotalRaw) : null;
      const { data: stageRes, error: rpcErr } = await supabase.rpc('stage_import_batch', {
        p_campaign_id: selectedCampaignId,
        p_domain: domain,
        p_file_name: workbook.fileName,
        p_file_hash: workbook.fileHash,
        p_sheet_name: sheet.name,
        p_column_mapping: mapping,
        p_rows: candidates,
        p_expected_total_egp: expected ? Number(expected) : null,
        p_notes: null,
      });

      if (rpcErr) {
        setError(rpcErr.message || 'تعذر تجهيز دفعة الاستيراد.');
        setBusy(false);
        return;
      }

      const batchId = (stageRes as { batch_id?: string } | null)?.batch_id;
      setWorkbook(null);
      setExpectedTotalRaw('');
      setSuccess('تم فحص وتجهيز الدفعة للمراجعة بدون تعديل أي سجلات فعلية بعد.');
      await loadHistory();
      if (batchId) await loadBatchRows(batchId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حدث خطأ أثناء تجهيز الدفعة.');
    }
    setBusy(false);
  };

  const handleCommit = async () => {
    if (!supabase || !activeBatchId) return;
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      const { data: res, error: rpcErr } = await supabase.rpc('commit_import_batch', {
        p_batch_id: activeBatchId,
        p_decisions: decisions,
      });
      if (rpcErr) {
        setError(rpcErr.message || 'تعذر اعتماد الدفعة.');
      } else {
        const committed = (res as { committed_rows?: number; skipped_rows?: number } | null);
        setSuccess(
          `تم اعتماد الدفعة ذرياً: تم استيراد ${committed?.committed_rows ?? 0} سجل وتخطي ${committed?.skipped_rows ?? 0} صف.`
        );
        setActiveBatchId(null);
        setStagedRows([]);
        await loadHistory();
      }
    } catch {
      setError('تعذر الاتصال بخادم Supabase أثناء الاعتماد.');
    }
    setBusy(false);
  };

  const handleCancelBatch = async (batchId: string) => {
    if (!supabase) return;
    setBusy(true);
    setError(null);
    const { error: rpcErr } = await supabase.rpc('cancel_import_batch', { p_batch_id: batchId });
    if (rpcErr) setError(rpcErr.message || 'تعذر إلغاء الدفعة.');
    else {
      setSuccess('تم إلغاء الدفعة قبل الاعتماد دون أي أثر على البيانات.');
      if (activeBatchId === batchId) {
        setActiveBatchId(null);
        setStagedRows([]);
      }
      await loadHistory();
    }
    setBusy(false);
  };

  const activeBatch = history.find((b) => b.id === activeBatchId) ?? null;
  const activeSheet = workbook?.sheets[sheetIdx] ?? null;

  return (
    <div className="space-y-5">
      {pendingInc5 && <FeedbackBanner tone="info" message={PENDING_INC5_MIGRATION_MSG_AR} />}
      {error && <FeedbackBanner tone="error" message={error} />}
      {success && <FeedbackBanner tone="success" message={success} />}

      {/* Downloadable Templates */}
      <Card className="space-y-3">
        <div className="flex items-center gap-2">
          <FileSpreadsheet className="h-5 w-5 text-brand-primary" aria-hidden="true" />
          <h2 className="text-base font-bold text-text-primary">قوالب Excel الجاهزة (RTL)</h2>
        </div>
        <p className="text-xs text-text-secondary">
          حمّل القالب المناسب، ثم ارفع الملف بعد المراجعة. جميع التبرعات المستوردة تدخل تلقائياً لعهدة المُحصِّل (وليس للخزينة مباشرة)، وتُحفظ حالات التسليم الفارغة كـ <strong>غير محدد</strong>.
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {(['donations', 'expenses', 'beneficiaries', 'bag_requests'] as ImportDomain[]).map((d) => (
            <Button
              key={d}
              variant="secondary"
              onClick={() => void downloadImportTemplate(d)}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {IMPORT_DOMAIN_LABELS_AR[d].split(' ')[0]}
            </Button>
          ))}
        </div>
      </Card>

      {/* Step 1 & 2: Upload + Column Mapping */}
      <Card className="space-y-4">
        <div className="flex items-center gap-2">
          <Upload className="h-5 w-5 text-brand-primary" aria-hidden="true" />
          <h2 className="text-base font-bold text-text-primary">رفع وفحص ملف Excel تاريخي</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1 text-xs font-semibold text-text-secondary">
            <span>نوع البيانات</span>
            <select
              value={domain}
              onChange={(e) => handleDomainChange(e.target.value as ImportDomain)}
              className="w-full min-h-[44px] rounded-xl border border-border-subtle bg-surface-bg px-3 text-sm text-text-primary"
            >
              {(Object.keys(IMPORT_DOMAIN_LABELS_AR) as ImportDomain[]).map((k) => (
                <option key={k} value={k}>
                  {IMPORT_DOMAIN_LABELS_AR[k]}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-xs font-semibold text-text-secondary">
            <span>ملف .xlsx (حتى 5 ميجابايت / 2000 صف)</span>
            <input
              type="file"
              accept=".xlsx"
              onChange={(e) => void handleFileChange(e)}
              disabled={busy}
              className="w-full min-h-[44px] rounded-xl border border-border-subtle bg-surface-bg px-3 py-2 text-sm text-text-primary"
            />
          </label>
        </div>

        {workbook && activeSheet && (
          <div className="space-y-4 border-t border-border-subtle pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>
                الملف: <strong>{workbook.fileName}</strong> ({activeSheet.rows.length} صف بيانات)
              </span>
              {workbook.sheets.length > 1 && (
                <select
                  aria-label="اختيار ورقة العمل"
                  value={sheetIdx}
                  onChange={(e) => {
                    const idx = Number(e.target.value);
                    setSheetIdx(idx);
                    setMapping(suggestColumnMapping(domain, workbook.sheets[idx].headers));
                  }}
                  className="min-h-[40px] rounded-xl border border-border-subtle bg-surface-bg px-2.5 text-sm"
                >
                  {workbook.sheets.map((s, idx) => (
                    <option key={s.name} value={idx}>
                      {s.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {IMPORT_FIELDS_BY_DOMAIN[domain].map((field) => (
                <label key={field.key} className="space-y-1 text-xs font-semibold text-text-secondary">
                  <span>
                    {field.label}
                    {field.required && <span className="text-status-error"> *</span>}
                  </span>
                  <select
                    value={mapping[field.key] ?? ''}
                    onChange={(e) =>
                      setMapping((prev) => ({
                        ...prev,
                        [field.key]: e.target.value === '' ? null : Number(e.target.value),
                      }))
                    }
                    className="w-full min-h-[42px] rounded-xl border border-border-subtle bg-surface-bg px-2.5 text-sm text-text-primary"
                  >
                    <option value="">— غير مربوط —</option>
                    {activeSheet.headers.map((h, idx) => (
                      <option key={`${h}-${idx}`} value={idx}>
                        {h}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>

            {(domain === 'donations' || domain === 'expenses') && (
              <label className="block max-w-xs space-y-1 text-xs font-semibold text-text-secondary">
                <span>الإجمالي المرجعي من ملف Excel للمطابقة (اختياري)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={expectedTotalRaw}
                  onChange={(e) => setExpectedTotalRaw(e.target.value)}
                  placeholder="مثال: 15000.00"
                  className="w-full min-h-[42px] rounded-xl border border-border-subtle bg-surface-bg px-3 text-sm tabular-nums text-text-primary"
                />
              </label>
            )}

            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void handleStage()} disabled={busy}>
                فحص وتجهيز الدفعة للمراجعة
              </Button>
              <Button variant="secondary" onClick={() => setWorkbook(null)} disabled={busy}>
                إلغاء الملف
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Step 3 & 4: Preview, Duplicate Review & Atomic Commit */}
      {activeBatch && (
        <Card className="space-y-4 border-brand-primary/40">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-text-primary">
                معاينة الدفعة: {activeBatch.file_name}
              </h2>
              <p className="text-xs text-text-secondary">
                {IMPORT_DOMAIN_LABELS_AR[activeBatch.domain]} · البصمة: {activeBatch.file_hash.slice(0, 12)}…
              </p>
            </div>
            <StatusBadge
              label={IMPORT_BATCH_STATUS_LABELS_AR[activeBatch.status]}
              tone={activeBatch.status === 'confirmed' ? 'success' : activeBatch.status === 'cancelled' ? 'neutral' : 'warning'}
            />
          </div>

          {activeBatch.opening_balance_overlap_warning && (
            <FeedbackBanner
              tone="warning"
              title="تنبيه تداخل محتمل مع الرصيد الافتتاحي"
              message="توجد أرصدة افتتاحية موجبة مسجلة لهذه الحملة. تأكد من أن التبرعات المستوردة ليست مكررة مع الرصيد الافتتاحي."
            />
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-sm">
            <div className="rounded-xl bg-surface-bg p-2.5">
              <p className="text-xs text-text-secondary">صالحة</p>
              <p className="tabular-nums font-bold text-status-success">{activeBatch.valid_rows}</p>
            </div>
            <div className="rounded-xl bg-surface-bg p-2.5">
              <p className="text-xs text-text-secondary">صفوف إجمالي مستبعدة</p>
              <p className="tabular-nums font-bold">{activeBatch.summary_rows}</p>
            </div>
            <div className="rounded-xl bg-surface-bg p-2.5">
              <p className="text-xs text-text-secondary">غير صالحة</p>
              <p className="tabular-nums font-bold text-status-error">{activeBatch.invalid_rows}</p>
            </div>
            <div className="rounded-xl bg-status-warning-soft p-2.5">
              <p className="text-xs text-text-secondary">تداخل / تكرار قومي / مكرر</p>
              <p className="tabular-nums font-bold text-status-warning">
                {activeBatch.overlap_rows} / {activeBatch.duplicate_rows} / {activeBatch.repeat_rows}
              </p>
            </div>
          </div>

          {(activeBatch.domain === 'donations' || activeBatch.domain === 'expenses') && (
            <div className="rounded-xl bg-surface-bg p-3 text-xs text-text-secondary flex flex-wrap gap-4">
              <span>
                إجمالي الصفوف المحسوب:{' '}
                <strong className="text-text-primary tabular-nums">
                  {formatEgp(activeBatch.reconciliation_computed_egp ?? '0')}
                </strong>
              </span>
              {activeBatch.reconciliation_expected_egp && (
                <span>
                  المرجعي من الملف:{' '}
                  <strong className="text-text-primary tabular-nums">
                    {formatEgp(activeBatch.reconciliation_expected_egp)}
                  </strong>
                </span>
              )}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm border-collapse min-w-[660px]">
              <thead>
                <tr className="border-b border-border-subtle text-text-secondary">
                  <th className="py-2 px-2 text-start">صف</th>
                  <th className="py-2 px-2 text-start">النوع</th>
                  <th className="py-2 px-2 text-start">التشابه</th>
                  <th className="py-2 px-2 text-start">ملخص البيانات</th>
                  <th className="py-2 px-2 text-start">القرار</th>
                </tr>
              </thead>
              <tbody>
                {stagedRows.slice(0, 100).map((r) => {
                  const canDecide =
                    activeBatch.status === 'staged' &&
                    r.row_type === 'data' &&
                    r.duplicate_status !== 'hard_duplicate';
                  return (
                    <tr key={r.id} className="border-b border-border-subtle/60">
                      <td className="py-2 px-2 tabular-nums">{r.row_number}</td>
                      <td className="py-2 px-2">
                        {r.row_type === 'data' ? 'بيانات' : r.row_type === 'summary' ? 'إجمالي' : 'خطأ'}
                      </td>
                      <td className="py-2 px-2">
                        <StatusBadge
                          label={IMPORT_DUP_STATUS_LABELS_AR[r.duplicate_status]}
                          tone={
                            r.duplicate_status === 'hard_duplicate'
                              ? 'error'
                              : r.duplicate_status === 'overlap_duplicate' || r.duplicate_status === 'same_file_repeat'
                                ? 'warning'
                                : 'neutral'
                          }
                        />
                      </td>
                      <td className="py-2 px-2 max-w-[260px] truncate text-xs text-text-secondary">
                        {r.validation_errors.length > 0
                          ? r.validation_errors.join(' · ')
                          : JSON.stringify(r.normalized_payload).slice(0, 110)}
                      </td>
                      <td className="py-2 px-2">
                        {canDecide ? (
                          <select
                            aria-label={`قرار الصف ${r.row_number}`}
                            value={decisions[r.id] ?? r.reviewer_decision}
                            onChange={(e) =>
                              setDecisions((prev) => ({
                                ...prev,
                                [r.id]: e.target.value as ImportRowDecision,
                              }))
                            }
                            className="min-h-[34px] rounded-lg border border-border-subtle bg-surface-bg px-2 text-xs"
                          >
                            <option value="pending">اختر قراراً…</option>
                            <option value="import">استيراد</option>
                            <option value="skip">تخطي</option>
                          </select>
                        ) : (
                          <span className="text-xs text-text-secondary">
                            {decisions[r.id] === 'import' ? 'استيراد' : 'تخطي'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {activeBatch.status === 'staged' && (
            <div className="flex flex-wrap gap-2 pt-2">
              <Button onClick={() => void handleCommit()} disabled={busy}>
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                اعتماد وترحيل الدفعة ذرياً
              </Button>
              <Button variant="secondary" onClick={() => void handleCancelBatch(activeBatch.id)} disabled={busy}>
                <XCircle className="h-4 w-4" aria-hidden="true" />
                إلغاء الدفعة
              </Button>
            </div>
          )}
        </Card>
      )}

      {/* Import History */}
      <Card className="space-y-3">
        <div className="flex items-center gap-2">
          <History className="h-5 w-5 text-brand-primary" aria-hidden="true" />
          <h2 className="text-base font-bold text-text-primary">سجل دفعات الاستيراد ({history.length})</h2>
        </div>

        {loading ? (
          <LoadingState label="جاري تحميل سجل الاستيراد..." />
        ) : history.length === 0 ? (
          <p className="text-sm text-text-secondary">لم تُسجَّل أي دفعات استيراد لهذه الحملة بعد.</p>
        ) : (
          <div className="space-y-2">
            {history.map((b) => (
              <div
                key={b.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-subtle p-3 text-sm"
              >
                <div className="space-y-0.5 min-w-0">
                  <p className="font-semibold text-text-primary truncate">{b.file_name}</p>
                  <p className="text-xs text-text-secondary">
                    {IMPORT_DOMAIN_LABELS_AR[b.domain]} · بواسطة {b.imported_by_name} · {formatCairoDateTime(b.created_at)}
                    {b.status === 'confirmed' && ` · مُرحَّل: ${b.committed_rows} سجل`}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge
                    label={IMPORT_BATCH_STATUS_LABELS_AR[b.status]}
                    tone={b.status === 'confirmed' ? 'success' : b.status === 'cancelled' ? 'neutral' : 'warning'}
                  />
                  <Button variant="secondary" onClick={() => void loadBatchRows(b.id)} disabled={busy}>
                    عرض
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
