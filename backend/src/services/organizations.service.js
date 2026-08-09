import bcrypt from 'bcrypt';
import User from '../models/User.js';
import Organization from '../models/Organization.js';
import OrganizationMember from '../models/OrganizationMember.js';
import OwnershipTransferLog from '../models/OwnershipTransferLog.js';
import AppError from '../utils/AppError.js';
import { slugify } from '../utils/slug.js';
import { withTransaction } from '../utils/withTransaction.js';
import { createNotification } from './notifications.service.js';

const MAX_SLUG_ATTEMPTS = 10;

/**
 * Finds the first available slug starting from `baseSlug`, appending
 * `-2`, `-3`, ... on collision. PRD Fitur 01 §5.8.
 * @param {string} baseSlug
 * @returns {Promise<string>}
 */
async function findAvailableSlug(baseSlug) {
  let candidate = baseSlug;
  let suffix = 2;

  // eslint-disable-next-line no-await-in-loop
  while (await Organization.exists({ slug: candidate })) {
    candidate = `${baseSlug}-${suffix}`;
    suffix += 1;
  }

  return candidate;
}

/**
 * PRD Fitur 01 §4.4 / §5.3 / §5.8
 * @param {{ userId: string, name: string }} params
 */
export async function createOrganization({ userId, name }) {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError(401, 'UNAUTHORIZED', 'User tidak ditemukan');
  }

  if (!user.emailVerifiedAt) {
    throw new AppError(403, 'EMAIL_NOT_VERIFIED', 'Verifikasi email terlebih dahulu');
  }

  const trimmedName = name.trim();
  const baseSlug = slugify(trimmedName);

  let organization = null;
  let attempt = 0;

  while (!organization) {
    attempt += 1;
    // eslint-disable-next-line no-await-in-loop
    const candidateSlug = await findAvailableSlug(baseSlug);

    try {
      // eslint-disable-next-line no-await-in-loop
      organization = await Organization.create({
        name: trimmedName,
        slug: candidateSlug,
        ownerId: user._id,
        plan: 'free',
        planLimits: { maxProjects: 3, maxMembers: 5, storageMb: 500 },
      });
    } catch (err) {
      // Race condition: another request took the slug between our
      // availability check and the insert. Retry with a fresh lookup.
      if (err.code === 11000 && attempt < MAX_SLUG_ATTEMPTS) {
        continue;
      }
      throw err;
    }
  }

  await OrganizationMember.create({
    orgId: organization._id,
    userId: user._id,
    role: 'owner',
    status: 'active',
  });

  return organization;
}

/**
 * GET /api/organizations/:orgId — parent PRD §6/§8 (`GET
 * /api/organizations/:orgId`), consumed by the frontend's
 * `authService.getOrganization` (Settings > Members header + Transfer
 * Ownership's "type org name to confirm" step, PRD Fitur 04 §4.5). Not
 * itself listed in either Fitur PRD's own §8 section, but the parent PRD's
 * resource list is unambiguous, so this is a straightforward addition, not
 * a new feature. Membership is enforced by `requireOrgRole('member')` in
 * routes/organizations.routes.js BEFORE this ever runs (never trust the
 * `:orgId` route param alone — CLAUDE.md §3).
 *
 * @param {{ orgId: string }} params
 */
export async function getOrganizationById({ orgId }) {
  const organization = await Organization.findById(orgId);
  if (!organization) {
    throw new AppError(404, 'ORG_NOT_FOUND', 'Organisasi tidak ditemukan');
  }
  return organization;
}

/**
 * PRD Fitur 04 §4.5 / §7.9 / §10 — transfer ownership of an org.
 *
 * Preconditions (checked BEFORE the transaction, so an invalid request
 * never opens a transaction at all):
 *   1. Requester must currently hold the 'owner' membership for this org
 *      (route middleware already enforces `requireOrgRole('owner')`, this
 *      re-derives the membership row to flip its role).
 *   2. Password re-verification (§4.5 step 3) — 401 INVALID_PASSWORD.
 *   3. Target must be an active member with role 'admin' (§7.9) — 400
 *      TARGET_MUST_BE_ADMIN otherwise (covers "target doesn't exist",
 *      "target is member/PM", and "target is already owner").
 *
 * The actual mutation (steps a-d of §4.5.5) runs inside ONE
 * withTransaction() call — see utils/withTransaction.js for exactly how/
 * when this is a real ACID transaction vs. a documented degraded fallback.
 *
 * @param {{ orgId: string, currentOwnerUserId: string, targetUserId: string, password: string }} params
 */
