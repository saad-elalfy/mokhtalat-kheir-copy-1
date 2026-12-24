import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../auth/AuthContext';
import type { Campaign, CampaignMembership, CampaignRole } from '../../types/domain';

interface CampaignContextValue {
  campaigns: Campaign[];
  selectedCampaign: Campaign | null;
  selectedCampaignId: string | null;
  selectedMembership: CampaignMembership | null;
  selectedRole: CampaignRole | null;
  isCampaignAdmin: boolean;
  loading: boolean;
  error: string | null;
  selectCampaign: (campaignId: string) => void;
  refreshCampaigns: () => Promise<void>;
}

const CampaignContext = createContext<CampaignContextValue | null>(null);

export function CampaignProvider({ children }: { children: React.ReactNode }) {
  const { isActive, memberships, session } = useAuth();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [selectedCampaignId, setSelectedCampaignId] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const refreshCampaigns = useCallback(async () => {
    if (!supabase || !session || !isActive) {
      setCampaigns([]);
      setSelectedCampaignId(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const { data, error: fetchError } = await supabase
        .from('campaigns')
        .select('*')
        .order('start_date', { ascending: false });

      if (fetchError) {
        setCampaigns([]);
        setError('تعذر تحميل قائمة الحملات المسندة إليك.');
        setLoading(false);
        return;
      }

      const loaded = (data as Campaign[] | null) ?? [];
      setCampaigns(loaded);
      setSelectedCampaignId((prev) => {
        if (prev && loaded.some((c) => c.id === prev)) return prev;
        const firstActive = loaded.find((c) => c.status === 'active');
        return firstActive?.id ?? loaded[0]?.id ?? null;
      });
    } catch {
      setCampaigns([]);
      setError('تعذر الاتصال بخادم Supabase لتحميل الحملات.');
    }
    setLoading(false);
  }, [isActive, session]);

  useEffect(() => {
    void refreshCampaigns();
  }, [refreshCampaigns, memberships.length]);

  const selectCampaign = useCallback((campaignId: string) => {
    setSelectedCampaignId(campaignId);
  }, []);

  const selectedCampaign = campaigns.find((c) => c.id === selectedCampaignId) ?? null;
  const selectedMembership =
    memberships.find((m) => m.campaign_id === selectedCampaignId && m.is_active) ?? null;
  const selectedRole = selectedMembership?.role ?? null;
  const isCampaignAdmin = selectedRole === 'admin';

  return (
    <CampaignContext.Provider
      value={{
        campaigns,
        selectedCampaign,
        selectedCampaignId,
        selectedMembership,
        selectedRole,
        isCampaignAdmin,
        loading,
        error,
        selectCampaign,
        refreshCampaigns,
      }}
    >
      {children}
    </CampaignContext.Provider>
  );
}

export function useCampaigns(): CampaignContextValue {
  const ctx = useContext(CampaignContext);
  if (!ctx) throw new Error('useCampaigns must be used inside CampaignProvider');
  return ctx;
}
