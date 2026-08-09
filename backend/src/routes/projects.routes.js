import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { requireOrgRole, requireProjectAccess } from '../middleware/rbac.js';
import * as projectsController from '../controllers/projects.controller.js';
import tasksRouter from './tasks.routes.js';
import projectMembersRouter from './projectMembers.routes.js';

const router = Router();

router.use(authenticate);

// PRD §5: create project — owner/admin/project_manager only, member ❌.
router.post('/', requireOrgRole('project_manager'), projectsController.createProject);

// Any active org member can list/view projects in their org.
router.get('/', requireOrgRole('member'), projectsController.listProjects);

router.get('/:projectId', requireProjectAccess('member'), projectsController.getProject);

// PRD §5: edit/archive project — owner/admin/project_manager (miliknya) only.
router.patch('/:projectId', requireProjectAccess('project_manager'), projectsController.updateProject);

// Nested task routes: POST/GET /api/projects/:projectId/tasks
router.use('/:projectId/tasks', tasksRouter.projectScoped);

// Nested member routes (PRD Fitur 04 §4.4): POST/DELETE /api/projects/:projectId/members[/:userId]
router.use('/:projectId/members', projectMembersRouter);

export default router;
