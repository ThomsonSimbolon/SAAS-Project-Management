import { z } from 'zod';
import * as commentsService from '../services/comments.service.js';

/**
 * Controllers only parse req, call the service, and shape res.json() —
 * no business logic here (CLAUDE.md §4).
 */

// PRD §7.6: comment > 5000 chars must be rejected with 400.
const contentSchema = z
  .string()
  .trim()
  .min(1, 'Komentar tidak boleh kosong')
  .max(5000, 'Komentar maksimal 5000 karakter');

const createCommentSchema = z.object({ content: contentSchema });
const updateCommentSchema = z.object({ content: contentSchema });

/**
 * PRD §8: GET .../comments response "termasuk yang isDeleted (tampil
 * sebagai '[deleted]')" — the raw content is never sent back to the client
 * for a soft-deleted comment.
 */
function serializeComment(comment) {
  const obj = typeof comment.toObject === 'function' ? comment.toObject() : comment;
  if (obj.isDeleted) {
    return { ...obj, content: '[deleted]' };
  }
  return obj;
}

export async function listComments(req, res, next) {
  try {
    const comments = await commentsService.listComments({ taskId: req.task._id });
    res.status(200).json({ comments: comments.map(serializeComment) });
  } catch (err) {
    next(err);
  }
}

export async function createComment(req, res, next) {
  try {
    const { content } = createCommentSchema.parse(req.body);

    const comment = await commentsService.createComment({
      task: req.task,
      project: req.project,
      userId: req.user.id,
      content,
    });

    res.status(201).json({ comment });
  } catch (err) {
    next(err);
  }
}

export async function updateComment(req, res, next) {
  try {
    const { content } = updateCommentSchema.parse(req.body);

    const comment = await commentsService.updateComment({
      comment: req.comment,
      task: req.task,
      project: req.project,
      userId: req.user.id,
      content,
    });

    res.status(200).json({ comment });
  } catch (err) {
    next(err);
  }
}

export async function deleteComment(req, res, next) {
  try {
    await commentsService.deleteComment({
      comment: req.comment,
      userId: req.user.id,
      membership: req.membership,
    });

    res.status(200).json({ success: true });
  } catch (err) {
    next(err);
  }
}

export default { listComments, createComment, updateComment, deleteComment };
