/**
 * Member management factories — specific to Feature 04 (RBAC & Member Management).
 * These factories use real API endpoints to set up member invitation, acceptance, and role states.
 * Kept separate from generic factories to avoid polluting helpers/factories.js and to make
 * member-specific test setup clearer.
 */

import request from './request.js';

/**
 * Invite a member to an organization.
 * @param {{ orgId: string, email: string, role: string, accessToken: string }} params
 * @returns {Promise<{ invitation: object, isNew: boolean }>}
 */
export async function inviteMember({ orgId, email, role, accessToken }) {
  const res = await request
    .post(`/api/organizations/${orgId}/invitations`)
    .set('Authorization', `Bearer ${accessToken}`)
    .send({ email, role });

  if (res.status === 201 || res.status === 200) {
    return {
      invitation: res.body.invitation,
      isNew: res.status === 201,
    };
  }

  throw new Error(
    `inviteMember failed: ${res.status} ${res.body.error} — ${res.body.message}`
  );
}

/**
 * Get invitation preview (for the invite-accept page).
 * @param {{ token: string }} params
 * @returns {Promise<{ orgName: string, role: string, invitedByName: string, emailMatches: boolean }>}
 */
export async function getInvitationPreview({ token }) {
  const res = await request.get(`/api/invitations/${token}`);

  if (res.status !== 200) {
    throw new Error(
      `getInvitationPreview failed: ${res.status} ${res.body.error} — ${res.body.message}`
    );
  }

  return res.body;
}

/**
 * Accept an invitation (converts 'pending' to 'accepted' and creates active OrganizationMember).
 * @param {{ token: string, accessToken: string }} params
 * @returns {Promise<{ organization: object, member: object }>}
 */
export async function acceptInvitation({ token, accessToken }) {
  const res = await request
    .post(`/api/invitations/${token}/accept`)
    .set('Authorization', `Bearer ${accessToken}`);

  if (res.status !== 200) {
    throw new Error(
      `acceptInvitation failed: ${res.status} ${res.body.error} — ${res.body.message}`
    );
  }

  return {
    organization: res.body.organization,
    member: res.body.member,
  };
}

/**
 * List members in an organization.
 * @param {{ orgId: string, accessToken: string, status?: string }} params
 * @returns {Promise<Array>}
 */
export async function listMembers({ orgId, accessToken, status }) {
  let url = `/api/organizations/${orgId}/members`;
  if (status) {
    url += `?status=${status}`;
  }

  const res = await request
    .get(url)
    .set('Authorization', `Bearer ${accessToken}`);

  if (res.status !== 200) {
    throw new Error(
      `listMembers failed: ${res.status} ${res.body.error} — ${res.body.message}`
    );
  }

  return res.body.members || [];
}

/**
 * Update a member's role.
 * @param {{ orgId: string, memberId: string, role: string, accessToken: string }} params
 * @returns {Promise<object>} — updated member
 */
export async function updateMemberRole({ orgId, memberId, role, accessToken }) {
  const res = await request
    .patch(`/api/organizations/${orgId}/members/${memberId}`)
    .set('Authorization', `Bearer ${accessToken}`)
    .send({ role });

  if (res.status !== 200) {
    throw new Error(
      `updateMemberRole failed: ${res.status} ${res.body.error} — ${res.body.message}`
    );
  }

  return res.body.member;
}

/**
 * Remove a member from an organization.
 * @param {{ orgId: string, memberId: string, accessToken: string }} params
 * @returns {Promise<boolean>} — true on success
 */
export async function removeMember({ orgId, memberId, accessToken }) {
  const res = await request
    .delete(`/api/organizations/${orgId}/members/${memberId}`)
    .set('Authorization', `Bearer ${accessToken}`);

  if (res.status !== 200) {
    throw new Error(
      `removeMember failed: ${res.status} ${res.body.error} — ${res.body.message}`
    );
  }

  return true;
}

/**
 * Revoke a pending invitation.
 * @param {{ orgId: string, invitationId: string, accessToken: string }} params
 * @returns {Promise<boolean>} — true on success
 */
export async function revokeInvitation({ orgId, invitationId, accessToken }) {
  const res = await request
    .delete(`/api/organizations/${orgId}/invitations/${invitationId}`)
    .set('Authorization', `Bearer ${accessToken}`);

  if (res.status !== 200) {
    throw new Error(
      `revokeInvitation failed: ${res.status} ${res.body.error} — ${res.body.message}`
    );
  }

  return true;
}

/**
 * List invitations for an organization.
 * @param {{ orgId: string, accessToken: string, status?: string }} params
 * @returns {Promise<Array>}
 */
export async function listInvitations({ orgId, accessToken, status }) {
  let url = `/api/organizations/${orgId}/invitations`;
  if (status) {
    url += `?status=${status}`;
  }

  const res = await request
    .get(url)
    .set('Authorization', `Bearer ${accessToken}`);

  if (res.status !== 200) {
    throw new Error(
      `listInvitations failed: ${res.status} ${res.body.error} — ${res.body.message}`
    );
  }

  return res.body.invitations || [];
}

/**
 * Add a member to a project.
 * @param {{ projectId: string, userId: string, accessToken: string }} params
 * @returns {Promise<object>} — updated project
 */
export async function addProjectMember({ projectId, userId, accessToken }) {
  const res = await request
    .post(`/api/projects/${projectId}/members`)
    .set('Authorization', `Bearer ${accessToken}`)
    .send({ userId });

  if (res.status !== 200) {
    throw new Error(
      `addProjectMember failed: ${res.status} ${res.body.error} — ${res.body.message}`
    );
  }

  return res.body.project;
}

/**
 * Remove a member from a project.
 * @param {{ projectId: string, userId: string, accessToken: string }} params
 * @returns {Promise<object>} — updated project
 */
export async function removeProjectMember({ projectId, userId, accessToken }) {
  const res = await request
    .delete(`/api/projects/${projectId}/members/${userId}`)
    .set('Authorization', `Bearer ${accessToken}`);

  if (res.status !== 200) {
    throw new Error(
      `removeProjectMember failed: ${res.status} ${res.body.error} — ${res.body.message}`
    );
  }

  return res.body.project;
}

/**
 * Transfer ownership of an organization.
 * @param {{ orgId: string, targetUserId: string, password: string, accessToken: string }} params
 * @returns {Promise<object>} — organization
 */
export async function transferOwnership({ orgId, targetUserId, password, accessToken }) {
  const res = await request
    .post(`/api/organizations/${orgId}/transfer-ownership`)
    .set('Authorization', `Bearer ${accessToken}`)
    .send({ targetUserId, password });

  if (res.status !== 200) {
    throw new Error(
      `transferOwnership failed: ${res.status} ${res.body.error} — ${res.body.message}`
    );
  }

  return res.body.organization;
}

export default {
  inviteMember,
  getInvitationPreview,
  acceptInvitation,
  listMembers,
  updateMemberRole,
  removeMember,
  revokeInvitation,
  listInvitations,
  addProjectMember,
  removeProjectMember,
  transferOwnership,
};
