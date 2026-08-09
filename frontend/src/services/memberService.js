import apiClient from '../lib/apiClient';

/**
 * Organization member / invitation / transfer-ownership / project-member API
 * calls — one function per endpoint in
 * docs/PRD-Fitur-04-RBAC-Member-Management.md §8 (API Contract).
 *
 * NOTE on `members` shape: the contract only guarantees
 * `{ members: [...] }` without specifying each member's exact fields. We
 * assume each entry is (a shape close to) the `OrganizationMember` document
 * populated with its `User` — i.e. `{ _id, userId, user: { _id, name, email,
 * avatarUrl }, role, status, joinedAt }` — but degrade gracefully to a
 * flatter `{ _id, name, email, role, ... }` shape too. See
 * src/lib/memberShape.js for the normalizer used everywhere this list is
 * rendered.
 */

/** GET /api/organizations/:orgId/members  200: { members: [...] } */
export async function listMembers(orgId) {
  const { data } = await apiClient.get(`/api/organizations/${orgId}/members`);
  return data;
}

/**
 * PATCH /api/organizations/:orgId/members/:memberId
 * Body: { role }
 * 200: { member }
 * 403: { error: 'CANNOT_MODIFY_OWNER' }
 */
export async function updateMemberRole(orgId, memberId, role) {
  const { data } = await apiClient.patch(`/api/organizations/${orgId}/members/${memberId}`, { role });
  return data;
}

/**
 * DELETE /api/organizations/:orgId/members/:memberId
 * 200: { success: true }
 * 403: { error: 'CANNOT_MODIFY_OWNER' }
 */
export async function removeMember(orgId, memberId) {
  const { data } = await apiClient.delete(`/api/organizations/${orgId}/members/${memberId}`);
  return data;
}

/**
 * POST /api/organizations/:orgId/invitations
 * Body: { email, role }
 * 201: { invitation }
 * 400: { error: 'ALREADY_MEMBER' }
 * 403: { error: 'PLAN_LIMIT_REACHED' }
 *
 * §6.3 idempotency: inviting the same pending email twice returns the
 * existing invitation instead of erroring — callers should treat any 2xx as
 * success regardless of whether it was newly created.
 */
export async function inviteMember(orgId, { email, role }) {
  const { data } = await apiClient.post(`/api/organizations/${orgId}/invitations`, { email, role });
  return data;
}

/** GET /api/organizations/:orgId/invitations?status=pending  200: { invitations: [...] } */
export async function listInvitations(orgId, status = 'pending') {
  const { data } = await apiClient.get(`/api/organizations/${orgId}/invitations`, { params: { status } });
  return data;
}

/** DELETE /api/organizations/:orgId/invitations/:invitationId  200: { success: true } */
export async function revokeInvitation(orgId, invitationId) {
  const { data } = await apiClient.delete(`/api/organizations/${orgId}/invitations/${invitationId}`);
  return data;
}

/**
 * POST /api/organizations/:orgId/transfer-ownership
 * Body: { targetUserId, password }
 * 200: { organization }
 * 400: { error: 'TARGET_MUST_BE_ADMIN' }
 * 401: { error: 'INVALID_PASSWORD' }
 */
export async function transferOwnership(orgId, { targetUserId, password }) {
  const { data } = await apiClient.post(`/api/organizations/${orgId}/transfer-ownership`, { targetUserId, password });
  return data;
}

/**
 * POST /api/projects/:projectId/members
 * Body: { userId }
 * 200: { project }
 */
export async function addProjectMember(projectId, userId) {
  const { data } = await apiClient.post(`/api/projects/${projectId}/members`, { userId });
  return data;
}

/** DELETE /api/projects/:projectId/members/:userId  200: { project } */
export async function removeProjectMember(projectId, userId) {
  const { data } = await apiClient.delete(`/api/projects/${projectId}/members/${userId}`);
  return data;
}
