import { prisma } from '../config/db.js';
import Task from '../models/Task.js';
import AppError from '../utils/AppError.js';

/**
 * PRD Fitur 02 §4.2 / §8 — add a new column, order = max(order) + 1.
 * @param {{ board: import('mongoose').Document, name: string }} params
 */
export async function addColumn({ board, name }) {
  const maxOrder = board.columns.reduce((max, col) => Math.max(max, col.order), -1);

  board.columns.push({ name: name.trim(), order: maxOrder + 1, isDefault: false });
  await board.save();

  return board;
}

/**
 * PRD Fitur 02 §4.2 / §8 — rename a column (any column, including default)
 * and/or reposition it (`order` = target zero-based index among all
 * columns; the rest are shifted and renumbered sequentially).
 *
 * @param {{ board: import('mongoose').Document, columnId: string, name?: string, order?: number }} params
 */
export async function updateColumn({ board, columnId, name, order }) {
  const column = board.columns.id(columnId);
  if (!column) {
    throw new AppError(404, 'COLUMN_NOT_FOUND', 'Kolom tidak ditemukan');
  }

  if (name !== undefined) {
    column.name = name.trim();
  }

  if (order !== undefined) {
    const sorted = [...board.columns].sort((a, b) => a.order - b.order);
    const fromIndex = sorted.findIndex((col) => col._id.equals ? col._id.equals(column._id) : String(col._id || col.id) === String(column._id || column.id));
    const [moved] = sorted.splice(fromIndex, 1);
    const toIndex = Math.max(0, Math.min(order, sorted.length));
    sorted.splice(toIndex, 0, moved);
    sorted.forEach((col, index) => {
      col.order = index;
    });
  }

  await board.save();
  return board;
}

/**
 * PATCH /api/boards/:boardId/columns/reorder — PRD Fitur 02 §4.2 narrative
 * names this endpoint but §8 (API Contract) never defined it (documented
 * gap, see CLAUDE.md §6b). Before this endpoint existed, a column drag
 * that crossed several other columns was persisted as N separate
 * `updateColumn` calls (one per column) — NOT atomic: if one of those
 * requests failed partway through, the board was left with a half-applied
 * order. This endpoint takes the full new column order in one request and
 * applies it as a single `board.save()`.
 *
 * `Board.columns` is an embedded subdocument array on one Board document
 * (see models/Board.js), so mutating every subdocument's `order` in memory
 * and calling `save()` once is already atomic at the document level — no
 * `withTransaction`/session needed (and none is used, so this also works
 * against a standalone `mongodb-memory-server`, not just a replica set).
 *
 * Validation (checked BEFORE any in-memory mutation, so a rejected request
 * never touches `board`):
 *   - no duplicate `columnId` in the payload -> 400 DUPLICATE_COLUMN_ID
 *   - payload length must equal `board.columns.length` -> 400
 *     COLUMNS_INCOMPLETE (covers both "missing a column" and "extra
 *     entries"; combined with the two checks below this guarantees the
 *     payload is an exact bijection with the board's current columns)
 *   - every `columnId` must belong to this board -> 404 COLUMN_NOT_FOUND
 *   - `order` values must form a valid dense sequence (a permutation of
 *     `0..n-1`, matching the zero-based convention `updateColumn` already
 *     uses when repositioning a single column) -> 400 INVALID_COLUMN_ORDER
 *
 * @param {{ board: import('mongoose').Document, columns: { columnId: string, order: number }[] }} params
 */
export async function reorderColumns({ board, columns }) {
  const payloadIds = columns.map((c) => c.columnId);

  if (new Set(payloadIds).size !== payloadIds.length) {
    throw new AppError(400, 'DUPLICATE_COLUMN_ID', 'columnId tidak boleh muncul lebih dari sekali');
  }

  if (payloadIds.length !== board.columns.length) {
    throw new AppError(
      400,
      'COLUMNS_INCOMPLETE',
      'Payload reorder harus mencakup seluruh kolom board, tidak boleh sebagian'
    );
  }

  const targets = columns.map(({ columnId, order }) => {
    const column = board.columns.id(columnId);
    if (!column) {
      throw new AppError(404, 'COLUMN_NOT_FOUND', 'Kolom tidak ditemukan di board ini');
    }
    return { column, order };
  });

  const sortedOrders = columns.map((c) => c.order).sort((a, b) => a - b);
  const isSequential = sortedOrders.every((value, index) => value === index);
  if (!isSequential) {
    throw new AppError(
      400,
      'INVALID_COLUMN_ORDER',
      'Nilai order harus membentuk urutan 0..n-1 tanpa duplikat maupun celah'
    );
  }

  // All validation passed above without mutating `board` — now apply every
  // column's new order in memory and persist as ONE document write. Never
  // loop `save()` per column; that's exactly the non-atomic behavior this
  // endpoint replaces.
  for (const { column, order } of targets) {
    column.order = order;
  }
  await board.save();

  return board;
}

/**
 * PRD Fitur 02 §4.2 / §7.2 — delete a column.
 * - Default columns can never be deleted (only renamed).
 * - Blocked if the column still has (non-archived) tasks in it — 400
 *   COLUMN_HAS_TASKS with the count, so the frontend can prompt the user to
 *   move tasks out first.
 *
 * @param {{ board: import('mongoose').Document, columnId: string }} params
 */
export async function deleteColumn({ board, columnId }) {
  const column = board.columns.id(columnId);
  if (!column) {
    throw new AppError(404, 'COLUMN_NOT_FOUND', 'Kolom tidak ditemukan');
  }

  if (column.isDefault) {
    throw new AppError(400, 'DEFAULT_COLUMN_UNDELETABLE', 'Kolom default tidak bisa dihapus');
  }

  const taskCount = await Task.countDocuments({
    boardId: board._id,
    columnId,
    isArchived: false,
  });

  if (taskCount > 0) {
    throw new AppError(
      400,
      'COLUMN_HAS_TASKS',
      'Pindahkan semua task ke kolom lain sebelum menghapus kolom ini',
      { taskCount }
    );
  }

  await prisma.boardColumn.delete({ where: { id: String(columnId) } });
  board.columns = board.columns.filter((c) => String(c._id || c.id) !== String(columnId));

  return board;
}

export default { addColumn, updateColumn, reorderColumns, deleteColumn };
