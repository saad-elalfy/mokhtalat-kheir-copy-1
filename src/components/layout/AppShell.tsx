import React, { useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  HandCoins,
  Home,
  LogOut,
  Menu,
  Package,
  Receipt,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../features/auth/AuthContext';
import { useBranding } from '../../features/branding/BrandingContext';
import { useCampaigns } from '../../features/campaigns/CampaignContext';
import { CAMPAIGN_STATUS_LABELS_AR, ROLE_LABELS_AR } from '../../types/domain';
import { BrandLogo } from '../ui/BrandLogo';
import { StatusBadge } from '../ui/Primitives';

export type AppRoute =
  | 'home'
  | 'donations'
  | 'expenses'
  | 'custody'
  | 'beneficiaries'
  | 'bag-requests'
  | 'distribution'
  | 'reports'
  | 'admin';

interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  route?: AppRoute;
  futureIncrement?: string;
  visible: boolean;
}

export function AppShell({
  currentRoute,
  onNavigate,
  children,
}: {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  children: React.ReactNode;
}) {
  const { profile, isSystemAdmin, signOut } = useAuth();
  const { branding } = useBranding();
  const { campaigns, selectedCampaign, selectedCampaignId, selectedRole, selectCampaign, isCampaignAdmin } =
    useCampaigns();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const canOpenAdmin = isSystemAdmin || isCampaignAdmin;
  const isSupervisorOrAdmin = isSystemAdmin || selectedRole === 'admin' || selectedRole === 'supervisor';

  const primaryNav: NavItem[] = [
    { id: 'home', label: 'الرئيسية', icon: Home, route: 'home', visible: true },
    { id: 'donations', label: 'التبرعات', icon: HandCoins, route: 'donations', visible: true },
    { id: 'expenses', label: 'المصروفات', icon: Receipt, route: 'expenses', visible: true },
    { id: 'custody', label: 'عهدتي', icon: ArrowLeftRight, route: 'custody', visible: true },
  ];

  const secondaryNav: NavItem[] = [
    { id: 'beneficiaries', label: 'المستحقون', icon: Users, route: 'beneficiaries', visible: true },
    { id: 'bag-requests', label: 'طلبات الشنط', icon: Package, route: 'bag-requests', visible: true },
    { id: 'distribution', label: 'التجهيز والتوزيع', icon: Package, route: 'distribution', visible: true },
    {
      id: 'reports',
      label: 'التقارير',
      icon: BarChart3,
      route: 'reports',
      visible: isSupervisorOrAdmin,
    },
    {
      id: 'admin',
      label: 'إدارة الحملة والفريق',
      icon: Settings,
      route: 'admin',
      visible: canOpenAdmin,
    },
  ];

  const handleSelectNav = (item: NavItem) => {
    setDrawerOpen(false);
    if (item.route) onNavigate(item.route);
  };

  return (
    <div className="min-h-[100dvh] bg-surface-bg flex flex-col lg:flex-row">
      {/* Desktop right-side RTL sidebar (ux-plan.md §6) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 border-e border-border-subtle bg-surface-card">
        <div className="p-4 border-b border-border-subtle flex items-center gap-3">
          <BrandLogo logoUrl={branding.logo_url} alt={branding.arabic_name} size="md" />
          <div className="min-w-0 space-y-0.5">
            <div className="text-lg font-bold text-brand-primary truncate">{branding.arabic_name}</div>
            <p className="text-xs text-text-secondary truncate">
              {branding.tagline ?? 'جروب الخير — نظام إدارة الحملات'}
            </p>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1" aria-label="التنقل الرئيسي">
          {primaryNav.map((item) => {
            const Icon = item.icon;
            const active = item.route === currentRoute;
            const disabled = Boolean(item.futureIncrement);
            return (
              <button
                key={item.id}
                type="button"
                disabled={disabled}
                onClick={() => handleSelectNav(item)}
                className={`w-full min-h-[44px] flex items-center justify-between gap-2 rounded-xl px-3 text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-brand-primary-soft text-brand-primary'
                    : disabled
                      ? 'text-text-secondary/60 cursor-not-allowed'
                      : 'text-text-primary hover:bg-surface-bg cursor-pointer'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                  {item.label}
                </span>
                {item.futureIncrement && (
                  <span className="text-[11px] font-medium text-text-secondary/80">
                    قريباً
                  </span>
                )}
              </button>
            );
          })}

          <div className="pt-3 mt-3 border-t border-border-subtle space-y-1">
            {secondaryNav
              .filter((item) => item.visible)
              .map((item) => {
                const Icon = item.icon;
                const active = item.route === currentRoute;
                const disabled = Boolean(item.futureIncrement);
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => handleSelectNav(item)}
                    className={`w-full min-h-[44px] flex items-center justify-between gap-2 rounded-xl px-3 text-sm font-semibold transition-colors ${
                      active
                        ? 'bg-brand-primary-soft text-brand-primary'
                        : disabled
                          ? 'text-text-secondary/60 cursor-not-allowed'
                          : 'text-text-primary hover:bg-surface-bg cursor-pointer'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                      {item.label}
                    </span>
                    {item.futureIncrement && (
                      <span className="text-[11px] font-medium text-text-secondary/80">
                        قريباً
                      </span>
                    )}
                  </button>
                );
              })}
          </div>
        </nav>

        <div className="p-3 border-t border-border-subtle space-y-2">
          <div className="px-2 space-y-0.5">
            <p className="text-sm font-bold text-text-primary truncate">{profile?.full_name}</p>
            <p className="text-xs text-text-secondary">
              {isSystemAdmin
                ? 'مدير النظام'
                : selectedRole
                  ? ROLE_LABELS_AR[selectedRole]
                  : 'بدون حملة مسندة'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            className="w-full min-h-[44px] flex items-center gap-2.5 rounded-xl px-3 text-sm font-semibold text-status-error hover:bg-status-error-soft cursor-pointer"
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            تسجيل الخروج
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Sticky Mobile/Desktop Top Bar */}
        <header className="sticky top-0 z-30 border-b border-border-subtle bg-surface-card/95 backdrop-blur px-4 py-2.5">
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="lg:hidden flex items-center gap-2 shrink-0">
                <BrandLogo logoUrl={branding.logo_url} alt={branding.arabic_name} size="sm" />
                <span className="text-base font-bold text-brand-primary whitespace-nowrap">
                  {branding.arabic_name}
                </span>
              </div>
              {selectedCampaign ? (
                <div className="flex items-center gap-2 min-w-0">
                  {campaigns.length > 1 ? (
                    <select
                      aria-label="اختيار الحملة الحالية"
                      value={selectedCampaignId ?? ''}
                      onChange={(e) => selectCampaign(e.target.value)}
                      className="min-h-[40px] max-w-[180px] sm:max-w-[260px] rounded-xl border border-border-subtle bg-surface-bg px-2.5 text-sm font-semibold text-text-primary"
                    >
                      {campaigns.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="text-sm font-semibold text-text-primary truncate">
                      {selectedCampaign.name}
                    </span>
                  )}
                  <span className="hidden sm:inline-flex">
                    <StatusBadge
                      label={CAMPAIGN_STATUS_LABELS_AR[selectedCampaign.status]}
                      tone={selectedCampaign.status === 'active' ? 'success' : 'neutral'}
                    />
                  </span>
                </div>
              ) : (
                <span className="text-xs text-text-secondary truncate">لا توجد حملة مسندة</span>
              )}
            </div>

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="فتح قائمة المزيد"
              className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-border-subtle bg-surface-bg text-text-primary cursor-pointer"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 px-4 py-5 pb-24 lg:pb-8">
          <div className="mx-auto max-w-4xl space-y-5">{children}</div>
        </main>

        {/* Mobile Bottom Navigation (4 items + المزيد per ux-plan.md §6) */}
        <nav
          aria-label="التنقل السفلي"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-border-subtle bg-surface-card"
        >
          <div className="grid grid-cols-5">
            {primaryNav.map((item) => {
              const Icon = item.icon;
              const active = item.route === currentRoute;
              const disabled = Boolean(item.futureIncrement);
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleSelectNav(item)}
                  className={`min-h-[58px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
                    active
                      ? 'text-brand-primary'
                      : disabled
                        ? 'text-text-secondary/50'
                        : 'text-text-secondary'
                  }`}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className={`min-h-[58px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer ${
                currentRoute === 'admin' ||
                currentRoute === 'reports' ||
                currentRoute === 'beneficiaries' ||
                currentRoute === 'bag-requests' ||
                currentRoute === 'distribution'
                  ? 'text-brand-primary'
                  : 'text-text-secondary'
              }`}
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
              <span>المزيد</span>
            </button>
          </div>
        </nav>
      </div>

      {/* Mobile "المزيد" Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-start bg-black/45 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="قائمة المزيد"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="w-72 max-w-[85vw] h-full bg-surface-card p-4 flex flex-col justify-between shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-border-subtle pb-3">
                <div>
                  <p className="font-bold text-text-primary">{profile?.full_name}</p>
                  <p className="text-xs text-text-secondary">
                    {isSystemAdmin
                      ? 'مدير النظام'
                      : selectedRole
                        ? ROLE_LABELS_AR[selectedRole]
                        : 'بدون حملة مسندة'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="إغلاق القائمة"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-surface-bg cursor-pointer"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              <div className="space-y-1">
                {secondaryNav
                  .filter((item) => item.visible)
                  .map((item) => {
                    const Icon = item.icon;
                    const disabled = Boolean(item.futureIncrement);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => handleSelectNav(item)}
                        className={`w-full min-h-[44px] flex items-center justify-between rounded-xl px-3 text-sm font-semibold ${
                          disabled
                            ? 'text-text-secondary/60 cursor-not-allowed'
                            : 'text-text-primary hover:bg-surface-bg cursor-pointer'
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <Icon className="h-5 w-5" aria-hidden="true" />
                          {item.label}
                        </span>
                        {item.futureIncrement && (
                          <span className="text-[11px] text-text-secondary">قريباً</span>
                        )}
                      </button>
                    );
                  })}
              </div>

              <p className="text-xs text-text-secondary leading-relaxed rounded-xl bg-surface-bg p-3">
                {branding.arabic_name} — جروب الخير بالمختلط، المنصورة.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                void signOut();
              }}
              className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-status-error/30 text-sm font-semibold text-status-error hover:bg-status-error-soft cursor-pointer"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              تسجيل الخروج
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
