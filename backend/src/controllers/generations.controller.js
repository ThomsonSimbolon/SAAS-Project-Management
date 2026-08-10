/**
 * Generations Controller - Handle AI generation accept/reject endpoints
 *
 * Handles:
 * - POST /api/ai-generations/:generationId/accept
 * - POST /api/ai-generations/:generationId/reject
 * - GET /api/ai-generations/:generationId
 */

import { z } from 'zod';
import * as aiService from '../services/ai.service.js';

const objectId = z.string().min(1, 'ID tidak valid');

const acceptSchema = z.object({
  selectedTaskIndices: z.array(z.number().int().min(0)).optional(),
  edits: z.object({
    tasks: z.record(
      z.string(), // index as string key
      z.object({
        title: z.string().optional(),
        description: z.string().optional(),
      })
    ).optional(),
  }).optional(),
}).optional();

/**
 * GET /api/ai-generations/:generationId
 * Get generation details
 */
export async function getGeneration(req, res, next) {
  try {
    const { generationId } = req.params;
    const userId = req.user.id;

    const generation = await aiService.getGeneration(generationId);

    if (!generation) {
      return res.status(404).json({
        error: 'GENERATION_NOT_FOUND',
        message: 'Generation tidak ditemukan',
      });
    }

    // Only allow the owner to view
    if (generation.userId !== userId) {
      return res.status(403).json({
        error: 'NOT_AUTHORIZED',
        message: 'Anda tidak memiliki akses ke generation ini',
      });
    }

    res.status(200).json({ generation });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/ai-generations/:generationId/accept
 * Accept AI generation and create tasks
 */
export async function accept(req, res, next) {
  try {
    const { generationId } = req.params;
    const userId = req.user.id;

    // Validate optional body
    const body = acceptSchema.parse(req.body || {});

    const result = await aiService.acceptGeneration({
      generationId,
      userId,
      selectedTaskIndices: body.selectedTaskIndices,
      edits: body.edits,
    });

    res.status(201).json({
      tasksCreated: result.tasksCreated,
      status: result.status,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/ai-generations/:generationId/reject
 * Reject AI generation
 */
export async function reject(req, res, next) {
  try {
    const { generationId } = req.params;
    const userId = req.user.id;

    const result = await aiService.rejectGeneration(generationId, userId);

    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export default {
  getGeneration,
  accept,
  reject,
};
