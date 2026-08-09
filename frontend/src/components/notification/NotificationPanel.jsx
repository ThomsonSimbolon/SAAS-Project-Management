import Skeleton from '../ui/Skeleton';
import { formatRelativeTime } from '../../lib/dateFormat';

const TYPE_ICON = {
  'comment.mention': '💬',
  'task.assigned': '📌',
  'task.due_soon': '⏰',
};

function actorNameFor(notification) {
  const actor = notification.actorId;
  if (actor && typeof actor === 'object') return actor.name || actor.email || 'Seseorang';
  return notification.actor?.name || 'Seseorang';
}

function messageFor(notification) {
  const task = notification.payload?.taskTitle || 'sebuah task';
  switch (notification.type) {
    case 'comment.mention':
      return `menyebutmu di komentar pada "${task}"`;
    case 'task.assigned':
      return `menugaskanmu ke "${task}"`;
    case 'task.due_soon':
      return `"${task}" akan segera jatuh tempo`;
    default:
      return `ada aktivitas baru pada "${task}"`;
  }
}

/**
 * Notification list panel (PRD-Fitur-03 §4.3): 20 latest, mark-all-read,
 * and clicking an item marks it read + navigates to its task. Payload
 * fields are denormalized (taskTitle/projectName) so a notification still
 * renders sensibly even if the task was later deleted/archived (§7.2/§7.9).
 */
export default function NotificationPanel({ notifications, isLoading, unreadCount, onSelect, onMarkAllRead }) {
  return (
    <div className="absolute right-0 z-20 mt-2 w-80 max-w-[90vw] overflow-hidden rounded-md border border-border bg-surface shadow-lg">
      <div className="flex items-center justify-between border-b border-border px-3 py-2">
        <p className="text-sm font-semibold text-text-heading">Notifikasi</p>
        {unreadCount > 0 && (
          <button type="button" onClick={onMarkAllRead} className="text-xs font-medium text-accent hover:underline">
            Tandai semua dibaca
          </button>
        )}
      </div>

      <div className="max-h-96 overflow-y-auto">
        {isLoading ? (
          <div className="space-y-2 p-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : notifications.length === 0 ? (
          <p className="px-3 py-8 text-center text-sm text-text-muted">Belum ada notifikasi.</p>
        ) : (
          <ul>
            {notifications.map((notification) => (
              <li key={notification._id}>
                <button
                  type="button"
                  onClick={() => onSelect(notification)}
                  className={`flex w-full items-start gap-2 px-3 py-2.5 text-left text-sm hover:bg-bg-subtle ${
                    notification.isRead ? '' : 'bg-accent/5'
                  }`}
                >
                  <span aria-hidden="true">{TYPE_ICON[notification.type] || '🔔'}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-text">
                      <span className="font-medium text-text-heading">{actorNameFor(notification)}</span> {messageFor(notification)}
                    </span>
                    {notification.payload?.excerpt && (
                      <span className="mt-0.5 block truncate text-xs text-text-muted">&quot;{notification.payload.excerpt}&quot;</span>
                    )}
                    <span className="mt-0.5 block text-xs text-text-muted">{formatRelativeTime(notification.createdAt)}</span>
                  </span>
                  {!notification.isRead && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-accent" aria-hidden="true" />}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
