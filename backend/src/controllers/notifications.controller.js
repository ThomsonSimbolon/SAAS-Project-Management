import { z } from 'zod';
import * as notificationsService from '../services/notifications.service.js';

/**
 * Controllers only parse req, call the service, and shape res.json() —
 * no business logic here (CLAUDE.md §4).
 */

const listQuerySchema = z.object({
  isRead: z.enum(['true', 'false']).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  page: z.coerce.number().int().min(1).optional(),
});

export async function listNotifications(req, res, next) {
  try {
    const { isRead, limit, page } = listQuerySchema.parse(req.query);

    const { notifications, unreadCount, pagination } = await notificationsService.listNotifications({
      userId: req.user.id,
      isRead,
      limit,
      page,
    });

    res.status(200).json({ notifications, unreadCount, pagination });
  } catch (err) {
    next(err);
  }
}

export async function markAsRead(req, res, next) {
  try {
    await notificationsService.markAsRead({ userId: req.user.id, notificationId: req.params.id });
    res.status(200).json({ success: true });
  } catch (err) {
    next(err);
  }
}

export async function markAllAsRead(req, res, next) {
  try {
    const count = await notificationsService.markAllAsRead({ userId: req.user.id });
    res.status(200).json({ success: true, count });
  } catch (err) {
    next(err);
  }
}

export default { listNotifications, markAsRead, markAllAsRead };
