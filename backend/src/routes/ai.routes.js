/**
 * AI Routes - Endpoints for AI-powered task features
 *
 * Routes:
 * - POST /api/projects/:projectId/ai/quick-add
 * - POST /api/projects/:projectId/ai/breakdown
 * - GET /api/projects/:projectId/ai/flowchart
 */

import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { requireProjectAccess } from '../middleware/rbac.js';
import * as aiController from '../controllers/ai.controller.js';

const router = Router();

/**
 * POST /api/projects/:projectId/ai/quick-add
 * Convert natural language to a single task preview
 *
 * Body: { prompt: string }
 * Response: { generationId, preview: {...} }
 * Errors: 403 AI_QUOTA_EXCEEDED, 502 AI_SERVICE_UNAVAILABLE
 */
router.post(
  '/projects/:projectId/ai/quick-add',
  authenticate,
  requireProjectAccess('member'),
  aiController.quickAdd
);

/**
 * POST /api/projects/:projectId/ai/breakdown
 * Break down a complex task into subtasks with dependencies
 *
 * Body: { prompt: string }
 * Response: { generationId, tasks: [...], mermaidSyntax }
 * Errors: 403 AI_QUOTA_EXCEEDED, 502 AI_SERVICE_UNAVAILABLE
 */
router.post(
  '/projects/:projectId/ai/breakdown',
  authenticate,
  requireProjectAccess('project_manager'),
  aiController.breakdown
);

/**
 * GET /api/projects/:projectId/ai/flowchart
 * Get flowchart from existing project tasks (not AI-generated)
 *
 * Response: { mermaidSyntax, taskCount }
 */
router.get(
  '/projects/:projectId/ai/flowchart',
  authenticate,
  requireProjectAccess('member'),
  aiController.getFlowchart
);

export default router;
