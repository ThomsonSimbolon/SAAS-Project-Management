import { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Users, Sparkles } from 'lucide-react';
import AppShell from '../components/layout/AppShell';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import Skeleton from '../components/ui/Skeleton';
import Alert from '../components/ui/Alert';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import EmptyState from '../components/EmptyState';
import InviteMemberModal from '../components/settings/InviteMemberModal';
import TransferOwnershipModal from '../components/settings/TransferOwnershipModal';
import MemberRow from '../components/settings/MemberRow';
import InvitationRow from '../components/settings/InvitationRow';
import AIUsageDashboard from '../components/settings/AIUsageDashboard';
import useResolvedOrgId from '../hooks/useResolvedOrgId';
import useMembers from '../hooks/useMembers';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import * as memberService from '../services/memberService';
import * as authService from '../services/authService';
import { canInviteMember, canRevokeInvitation, canTransferOwnership, assignableRolesFor } from '../lib/rbac';
import { isSameMember } from '../lib/memberShape';

/**
 * Settings > Members (PRD-Fitur-04 §4.1/§4.3/§4.6) + Danger Zone > Transfer
 * Ownership (§4.5). RBAC gating for every action is derived from `myRole`
 * (this account's own row in the members list — the actual source of truth,
 * not a locally cached role) and the table in §5; see src/lib/rbac.js.
 */
