import { z } from 'zod';
import * as tasksService from '../services/tasks.service.js';

const objectId = z.string().min(1, 'ID tidak valid');

// PRD §7.8: title kosong/whitespace-only WAJIB ditolak backend. `.min(1)`
// after `.trim()` rejects both "" and "   " since zod validates the
// already-trimmed value.
const titleSchema = z.string().trim().min(1, 'Judul task tidak boleh kosong').max(200);

const createTaskSchema = z.object({
  title: titleSchema,
  description: z.string().max(5000).optional(),
  columnId: objectId,
  assigneeIds: z.array(objectId).optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  dueDate: z.coerce.date().optional().nullable(),
  labels: z.array(z.string().trim().min(1)).optional(),
});

const updateTaskSchema = z.object({
  title: titleSchema.optional(),
  description: z.string().max(5000).optional(),
  assigneeIds: z.array(objectId).optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  dueDate: z.coerce.date().optional().nullable(),
  labels: z.array(z.string().trim().min(1)).optional(),
});

const moveTaskSchema = z.object({
  toColumnId: objectId,
  afterTaskId: objectId.optional().nullable(),
});

const listTasksQuerySchema = z.object({
  assignee: objectId.optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  label: z.string().trim().min(1).optional(),
  dueBefore: z.string().optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
});

export async function createTask(req, res, next) {
  try {
    const body = createTaskSchema.parse(req.body);

    const task = await tasksService.createTask({
      projectId: req.params.projectId,
      userId: req.user.id,
      ...body,
    });

    res.status(201).json({ task });
  } catch (err) {
    next(err);
  }
}

export async function listTasks(req, res, next) {
  try {
    const query = listTasksQuerySchema.parse(req.query);

    const result = await tasksService.listTasks({
      projectId: req.params.projectId,
      ...query,
    });

    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function updateTask(req, res, next) {
  try {
    const updates = updateTaskSchema.parse(req.body);
    const task = await tasksService.updateTask({ task: req.task, userId: req.user.id, updates });

    res.status(200).json({ task });
  } catch (err) {
    next(err);
  }
}

export async function archiveTask(req, res, next) {
  try {
    await tasksService.archiveTask({ task: req.task, userId: req.user.id });
    res.status(200).json({ success: true });
  } catch (err) {
    next(err);
  }
}

export async function moveTask(req, res, next) {
  try {
    const { toColumnId, afterTaskId } = moveTaskSchema.parse(req.body);

    const task = await tasksService.moveTask({
      task: req.task,
      userId: req.user.id,
      toColumnId,
      afterTaskId,
    });

    res.status(200).json({ task });
  } catch (err) {
    next(err);
  }
}

export default { createTask, listTasks, updateTask, archiveTask, moveTask };
