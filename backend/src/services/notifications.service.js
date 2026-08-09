import { v4 as uuidv4 } from 'uuid';
import Notification from '../models/Notification.js';
import AppError from '../utils/AppError.js';
import sseConnectionManager from './sseConnectionManager.js';

/**
 * Low-level create — never throws into the caller's happy path (same
 * pattern as services/activityLog.service.js's logActivity): a notification
 * failing to persist must never block the primary action (posting a
 * comment, accepting an invitation, ...) from succeeding.
 *
 * @param {{ userId: string, type: string, actorId: string, payload: object }} params
 * @returns {Promise<import('mongoose').Document|null>}
 */
export async function createNotification({ userId, type, actorId, payload }) {
  try {
    const notification = await Notification.create({ userId, type, actorId, payload });

    // Sent to the per-user notification stream, NOT a project broadcast
    // (PRD Fitur 05 §4.5/§5). No `excludeUserId` here — this channel IS the
    // target user, so there's no "actor already knows" case to exclude.
    sseConnectionManager.broadcastToUser(userId, 'notification.created', {
      notificationId: notification._id,
      userId,
      eventId: uuidv4(),
    });

    return notification;
  } catch (err) {
    console.error('[notifications.service] Failed to create notification:', err);
    return null;
  }
}

/**
 * PRD Fitur 03 §4.1.d / §6.2 — one 'comment.mention' Notification per
 * mentioned user per comment (never per-token: `mentionedUserIds` is
 * already deduped by services/comments.service.js's regex extraction), and
 * never for the comment's own author (mentioning yourself doesn't notify
 * yourself).
 *
 * @param {{ mentionedUserIds: string[], authorId: string, task: import('mongoose').Document, project: import('mongoose').Document, comment: import('mongoose').Document }} params
 */
export async function createMentionNotifications({ mentionedUserIds, authorId, task, project, comment }) {
  const recipients = (mentionedUserIds || []).filter((id) => id.toString() !== authorId.toString());

  const notifications = [];
  for (const userId of recipients) {
    // eslint-disable-next-line no-await-in-loop
    const notification = await createNotification({
      userId,
      type: 'comment.mention',
      actorId: authorId,
      payload: {
        taskId: task._id,
        taskTitle: task.title,
        projectId: project._id,
        projectName: project.name,
        commentId: comment._id,
        excerpt: comment.content.slice(0, 140),
      },
    });
    if (notification) notifications.push(notification);
  }

  return notifications;
}

/**
 * PRD Fitur 03 §4.3 / §8 — GET /api/notifications?isRead=&limit=20.
 * `unreadCount` is always the TOTAL unread count for the user (not scoped
 * to the current page), per §4.3 step 1's "badge counter" requirement.
 *
 * @param {{ userId: string, isRead?: string|boolean, limit?: number, page?: number }} params
 */
export async function listNotifications({ userId, isRead, limit = 20, page = 1 }) {
  const query = { userId };
  if (isRead !== undefined && isRead !== null && isRead !== '') {
    query.isRead = isRead === true || isRead === 'true';
  }

  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
  const safePage = Math.max(1, Number(page) || 1);
  const skip = (safePage - 1) * safeLimit;

  const [notifications, unreadCount, total] = await Promise.all([
    Notification.find(query).sort({ createdAt: -1 }).skip(skip).limit(safeLimit),
    Notification.countDocuments({ userId, isRead: false }),
    Notification.countDocuments(query),
  ]);

  return {
    notifications,
    unreadCount,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.ceil(total / safeLimit) || 1,
    },
  };
}

/**
 * PRD Fitur 03 §4.3 step 3 / §8 — PATCH /api/notifications/:id/read.
 * Scoped by `userId` so one user can never mark another user's
 * notification as read (multi-tenant isolation still applies at the
 * per-user level here, not just per-org).
 *
 * @param {{ userId: string, notificationId: string }} params
 */
export async function markAsRead({ userId, notificationId }) {
  const notification = await Notification.findOne({ _id: notificationId, userId });
  if (!notification) {
    throw new AppError(404, 'NOTIFICATION_NOT_FOUND', 'Notifikasi tidak ditemukan');
  }

  notification.isRead = true;
  await notification.save();
  return notification;
}

/**
 * PRD Fitur 03 §4.3 step 4 / §8 — PATCH /api/notifications/mark-all-read.
 * @param {{ userId: string }} params
 * @returns {Promise<number>} count of notifications flipped to read
 */
export async function markAllAsRead({ userId }) {
  const result = await Notification.updateMany({ userId, isRead: false }, { $set: { isRead: true } });
  return result.modifiedCount ?? result.nModified ?? 0;
}

export default { createNotification, createMentionNotifications, listNotifications, markAsRead, markAllAsRead };
