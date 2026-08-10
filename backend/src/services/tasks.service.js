import { v4 as uuidv4 } from 'uuid';
import Task from '../models/Task.js';
import Board from '../models/Board.js';
import Project from '../models/Project.js';
import AppError from '../utils/AppError.js';
import { computeOrderBetween, needsRebalance, ORDER_STEP } from '../utils/fractionalIndex.js';
import { logActivity } from './activityLog.service.js';
import sseConnectionManager from './sseConnectionManager.js';

/**
 * Re-indexes every non-archived task in a column to clean multiples of
 * ORDER_STEP (1000, 2000, 3000, ...), preserving their relative order.
 * PRD §6.3: "Jika gap terlalu kecil ... lakukan rebalancing ... sebagai
 * background job." This is invoked fire-and-forget (via setImmediate) from
 * moveTask() so it never blocks the HTTP response — the move itself is
 * already correct/consistent the moment it's saved; rebalancing just keeps
 * future gaps healthy.
 *
 * @param {string} boardId
 * @param {string} columnId
 */
export async function rebalanceColumn(boardId, columnId) {
  const tasksInColumn = await Task.find({ boardId, columnId, isArchived: false }).sort({
    order: 1,
  });

  const bulkOps = tasksInColumn.map((task, index) => ({
    updateOne: {
      filter: { _id: task._id },
      update: { $set: { order: (index + 1) * ORDER_STEP } },
    },
  }));

  if (bulkOps.length > 0) {
    await Task.bulkWrite(bulkOps);
  }
}

/**
 * PRD Fitur 02 §4.3 / §6.5 / §7.8.
 * `title` emptiness is already rejected by the zod schema in the
 * controller, but the check is repeated here too so the business rule
 * holds even if this service is ever called from somewhere else that
 * skips the controller's validation.
 *
 * @param {object} params
 */
export async function createTask({
  projectId,
  userId,
  title,
  description,
  columnId,
  assigneeIds,
  priority,
  dueDate,
  labels,
}) {
  const trimmedTitle = (title || '').trim();
  if (!trimmedTitle) {
    throw new AppError(400, 'TITLE_REQUIRED', 'Judul task tidak boleh kosong');
  }

  const board = await Board.findOne({ projectId });
  if (!board) {
    throw new AppError(404, 'BOARD_NOT_FOUND', 'Board tidak ditemukan');
  }

  const column = typeof board.columns.id === 'function' 
    ? board.columns.id(columnId) 
    : board.columns.find((c) => String(c._id || c.id) === String(columnId));
  if (!column) {
    throw new AppError(400, 'COLUMN_NOT_FOUND', 'Kolom tidak ditemukan di board ini');
  }

  const lastTask = await Task.findOne({ projectId, columnId, isArchived: false, _sort: { order: -1 } });

  const { order } = computeOrderBetween(lastTask ? lastTask.order : null, null);

  const task = await Task.create({
    projectId,
    boardId: board._id,
    columnId,
    title: trimmedTitle,
    description: description || '',
    assigneeIds: assigneeIds || [],
    priority: priority || 'medium',
    dueDate: dueDate || null,
    labels: labels || [],
    order,
    createdBy: userId,
  });

  await logActivity({
    projectId,
    taskId: task._id,
    actorId: userId,
    action: 'task.created',
    meta: { columnId: columnId.toString() },
  });

  // PRD Fitur 05 §5: broadcast to everyone else viewing this project;
  // excludeUserId = the actor (their own client already did an optimistic
  // update, per CLAUDE.md §5).
  sseConnectionManager.broadcastToProject(
    projectId,
    'task.created',
    { taskId: task._id, projectId, columnId, eventId: uuidv4() },
    userId
  );

  return task;
}

/**
 * PRD Fitur 02 §4.6 / §8 — GET /api/projects/:projectId/tasks with filters.
 * PRD §7.6: tasks from archived projects are not returned.
 * @param {{ projectId: string, assignee?: string, priority?: string, label?: string, dueBefore?: string, page?: number, limit?: number }} params
 */
export async function listTasks({ projectId, assignee, priority, label, dueBefore, page = 1, limit = 200 }) {
  // Safety check: ensure project is not archived (defense-in-depth, middleware already blocks this)
  const project = await Project.findById(projectId);
  if (!project) {
    throw new AppError(404, 'PROJECT_NOT_FOUND', 'Project tidak ditemukan');
  }
  if (project.status === 'archived') {
    throw new AppError(404, 'PROJECT_ARCHIVED', 'Project sudah di-archive dan tidak bisa diakses');
  }

  const query = { projectId, isArchived: false };

  if (assignee) query.assigneeIds = assignee;
  if (priority) query.priority = priority;
  if (label) query.labels = label;
  if (dueBefore) {
    const parsedDate = new Date(dueBefore);
    if (Number.isNaN(parsedDate.getTime())) {
      throw new AppError(400, 'INVALID_DATE', 'Format dueBefore tidak valid');
    }
    query.dueDate = { $lte: parsedDate };
  }

  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(500, Math.max(1, Number(limit) || 200));
  const skip = (safePage - 1) * safeLimit;

  const [tasks, total] = await Promise.all([
    Task.find(query).sort({ columnId: 1, order: 1 }).skip(skip).limit(safeLimit),
    Task.countDocuments(query),
  ]);

  return {
    tasks,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.ceil(total / safeLimit) || 1,
    },
  };
}

