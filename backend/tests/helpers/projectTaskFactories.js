/**
 * Project & Task factories for Fitur 02 regression tests.
 * Uses real API endpoints to ensure the full stack is tested (not direct DB inserts).
 */

import { request, completeOnboarding } from './index.js';

/**
 * Create a project via API.
 * @param {{ accessToken: string, orgId: string, name?: string, description?: string, deadline?: Date, memberIds?: string[] }} params
 * @returns {Promise<{ project: object, board: object }>}
 */
export async function createProject({ accessToken, orgId, name, description, deadline, memberIds }) {
  const res = await request
    .post('/api/projects')
    .set('Authorization', `Bearer ${accessToken}`)
    .send({
      orgId,
      name: name || `Test Project ${Date.now()}`,
      description,
      deadline,
      memberIds,
    });

  if (res.status !== 201) {
    throw new Error(
      `createProject failed with status ${res.status}: ${res.body.error} — ${res.body.message}`
    );
  }

  return res.body;
}

/**
 * Add a column to a board via API.
 * @param {{ accessToken: string, boardId: string, name: string }} params
 * @returns {Promise<{ board: object }>}
 */
export async function addColumn({ accessToken, boardId, name }) {
  const res = await request
    .patch(`/api/boards/${boardId}/columns`)
    .set('Authorization', `Bearer ${accessToken}`)
    .send({ name });

  if (res.status !== 200) {
    throw new Error(
      `addColumn failed with status ${res.status}: ${res.body.error} — ${res.body.message}`
    );
  }

  return res.body;
}

/**
 * Reorder columns on a board (full atomic reorder) via API.
 * @param {{ accessToken: string, boardId: string, columns: { columnId: string, order: number }[] }} params
 * @returns {Promise<{ board: object }>}
 */
export async function reorderColumns({ accessToken, boardId, columns }) {
  const res = await request
    .patch(`/api/boards/${boardId}/columns/reorder`)
    .set('Authorization', `Bearer ${accessToken}`)
    .send({ columns });

  if (res.status !== 200) {
    throw new Error(
      `reorderColumns failed with status ${res.status}: ${res.body.error} — ${res.body.message}`
    );
  }

  return res.body;
}

/**
 * Create a task in a project via API.
 * @param {{ accessToken: string, projectId: string, columnId: string, title: string, description?: string, assigneeIds?: string[], priority?: string, dueDate?: Date, labels?: string[] }} params
 * @returns {Promise<{ task: object }>}
 */
export async function createTask({
  accessToken,
  projectId,
  columnId,
  title,
  description,
  assigneeIds,
  priority,
  dueDate,
  labels,
}) {
  const res = await request
    .post(`/api/projects/${projectId}/tasks`)
    .set('Authorization', `Bearer ${accessToken}`)
    .send({
      title,
      columnId,
      description,
      assigneeIds,
      priority,
      dueDate,
      labels,
    });

  if (res.status !== 201) {
    throw new Error(
      `createTask failed with status ${res.status}: ${res.body.error} — ${res.body.message}`
    );
  }

  return res.body;
}

/**
 * List tasks in a project with optional filters via API.
 * @param {{ accessToken: string, projectId: string, assignee?: string, priority?: string, label?: string, dueBefore?: string }} params
 * @returns {Promise<{ tasks: object[], pagination: object }>}
 */
export async function listTasks({
  accessToken,
  projectId,
  assignee,
  priority,
  label,
  dueBefore,
}) {
  const query = {};
  if (assignee) query.assignee = assignee;
  if (priority) query.priority = priority;
  if (label) query.label = label;
  if (dueBefore) query.dueBefore = dueBefore;

  const res = await request
    .get(`/api/projects/${projectId}/tasks`)
    .set('Authorization', `Bearer ${accessToken}`)
    .query(query);

  if (res.status !== 200) {
    throw new Error(
      `listTasks failed with status ${res.status}: ${res.body.error} — ${res.body.message}`
    );
  }

  return res.body;
}

/**
 * Move a task to a different column and/or position via API.
 * @param {{ accessToken: string, taskId: string, toColumnId: string, afterTaskId?: string }} params
 * @returns {Promise<{ task: object }>}
 */
export async function moveTask({ accessToken, taskId, toColumnId, afterTaskId }) {
  const res = await request
    .patch(`/api/tasks/${taskId}/move`)
    .set('Authorization', `Bearer ${accessToken}`)
    .send({ toColumnId, afterTaskId: afterTaskId || null });

  if (res.status !== 200) {
    throw new Error(
      `moveTask failed with status ${res.status}: ${res.body.error} — ${res.body.message}`
    );
  }

  return res.body;
}

/**
 * Archive (soft-delete) a task via API.
 * @param {{ accessToken: string, taskId: string }} params
 * @returns {Promise<{ success: boolean }>}
 */
export async function archiveTask({ accessToken, taskId }) {
  const res = await request
    .delete(`/api/tasks/${taskId}`)
    .set('Authorization', `Bearer ${accessToken}`);

  if (res.status !== 200) {
    throw new Error(
      `archiveTask failed with status ${res.status}: ${res.body.error} — ${res.body.message}`
    );
  }

  return res.body;
}

/**
 * Delete a column from a board via API.
 * @param {{ accessToken: string, boardId: string, columnId: string }} params
 * @returns {Promise<{ board: object }>}
 */
export async function deleteColumn({ accessToken, boardId, columnId }) {
  const res = await request
    .delete(`/api/boards/${boardId}/columns/${columnId}`)
    .set('Authorization', `Bearer ${accessToken}`);

  if (res.status !== 200) {
    throw new Error(
      `deleteColumn failed with status ${res.status}: ${res.body.error} — ${res.body.message}`
    );
  }

  return res.body;
}

/**
 * Update a project via API.
 * @param {{ accessToken: string, projectId: string, name?: string, description?: string, deadline?: Date, status?: string }} params
 * @returns {Promise<{ project: object }>}
 */
export async function updateProject({
  accessToken,
  projectId,
  name,
  description,
  deadline,
  status,
}) {
  const res = await request
    .patch(`/api/projects/${projectId}`)
    .set('Authorization', `Bearer ${accessToken}`)
    .send({
      name,
      description,
      deadline,
      status,
    });

  if (res.status !== 200) {
    throw new Error(
      `updateProject failed with status ${res.status}: ${res.body.error} — ${res.body.message}`
    );
  }

  return res.body;
}

export default {
  createProject,
  addColumn,
  reorderColumns,
  createTask,
  listTasks,
  moveTask,
  archiveTask,
  deleteColumn,
  updateProject,
};
