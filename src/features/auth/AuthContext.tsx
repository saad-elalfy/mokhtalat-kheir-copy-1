import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../../lib/supabase';
import type { CampaignMembership, UserProfile } from '../../types/domain';

interface AuthContextValue {
  configured: boolean;
  loading: boolean;
  session: Session | null;
  profile: UserProfile | null;
  memberships: CampaignMembership[];
  isActive: boolean;
  isSystemAdmin: boolean;
  error: string | null;
  signIn: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState<boolean>(Boolean(supabase));
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [memberships, setMemberships] = useState<CampaignMembership[]>([]);
  const [error, setError] = useState<string | null>(null);

  const loadAccountData = useCallback(async (activeSession: Session | null) => {
    if (!supabase || !activeSession) {
      setProfile(null);
      setMemberships([]);
      setError(null);
      setLoading(false);
      return;
    }

    setError(null);
    try {
      const { data: profileData, error: profileError } = await supabase
        .from('user_profiles')
        .select('*')
        .eq('id', activeSession.user.id)
        .maybeSingle();

      if (profileError) {
        setProfile(null);
        setMemberships([]);
        setError('تعذر قراءة ملف الحساب من الخادم. تأكد من تطبيق ترحيلات قاعدة البيانات.');
        setLoading(false);
        return;
      }

      const loadedProfile = (profileData as UserProfile | null) ?? null;
      setProfile(loadedProfile);

      if (!loadedProfile || loadedProfile.status !== 'active') {
        setMemberships([]);
        setLoading(false);
        return;
      }

      const { data: memData, error: memError } = await supabase
        .from('campaign_memberships')
        .select('*')
        .eq('user_id', activeSession.user.id)
        .eq('is_active', true);

      if (memError) {
        setMemberships([]);
        setError('تعذر تحميل عضويات الحملات.');
      } else {
        setMemberships((memData as CampaignMembership[] | null) ?? []);
      }
    } catch {
      setProfile(null);
      setMemberships([]);
      setError('تعذر الاتصال بخادم Supabase مؤقتاً. تحقق من الاتصال ثم أعد المحاولة.');
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        setSession(data.session ?? null);
        void loadAccountData(data.session ?? null);
      })
      .catch(() => {
        if (!mounted) return;
        setSession(null);
        setError('تعذر التحقق من الجلسة الحالية مؤقتاً.');
        setLoading(false);
      });

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      void loadAccountData(nextSession);
    });

    return () => {
      mounted = false;
      subscription.subscription.unsubscribe();
    };
  }, [loadAccountData]);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) {
      return { ok: false, error: 'لم يتم تهيئة اتصال Supabase بعد.' };
    }
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (signInError) {
      return {
        ok: false,
        error: 'بيانات الدخول غير صحيحة أو تعذر التحقق من الحساب.',
      };
    }
    return { ok: true };
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    setMemberships([]);
    setError(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    await loadAccountData(session);
  }, [loadAccountData, session]);

  const isActive = Boolean(profile && profile.status === 'active');
  const isSystemAdmin = Boolean(isActive && profile?.is_system_admin);

  return (
    <AuthContext.Provider
      value={{
        configured: Boolean(supabase),
        loading,
        session,
        profile,
        memberships,
        isActive,
        isSystemAdmin,
        error,
        signIn,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
