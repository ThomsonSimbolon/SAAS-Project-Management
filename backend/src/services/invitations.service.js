import { v4 as uuidv4 } from 'uuid';
import Organization from '../models/Organization.js';
import OrganizationMember from '../models/OrganizationMember.js';
import OrganizationInvitation from '../models/OrganizationInvitation.js';
import Project from '../models/Project.js';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import { generateRawToken } from '../utils/tokens.js';
import * as emailService from './emailService.js';
import { createNotification } from './notifications.service.js';
import sseConnectionManager from './sseConnectionManager.js';

const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 hari (§3)

/**
 * Throws if `invitation` is not currently acceptable/viewable, lazily
 * flipping a stale 'pending' row to 'expired' along the way (§7.3/§7.4).
 * Shared by getInvitationPreview() and acceptInvitation().
 * @param {import('mongoose').Document} invitation
 */
async function ensureInvitationUsable(invitation) {
  if (invitation.status === 'revoked') {
    throw new AppError(400, 'INVITATION_REVOKED', 'Undangan ini sudah dicabut');
  }

  if (invitation.status === 'accepted') {
    throw new AppError(400, 'INVITATION_ALREADY_ACCEPTED', 'Undangan ini sudah diterima sebelumnya');
  }

  const isExpired = invitation.status === 'expired' || invitation.expiresAt.getTime() < Date.now();
  if (isExpired) {
    if (invitation.status === 'pending') {
      invitation.status = 'expired';
      await invitation.save();
    }
    throw new AppError(400, 'INVITATION_EXPIRED', 'Undangan ini sudah expired');
  }
}

/**
 * PRD Fitur 04 §4.1 / §6.1 / §6.3 / §7.1 / §7.2.
 * Order of checks follows §4.1 step 4 literally:
 *   b. plan limit (active members only, §6.1)
 *   c. existing pending invite for the same org+email -> return it, do not
 *      duplicate (idempotency, §6.3)
 *   d. email already an active member -> reject (§7.1)
 *   e/f. create + send email
 *
 * @param {{ orgId: string, email: string, role: 'admin'|'project_manager'|'member', invitedBy: string }} params
 * @returns {Promise<{ invitation: import('mongoose').Document, isNew: boolean }>}
 */
export async function createInvitation({ orgId, email, role, invitedBy }) {
  const organization = await Organization.findById(orgId);
  if (!organization) {
    throw new AppError(404, 'ORG_NOT_FOUND', 'Organisasi tidak ditemukan');
  }

  const normalizedEmail = email.toLowerCase().trim();

  // b. Plan limit — §6.1: only ACTIVE members count, pending invitations
  // never "eat" the quota.
  const activeMemberCount = await OrganizationMember.countDocuments({ orgId, status: 'active' });
  const limit = organization.planLimits.maxMembers;
  if (activeMemberCount >= limit) {
    throw new AppError(
      403,
      'PLAN_LIMIT_REACHED',
      `Batas ${limit} member untuk plan ${organization.plan} sudah tercapai. Upgrade plan untuk menambah member.`,
      { limit, current: activeMemberCount }
    );
  }

  // c. Idempotency — §6.3: an existing pending invite to the same email
  // wins, never create a second one (avoids duplicate invite emails from
  // an accidental double-click).
  const existingPending = await OrganizationInvitation.findOne({
    orgId,
    email: normalizedEmail,
    status: 'pending',
  });
  if (existingPending) {
    return { invitation: existingPending, isNew: false };
  }

  // d. Already an active member — §7.1.
  const existingUser = await User.findOne({ email: normalizedEmail });
  if (existingUser) {
    const activeMembership = await OrganizationMember.findOne({
      orgId,
      userId: existingUser._id,
      status: 'active',
    });
    if (activeMembership) {
      throw new AppError(400, 'ALREADY_MEMBER', 'Email ini sudah menjadi anggota aktif organisasi ini');
    }
  }

  // e. Create.
  const rawToken = generateRawToken();
  const invitation = await OrganizationInvitation.create({
    orgId,
    email: normalizedEmail,
    role,
    invitedBy,
    token: rawToken,
    status: 'pending',
    expiresAt: new Date(Date.now() + INVITATION_TTL_MS),
  });

  // f. Send email — never let a transient provider failure block the invite
  // from existing (consistent with auth.service.js's register/forgot-password).
  try {
    const inviter = await User.findById(invitedBy);
    await emailService.sendInvitationEmail(normalizedEmail, rawToken, {
      orgName: organization.name,
      inviterName: inviter?.name || 'Seseorang',
      role,
    });
  } catch (err) {
    console.error('[invitations.service] Failed to send invitation email:', err);
  }

  return { invitation, isNew: true };
}

