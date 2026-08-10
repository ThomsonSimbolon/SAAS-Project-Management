import apiClient from '../lib/apiClient';

/**
 * AI Task Assistant API calls
 * Endpoints based on PRD-Fitur-06-AI-Task-Assistant-Flowchart.md §9
 */

/**
 * POST /api/projects/:projectId/ai/quick-add
 * Body: { prompt }
 * 200: { generationId, preview: { title, description, priority, assigneeNameGuess, dueDateGuess, labels } }
 * 403: { error: "AI_QUOTA_EXCEEDED", resetAt }
 * 502: { error: "AI_SERVICE_UNAVAILABLE" }
 */
export async function quickAdd(projectId, { prompt }) {
  const { data } = await apiClient.post(`/api/projects/${projectId}/ai/quick-add`, { prompt });
  return data;
}

/**
 * POST /api/projects/:projectId/ai/breakdown
 * Body: { prompt }
 * 200: { generationId, tasks: [...], mermaidSyntax }
 * 403: { error: "AI_QUOTA_EXCEEDED", resetAt }
 */
export async function breakdown(projectId, { prompt }) {
  const { data } = await apiClient.post(`/api/projects/${projectId}/ai/breakdown`, { prompt });
  return data;
}

/**
 * POST /api/ai-generations/:generationId/accept
 * Body: { selectedTaskIndices?, edits? }  // selectedTaskIndices only for breakdown
 * 201: { tasksCreated: [...] }
 */
export async function acceptGeneration(generationId, { selectedTaskIndices, edits } = {}) {
  const { data } = await apiClient.post(`/api/ai-generations/${generationId}/accept`, {
    selectedTaskIndices,
    edits,
  });
  return data;
}

/**
 * POST /api/ai-generations/:generationId/reject
 * 200: { success: true }
 */
export async function rejectGeneration(generationId) {
  const { data } = await apiClient.post(`/api/ai-generations/${generationId}/reject`);
  return data;
}

/**
 * GET /api/projects/:projectId/ai/flowchart
 * 200: { mermaidSyntax, taskCount }
 */
export async function getFlowchart(projectId) {
  const { data } = await apiClient.get(`/api/projects/${projectId}/ai/flowchart`);
  return data;
}

/**
 * GET /api/organizations/:orgId/ai-usage
 * 200: { usedThisMonth, monthlyLimit, resetAt, recentGenerations: [...] }
 */
export async function getAiUsage(orgId) {
  const { data } = await apiClient.get(`/api/organizations/${orgId}/ai-usage`);
  return data;
}
