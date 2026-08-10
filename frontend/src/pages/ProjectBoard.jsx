import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Kanban, TableProperties, GitBranch } from 'lucide-react';
import AppShell from '../components/layout/AppShell';
import FilterBar from '../components/kanban/FilterBar';
import KanbanBoard from '../components/kanban/KanbanBoard';
import TableView from '../components/kanban/TableView';
import TaskDetailPanel from '../components/kanban/TaskDetailPanel';
import MoveTasksBeforeDeleteModal from '../components/kanban/MoveTasksBeforeDeleteModal';
import Skeleton from '../components/ui/Skeleton';
import EmptyState from '../components/EmptyState';
import Alert from '../components/ui/Alert';
import RealtimeStatusIndicator from '../components/ui/RealtimeStatusIndicator';
import FlowchartView from '../components/ai/FlowchartView';
import { AIQuickAddButton, AIBreakdownButton } from '../components/ai';
import { useToast } from '../hooks/useToast';
import { useAuth } from '../hooks/useAuth';
import useProjectStream from '../hooks/useProjectStream';
import * as projectService from '../services/projectService';
import * as taskService from '../services/taskService';
import * as boardService from '../services/boardService';
import * as memberService from '../services/memberService';
import { getMemberUserId, getMemberName, getMemberEmail } from '../lib/memberShape';
import { exportTasksToCsv } from '../lib/exportCsv';

const DEFAULT_FILTERS = { assignee: '', priority: '', label: '', dueBefore: '', myTasks: false };

/**
 * Project Kanban board (PRD Fitur 02 §4.3-§4.6). Owns all board/task state
 * and API orchestration; <KanbanBoard> only handles the drag-and-drop
 * interaction and calls back here to persist + roll back on failure.
 */
