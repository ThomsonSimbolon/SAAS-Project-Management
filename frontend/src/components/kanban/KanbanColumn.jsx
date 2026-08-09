import { useState } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import SortableTaskCard from './SortableTaskCard';

/**
 * One Kanban column. The whole column element is the dnd-kit sortable node
 * (so dropping a task anywhere on the column — including its empty body —
 * resolves `over.id` to this column, letting KanbanBoard route the drop even
 * into an empty column), but drag *activation* (`attributes`/`listeners`) is
 * scoped to just the header, so clicking "..." / renaming / adding a task
 * doesn't fight with column-reorder dragging.
 */
export default function KanbanColumn({ column, tasks, onOpenTask, onAddTask, onRenameColumn, onDeleteColumn, canManageColumns = true }) {
  const [isMenuOpen, setMenuOpen] = useState(false);
  const [isRenaming, setRenaming] = useState(false);
  const [nameDraft, setNameDraft] = useState(column.name);
  const [isAddingTask, setAddingTask] = useState(false);
  const [taskTitleDraft, setTaskTitleDraft] = useState('');

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: column._id,
    data: { type: 'column' },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  function submitRename() {
    const trimmed = nameDraft.trim();
    setRenaming(false);
    if (trimmed && trimmed !== column.name) {
      onRenameColumn(column, trimmed);
    } else {
      setNameDraft(column.name);
    }
  }

  function submitNewTask(event) {
    event.preventDefault();
    const title = taskTitleDraft.trim();
    if (!title) return;
    onAddTask(column._id, title);
    setTaskTitleDraft('');
    setAddingTask(false);
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`flex h-full w-[90vw] shrink-0 snap-start flex-col rounded-xl border border-border bg-bg-subtle sm:w-72 ${
        isDragging ? 'opacity-50' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2 px-3 py-2.5" {...attributes} {...listeners}>
        {isRenaming ? (
          <input
            autoFocus
            value={nameDraft}
            onChange={(event) => setNameDraft(event.target.value)}
            onBlur={submitRename}
            onKeyDown={(event) => {
              if (event.key === 'Enter') submitRename();
              if (event.key === 'Escape') {
                setNameDraft(column.name);
                setRenaming(false);
              }
            }}
            onPointerDown={(event) => event.stopPropagation()}
            className="w-full rounded border border-border bg-surface px-1.5 py-0.5 text-sm font-medium text-text-heading"
          />
        ) : (
          <h3 className="truncate text-sm font-semibold text-text-heading">
            {column.name} <span className="ml-1 text-xs font-normal text-text-muted">{tasks.length}</span>
          </h3>
        )}

        {canManageColumns && (
          <div className="relative shrink-0" onPointerDown={(event) => event.stopPropagation()}>
            <button type="button" onClick={() => setMenuOpen((prev) => !prev)} className="rounded p-1 text-text-muted hover:bg-bg" aria-label="Opsi kolom">
              ⋯
            </button>
            {isMenuOpen && (
              <div className="absolute right-0 z-10 mt-1 w-40 rounded-md border border-border bg-surface py-1 text-sm shadow-lg">
                <button
                  type="button"
                  className="block w-full px-3 py-1.5 text-left hover:bg-bg-subtle"
                  onClick={() => {
                    setRenaming(true);
                    setMenuOpen(false);
                  }}
                >
                  Rename
                </button>
                {!column.isDefault && (
                  <button
                    type="button"
                    className="block w-full px-3 py-1.5 text-left text-status-danger hover:bg-bg-subtle"
                    onClick={() => {
                      setMenuOpen(false);
                      onDeleteColumn(column);
                    }}
                  >
                    Delete
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto px-2 pb-2">
        <SortableContext items={tasks.map((task) => task._id)} strategy={verticalListSortingStrategy}>
          {tasks.map((task) => (
            <SortableTaskCard key={task._id} task={task} onOpen={() => onOpenTask(task._id)} />
          ))}
        </SortableContext>
        {tasks.length === 0 && <p className="px-1 py-4 text-center text-xs text-text-muted">Belum ada task</p>}
      </div>

      <div className="px-2 pb-2.5 pt-1" onPointerDown={(event) => event.stopPropagation()}>
        {isAddingTask ? (
          <form onSubmit={submitNewTask} className="space-y-1.5">
            <input
              autoFocus
              value={taskTitleDraft}
              onChange={(event) => setTaskTitleDraft(event.target.value)}
              onBlur={() => {
                if (!taskTitleDraft.trim()) setAddingTask(false);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  setAddingTask(false);
                  setTaskTitleDraft('');
                }
              }}
              placeholder="Judul task..."
              className="w-full rounded-md border border-border bg-surface px-2 py-1.5 text-sm text-text focus:outline-none focus:ring-2 focus:ring-accent/40"
            />
            <div className="flex gap-2">
              <button type="submit" className="rounded-md bg-accent px-2.5 py-1 text-xs font-medium text-accent-fg hover:bg-accent-hover">
                Tambah
              </button>
              <button
                type="button"
                onClick={() => {
                  setAddingTask(false);
                  setTaskTitleDraft('');
                }}
                className="rounded-md px-2.5 py-1 text-xs text-text-muted hover:bg-bg"
              >
                Batal
              </button>
            </div>
          </form>
        ) : (
          <button type="button" onClick={() => setAddingTask(true)} className="w-full rounded-md px-2 py-1.5 text-left text-sm text-text-muted hover:bg-bg">
            + Add Task
          </button>
        )}
      </div>
    </div>
  );
}
