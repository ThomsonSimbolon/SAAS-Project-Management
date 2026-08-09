import apiClient from '../lib/apiClient';

/**
 * Task API calls — docs/PRD-Fitur-02-Project-Task-Kanban.md §8.
 */

/**
 * GET /api/projects/:projectId/tasks?assignee=&priority=&label=&dueBefore=
 * 200: { tasks: [...] }
 */
export async function listTasks(projectId, filters = {}) {
  const params = {};
  if (filters.assignee) params.assignee = filters.assignee;
  if (filters.priority) params.priority = filters.priority;
  if (filters.label) params.label = filters.label;
  if (filters.dueBefore) params.dueBefore = filters.dueBefore;

  const { data } = await apiClient.get(`/api/projects/${projectId}/tasks`, { params });
  return data;
}

/**
 * POST /api/projects/:projectId/tasks
 * Body: { title, description?, columnId, assigneeIds?, priority?, dueDate?, labels? }
 * 201: { task }
 */
export async function createTask(projectId, payload) {
  const { data } = await apiClient.post(`/api/projects/${projectId}/tasks`, payload);
  return data;
}

/**
 * PATCH /api/tasks/:taskId
 * Body: { title?, description?, assigneeIds?, priority?, dueDate?, labels? }
 * 200: { task }
 */
export async function updateTask(taskId, updates) {
  const { data } = await apiClient.patch(`/api/tasks/${taskId}`, updates);
  return data;
}

/**
 * PATCH /api/tasks/:taskId/move
 * Body: { toColumnId, afterTaskId? } — afterTaskId omitted means "insert as
 * the first task in the target column" (see §6.3 fractional indexing).
 * 200: { task }
 * 400: { error: 'COLUMN_NOT_FOUND' }
 */
export async function moveTask(taskId, { toColumnId, afterTaskId }) {
  const { data } = await apiClient.patch(`/api/tasks/${taskId}/move`, { toColumnId, afterTaskId });
  return data;
}

/**
 * DELETE /api/tasks/:taskId
 * 200: { success: true } — soft delete, isArchived: true.
 */
export async function archiveTask(taskId) {
  const { data } = await apiClient.delete(`/api/tasks/${taskId}`);
  return data;
}
