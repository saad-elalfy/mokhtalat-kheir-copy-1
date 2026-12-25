import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import {
  DEFAULT_APP_BRANDING,
  mergePublicBranding,
  type AppBrandingPublic,
} from '../../lib/branding';

interface BrandingContextValue {
  branding: AppBrandingPublic;
  loading: boolean;
  refreshBranding: () => Promise<void>;
  applyBranding: (next: Partial<AppBrandingPublic>) => void;
}

const BrandingContext = createContext<BrandingContextValue>({
  branding: DEFAULT_APP_BRANDING,
  loading: false,
  refreshBranding: async () => {},
  applyBranding: () => {},
});

function syncDocumentMeta(branding: AppBrandingPublic): void {
  if (typeof document === 'undefined') return;
  const title = `${branding.english_name} — ${branding.arabic_name}`;
  document.title = title;

  const ogTitle = document.querySelector('meta[property="og:title"]');
  if (ogTitle) {
    ogTitle.setAttribute('content', title);
  }

  const descText = branding.tagline
    ? `${branding.arabic_name} (${branding.english_name}) — ${branding.tagline}`
    : `${branding.arabic_name} (${branding.english_name})`;

  const metaDesc = document.querySelector('meta[name="description"]');
  if (metaDesc) {
    metaDesc.setAttribute('content', descText);
  }

  const ogDesc = document.querySelector('meta[property="og:description"]');
  if (ogDesc) {
    ogDesc.setAttribute('content', descText);
  }
}

export function BrandingProvider({ children }: { children: React.ReactNode }) {
  const [branding, setBranding] = useState<AppBrandingPublic>(DEFAULT_APP_BRANDING);
  const [loading, setLoading] = useState<boolean>(Boolean(supabase));

  const fetchBranding = useCallback(async () => {
    if (!supabase) {
      setBranding(DEFAULT_APP_BRANDING);
      setLoading(false);
      return;
    }

    try {
      const { data, error } = await supabase
        .from('app_branding_settings')
        .select('arabic_name, english_name, tagline, logo_url, updated_at')
        .limit(1)
        .maybeSingle();

      if (!error && data) {
        setBranding(mergePublicBranding(data as Partial<AppBrandingPublic>));
      } else {
        setBranding((prev) => prev || DEFAULT_APP_BRANDING);
      }
    } catch {
      // Keep current or default branding gracefully if network/migration is unavailable
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchBranding();
  }, [fetchBranding]);

  useEffect(() => {
    syncDocumentMeta(branding);
  }, [branding]);

  const applyBranding = useCallback((next: Partial<AppBrandingPublic>) => {
    setBranding((prev) => mergePublicBranding({ ...prev, ...next }));
  }, []);

  return (
    <BrandingContext.Provider
      value={{
        branding,
        loading,
        refreshBranding: fetchBranding,
        applyBranding,
      }}
    >
      {children}
    </BrandingContext.Provider>
  );
}

export function useBranding(): BrandingContextValue {
  return useContext(BrandingContext);
}
