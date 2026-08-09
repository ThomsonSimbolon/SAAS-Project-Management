import { z } from 'zod';
import * as boardsService from '../services/boards.service.js';

const addColumnSchema = z.object({
  name: z.string().trim().min(1, 'Nama kolom wajib diisi').max(40),
});

const updateColumnSchema = z.object({
  name: z.string().trim().min(1, 'Nama kolom wajib diisi').max(40).optional(),
  order: z.coerce.number().int().min(0).optional(),
});

const reorderColumnsSchema = z.object({
  columns: z
    .array(
      z.object({
        columnId: z.string().min(1, 'columnId wajib diisi'),
        order: z.coerce.number().int().min(0),
      })
    )
    .min(1, 'columns wajib diisi'),
});

export async function addColumn(req, res, next) {
  try {
    const { name } = addColumnSchema.parse(req.body);
    const board = await boardsService.addColumn({ board: req.board, name });

    res.status(200).json({ board });
  } catch (err) {
    next(err);
  }
}

export async function updateColumn(req, res, next) {
  try {
    const { name, order } = updateColumnSchema.parse(req.body);
    const board = await boardsService.updateColumn({
      board: req.board,
      columnId: req.params.columnId,
      name,
      order,
    });

    res.status(200).json({ board });
  } catch (err) {
    next(err);
  }
}

/**
 * PATCH /api/boards/:boardId/columns/reorder — closes the PRD §4.2 vs §8 gap
 * (see CLAUDE.md §6b). Body carries the FULL new order for every column on
 * the board in one shot, applied atomically in the service layer.
 */
export async function reorderColumns(req, res, next) {
  try {
    const { columns } = reorderColumnsSchema.parse(req.body);
    const board = await boardsService.reorderColumns({ board: req.board, columns });

    res.status(200).json({ board });
  } catch (err) {
    next(err);
  }
}

export async function deleteColumn(req, res, next) {
  try {
    const board = await boardsService.deleteColumn({
      board: req.board,
      columnId: req.params.columnId,
    });

    res.status(200).json({ board });
  } catch (err) {
    next(err);
  }
}

export default { addColumn, updateColumn, reorderColumns, deleteColumn };
