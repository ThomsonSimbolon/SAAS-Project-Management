import { v4 as uuidv4 } from 'uuid';
import OrganizationMember from '../models/OrganizationMember.js';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import sseConnectionManager from './sseConnectionManager.js';

/**
 * PRD Fitur 04 §4.4 / §8 — POST /api/projects/:projectId/members.
 * The candidate must already be an active OrganizationMember of the
 * project's org (§4.4.2: "pilih dari daftar Organization member").
 * Idempotent: adding an existing project member is a no-op, not an error.
 * @param {{ project: import('mongoose').Document, userId: string, actorId: string }} params
 */
export async function addProjectMember({ project, userId, actorId }) {
  const membership = await OrganizationMember.findOne({
    orgId: project.orgId,
    userId,
    status: 'active',
  });
  if (!membership) {
    throw new AppError(400, 'USER_NOT_ORG_MEMBER', 'User bukan anggota aktif organisasi ini');
  }

  const alreadyMember = project.memberIds.some((id) => id.toString() === userId.toString());
  if (!alreadyMember) {
    project.memberIds.push(userId);
    await project.save();

    // PRD Fitur 05 §5 — 'member.joined' (project scope). excludeUserId is
    // the actor performing the add (usually a PM/admin, not the new member
    // themselves — but the rule "actor never gets their own event back"
    // still applies uniformly, per CLAUDE.md §5).
    const addedUser = await User.findById(userId).select('name');
    sseConnectionManager.broadcastToProject(
      project._id,
      'member.joined',
      { userId, userName: addedUser?.name || null, orgId: project.orgId, eventId: uuidv4() },
      actorId
    );
  }

  return project;
}

/**
 * PRD Fitur 04 §4.4 / §8 — DELETE /api/projects/:projectId/members/:userId.
 * Tasks assigned to this user in the project TETAP ADA (§4.4.3, same rule
 * as removing an org member — PRD Fitur 02 §7.4 "removed" badge). Idempotent.
 * @param {{ project: import('mongoose').Document, userId: string, actorId: string }} params
 */
export async function removeProjectMember({ project, userId, actorId }) {
  project.memberIds = project.memberIds.filter((id) => id.toString() !== userId.toString());
  await project.save();

  // PRD Fitur 05 §5/§6.4 — broadcast 'member.removed' to whoever else is
  // still watching this project, then force-close the removed user's OWN
  // connection(s) to this project's stream (they no longer have access).
  const removedUser = await User.findById(userId).select('name');
  sseConnectionManager.broadcastToProject(
    project._id,
    'member.removed',
    { userId, userName: removedUser?.name || null, orgId: project.orgId, eventId: uuidv4() },
    actorId
  );
  sseConnectionManager.closeUserProjectConnections(project._id, userId);

  return project;
}

export default { addProjectMember, removeProjectMember };
