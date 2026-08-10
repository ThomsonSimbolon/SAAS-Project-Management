import { useEffect } from 'react';
import { Sparkles } from 'lucide-react';
import AppShell from '../components/layout/AppShell';
import Skeleton from '../components/ui/Skeleton';
import AIUsageDashboard from '../components/settings/AIUsageDashboard';
import useResolvedOrgId from '../hooks/useResolvedOrgId';
import { useAuth } from '../hooks/useAuth';

/**
 * Settings > AI Settings (PRD-Fitur-06 §7 RBAC)
 * Only Owner and Admin can view this page
 */
export default function SettingsAISettings() {
  const { orgId, isResolving: isResolvingOrg } = useResolvedOrgId();
  const { organization } = useAuth();

  // Fetch org info if not available
  useEffect(() => {
    if (!orgId || organization?.name) return;
    // Organization info is fetched by useResolvedOrgId or useAuth
  }, [orgId, organization]);

  if (isResolvingOrg) {
    return (
      <AppShell>
        <div className="w-full flex-1 space-y-4 px-4 py-8 sm:px-6 lg:px-8">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      </AppShell>
    );
  }

  if (!orgId) {
    return (
      <AppShell>
        <div className="w-full flex-1 space-y-4 px-4 py-8 sm:px-6 lg:px-8">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-40 w-full" />
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="w-full flex-1 space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        {/* Header */}
        <div>
          <h1 className="text-xl font-semibold text-text-heading flex items-center gap-2">
            <Sparkles size={22} className="text-accent" />
            <span>Pengaturan AI</span>
          </h1>
          <p className="text-sm text-text-muted mt-1">
            Kelola penggunaan fitur AI Assistant untuk organisasi Anda.
          </p>
        </div>

        {/* AI Usage Dashboard */}
        <AIUsageDashboard />
      </div>
    </AppShell>
  );
}
