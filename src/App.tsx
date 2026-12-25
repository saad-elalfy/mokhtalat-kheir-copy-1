import React, { useState } from 'react';
import { AuthProvider, useAuth } from './features/auth/AuthContext';
import { BrandingProvider } from './features/branding/BrandingContext';
import { LoginPage } from './features/auth/LoginPage';
import { CampaignProvider } from './features/campaigns/CampaignContext';
import { AdminPage } from './features/admin/AdminPage';
import { DonationsPage } from './features/donations/DonationsPage';
import { ExpensesPage } from './features/expenses/ExpensesPage';
import { CustodyPage } from './features/custody/CustodyPage';
import { BeneficiariesPage } from './features/beneficiaries/BeneficiariesPage';
import { BagRequestsPage } from './features/bag-requests/BagRequestsPage';
import { DistributionPage } from './features/distribution/DistributionPage';
import { ReportsPage } from './features/reports/ReportsPage';
import { AppShell, type AppRoute } from './components/layout/AppShell';
import { HomeInc1 } from './HomeInc1';
import { Button } from './components/ui/Button';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { Card, FeedbackBanner, LoadingState } from './components/ui/Primitives';

function AuthenticatedGate() {
  const { configured, loading, session, profile, isActive, error, signOut } = useAuth();
  const [route, setRoute] = useState<AppRoute>('home');

  if (!configured || !session) {
    return <LoginPage />;
  }

  if (loading) {
    return (
      <main className="min-h-[100dvh] flex items-center justify-center bg-surface-bg p-4">
        <div className="w-full max-w-sm">
          <LoadingState label="جاري التحقق من الجلسة..." />
        </div>
      </main>
    );
  }

  // Deactivated user lockout (FR-006 / PM #1) — fail closed!
  if (!isActive || !profile) {
    return (
      <main className="min-h-[100dvh] flex items-center justify-center bg-surface-bg p-4">
        <Card className="w-full max-w-md space-y-4">
          <h1 className="text-xl font-bold text-text-primary">الحساب غير مفعّل</h1>
          <FeedbackBanner
            tone="error"
            message={
              error ??
              'تم تعطيل هذا الحساب أو لم يتم تفعيله بعد من قبل مدير المجموعة. لا يمكنك الوصول إلى أي بيانات تشغيلية، مع بقاء أي سجلات تاريخية محفوظة.'
            }
          />
          <Button variant="secondary" fullWidth onClick={() => void signOut()}>
            تسجيل الخروج
          </Button>
        </Card>
      </main>
    );
  }

  return (
    <CampaignProvider>
      <AppShell currentRoute={route} onNavigate={setRoute}>
        {route === 'admin' ? (
          <AdminPage onBack={() => setRoute('home')} />
        ) : route === 'donations' ? (
          <DonationsPage />
        ) : route === 'expenses' ? (
          <ExpensesPage />
        ) : route === 'custody' ? (
          <CustodyPage />
        ) : route === 'beneficiaries' ? (
          <BeneficiariesPage />
        ) : route === 'bag-requests' ? (
          <BagRequestsPage />
        ) : route === 'distribution' ? (
          <DistributionPage />
        ) : route === 'reports' ? (
          <ReportsPage />
        ) : (
          <HomeInc1 onNavigate={setRoute} />
        )}
      </AppShell>
    </CampaignProvider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrandingProvider>
        <AuthProvider>
          <AuthenticatedGate />
        </AuthProvider>
      </BrandingProvider>
    </ErrorBoundary>
  );
}
