/**
 * AI Controller - Handle AI-powered task endpoints
 *
 * Handles:
 * - POST /api/projects/:projectId/ai/quick-add
 * - POST /api/projects/:projectId/ai/breakdown
 * - GET /api/projects/:projectId/ai/flowchart
 * - GET /api/organizations/:orgId/ai-usage
 */

import { z } from 'zod';
import * as aiService from '../services/ai.service.js';
import OrganizationModel from '../models/Organization.js';

const objectId = z.string().min(1, 'ID tidak valid');

const quickAddSchema = z.object({
  prompt: z.string().min(1, 'Prompt tidak boleh kosong').max(2000, 'Prompt maksimal 2000 karakter'),
});

const breakdownSchema = z.object({
  prompt: z.string().min(1, 'Prompt tidak boleh kosong').max(2000, 'Prompt maksimal 2000 karakter'),
});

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
});

/**
 * POST /api/projects/:projectId/ai/quick-add
 * Convert natural language to a single task preview
 */
export async function quickAdd(req, res, next) {
  try {
    const { projectId, orgId } = req;
    const userId = req.user.id;

    // Validate input
    const body = quickAddSchema.parse(req.body);

    // Check quota first
    const quota = await aiService.checkQuota(orgId);
    if (!quota.canUse) {
      return res.status(403).json({
        error: 'AI_QUOTA_EXCEEDED',
        message: 'Kuota AI bulanan telah habis',
        resetAt: quota.resetAt,
      });
    }

    // Increment quota
    await OrganizationModel.incrementAiUsage(orgId);
    const result = await aiService.quickAdd({
      prompt: body.prompt,
      projectId,
      userId,
      orgId,
    });

    res.status(200).json(result);
  } catch (err) {
    // If AI call fails, we should still have decremented the quota
    // but the quota decrement happens in the service after successful call
    next(err);
  }
}

/**
 * POST /api/projects/:projectId/ai/breakdown
 * Break down a complex task into subtasks with dependencies
 */
export async function breakdown(req, res, next) {
  try {
    const { projectId, orgId } = req;
    const userId = req.user.id;

    // Validate input
    const body = breakdownSchema.parse(req.body);

    // Check quota first
    const quota = await aiService.checkQuota(orgId);
    if (!quota.canUse) {
      return res.status(403).json({
        error: 'AI_QUOTA_EXCEEDED',
        message: 'Kuota AI bulanan telah habis',
        resetAt: quota.resetAt,
      });
    }

    // Increment quota
    await OrganizationModel.incrementAiUsage(orgId);

    // Call AI service
    const result = await aiService.breakdown({
      prompt: body.prompt,
      projectId,
      userId,
      orgId,
    });

    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/projects/:projectId/ai/flowchart
 * Get flowchart from existing project tasks
 */
export async function getFlowchart(req, res, next) {
  try {
    const { projectId } = req;

    const result = await aiService.getProjectFlowchart(projectId);

    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/organizations/:orgId/ai-usage
 * Get AI usage statistics for the organization
 */
export async function getUsage(req, res, next) {
  try {
    const { orgId } = req.params;

    const result = await aiService.getAiUsage(orgId);

    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export default {
  quickAdd,
  breakdown,
  getFlowchart,
  getUsage,
};
