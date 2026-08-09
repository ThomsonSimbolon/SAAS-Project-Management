import { AvatarGroup } from '../ui/Avatar';
import { PriorityBadge, LabelBadge } from '../ui/Badge';
import { formatShortDate, isOverdue } from '../../lib/dateFormat';

/**
 * Minimal Kanban card per PRD-SaaS-Project-Management.md §11: title, up to
 * 2-3 assignee avatars + counter, solid priority/label badges, small due
 * date (red if overdue). Presentational only — dragging is wired by the
 * caller (SortableTaskCard.jsx) via `dragHandleProps`/`cardRef`/`style`, and
 * also rendered bare (isOverlay) inside dnd-kit's <DragOverlay>.
 */
export default function TaskCard({ task, onOpen, isOverlay = false, dragHandleProps = {}, cardRef, style }) {
  const overdue = isOverdue(task.dueDate);
  const assignees = task.assigneeIds || task.assignees || [];
  const labels = task.labels || [];

  return (
    <div
      ref={cardRef}
      style={style}
      {...dragHandleProps}
      onClick={!isOverlay ? onOpen : undefined}
      role={!isOverlay ? 'button' : undefined}
      tabIndex={!isOverlay ? 0 : undefined}
      onKeyDown={
        !isOverlay
          ? (event) => {
              if (event.key === 'Enter') onOpen();
            }
          : undefined
      }
      className={`cursor-pointer space-y-2 rounded-lg border border-border bg-surface p-3 text-left shadow-sm transition-shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent hover:shadow-md ${
        isOverlay ? 'rotate-1 shadow-lg' : ''
      }`}
    >
      <p className="text-sm font-medium leading-snug text-text-heading">{task.title}</p>

      {(labels.length > 0 || task.priority) && (
        <div className="flex flex-wrap items-center gap-1">
          {task.priority && <PriorityBadge priority={task.priority} />}
          {labels.slice(0, 3).map((label) => (
            <LabelBadge key={label} label={label} />
          ))}
        </div>
      )}

      <div className="flex items-center justify-between pt-0.5">
        <AvatarGroup users={assignees} max={3} />
        {task.dueDate && (
          <span className={`text-[11px] font-medium ${overdue ? 'text-status-danger' : 'text-text-muted'}`}>
            {formatShortDate(task.dueDate)}
          </span>
        )}
      </div>
    </div>
  );
}
