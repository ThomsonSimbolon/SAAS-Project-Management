import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import * as boardsService from '../services/boards.service.js';
import sseConnectionManager from '../services/sseConnectionManager.js';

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

function broadcastBoardUpdate(projectId, actorId, boardId) {
  sseConnectionManager.broadcastToProject(
    projectId,
    'board.updated',
    { boardId, eventId: uuidv4() },
    actorId
  );
}

export async function addColumn(req, res, next) {
  try {
    const { name } = addColumnSchema.parse(req.body);
    const board = await boardsService.addColumn({ board: req.board, name });

    broadcastBoardUpdate(req.project._id || req.project.id, req.user.id, board._id);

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

    broadcastBoardUpdate(req.project._id || req.project.id, req.user.id, board._id);

    res.status(200).json({ board });
  } catch (err) {
    next(err);
  }
}

export async function reorderColumns(req, res, next) {
  try {
    const { columns } = reorderColumnsSchema.parse(req.body);
    const board = await boardsService.reorderColumns({ board: req.board, columns });

    broadcastBoardUpdate(req.project._id || req.project.id, req.user.id, board._id);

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

    broadcastBoardUpdate(req.project._id || req.project.id, req.user.id, board._id);

    res.status(200).json({ board });
  } catch (err) {
    next(err);
  }
}

export default { addColumn, updateColumn, reorderColumns, deleteColumn };