/**
 * PRD Fitur 04 §8 — GET /api/organizations/:orgId/invitations?status=pending
 * @param {{ orgId: string, status?: string }} params
 */
export async function listInvitations({ orgId, status }) {
  const query = { orgId };
  if (status) query.status = status;

  return OrganizationInvitation.find(query).sort({ createdAt: -1 });
}

/**
 * PRD Fitur 04 §4.6 — revoke a pending invitation (token becomes unusable
 * even though it hasn't technically expired yet).
 * @param {{ orgId: string, invitationId: string }} params
 */
export async function revokeInvitation({ orgId, invitationId }) {
  const invitation = await OrganizationInvitation.findOne({ _id: invitationId, orgId });
  if (!invitation) {
    throw new AppError(404, 'INVITATION_NOT_FOUND', 'Undangan tidak ditemukan');
  }

  if (invitation.status !== 'pending') {
    throw new AppError(400, 'INVITATION_NOT_PENDING', 'Hanya undangan berstatus pending yang bisa direvoke');
  }

  invitation.status = 'revoked';
  await invitation.save();
  return invitation;
}

/**
 * PRD Fitur 04 §4.2 / §8 — public preview for the invite-accept page.
 * `emailMatches` tells the frontend whether the currently logged-in user
 * (if any — this route is public, auth is optional) is the invitee.
 * @param {{ token: string, currentEmail?: string }} params
 */
export async function getInvitationPreview({ token, currentEmail }) {
  const invitation = token ? await OrganizationInvitation.findOne({ token }) : null;
  if (!invitation) {
    throw new AppError(400, 'INVITATION_NOT_FOUND', 'Undangan tidak ditemukan');
  }

  await ensureInvitationUsable(invitation);

  const [organization, inviter] = await Promise.all([
    Organization.findById(invitation.orgId),
    User.findById(invitation.invitedBy),
  ]);

  return {
    orgName: organization?.name || null,
    role: invitation.role,
    invitedByName: inviter?.name || null,
    emailMatches: Boolean(
      currentEmail && currentEmail.toLowerCase() === invitation.email.toLowerCase()
    ),
  };
}

/**
 * PRD Fitur 04 §4.2 / §7.5 — accept an invitation. Re-validates the plan
 * limit at accept time (not just at invite time) to close the race
 * condition described in §6.1/§7.5.
 * @param {{ token: string, userId: string }} params
 */