export default function ProjectBoard() {
  const { projectId } = useParams();
  const { showToast } = useToast();
  const { user, organization, setOrganization } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [project, setProject] = useState(null);
  const [board, setBoard] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [selectedTaskId, setSelectedTaskId] = useState(null);
  const [columnPendingDelete, setColumnPendingDelete] = useState(null);
  const [orgMembersById, setOrgMembersById] = useState({});
  const [viewMode, setViewMode] = useState('kanban');
  // Latest comment.*/attachment.* SSE event for whichever task is currently
  // open (PRD-Fitur-05 §5) — forwarded down to <TaskDetailPanel> so
  // <CommentSection>/<AttachmentSection> can reconcile without each opening
  // their own EventSource (there's exactly one per-project connection,
  // opened below via `useProjectStream`).
  const [commentStreamEvent, setCommentStreamEvent] = useState(null);
  const [attachmentStreamEvent, setAttachmentStreamEvent] = useState(null);
  const handledDeepLinkRef = useRef(null);

  const loadBoard = useCallback(async () => {
    const data = await projectService.getProject(projectId);
    setProject(data.project);
    setBoard(data.board);
  }, [projectId]);

  const loadTasks = useCallback(async () => {
    const data = await taskService.listTasks(projectId, filters);
    setTasks(data.tasks || []);
  }, [projectId, filters]);

  // Refresh task list when AI creates tasks
  const handleTasksCreated = useCallback(() => {
    loadTasks();
  }, [loadTasks]);

  // Initial load: project + board + tasks together.
  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setLoadError(null);
    setProject(null);
    setBoard(null);
    setTasks([]);
    Promise.all([loadBoard(), loadTasks()])
      .catch((err) => {
        if (!cancelled) setLoadError(err);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // Only re-run for a different project — filter changes are handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  // Refetch tasks (server-side query params, PRD §4.6) whenever filters change.
  useEffect(() => {
    if (isLoading) return;
    loadTasks().catch(() => showToast('Gagal memuat task dengan filter ini.', { variant: 'danger' }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters]);

  const sortedColumns = useMemo(() => (board?.columns ? [...board.columns].sort((a, b) => a.order - b.order) : []), [board]);

  // Cache the org context as soon as it's known (every Project carries
  // `orgId`, parent PRD §5) so Settings > Members and other org-scoped pages
  // don't have to re-derive it later this session — see
  // src/hooks/useResolvedOrgId.js.
  useEffect(() => {
    if (project?.orgId && !organization?._id) {
      setOrganization({ _id: project.orgId });
    }
  }, [project?.orgId, organization?._id, setOrganization]);

  // PRD Fitur 04 completes the member/assignee picker TODO left by Fitur 02:
  // `project.memberIds` is a raw ObjectId array (parent PRD §5 data model),
  // so we fetch the org's full member list (GET
  // /api/organizations/:orgId/members) once we know orgId, and use it to
  // enrich those ids into `{ _id, name, email }` objects for
  // <TaskDetailPanel>'s assignee picker and <FilterBar>'s assignee dropdown.
  // Also re-run (see `handleStreamEvent` below) on a `member.joined` SSE
  // event (PRD-Fitur-05 §5) so a newly-joined org member shows up in these
  // pickers without a manual refresh.
  const refreshOrgMembers = useCallback(async (orgId) => {
    if (!orgId) return;
    try {
      const data = await memberService.listMembers(orgId);
      const byId = {};
      for (const member of data.members || []) {
        byId[getMemberUserId(member)] = member;
      }
      setOrgMembersById(byId);
    } catch {
      // Non-fatal: pickers just fall back to raw id strings below.
    }
  }, []);

  useEffect(() => {
    if (!project?.orgId) return;
    refreshOrgMembers(project.orgId);
  }, [project?.orgId, refreshOrgMembers]);

  const projectMembers = useMemo(() => {
    const rawMembers = project?.members || project?.memberIds || [];
    return rawMembers
      .map((entry) => {
        const id = typeof entry === 'string' ? entry : (entry?.userId || entry?.user?._id || entry?.user?.id || entry?._id || entry?.id);
        if (!id) return null;
        const orgMember = orgMembersById[id];
        const resolvedName = (orgMember && getMemberName(orgMember) !== 'Tanpa nama')
          ? getMemberName(orgMember)
          : (typeof entry === 'object' ? (entry?.user?.name || entry?.name) : undefined);
        const resolvedEmail = (orgMember && getMemberEmail(orgMember))
          ? getMemberEmail(orgMember)
          : (typeof entry === 'object' ? (entry?.user?.email || entry?.email) : undefined);

        return {
          _id: id,
          id: id,
          name: resolvedName || `Member ${id.slice(-4)}`,
          email: resolvedEmail || '',
        };
      })
      .filter(Boolean);
  }, [project, orgMembersById]);

  // This account's role in the org (PRD Fitur 04 §5 table)
  const currentId = user?._id || user?.id;
  const myRole = (currentId ? orgMembersById[currentId]?.role : null) || null;
  const canManageColumns = ['owner', 'admin', 'project_manager'].includes(myRole);

  // Realtime updates for this project (PRD-Fitur-05 §4.1/§4.4): one
  // EventSource for the whole board, multiplexing task/comment/attachment/
  // member events. `handleStreamEvent` (defined below, after the handlers it
  // depends on) reconciles local state per event type; see its comments for
  // why some events patch state directly and others fall back to a silent
  // re-fetch.
  const { status: streamStatus } = useProjectStream(projectId, handleStreamEvent);

  // Deep link from a mention notification (PRD-Fitur-03 §4.3 step 3):
  // `/projects/:projectId?taskId=...&commentId=...` auto-opens that task's
  // detail panel, scrolled to the mentioned comment. Guarded by a ref so it
  // only runs once per distinct taskId, not on every task list refresh.
  const deepLinkTaskId = searchParams.get('taskId');
  const deepLinkCommentId = searchParams.get('commentId');

  useEffect(() => {
    if (!deepLinkTaskId || isLoading) return;
    if (handledDeepLinkRef.current === deepLinkTaskId) return;
    handledDeepLinkRef.current = deepLinkTaskId;
    const exists = tasks.some((task) => task._id === deepLinkTaskId);
    if (exists) {
      setSelectedTaskId(deepLinkTaskId);
    } else {
      showToast('Task tidak ditemukan atau kamu tidak lagi punya akses ke task ini.', { variant: 'warning' });
    }
  }, [deepLinkTaskId, isLoading, tasks, showToast]);

  function clearDeepLinkParams() {
    if (!searchParams.get('taskId')) return;
    const next = new URLSearchParams(searchParams);
    next.delete('taskId');
    next.delete('commentId');
    setSearchParams(next, { replace: true });
  }

  function forceTaskResync() {
    setTasks((prev) => [...prev]);
  }

  async function handleMoveTask({ taskId, toColumnId, afterTaskId }) {
    try {
      const data = await taskService.moveTask(taskId, { toColumnId, afterTaskId });
      setTasks((prev) => prev.map((task) => (task._id === taskId ? { ...task, ...data.task } : task)));
    } catch {
      showToast('Gagal memindahkan task. Perubahan dibatalkan.', { variant: 'danger' });
      forceTaskResync();
    }
  }

  async function handleReorderColumns(newOrderIds) {
    const previousColumns = board.columns;
    const reorderedColumns = newOrderIds.map((id, index) => {
      const existing = board.columns.find((c) => c._id === id);
      return { ...existing, order: index };
    });
    setBoard((prev) => ({ ...prev, columns: reorderedColumns }));
    try {
      await boardService.reorderColumns(board._id, newOrderIds);
    } catch {
      showToast('Gagal mengurutkan kolom. Perubahan dibatalkan.', { variant: 'danger' });
      setBoard((prev) => ({ ...prev, columns: previousColumns }));
    }
  }

  async function handleAddTask(columnId, title) {
    const tempId = `temp-${Date.now()}`;
    const optimisticTask = {
      _id: tempId,
      projectId,
      boardId: board._id,
      columnId,
      title,
      priority: 'medium',
      labels: [],
      assigneeIds: [],
      order: Date.now(),
    };
    setTasks((prev) => [...prev, optimisticTask]);
    try {
      const data = await taskService.createTask(projectId, { title, columnId });
      setTasks((prev) => prev.map((task) => (task._id === tempId ? data.task : task)));
      showToast('Task dibuat', { variant: 'success' });
    } catch {
      setTasks((prev) => prev.filter((task) => task._id !== tempId));
      showToast('Gagal membuat task.', { variant: 'danger' });
    }
  }

  async function handleRenameColumn(column, newName) {
    const previousColumns = board.columns;
    setBoard((prev) => ({ ...prev, columns: prev.columns.map((c) => (c._id === column._id ? { ...c, name: newName } : c)) }));
    try {
      await boardService.updateColumn(board._id, column._id, { name: newName });
    } catch {
      showToast('Gagal mengganti nama kolom.', { variant: 'danger' });
      setBoard((prev) => ({ ...prev, columns: previousColumns }));
    }
  }

  function handleDeleteColumnRequest(column) {
    const taskCount = tasks.filter((task) => task.columnId === column._id).length;
    if (taskCount > 0) {
      setColumnPendingDelete(column);
      return;
    }
    deleteColumnNow(column);
  }

  async function deleteColumnNow(column) {
    const previousColumns = board.columns;
    setBoard((prev) => ({ ...prev, columns: prev.columns.filter((c) => c._id !== column._id) }));
    try {
      await boardService.deleteColumn(board._id, column._id);
      showToast('Kolom dihapus', { variant: 'success' });
    } catch (err) {
      const code = err.response?.data?.error;
      setBoard((prev) => ({ ...prev, columns: previousColumns }));
      if (code === 'COLUMN_HAS_TASKS') {
        setColumnPendingDelete(column);
      } else {
        showToast('Gagal menghapus kolom.', { variant: 'danger' });
      }
    }
  }

  async function handleMoveTasksThenDelete(column, targetColumnId) {
    const affected = tasks.filter((task) => task.columnId === column._id);
    try {
      await Promise.all(affected.map((task) => taskService.moveTask(task._id, { toColumnId: targetColumnId })));
      await loadTasks();
      setColumnPendingDelete(null);
      await deleteColumnNow(column);
    } catch {
      showToast('Gagal memindahkan task sebelum menghapus kolom.', { variant: 'danger' });
    }
  }

  async function handleAddColumn(name) {
    try {
      const data = await boardService.addColumn(board._id, name);
      setBoard(data.board);
    } catch {
      showToast('Gagal menambah kolom.', { variant: 'danger' });
    }
  }

  async function handleUpdateTask(taskId, updates) {
    const previousTask = tasks.find((task) => task._id === taskId);
    setTasks((prev) => prev.map((task) => (task._id === taskId ? { ...task, ...updates } : task)));
    try {
      const data = await taskService.updateTask(taskId, updates);
      setTasks((prev) => prev.map((task) => (task._id === taskId ? data.task : task)));
    } catch (err) {
      showToast('Gagal menyimpan perubahan task.', { variant: 'danger' });
      setTasks((prev) => prev.map((task) => (task._id === taskId ? previousTask : task)));
      throw err;
    }
  }

  async function handleArchiveTask(taskId) {
    const previousTasks = tasks;
    setTasks((prev) => prev.filter((task) => task._id !== taskId));
    setSelectedTaskId(null);
    try {
      await taskService.archiveTask(taskId);
      showToast('Task diarsipkan', { variant: 'success' });
    } catch {
      showToast('Gagal mengarsipkan task.', { variant: 'danger' });
      setTasks(previousTasks);
    }
  }

  // Reconciles local board state with realtime events from the project's
  // SSE stream (PRD-Fitur-05 §5). The backend excludes the actor from their
  // own events, but every branch here is still written to be idempotent
  // (replace-by-id, filter-by-id, or a full re-fetch) so an unexpected echo
  // or a reconnect-driven duplicate can never cause a double-update/flicker.
  function handleStreamEvent(type, payload) {
    switch (type) {
      case 'board.updated':
        loadBoard().catch(() => {});
        break;
      case 'task.created':
      case 'task.updated':
        // `task.created` only carries { taskId, projectId, columnId } and
        // `task.updated` only lists which fields changed (not their new
        // values) — too thin to patch directly, so re-fetch the task list.
        loadTasks().catch(() => {
          // Non-fatal: the next filter change or manual action will resync.
        });
        break;
      case 'task.moved':
        setTasks((prev) =>
          prev.map((task) => (task._id === payload.taskId ? { ...task, columnId: payload.toColumnId, order: payload.order } : task))
        );
        break;
      case 'task.archived':
        setTasks((prev) => prev.filter((task) => task._id !== payload.taskId));
        setSelectedTaskId((prev) => (prev === payload.taskId ? null : prev));
        break;
      case 'comment.created':
      case 'comment.updated':
      case 'comment.deleted':
        // Forwarded to <CommentSection> (via <TaskDetailPanel>), which
        // ignores it unless it's for the currently open task.
        setCommentStreamEvent({ type, payload });
        break;
      case 'attachment.added':
      case 'attachment.removed':
        setAttachmentStreamEvent({ type, payload });
        break;
      case 'member.joined':
        // A new org member joined — refresh the assignee/filter picker data
        // (PRD-Fitur-04) so they show up without a manual page reload.
        if (project?.orgId) refreshOrgMembers(project.orgId);
        break;
      default:
        break;
    }
  }

  const selectedTask = tasks.find((task) => task._id === selectedTaskId) || null;

  if (loadError && !project) {
    const status = loadError.response?.status;
    return (
      <AppShell>
        <div className="p-8">
          <Alert variant="danger" title="Gagal memuat project">
            {status === 403 ? 'Kamu bukan anggota project ini.' : 'Terjadi kesalahan. Coba muat ulang halaman.'}
          </Alert>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          {isLoading ? (
            <Skeleton className="h-6 w-40" />
          ) : (
            <div className="flex items-center gap-3">
              <h1 className="text-lg font-semibold text-text-heading">{project?.name}</h1>
              <RealtimeStatusIndicator status={streamStatus} />
            </div>
          )}

          {!isLoading && (
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1 rounded-xl bg-bg-subtle p-1 border border-border select-none">
                <button
                  type="button"
                  onClick={() => setViewMode('kanban')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                    viewMode === 'kanban'
                      ? 'bg-surface text-accent shadow-sm'
                      : 'text-text-muted hover:text-text'
                  }`}
                >
                  <Kanban size={14} />
                  <span>Board</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                    viewMode === 'table'
                      ? 'bg-surface text-accent shadow-sm'
                      : 'text-text-muted hover:text-text'
                  }`}
                >
                  <TableProperties size={14} />
                  <span>List</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('flowchart')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                    viewMode === 'flowchart'
                      ? 'bg-surface text-accent shadow-sm'
                      : 'text-text-muted hover:text-text'
                  }`}
                >
                  <GitBranch size={14} />
                  <span>Flowchart</span>
                </button>
              </div>

              {/* AI Task Assistant buttons */}
              <div className="flex items-center gap-2">
                <AIQuickAddButton
                  projectId={projectId}
                  onTaskCreated={handleTasksCreated}
                />
                {['owner', 'admin', 'project_manager'].includes(myRole) && (
                  <AIBreakdownButton
                    projectId={projectId}
                    onTasksCreated={handleTasksCreated}
                  />
                )}
              </div>
            </div>
          )}
        </div>

        {!isLoading && viewMode !== 'flowchart' && <FilterBar filters={filters} onChange={setFilters} currentUserId={user?._id} assigneeOptions={projectMembers} />}

        {isLoading ? (
          <div className="flex flex-1 gap-4 overflow-x-auto px-4 py-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-full w-72 shrink-0" />
            ))}
          </div>
        ) : viewMode === 'flowchart' ? (
          <div className="flex-1 overflow-auto">
            <FlowchartView
              projectId={projectId}
              onOpenTask={(taskId) => setSelectedTaskId(taskId)}
            />
          </div>
        ) : sortedColumns.length === 0 ? (
          <EmptyState className="m-4" title="Board belum siap" description="Tidak ada kolom pada board ini." />
        ) : viewMode === 'kanban' ? (
          <KanbanBoard
            columns={sortedColumns}
            tasks={tasks}
            onMoveTask={handleMoveTask}
            onReorderColumns={handleReorderColumns}
            onOpenTask={setSelectedTaskId}
            onAddTask={handleAddTask}
            onRenameColumn={handleRenameColumn}
            onDeleteColumn={handleDeleteColumnRequest}
            onAddColumn={handleAddColumn}
            canManageColumns={canManageColumns}
          />
        ) : (
          <div className="p-4 flex-1 overflow-auto">
            <TableView
              tasks={tasks}
              columns={sortedColumns}
              orgMembersById={orgMembersById}
              onSelectTask={(task) => setSelectedTaskId(task._id || task.id)}
              onExportCsv={(filteredTasks) => {
                const ok = exportTasksToCsv(filteredTasks, sortedColumns, project?.name || 'Proyek');
                if (ok) {
                  showToast('File CSV berhasil diunduh', { variant: 'success' });
                } else {
                  showToast('Tidak ada task untuk di-export', { variant: 'warning' });
                }
              }}
            />
          </div>
        )}
      </div>

      <TaskDetailPanel
        task={selectedTask}
        projectMembers={projectMembers}
        currentUserId={user?._id}
        myRole={myRole}
        focusCommentId={deepLinkCommentId}
        commentStreamEvent={commentStreamEvent}
        attachmentStreamEvent={attachmentStreamEvent}
        onClose={() => {
          setSelectedTaskId(null);
          clearDeepLinkParams();
        }}
        onUpdate={handleUpdateTask}
        onArchive={handleArchiveTask}
      />

      <MoveTasksBeforeDeleteModal
        column={columnPendingDelete}
        columns={sortedColumns.filter((c) => c._id !== columnPendingDelete?._id)}
        taskCount={columnPendingDelete ? tasks.filter((task) => task.columnId === columnPendingDelete._id).length : 0}
        onCancel={() => setColumnPendingDelete(null)}
        onConfirm={(targetColumnId) => handleMoveTasksThenDelete(columnPendingDelete, targetColumnId)}
      />
    </AppShell>
  );
}