/**
 * PRD Fitur 02 §4.5 / §7.8 — PATCH /api/tasks/:taskId (partial update).
 * @param {{ task: import('mongoose').Document, userId: string, updates: object }} params
 */
export async function updateTask({ task, userId, updates }) {
  const allowedFields = ['title', 'description', 'assigneeIds', 'priority', 'dueDate', 'labels'];
  const changedFields = [];

  if (updates.title !== undefined) {
    const trimmedTitle = updates.title.trim();
    if (!trimmedTitle) {
      throw new AppError(400, 'TITLE_REQUIRED', 'Judul task tidak boleh kosong');
    }
    updates.title = trimmedTitle;
  }

  for (const field of allowedFields) {
    if (updates[field] !== undefined) {
      task[field] = updates[field];
      changedFields.push(field);
    }
  }

  await task.save();

  await logActivity({
    projectId: task.projectId,
    taskId: task._id,
    actorId: userId,
    action: 'task.updated',
    meta: { changedFields },
  });

  sseConnectionManager.broadcastToProject(
    task.projectId,
    'task.updated',
    { taskId: task._id, changedFields, eventId: uuidv4() },
    userId
  );

  return task;
}

/**
 * PRD Fitur 02 §4.5 — DELETE /api/tasks/:taskId (soft delete/archive).
 * PRD §10 open question resolved per the PRD's own recommendation: any
 * active project member may archive any task in that project (not just
 * their own), since the actor is always recorded in ActivityLog.
 *
 * @param {{ task: import('mongoose').Document, userId: string }} params
 */
export async function archiveTask({ task, userId }) {
  task.isArchived = true;
  await task.save();

  await logActivity({
    projectId: task.projectId,
    taskId: task._id,
    actorId: userId,
    action: 'task.archived',
    meta: {},
  });

  sseConnectionManager.broadcastToProject(
    task.projectId,
    'task.archived',
    { taskId: task._id, eventId: uuidv4() },
    userId
  );

  return task;
}

/**
 * PRD Fitur 02 §4.4 / §6.2 / §7.3 / §7.5 — PATCH /api/tasks/:taskId/move.
 * Drag-drop between columns and/or reorder within a column, using
 * fractional indexing so only the moved task is written (see
 * utils/fractionalIndex.js for the bisection strategy).
 *
 * @param {{ task: import('mongoose').Document, userId: string, toColumnId: string, afterTaskId?: string|null }} params
 */
export async function moveTask({ task, userId, toColumnId, afterTaskId }) {
  const board = await Board.findById(task.boardId);
  if (!board) {
    throw new AppError(404, 'BOARD_NOT_FOUND', 'Board tidak ditemukan');
  }

  // PRD §7.5: validate the target column still exists before writing —
  // handles the race where another client deleted the column mid-drag.
  const targetColumn = typeof board.columns.id === 'function'
    ? board.columns.id(toColumnId)
    : board.columns.find((c) => String(c._id || c.id) === String(toColumnId));
  if (!targetColumn) {
    throw new AppError(400, 'COLUMN_NOT_FOUND', 'Kolom tujuan tidak ditemukan');
  }

  const fromColumnId = task.columnId;

  // Other (non-archived) tasks currently in the target column, ordered —
  // used to find the neighbours the moved task should sit between.
  const siblings = await Task.find({
    projectId: task.projectId,
    columnId: toColumnId,
    isArchived: false,
    _id: { $ne: task._id },
  }).sort({ order: 1 });

  let lowOrder = null;
  let highOrder = null;

  if (afterTaskId) {
    const afterIndex = siblings.findIndex((sibling) => sibling._id.toString() === afterTaskId);
    if (afterIndex === -1) {
      // Race condition (PRD §7.3): the reference task moved/was archived
      // concurrently. Fall back to "move to top" rather than failing the
      // whole request — last-write-wins on order is acceptable per §7.3.
      highOrder = siblings.length > 0 ? siblings[0].order : null;
    } else {
      lowOrder = siblings[afterIndex].order;
      highOrder = siblings[afterIndex + 1] ? siblings[afterIndex + 1].order : null;
    }
  } else {
    // No afterTaskId => move to the very top of the column.
    highOrder = siblings.length > 0 ? siblings[0].order : null;
  }

  const { order: newOrder, gap } = computeOrderBetween(lowOrder, highOrder);

  task.columnId = toColumnId;
  task.order = newOrder;
  await task.save();

  await logActivity({
    projectId: task.projectId,
    taskId: task._id,
    actorId: userId,
    action: 'task.moved',
    meta: { fromColumn: fromColumnId.toString(), toColumn: toColumnId.toString() },
  });

  sseConnectionManager.broadcastToProject(
    task.projectId,
    'task.moved',
    {
      taskId: task._id,
      fromColumnId,
      toColumnId,
      order: newOrder,
      eventId: uuidv4(),
    },
    userId // actor doesn't get their own event back, per CLAUDE.md §5
  );

  if (needsRebalance(gap)) {
    // Simple "background job": deferred to the next tick so it never
    // delays the response for the user who just performed the drag.
    setImmediate(() => {
      rebalanceColumn(task.boardId, toColumnId).catch((err) => {
        console.error('[tasks.service] Rebalance failed:', err);
      });
    });
  }

  return task;
}

export default { createTask, listTasks, updateTask, archiveTask, moveTask, rebalanceColumn };