export async function acceptInvitation({ token, userId }) {
  const invitation = token ? await OrganizationInvitation.findOne({ token }) : null;
  if (!invitation) {
    throw new AppError(400, 'INVITATION_NOT_FOUND', 'Undangan tidak ditemukan');
  }

  await ensureInvitationUsable(invitation);

  const user = await User.findById(userId);
  if (!user) {
    throw new AppError(401, 'UNAUTHORIZED', 'User tidak ditemukan');
  }

  if (user.email.toLowerCase() !== invitation.email.toLowerCase()) {
    throw new AppError(
      403,
      'EMAIL_MISMATCH',
      'Undangan ini untuk email lain — silakan logout dan login/daftar dengan email yang benar'
    );
  }

  const organization = await Organization.findById(invitation.orgId);
  if (!organization) {
    throw new AppError(404, 'ORG_NOT_FOUND', 'Organisasi tidak ditemukan');
  }

  // §7.5 — re-validate plan limit NOW, not just at invite time (race
  // condition: org may have filled up between invite and accept).
  const activeMemberCount = await OrganizationMember.countDocuments({
    orgId: invitation.orgId,
    status: 'active',
  });
  if (activeMemberCount >= organization.planLimits.maxMembers) {
    // Fitur 03 resolved: notify org admins/owner that this accept failed
    // because the org filled up between invite time and accept time (§7.5
    // race condition). Best-effort — createNotification() never throws.
    const admins = await OrganizationMember.find({
      orgId: invitation.orgId,
      role: { $in: ['owner', 'admin'] },
      status: 'active',
    });
    await Promise.all(
      admins.map((admin) =>
        createNotification({
          userId: admin.userId,
          type: 'invitation.accept_failed',
          actorId: user._id,
          payload: {
            taskId: null,
            taskTitle: null,
            projectId: null,
            projectName: organization.name,
            commentId: null,
            excerpt: `${user.name} gagal bergabung ke ${organization.name} karena kuota member organisasi sudah penuh`,
          },
        })
      )
    );

    throw new AppError(
      400,
      'ORG_FULL_AT_ACCEPT_TIME',
      'Organisasi sudah mencapai batas member saat undangan ini diterima'
    );
  }

  // Reuse an existing (e.g. previously 'removed') membership row if present,
  // otherwise create a fresh one — keeps the { orgId, userId } unique index intact.
  let membership = await OrganizationMember.findOne({ orgId: invitation.orgId, userId: user._id });
  if (membership) {
    membership.role = invitation.role;
    membership.status = 'active';
    membership.joinedAt = new Date();
    await membership.save();
  } else {
    membership = await OrganizationMember.create({
      orgId: invitation.orgId,
      userId: user._id,
      role: invitation.role,
      status: 'active',
    });
  }

  invitation.status = 'accepted';
  invitation.acceptedAt = new Date();
  await invitation.save();

  // PRD Fitur 05 §5 — 'member.joined': `{ userId, userName, orgId, eventId }
  // — broadcast ke semua project di org, atau cukup di level org dashboard`.
  // This is an ORG-level join (the user just became an OrganizationMember,
  // not yet added to any specific project — see services/projectMembers.js
  // for the project-scoped variant of this same event), and there is no
  // dedicated "org stream" in this architecture (PRD §4.2 only defines a
  // project stream and a per-user notification stream) — so per the PRD's
  // own "atau cukup di level org dashboard" allowance, we fan this out to
  // every active project in the org, using ONE eventId for the whole
  // logical event (client-side dedup via eventId still works correctly:
  // every recipient sees the exact same eventId for this join).
  const orgProjects = await Project.find({ orgId: invitation.orgId, status: 'active' }).select('_id');
  const joinEventId = uuidv4();
  for (const orgProject of orgProjects) {
    sseConnectionManager.broadcastToProject(
      orgProject._id,
      'member.joined',
      { userId: user._id, userName: user.name, orgId: invitation.orgId, eventId: joinEventId },
      user._id // the joining user is the actor; they don't need their own event
    );
  }

  // Fitur 03 resolved: notify the inviter that their invitee has joined.
  // Best-effort — createNotification() never throws into this flow. Guard
  // against notifying someone for "joining because of their own invite"
  // (shouldn't normally happen, but cheap to guard).
  if (invitation.invitedBy.toString() !== user._id.toString()) {
    await createNotification({
      userId: invitation.invitedBy,
      type: 'member.joined',
      actorId: user._id,
      payload: {
        taskId: null,
        taskTitle: null,
        projectId: null,
        projectName: organization.name,
        commentId: null,
        excerpt: `${user.name} telah bergabung ke organisasi ${organization.name}`,
      },
    });
  }

  return { organization, member: membership };
}

/**
 * PRD Fitur 04 §7.3 — resend an expired invitation by generating a fresh
 * token and sending a new email. Only works when invitation.status is
 * 'expired' (not 'revoked' or 'accepted').
 * @param {{ token: string }} params
 */
export async function resendInvitation({ token }) {
  const invitation = await OrganizationInvitation.findOne({ token });
  if (!invitation) {
    throw new AppError(400, 'INVITATION_NOT_FOUND', 'Undangan tidak ditemukan');
  }

  // Only expired invitations can be resent — not revoked/accepted
  if (invitation.status === 'revoked') {
    throw new AppError(400, 'INVITATION_REVOKED', 'Undangan yang sudah dicabut tidak bisa dikirim ulang');
  }

  if (invitation.status === 'accepted') {
    throw new AppError(400, 'INVITATION_ALREADY_ACCEPTED', 'Undangan ini sudah diterima sebelumnya');
  }

  // If it's still pending (not yet expired), return error
  if (invitation.status === 'pending') {
    throw new AppError(400, 'INVITATION_NOT_EXPIRED', 'Undangan ini belum expired — tidak perlu dikirim ulang');
  }

  // Generate fresh token + extend expiry
  const rawToken = generateRawToken();
  invitation.token = rawToken;
  invitation.status = 'pending';
  invitation.expiresAt = new Date(Date.now() + INVITATION_TTL_MS);
  await invitation.save();

  // Send new email
  const [organization, inviter] = await Promise.all([
    Organization.findById(invitation.orgId),
    User.findById(invitation.invitedBy),
  ]);

  try {
    await emailService.sendInvitationEmail(invitation.email, rawToken, {
      orgName: organization?.name || 'Organisasi',
      inviterName: inviter?.name || 'Seseorang',
      role: invitation.role,
    });
  } catch (err) {
    console.error('[invitations.service] Failed to resend invitation email:', err);
  }

  return invitation;
}

export default {
  createInvitation,
  listInvitations,
  revokeInvitation,
  getInvitationPreview,
  acceptInvitation,
  resendInvitation,
};
