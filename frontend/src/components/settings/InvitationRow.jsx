import { ROLE_LABELS } from '../../lib/rbac';
import { formatShortDate } from '../../lib/dateFormat';

/** One row in the "Pending Invitations" list (PRD-Fitur-04 §4.1/§4.6). */
export default function InvitationRow({ invitation, canRevoke, onRevokeRequest }) {
  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3 last:border-b-0">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-text-heading">{invitation.email}</p>
        <p className="text-xs text-text-muted">
          Diundang sebagai {ROLE_LABELS[invitation.role] || invitation.role}
          {invitation.expiresAt && ` · kedaluwarsa ${formatShortDate(invitation.expiresAt)}`}
        </p>
      </div>

      {canRevoke && (
        <button
          type="button"
          onClick={() => onRevokeRequest(invitation)}
          className="text-xs font-medium text-status-danger hover:underline"
        >
          Revoke
        </button>
      )}
    </div>
  );
}