export default function SettingsMembers() {
  const { orgId, isResolving: isResolvingOrg } = useResolvedOrgId();
  const { user, organization, setOrganization } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const { members, invitations, isLoading, error, setMembers, setInvitations } = useMembers(orgId);

  // Tab state: 'members' or 'ai'
  const currentTab = location.pathname.includes('/settings/ai') ? 'ai' : 'members';

  const [isInviteOpen, setInviteOpen] = useState(false);
  const [isTransferOpen, setTransferOpen] = useState(false);
  const [memberPendingRemoval, setMemberPendingRemoval] = useState(null);
  const [invitationPendingRevoke, setInvitationPendingRevoke] = useState(null);
  const [isRemoving, setIsRemoving] = useState(false);
  const [isRevoking, setIsRevoking] = useState(false);

  // User role check for AI Settings access
  const myMembership = members.find((member) => isSameMember(member, user?._id));
  const myRole = myMembership?.role || null;
  const canAccessAiSettings = ['owner', 'admin'].includes(myRole);

  // Fetch org name/plan once orgId is known — needed for the header and for
  // Transfer Ownership's "type the org name to confirm" step (§4.5).
  useEffect(() => {
    if (!orgId || organization?.name) return;
    let cancelled = false;
    authService
      .getOrganization(orgId)
      .then((data) => {
        if (!cancelled && data.organization) setOrganization(data.organization);
      })
      .catch(() => {
        // Non-fatal: the page still works without the org name, Transfer
        // Ownership's confirm-by-name step just can't be completed.
      });
    return () => {
      cancelled = true;
    };
  }, [orgId, organization?.name, setOrganization]);

  async function handleUpdateRole(member, nextRole) {
    const previous = members;
    setMembers((prev) => prev.map((m) => (m._id === member._id ? { ...m, role: nextRole } : m)));
    try {
      await memberService.updateMemberRole(orgId, member._id, nextRole);
      showToast('Role member diperbarui', { variant: 'success' });
    } catch (err) {
      setMembers(previous);
      const code = err.response?.data?.error;
      showToast(code === 'CANNOT_MODIFY_OWNER' ? 'Tidak bisa mengubah role Owner.' : 'Gagal mengubah role.', {
        variant: 'danger',
      });
    }
  }

  async function handleConfirmRemove() {
    if (!memberPendingRemoval) return;
    setIsRemoving(true);
    try {
      await memberService.removeMember(orgId, memberPendingRemoval._id);
      setMembers((prev) => prev.filter((m) => m._id !== memberPendingRemoval._id));
      showToast('Member dihapus dari organisasi', { variant: 'success' });
      setMemberPendingRemoval(null);
    } catch (err) {
      const code = err.response?.data?.error;
      showToast(code === 'CANNOT_MODIFY_OWNER' ? 'Tidak bisa menghapus Owner.' : 'Gagal menghapus member.', {
        variant: 'danger',
      });
    } finally {
      setIsRemoving(false);
    }
  }

  async function handleConfirmRevoke() {
    if (!invitationPendingRevoke) return;
    setIsRevoking(true);
    try {
      await memberService.revokeInvitation(orgId, invitationPendingRevoke._id);
      setInvitations((prev) => prev.filter((inv) => inv._id !== invitationPendingRevoke._id));
      showToast('Undangan dibatalkan', { variant: 'success' });
      setInvitationPendingRevoke(null);
    } catch {
      showToast('Gagal membatalkan undangan.', { variant: 'danger' });
    } finally {
      setIsRevoking(false);
    }
  }

  function handleInvited(invitation) {
    setInvitations((prev) => (prev.some((inv) => inv._id === invitation._id) ? prev : [invitation, ...prev]));
    setInviteOpen(false);
    showToast('Undangan terkirim', { variant: 'success' });
  }

  function handleTransferred(updatedOrganization) {
    setOrganization(updatedOrganization);
    setTransferOpen(false);
    showToast('Kepemilikan organisasi berhasil ditransfer. Kamu sekarang Admin.', { variant: 'success' });
  }

  if (isResolvingOrg) {
    return (
      <AppShell>
        <div className="w-full flex-1 space-y-4 px-4 py-8 sm:px-6 lg:px-8">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-40 w-full" />
        </div>
      </AppShell>
    );
  }

  if (!orgId) {
    // useResolvedOrgId already redirects to onboarding for a genuinely
    // org-less user; this only covers the brief window before that
    // redirect/navigation completes.
    return (
      <AppShell>
        <div className="w-full flex-1 space-y-4 px-4 py-8 sm:px-6 lg:px-8">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-40 w-full" />
        </div>
      </AppShell>
    );
  }

  const canInvite = canInviteMember(myRole);
  const canRevoke = canRevokeInvitation(myRole);
  const canTransfer = canTransferOwnership(myRole);
  const adminMembers = members.filter((m) => m.role === 'admin');

  return (
    <AppShell>
      <div className="w-full flex-1 space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <div>
          <h1 className="text-xl font-semibold text-text-heading">Settings</h1>
          <p className="text-sm text-text-muted">
            {organization?.name ? `Kelola ${organization.name}.` : 'Kelola organisasimu.'}
          </p>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-1 rounded-xl bg-bg-subtle p-1 border border-border w-fit">
          <button
            type="button"
            onClick={() => navigate('/settings/members')}
            className={`flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg transition-all ${
              currentTab === 'members'
                ? 'bg-surface text-accent shadow-sm'
                : 'text-text-muted hover:text-text'
            }`}
          >
            <Users size={16} />
            <span>Members</span>
          </button>
          {canAccessAiSettings && (
            <button
              type="button"
              onClick={() => navigate('/settings/ai')}
              className={`flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg transition-all ${
                currentTab === 'ai'
                  ? 'bg-surface text-accent shadow-sm'
                  : 'text-text-muted hover:text-text'
              }`}
            >
              <Sparkles size={16} />
              <span>AI Settings</span>
            </button>
          )}
        </div>

        {currentTab === 'ai' ? (
          // AI Settings Tab Content
          <AIUsageDashboard />
        ) : (
          // Members Tab Content
          <>
            {error && (
              <Alert variant="danger">Gagal memuat data member. Coba muat ulang halaman.</Alert>
            )}

            <section>
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="text-sm font-semibold text-text-heading">Members</h2>
                {canInvite && (
                  <Button className="w-auto" onClick={() => setInviteOpen(true)}>
                    + Invite Member
                  </Button>
                )}
              </div>

              <Card className="p-0">
                {isLoading ? (
                  <div className="space-y-3 p-4">
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                  </div>
                ) : members.length === 0 ? (
                  <EmptyState className="border-none" title="Belum ada member" description="Undang anggota tim untuk mulai berkolaborasi." />
                ) : (
                  members.map((member) => (
                    <MemberRow
                      key={member._id}
                      member={member}
                      myRole={myRole}
                      currentUserId={user?._id}
                      onUpdateRole={handleUpdateRole}
                      onRemoveRequest={setMemberPendingRemoval}
                    />
                  ))
                )}
              </Card>
            </section>

            {(invitations.length > 0 || canInvite) && (
              <section>
                <h2 className="mb-3 text-sm font-semibold text-text-heading">Pending Invitations</h2>
                <Card className="p-0">
                  {isLoading ? (
                    <div className="space-y-3 p-4">
                      <Skeleton className="h-10 w-full" />
                    </div>
                  ) : invitations.length === 0 ? (
                    <EmptyState className="border-none" title="Tidak ada undangan tertunda" />
                  ) : (
                    invitations.map((invitation) => (
                      <InvitationRow
                        key={invitation._id}
                        invitation={invitation}
                        canRevoke={canRevoke}
                        onRevokeRequest={setInvitationPendingRevoke}
                      />
                    ))
                  )}
                </Card>
              </section>
            )}

            {canTransfer && (
              <section>
                <h2 className="mb-3 text-sm font-semibold text-status-danger">Danger Zone</h2>
                <Card className="border-status-danger/30">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-text-heading">Transfer Ownership</p>
                      <p className="text-sm text-text-muted">
                        Jadikan salah satu Admin sebagai Owner baru. Akunmu akan diturunkan jadi Admin.
                      </p>
                    </div>
                    <Button variant="danger" className="w-auto" onClick={() => setTransferOpen(true)}>
                      Transfer Ownership
                    </Button>
                  </div>
                </Card>
              </section>
            )}
          </>
        )}
      </div>

      <InviteMemberModal
        isOpen={isInviteOpen}
        orgId={orgId}
        assignableRoles={assignableRolesFor(myRole)}
        onClose={() => setInviteOpen(false)}
        onInvited={handleInvited}
      />

      <TransferOwnershipModal
        isOpen={isTransferOpen}
        orgId={orgId}
        orgName={organization?.name}
        adminMembers={adminMembers.filter((m) => !isSameMember(m, user?._id))}
        onClose={() => setTransferOpen(false)}
        onTransferred={handleTransferred}
      />

      <ConfirmDialog
        isOpen={Boolean(memberPendingRemoval)}
        title="Hapus member?"
        description={
          memberPendingRemoval
            ? `${memberPendingRemoval.role === 'project_manager' ? 'Member ini berperan sebagai Project Manager — jika ia satu-satunya PM aktif di sebuah project, project tersebut akan sementara tanpa PM. ' : ''}Task yang sudah di-assign ke member ini akan tetap ada.`
            : ''
        }
        confirmLabel="Ya, hapus"
        isSubmitting={isRemoving}
        onConfirm={handleConfirmRemove}
        onCancel={() => setMemberPendingRemoval(null)}
      />

      <ConfirmDialog
        isOpen={Boolean(invitationPendingRevoke)}
        title="Batalkan undangan?"
        description={invitationPendingRevoke ? `Undangan untuk ${invitationPendingRevoke.email} akan dibatalkan dan link di emailnya tidak berlaku lagi.` : ''}
        confirmLabel="Ya, batalkan"
        isSubmitting={isRevoking}
        onConfirm={handleConfirmRevoke}
        onCancel={() => setInvitationPendingRevoke(null)}
      />
    </AppShell>
  );
}
