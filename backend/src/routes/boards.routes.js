import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { requireBoardAccess } from '../middleware/rbac.js';
import * as boardsController from '../controllers/boards.controller.js';

const router = Router();

router.use(authenticate);

// PRD §5: "Kelola kolom board" — owner/admin/project_manager only, member ❌.
router.patch('/:boardId/columns', requireBoardAccess('project_manager'), boardsController.addColumn);

// IMPORTANT: this static `/columns/reorder` route MUST be registered before
// the dynamic `/columns/:columnId` route below — otherwise Express would
// match the literal path segment "reorder" as `:columnId` and this request
// would be routed to `updateColumn` instead (see CLAUDE.md §6b for the
// PRD §4.2 vs §8 gap this endpoint closes).
router.patch(
  '/:boardId/columns/reorder',
  requireBoardAccess('project_manager'),
  boardsController.reorderColumns
);
router.patch(
  '/:boardId/columns/:columnId',
  requireBoardAccess('project_manager'),
  boardsController.updateColumn
);
router.delete(
  '/:boardId/columns/:columnId',
  requireBoardAccess('project_manager'),
  boardsController.deleteColumn
);

export default router;
