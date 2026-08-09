import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { requireProjectAccess, requireTaskAccess } from '../middleware/rbac.js';
import * as tasksController from '../controllers/tasks.controller.js';
import commentsRoutes from './comments.routes.js';
import attachmentsRoutes from './attachments.routes.js';

/**
 * Two routers because tasks are addressed two different ways in the API
 * contract (PRD Fitur 02 §8):
 *   - projectScoped: POST/GET /api/projects/:projectId/tasks
 *     (mounted with mergeParams so :projectId flows through)
 *   - taskScoped: PATCH/DELETE /api/tasks/:taskId, PATCH /api/tasks/:taskId/move
 *     (mounted standalone at /api/tasks in app.js)
 */

const projectScoped = Router({ mergeParams: true });

// PRD §5: create/edit task — owner/admin/pm/member, but member is
// restricted to projects they actually participate in
// (requireProjectAccess enforces that extra check for 'member'/'project_manager').
projectScoped.post('/', requireProjectAccess('member'), tasksController.createTask);
projectScoped.get('/', requireProjectAccess('member'), tasksController.listTasks);

const taskScoped = Router();
taskScoped.use(authenticate);

taskScoped.patch('/:taskId', requireTaskAccess('member'), tasksController.updateTask);
taskScoped.patch('/:taskId/move', requireTaskAccess('member'), tasksController.moveTask);
taskScoped.delete('/:taskId', requireTaskAccess('member'), tasksController.archiveTask);

// Nested Comment/Attachment routes (PRD Fitur 03 §8, plus the
// GET .../attachments list endpoint documented in
// attachments.routes.js/attachments.service.js as a needed-but-uncontracted
// addition):
//   GET/POST     /api/tasks/:taskId/comments
//   GET/POST     /api/tasks/:taskId/attachments[/presign|/confirm]
// mergeParams on the nested routers lets :taskId flow through; requireTaskAccess
// runs per-route inside each nested router (same as this router's own routes).
taskScoped.use('/:taskId/comments', commentsRoutes.taskScoped);
taskScoped.use('/:taskId/attachments', attachmentsRoutes.taskScoped);

export default { projectScoped, taskScoped };
