import apiClient from '../lib/apiClient';

/**
 * Board/column API calls — docs/PRD-Fitur-02-Project-Task-Kanban.md §8.
 */

/**
 * PATCH /api/boards/:boardId/columns
 * Body: { name } — adds a new column at the end.
 * 200: { board }
 */
export async function addColumn(boardId, name) {
  const { data } = await apiClient.patch(`/api/boards/${boardId}/columns`, { name });
  return data;
}

/**
 * PATCH /api/boards/:boardId/columns/:columnId
 * Body: { name?, order? }
 * 200: { board }
 */
export async function updateColumn(boardId, columnId, updates) {
  const { data } = await apiClient.patch(`/api/boards/${boardId}/columns/${columnId}`, updates);
  return data;
}

/**
 * DELETE /api/boards/:boardId/columns/:columnId
 * 200: { board }
 * 400: { error: 'COLUMN_HAS_TASKS', taskCount }
 */
export async function deleteColumn(boardId, columnId) {
  const { data } = await apiClient.delete(`/api/boards/${boardId}/columns/${columnId}`);
  return data;
}

/**
 * PATCH /api/boards/:boardId/columns/reorder
 * Body: { columns: [{ columnId, order }, ...] } — the FULL new order for
 * every column on the board, in one request.
 * 200: { board }
 * 400: { error: 'DUPLICATE_COLUMN_ID' | 'COLUMNS_INCOMPLETE' | 'INVALID_COLUMN_ORDER' }
 * 404: { error: 'COLUMN_NOT_FOUND' }
 *
 * This closes a documented PRD gap: §4.2's narrative names this endpoint,
 * but §8 (API Contract) never defined it, so the previous implementation
 * persisted a drag-drop column reorder as N separate `updateColumn` calls
 * (one per column) — not atomic, so a mid-drag failure could leave the
 * board's column order half-applied. See CLAUDE.md §6b.
 */
export async function reorderColumns(boardId, orderedColumnIds) {
  const columns = orderedColumnIds.map((columnId, index) => ({ columnId, order: index }));
  const { data } = await apiClient.patch(`/api/boards/${boardId}/columns/reorder`, { columns });
  return data;
}
