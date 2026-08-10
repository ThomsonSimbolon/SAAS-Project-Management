/**
 * Generations Routes - Endpoints for AI generation management
 *
 * Routes:
 * - GET /api/ai-generations/:generationId
 * - POST /api/ai-generations/:generationId/accept
 * - POST /api/ai-generations/:generationId/reject
 */

import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import * as generationsController from '../controllers/generations.controller.js';

const router = Router();

/**
 * GET /api/ai-generations/:generationId
 * Get AI generation details (only owner can view)
 *
 * Response: { generation: {...} }
 */
router.get(
  '/:generationId',
  authenticate,
  generationsController.getGeneration
);

/**
 * POST /api/ai-generations/:generationId/accept
 * Accept AI generation and create tasks
 *
 * Body (optional):
 *   - selectedTaskIndices: number[] (for breakdown, which tasks to create)
 *   - edits: { tasks: { [index]: { title?, description? } } } (edit task data)
 * Response: { tasksCreated: [...], status: "accepted" | "partially_accepted" }
 */
router.post(
  '/:generationId/accept',
  authenticate,
  generationsController.accept
);

/**
 * POST /api/ai-generations/:generationId/reject
 * Reject AI generation
 *
 * Response: { success: true }
 */
router.post(
  '/:generationId/reject',
  authenticate,
  generationsController.reject
);

export default router;
