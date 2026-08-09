import { Router } from 'express';
import { requireProjectAccess } from '../middleware/rbac.js';
import * as projectMembersController from '../controllers/projectMembers.controller.js';

/**
 * Mounted at /api/projects/:projectId/members from projects.routes.js —
 * PRD Fitur 04 §4.4/§8. `mergeParams: true` so :projectId from the parent
 * router is visible on `req.params` here (same pattern as
 * routes/tasks.routes.js's `projectScoped` router).
 *
 * PRD §5: Owner/Admin/Project Manager (project miliknya) can manage;
 * Member cannot. requireProjectAccess('project_manager') already grants
 * Owner/Admin org-wide access and restricts 'project_manager' to projects
 * they actually participate in (see middleware/rbac.js).
 */
const router = Router({ mergeParams: true });

router.post('/', requireProjectAccess('project_manager'), projectMembersController.addMember);
router.delete('/:userId', requireProjectAccess('project_manager'), projectMembersController.removeMember);

export default router;
