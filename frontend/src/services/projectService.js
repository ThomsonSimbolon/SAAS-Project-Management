import apiClient from '../lib/apiClient';

/**
 * Project API calls — one function per endpoint in
 * docs/PRD-Fitur-02-Project-Task-Kanban.md §8 (API Contract).
 */

/**
 * GET /api/projects?orgId=&status=active
 * 200: { projects: [...], pagination }
 *
 * CORRECTED: the access token (Fitur 01) carries no `orgId` claim, so the
 * backend's `requireOrgRole` middleware genuinely requires `orgId` as an
 * explicit query param here (see backend/src/middleware/rbac.js) — it does
 * NOT derive it server-side as an earlier version of this comment assumed.
 * The backend still never *trusts* it blindly: membership is verified
 * against `req.user` before any data is returned (CLAUDE.md §3), so passing
 * it explicitly here is safe. Callers must resolve `orgId` first (see
 * src/hooks/useResolvedOrgId.js) — omitting it reproduces the backend's
 * 400 ORG_ID_REQUIRED.
 */
export async function listProjects({ orgId, status = 'active' } = {}) {
  const params = { status };
  if (orgId) params.orgId = orgId;
  const { data } = await apiClient.get('/api/projects', { params });
  return data;
}

/**
 * GET /api/projects/:projectId
 * 200: { project, board }
 * 403: { error: 'NOT_PROJECT_MEMBER' }
 */
export async function getProject(projectId) {
  const { data } = await apiClient.get(`/api/projects/${projectId}`);
  return data;
}

/**
 * POST /api/projects
 * Body: { orgId, name, description?, deadline?, memberIds? }
 * 201: { project, board }
 * 403: { error: 'PLAN_LIMIT_REACHED', limit, current }
 * 403: { error: 'INSUFFICIENT_ROLE' }
 *
 * CORRECTED: PRD Fitur 02 §8's sample body omits `orgId`, but the backend
 * (backend/src/controllers/projects.controller.js) requires it — same root
 * cause as `listProjects` above (no `orgId` claim on the access token).
 * `requireOrgRole` still verifies the caller is an active member of this
 * `orgId` before creating anything, so sending it is safe, not a trust
 * bypass. Callers must resolve `orgId` first (src/hooks/useResolvedOrgId.js).
 */
export async function createProject({ orgId, name, description, deadline, memberIds }) {
  const { data } = await apiClient.post('/api/projects', { orgId, name, description, deadline, memberIds });
  return data;
}

/**
 * PATCH /api/projects/:projectId
 * Body: { name?, description?, deadline?, status? }
 * 200: { project }
 */
export async function updateProject(projectId, updates) {
  const { data } = await apiClient.patch(`/api/projects/${projectId}`, updates);
  return data;
}

/** Archive is a status update per the contract — no dedicated DELETE route for projects. */
export async function archiveProject(projectId) {
  return updateProject(projectId, { status: 'archived' });
}
