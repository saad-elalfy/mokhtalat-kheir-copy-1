import React, { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { isMissingDbObjectError, PENDING_INC2_MIGRATION_MSG_AR } from '../../lib/supabaseErrors';
import { useCampaigns } from '../campaigns/CampaignContext';
import type {
  CampaignDirectoryMember,
  CustodyBalanceRow,
  ExpenseRecord,
  ReimbursementObligationSummary,
  ReimbursementSettlementRecord,
} from '../../types/domain';
import { ExpenseForm } from './ExpenseForm';
import { ExpenseReview } from './ExpenseReview';
import { Reimbursements } from './Reimbursements';
import { Card, EmptyState, FeedbackBanner, LoadingState } from '../../components/ui/Primitives';

type ExpenseTab = 'entry' | 'review' | 'reimbursements';

export function ExpensesPage() {
  const { selectedCampaign, selectedCampaignId } = useCampaigns();
  const [tab, setTab] = useState<ExpenseTab>('entry');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  const [directory, setDirectory] = useState<CampaignDirectoryMember[]>([]);
  const [custodyRows, setCustodyRows] = useState<CustodyBalanceRow[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [obligations, setObligations] = useState<ReimbursementObligationSummary[]>([]);
  const [settlements, setSettlements] = useState<ReimbursementSettlementRecord[]>([]);

  const loadData = useCallback(async () => {
    if (!supabase || !selectedCampaignId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [dirRes, balRes, expRes, obRes, setRes] = await Promise.all([
        supabase.rpc('get_campaign_team_directory', { p_campaign_id: selectedCampaignId }),
        supabase.rpc('get_campaign_custody_balances', { p_campaign_id: selectedCampaignId }),
        supabase
          .from('expenses')
          .select('*')
          .eq('campaign_id', selectedCampaignId)
          .order('expense_date', { ascending: false })
          .order('created_at', { ascending: false })
          .limit(80),
        supabase.rpc('get_reimbursement_obligations_summary', { p_campaign_id: selectedCampaignId }),
        supabase
          .from('reimbursement_settlements')
          .select('*')
          .eq('campaign_id', selectedCampaignId)
          .order('settlement_date', { ascending: false })
          .order('created_at', { ascending: false })
          .limit(50),
      ]);

      const missingAny =
        isMissingDbObjectError(dirRes.error) ||
        isMissingDbObjectError(balRes.error) ||
        isMissingDbObjectError(expRes.error) ||
        isMissingDbObjectError(obRes.error) ||
        isMissingDbObjectError(setRes.error);

      if (missingAny) {
        setFeedback({ tone: 'error', message: PENDING_INC2_MIGRATION_MSG_AR });
      }

      if (!dirRes.error && Array.isArray(dirRes.data)) setDirectory(dirRes.data as CampaignDirectoryMember[]);
      if (!balRes.error && Array.isArray(balRes.data)) setCustodyRows(balRes.data as CustodyBalanceRow[]);
      if (!expRes.error) setExpenses((expRes.data as ExpenseRecord[] | null) ?? []);
      if (!obRes.error && Array.isArray(obRes.data)) setObligations(obRes.data as ReimbursementObligationSummary[]);
      if (!setRes.error) setSettlements((setRes.data as ReimbursementSettlementRecord[] | null) ?? []);
    } catch {
      setFeedback({ tone: 'error', message: 'تعذر الاتصال بقاعدة البيانات لتحميل المصروفات.' });
    }
    setLoading(false);
  }, [selectedCampaignId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  if (!selectedCampaign) {
    return <EmptyState title="اختر حملة أولاً" description="لا توجد حملة مسندة لحسابك." />;
  }

  const pendingCount = expenses.filter((e) => !e.is_reversal && e.review_status === 'pending_review').length;

  return (
    <div className="space-y-5">
      <div className="space-y-0.5">
        <h1 className="text-xl font-bold text-text-primary">المصروفات ورد المستحقات</h1>
        <p className="text-sm text-text-secondary">
          تسجيل المصروفات فوراً ثم مراجعتها ورد مستحقات المشتريات الشخصية لحملة «{selectedCampaign.name}»
        </p>
      </div>

      {feedback && (
        <FeedbackBanner tone={feedback.tone} message={feedback.message} onDismiss={() => setFeedback(null)} />
      )}

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="أقسام المصروفات">
        {(
          [
            { id: 'entry', label: 'تسجيل مصروف' },
            { id: 'review', label: pendingCount > 0 ? `السجل والمراجعة (${pendingCount})` : 'السجل والمراجعة' },
            { id: 'reimbursements', label: 'رد المستحقات' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`min-h-[44px] rounded-xl px-4 text-sm font-semibold cursor-pointer border ${
              tab === item.id
                ? 'bg-brand-primary text-white border-brand-primary'
                : 'bg-surface-card text-text-primary border-border-subtle'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <Card>
        {loading ? (
          <LoadingState label="جاري تحميل بيانات المصروفات..." />
        ) : tab === 'entry' ? (
          <ExpenseForm
            directory={directory}
            custodyRows={custodyRows}
            onSaved={(msg) => {
              setFeedback({ tone: 'success', message: msg });
              void loadData();
            }}
          />
        ) : tab === 'review' ? (
          <ExpenseReview
            expenses={expenses}
            directory={directory}
            onChanged={(msg) => {
              setFeedback({ tone: 'success', message: msg });
              void loadData();
            }}
          />
        ) : (
          <Reimbursements
            obligations={obligations}
            settlements={settlements}
            custodyRows={custodyRows}
            directory={directory}
            onChanged={(msg) => {
              setFeedback({ tone: 'success', message: msg });
              void loadData();
            }}
          />
        )}
      </Card>
    </div>
  );
}
