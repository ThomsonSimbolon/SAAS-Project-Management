import { useState } from 'react';
import { Crown, ShieldCheck, Kanban, User, Trash2 } from 'lucide-react';
import Select from '../ui/Select';
import { Avatar } from '../ui/Avatar';
import { ROLE_LABELS, assignableRolesFor, canRemoveMember, canUpdateMemberRole } from '../../lib/rbac';
import { getMemberEmail, getMemberName, getMemberUserId } from '../../lib/memberShape';
import { formatShortDate } from '../../lib/dateFormat';

const ROLE_BADGE_CONFIG = {
  owner: { color: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20', icon: Crown },
  admin: { color: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20', icon: ShieldCheck },
  project_manager: { color: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20', icon: Kanban },
  member: { color: 'bg-zinc-500/10 text-zinc-600 dark:text-zinc-400 border-zinc-500/20', icon: User },
};

export default function MemberRow({ member, myRole, currentUserId, onUpdateRole, onRemoveRequest }) {
  const [isUpdating, setIsUpdating] = useState(false);
  const userId = getMemberUserId(member);
  const isSelf = userId === currentUserId;
  const role = member.role;

  const canEditRole = canUpdateMemberRole(myRole, role, isSelf);
  const canRemove = canRemoveMember(myRole, role, isSelf);
  const roleOptions = assignableRolesFor(myRole);

  async function handleRoleChange(event) {
    const nextRole = event.target.value;
    if (nextRole === role) return;
    setIsUpdating(true);
    try {
      await onUpdateRole(member, nextRole);
    } finally {
      setIsUpdating(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-border/60 px-4 py-3.5 last:border-b-0 hover:bg-bg-subtle/50 transition-colors sm:gap-4">
      <Avatar user={{ _id: userId, name: getMemberName(member) }} size="sm" />

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-text-heading">
          {getMemberName(member)} {isSelf && <span className="text-xs font-normal text-accent">(kamu)</span>}
        </p>
        <p className="truncate text-xs text-text-muted">{getMemberEmail(member)}</p>
      </div>

      <div className="flex items-center gap-2">
        {role === 'owner' || !canEditRole ? (
          <RoleBadge role={role} />
        ) : (
          <Select
            aria-label={`Ubah role ${getMemberName(member)}`}
            value={role}
            disabled={isUpdating}
            onChange={handleRoleChange}
            className="w-auto min-w-[9.5rem] py-1.5 text-xs font-medium rounded-lg"
          >
            {roleOptions.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r] || r}
              </option>
            ))}
          </Select>
        )}
      </div>

      <span className="hidden text-xs font-medium text-status-success bg-status-success/10 border border-status-success/20 px-2 py-0.5 rounded-full sm:inline">
        {member.status === 'active' || !member.status ? 'Aktif' : member.status}
      </span>

      <span className="hidden w-24 shrink-0 text-right text-xs text-text-muted md:inline">
        {member.joinedAt ? formatShortDate(member.joinedAt) : '—'}
      </span>

      <div className="w-20 shrink-0 text-right">
        {canRemove && (
          <button
            type="button"
            onClick={() => onRemoveRequest(member)}
            className="inline-flex items-center gap-1 text-xs font-medium text-status-danger hover:bg-status-danger/10 px-2 py-1 rounded-lg transition-colors"
          >
            <Trash2 size={13} />
            <span>Hapus</span>
          </button>
        )}
      </div>
    </div>
  );
}

function RoleBadge({ role }) {
  const config = ROLE_BADGE_CONFIG[role] || ROLE_BADGE_CONFIG.member;
  const Icon = config.icon;

  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold ${config.color}`}>
      <Icon size={12} />
      <span>{ROLE_LABELS[role] || role}</span>
    </span>
  );
}
