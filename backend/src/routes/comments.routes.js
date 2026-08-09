import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { requireTaskAccess, requireCommentAccess } from '../middleware/rbac.js';
import * as commentsController from '../controllers/comments.controller.js';

/**
 * Two routers, mirroring routes/tasks.routes.js's pattern (PRD Fitur 03 §8):
 *   - taskScoped: GET/POST /api/tasks/:taskId/comments — nested under
 *     tasks.routes.js's `taskScoped` router (mergeParams so :taskId flows
 *     through; that parent router already applies `authenticate`).
 *   - commentScoped: PATCH/DELETE /api/comments/:commentId — mounted
 *     standalone at /api/comments in app.js.
 */

const taskScoped = Router({ mergeParams: true });

// PRD §5: any active project participant (owner/admin org-wide, pm/member
// scoped to projects they participate in) can read/write comments.
taskScoped.get('/', requireTaskAccess('member'), commentsController.listComments);
taskScoped.post('/', requireTaskAccess('member'), commentsController.createComment);

const commentScoped = Router();
commentScoped.use(authenticate);

commentScoped.patch('/:commentId', requireCommentAccess('member'), commentsController.updateComment);
commentScoped.delete('/:commentId', requireCommentAccess('member'), commentsController.deleteComment);

export default { taskScoped, commentScoped };
