/**
 * Assignee avatars for Kanban cards / task detail (PRD-SaaS-Project-
 * Management.md §11: "avatar assignee max 2-3 + counter").
 *
 * NOTE: PRD Fitur 02's data model stores `assigneeIds`/`memberIds` as raw
 * ObjectId arrays, but edge case §7.4 ("assignee yang di-remove ditampilkan
 * dengan badge 'removed'") only makes sense if the API actually returns
 * populated user info (name/removed flag) alongside each task/project. We
 * assume that richer shape here (`{ _id, name, email, avatarUrl, removedAt }`)
 * but degrade gracefully to a plain id string (rendered as its last 2 chars)
 * when only an id is available — flagged as an assumption in the task report.
 */
function initialsOf(nameOrId) {
  if (!nameOrId) return '?';
  const str = String(nameOrId).trim();
  const parts = str.split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return str.slice(0, 2).toUpperCase();
}

const COLOR_PALETTE = [
  'bg-indigo-500',
  'bg-teal-500',
  'bg-rose-500',
  'bg-amber-500',
  'bg-emerald-500',
  'bg-sky-500',
  'bg-fuchsia-500',
  'bg-orange-500',
];

function colorFor(seed) {
  const str = String(seed || '');
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  return COLOR_PALETTE[hash % COLOR_PALETTE.length];
}

const SIZE_CLASSES = {
  xs: 'h-5 w-5 text-[9px]',
  sm: 'h-7 w-7 text-[11px]',
};

export function Avatar({ user, size = 'sm', className = '' }) {
  const id = (user && (user._id || user.id)) || (typeof user === 'string' ? user : undefined);
  const label = (user && (user.name || user.email)) || id;
  const isRemoved = Boolean(user && (user.removedAt || user.isRemoved));

  return (
    <span
      title={isRemoved ? `${label || 'User'} (dihapus dari organisasi)` : label || 'Unassigned'}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white ring-2 ring-surface ${SIZE_CLASSES[size] || SIZE_CLASSES.sm} ${isRemoved ? 'bg-text-muted' : colorFor(id || label)} ${className}`}
    >
      {initialsOf(label)}
    </span>
  );
}

export function AvatarGroup({ users = [], max = 3 }) {
  const visible = users.slice(0, max);
  const extra = users.length - visible.length;

  if (users.length === 0) return null;

  return (
    <span className="flex items-center -space-x-1.5">
      {visible.map((user, index) => (
        <Avatar key={(user && (user._id || user.id)) || user || index} user={user} size="xs" />
      ))}
      {extra > 0 && (
        <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-bg-subtle text-[9px] font-semibold text-text-muted ring-2 ring-surface">
          +{extra}
        </span>
      )}
    </span>
  );
}
