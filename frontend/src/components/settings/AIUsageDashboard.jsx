import { useEffect, useState } from 'react';
import { Sparkles, TrendingUp, Calendar, Clock, Loader2, AlertTriangle } from 'lucide-react';
import Card from '../ui/Card';
import Skeleton from '../ui/Skeleton';
import Alert from '../ui/Alert';
import Button from '../ui/Button';
import Badge from '../ui/Badge';
import useResolvedOrgId from '../../hooks/useResolvedOrgId';
import { useAuth } from '../../hooks/useAuth';
import * as aiService from '../../services/aiService';

/**
 * AIUsageDashboard - Display AI usage statistics for organization
 *
 * Features:
 * - Shows used this month vs monthly limit
 * - Progress bar visualization
 * - Reset date
 * - Recent generations list
 * - Admin only (RBAC)
 */
export default function AIUsageDashboard() {
  const { orgId } = useResolvedOrgId();
  const { organization } = useAuth();

  const [usage, setUsage] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const fetchUsage = async (showRefreshLoader = false) => {
    if (!orgId) return;

    if (showRefreshLoader) setIsRefreshing(true);
    else setIsLoading(true);
    setError(null);

    try {
      const data = await aiService.getAiUsage(orgId);
      setUsage(data);
    } catch (err) {
      console.error('Failed to fetch AI usage:', err);
      setError(err.response?.data?.message || 'Gagal memuat data penggunaan AI');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetchUsage();
  }, [orgId]);

  const handleRefresh = () => fetchUsage(true);

  // Check if user has access (owner or admin only per PRD §7)
  const userRole = organization?.role;
  const hasAccess = ['owner', 'admin'].includes(userRole);

  if (!hasAccess) {
    return (
      <div className="space-y-4">
        <Alert variant="warning" className="flex items-center gap-2">
          <AlertTriangle size={16} />
          <span>Hanya Owner dan Admin yang dapat melihat statistik penggunaan AI.</span>
        </Alert>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-4">
        <Alert variant="danger">{error}</Alert>
        <Button variant="secondary" onClick={handleRefresh}>
          Coba Lagi
        </Button>
      </div>
    );
  }

  if (!usage) return null;

  const { usedThisMonth = 0, monthlyLimit = 20, resetAt, recentGenerations = [] } = usage;

  const usagePercent = monthlyLimit > 0 ? Math.min((usedThisMonth / monthlyLimit) * 100, 100) : 0;
  const isNearLimit = usagePercent >= 80;
  const isAtLimit = usedThisMonth >= monthlyLimit;

  const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    const date = new Date(dateStr);
    return date.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  };

  const formatDateTime = (dateStr) => {
    if (!dateStr) return '-';
    const date = new Date(dateStr);
    return date.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'accepted':
        return <Badge className="bg-green-500/10 text-green-600 border-green-500/20">Diterima</Badge>;
      case 'rejected':
        return <Badge className="bg-red-500/10 text-red-600 border-red-500/20">Ditolak</Badge>;
      case 'partially_accepted':
        return <Badge className="bg-yellow-500/10 text-yellow-600 border-yellow-500/20">Sebagian</Badge>;
      case 'pending_review':
        return <Badge className="bg-blue-500/10 text-blue-600 border-blue-500/20">Menunggu</Badge>;
      default:
        return <Badge>{status}</Badge>;
    }
  };

  const getTypeBadge = (type) => {
    switch (type) {
      case 'quick_add':
        return <Badge className="bg-purple-500/10 text-purple-600 border-purple-500/20">Quick Add</Badge>;
      case 'breakdown':
        return <Badge className="bg-indigo-500/10 text-indigo-600 border-indigo-500/20">Breakdown</Badge>;
      default:
        return <Badge>{type}</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Usage Overview Card */}
      <Card className="p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Sparkles size={20} className="text-accent" />
            <h3 className="text-lg font-semibold text-text-heading">Penggunaan AI Bulan Ini</h3>
          </div>
          <Button variant="ghost" size="sm" onClick={handleRefresh} disabled={isRefreshing}>
            <Clock size={14} className={isRefreshing ? 'animate-spin' : ''} />
          </Button>
        </div>

        {/* Usage Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
          <div className="text-center p-4 rounded-xl bg-bg-subtle">
            <p className="text-3xl font-bold text-text-heading">{usedThisMonth}</p>
            <p className="text-sm text-text-muted">Generasi Terpakai</p>
          </div>
          <div className="text-center p-4 rounded-xl bg-bg-subtle">
            <p className="text-3xl font-bold text-text-heading">{monthlyLimit}</p>
            <p className="text-sm text-text-muted">Batas Bulanan</p>
          </div>
          <div className="text-center p-4 rounded-xl bg-bg-subtle">
            <p className="text-3xl font-bold text-text-heading">
              {monthlyLimit - usedThisMonth}
            </p>
            <p className="text-sm text-text-muted">Sisa Kuota</p>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="text-text-muted">Penggunaan</span>
            <span className="font-semibold text-text-heading">
              {usagePercent.toFixed(0)}%
            </span>
          </div>
          <div className="h-3 rounded-full bg-bg-subtle overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                isAtLimit
                  ? 'bg-red-500'
                  : isNearLimit
                  ? 'bg-yellow-500'
                  : 'bg-accent'
              }`}
              style={{ width: `${usagePercent}%` }}
            />
          </div>
        </div>

        {/* Reset Date */}
        <div className="flex items-center gap-2 mt-4 pt-4 border-t border-border">
          <Calendar size={14} className="text-text-muted" />
          <span className="text-sm text-text-muted">
            Reset quota pada:{' '}
            <span className="font-semibold text-text-heading">{formatDate(resetAt)}</span>
          </span>
        </div>

        {/* Limit Warning */}
        {isAtLimit && (
          <div className="mt-4 p-3 rounded-xl bg-red-500/10 border border-red-500/20">
            <p className="text-sm text-red-600 font-medium">
              Kuota AI bulan ini sudah habis. Upgrade ke plan lebih tinggi untuk继续 menggunakan fitur AI.
            </p>
          </div>
        )}
      </Card>

      {/* Recent Generations */}
      <Card className="p-6">
        <div className="flex items-center gap-2 mb-4">
          <TrendingUp size={20} className="text-accent" />
          <h3 className="text-lg font-semibold text-text-heading">Riwayat Generasi AI</h3>
        </div>

        {recentGenerations.length === 0 ? (
          <p className="text-sm text-text-muted italic text-center py-4">
            Belum ada generasi AI bulan ini
          </p>
        ) : (
          <div className="space-y-3">
            {recentGenerations.map((gen) => (
              <div
                key={gen.id}
                className="flex items-center justify-between p-3 rounded-lg bg-bg-subtle border border-border"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {getTypeBadge(gen.type)}
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-text truncate">
                      {gen.tasksCreatedCount} task dibuat
                    </p>
                    <p className="text-xs text-text-muted">{formatDateTime(gen.createdAt)}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {gen.estimatedCostUsd > 0 && (
                    <span className="text-xs text-text-muted">
                      ~${gen.estimatedCostUsd.toFixed(4)}
                    </span>
                  )}
                  {getStatusBadge(gen.status)}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Tips */}
      <Card className="p-4 bg-accent/5 border-accent/20">
        <h4 className="text-sm font-semibold text-text-heading mb-2 flex items-center gap-2">
          <Sparkles size={14} className="text-accent" />
          Tips Penggunaan AI
        </h4>
        <ul className="text-sm text-text-muted space-y-1">
          <li>• Quick Add cocok untuk membuat task tunggal dari deskripsi cepat</li>
          <li>• Breakdown cocok untuk memecah goal besar menjadi banyak task terstruktur</li>
          <li>• Task yang ditolak tetap计入 kuota bulanan (API sudah terpakai)</li>
        </ul>
      </Card>
    </div>
  );
}
