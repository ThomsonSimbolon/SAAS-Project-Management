import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import * as notificationsController from '../controllers/notifications.controller.js';

/**
 * Standalone /api/notifications/* routes — PRD Fitur 03 §4.3/§8. Always
 * scoped to `req.user.id` (the authenticated caller), never to an
 * org/project — no RBAC middleware needed beyond `authenticate` since a
 * user can only ever see/mutate their OWN notifications
 * (services/notifications.service.js enforces the `userId` filter on every
 * query).
 */
const router = Router();
router.use(authenticate);

router.get('/', notificationsController.listNotifications);
router.patch('/mark-all-read', notificationsController.markAllAsRead);
router.patch('/:id/read', notificationsController.markAsRead);

export default router;