export async function transferOwnership({ orgId, currentOwnerUserId, targetUserId, password }) {
  const organization = await Organization.findById(orgId);
  if (!organization) {
    throw new AppError(404, 'ORG_NOT_FOUND', 'Organisasi tidak ditemukan');
  }

  const currentOwnerUser = await User.findById(currentOwnerUserId);
  if (!currentOwnerUser) {
    throw new AppError(401, 'UNAUTHORIZED', 'User tidak ditemukan');
  }

  // §4.5 step 3 — re-verify password before a critical, irreversible action.
  const passwordMatches = await bcrypt.compare(password, currentOwnerUser.passwordHash);
  if (!passwordMatches) {
    throw new AppError(401, 'INVALID_PASSWORD', 'Password salah');
  }

  const ownerMembership = await OrganizationMember.findOne({
    orgId,
    userId: currentOwnerUserId,
    status: 'active',
    role: 'owner',
  });
  if (!ownerMembership) {
    throw new AppError(403, 'NOT_OWNER', 'Hanya Owner yang bisa transfer ownership');
  }

  if (targetUserId.toString() === currentOwnerUserId.toString()) {
    throw new AppError(400, 'TARGET_MUST_BE_ADMIN', 'Tidak bisa transfer ownership ke diri sendiri');
  }

  // §7.9 — target must already be an active Admin.
  const targetMembership = await OrganizationMember.findOne({
    orgId,
    userId: targetUserId,
    status: 'active',
    role: 'admin',
  });
  if (!targetMembership) {
    throw new AppError(
      400,
      'TARGET_MUST_BE_ADMIN',
      'Target harus sudah menjadi member dengan role Admin sebelum bisa menjadi Owner'
    );
  }

  const result = await withTransaction(async (session) => {
    ownerMembership.role = 'admin';
    await ownerMembership.save({ session });

    targetMembership.role = 'owner';
    await targetMembership.save({ session });

    organization.ownerId = targetUserId;
    await organization.save({ session });

    const [log] = await OwnershipTransferLog.create(
      [{ orgId, fromUserId: currentOwnerUserId, toUserId: targetUserId }],
      { session }
    );

    return { organization, log };
  });

  // Fitur 03 resolved: notify both the outgoing and incoming Owner.
  // Best-effort — createNotification() never throws into this flow.
  await Promise.all([
    createNotification({
      userId: currentOwnerUserId,
      type: 'ownership.transferred',
      actorId: currentOwnerUserId,
      payload: {
        taskId: null,
        taskTitle: null,
        projectId: null,
        projectName: organization.name,
        commentId: null,
        excerpt: `Anda telah mentransfer kepemilikan organisasi ${organization.name} ke member lain`,
      },
    }),
    createNotification({
      userId: targetUserId,
      type: 'ownership.transferred',
      actorId: currentOwnerUserId,
      payload: {
        taskId: null,
        taskTitle: null,
        projectId: null,
        projectName: organization.name,
        commentId: null,
        excerpt: `Anda sekarang adalah Owner baru organisasi ${organization.name}`,
      },
    }),
  ]);

  // PRD Fitur 05 resolution (was `TODO(Fitur-05): emit relevant SSE event(s)
  // for the org member list`): the PRD's event contract (§5) has no
  // dedicated project-scoped or org-scoped broadcast event for an ownership
  // transfer, and the architecture (§4.2) only defines two channels — a
  // per-project stream and a per-user notification stream — there is no
  // "org member list" stream to broadcast to. The realtime need here (both
  // the outgoing and incoming Owner should find out immediately) is already
  // fully covered by the two `createNotification(...)` calls above, which
  // now push a live `notification.created` SSE event to each of their
  // per-user notification streams (see services/notifications.service.js).
  // No additional project-broadcast is emitted from here.

  return result;
}
