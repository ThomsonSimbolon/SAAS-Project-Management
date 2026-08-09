const PRIORITIES = ['low', 'medium', 'high', 'urgent'];

/**
 * Task filters per PRD Fitur 02 §4.6: assignee, priority, label, dueBefore,
 * plus a quick "My Tasks" toggle. Values are sent straight through to
 * GET /api/projects/:projectId/tasks as query params (§8) rather than
 * filtered client-side, so behavior is identical for small and large
 * projects.
 *
 * `currentUserId` comes from `useAuth().user._id` (see ProjectBoard.jsx),
 * which is now always populated by the time this renders — useAuth.jsx
 * hydrates `user` from `GET /api/auth/me` before `<ProtectedRoute>` renders
 * any page, including after a hard reload (CLAUDE.md §6a).
 */
export default function FilterBar({ filters, onChange, currentUserId, assigneeOptions = [] }) {
  function update(patch) {
    onChange({ ...filters, ...patch });
  }

  function toggleMyTasks() {
    const next = !filters.myTasks;
    update({ myTasks: next, assignee: next ? currentUserId || '' : '' });
  }

  function handleAssigneeChange(value) {
    update({ assignee: value, myTasks: Boolean(currentUserId) && value === currentUserId });
  }

  const hasActiveFilter = Boolean(filters.assignee || filters.priority || filters.label || filters.dueBefore || filters.myTasks);

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2.5">
      <button
        type="button"
        onClick={toggleMyTasks}
        disabled={!currentUserId}
        className={`rounded-full border px-3 py-1 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-50 ${
          filters.myTasks ? 'border-accent bg-accent/10 text-accent' : 'border-border text-text-muted hover:bg-bg-subtle'
        }`}
      >
        My Tasks
      </button>

      {assigneeOptions.length > 0 && (
        <select
          value={filters.assignee}
          onChange={(event) => handleAssigneeChange(event.target.value)}
          className="rounded-md border border-border bg-surface px-2 py-1 text-xs text-text"
          aria-label="Filter assignee"
        >
          <option value="">Semua assignee</option>
          {assigneeOptions.map((member) => {
            const id = typeof member === 'string' ? member : (member?._id || member?.id || member?.userId);
            if (!id) return null;
            const strId = String(id);
            const label = typeof member === 'object' && member?.name ? member.name : `...${strId.slice(-6)}`;
            return (
              <option key={strId} value={strId}>
                {label}
              </option>
            );
          })}
        </select>
      )}

      <select
        value={filters.priority}
        onChange={(event) => update({ priority: event.target.value })}
        className="rounded-md border border-border bg-surface px-2 py-1 text-xs text-text"
        aria-label="Filter priority"
      >
        <option value="">Semua priority</option>
        {PRIORITIES.map((priority) => (
          <option key={priority} value={priority}>
            {priority}
          </option>
        ))}
      </select>

      <input
        type="text"
        placeholder="Filter label..."
        value={filters.label}
        onChange={(event) => update({ label: event.target.value })}
        className="w-32 rounded-md border border-border bg-surface px-2 py-1 text-xs text-text placeholder:text-text-muted"
        aria-label="Filter label"
      />

      <label className="flex items-center gap-1 text-xs text-text-muted">
        Due before
        <input
          type="date"
          value={filters.dueBefore}
          onChange={(event) => update({ dueBefore: event.target.value })}
          className="rounded-md border border-border bg-surface px-1.5 py-1 text-xs text-text"
        />
      </label>

      {hasActiveFilter && (
        <button
          type="button"
          onClick={() => onChange({ assignee: '', priority: '', label: '', dueBefore: '', myTasks: false })}
          className="text-xs font-medium text-accent hover:text-accent-hover"
        >
          Reset filter
        </button>
      )}
    </div>
  );
}
