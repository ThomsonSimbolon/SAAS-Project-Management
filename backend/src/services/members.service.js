import { v4 as uuidv4 } from 'uuid';
import OrganizationMember from '../models/OrganizationMember.js';
import Project from '../models/Project.js';
import RefreshToken from '../models/RefreshToken.js';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import sseConnectionManager from './sseConnectionManager.js';

/**
 * PRD Fitur 04 §8 — GET /api/organizations/:orgId/members.
 * Defaults to active members only; pass status explicitly to see others
 * (e.g. 'removed' for an audit view).
 * @param {{ orgId: string, status?: string }} params
 */
export async function listMembers({ orgId, status = 'active' }) {
  const query = { orgId };
  if (status) query.status = status;

  return OrganizationMember.find(query)
    .populate('userId', 'name email avatarUrl')
    .sort({ joinedAt: 1 });
}

/**
 * PRD Fitur 04 §4.3 / §5 / §7.6 / §7.7 — update a member's role.
 *
 * Hierarchy rules (role rank: owner=3 > admin=2 > project_manager=1 > member=0),
 * enforced here (route middleware only guarantees the requester is at
 * least 'admin' — see routes/organizations.routes.js):
 *
 *   1. Target's CURRENT role === 'owner' -> always 403 CANNOT_MODIFY_OWNER,
 *      regardless of who the requester is (even the Owner themselves) —
 *      owner role changes ONLY happen via the transfer-ownership flow
 *      (§4.3: "Owner tidak bisa diubah rolenya lewat endpoint ini").
 *      This also structurally guarantees "owner terakhir tidak boleh
 *      diturunkan": there is exactly one Owner per org and this endpoint
 *      can never touch that row.
 *   2. Target's CURRENT role === 'admin' AND requester is NOT 'owner'
 *      -> 403 CANNOT_MODIFY_ADMIN ("Aturan tambahan" under §5: "Admin
 *      TIDAK bisa remove atau demote Owner maupun Admin lain — hanya
 *      Owner yang punya kuasa penuh atas semua role").
 *   3. `newRole` can never be 'owner' (enforced by the controller's zod
 *      enum) — promoting to Owner is exclusively transfer-ownership's job
 *      (§7.9).
 *
 * NOTE on an apparent PRD contradiction: §5's table note says an Admin can
 * update roles "kecuali menaikkan setara/lebih tinggi dari dirinya
 * sendiri" (except promoting to equal/higher than themselves), which read
 * literally would forbid Admin -> Admin promotions. But §7.7 explicitly
 * states the opposite: "Admin BOLEH promote ke sesama Admin, tidak boleh
 * ke Owner". We follow §7.7 (the more specific edge-case spec) — the
 * restriction in rule 2 above is about not touching an EXISTING
 * Admin/Owner's row, not about the resulting role of a promotion of a
 * lower-ranked member. See final report for this documented resolution.
 *
 * @param {{ orgId: string, memberId: string, newRole: 'admin'|'project_manager'|'member', requesterMembership: import('mongoose').Document }} params
 */
export async function updateMemberRole({ orgId, memberId, newRole, requesterMembership }) {
  const target = await OrganizationMember.findOne({ _id: memberId, orgId, status: 'active' });
  if (!target) {
    throw new AppError(404, 'MEMBER_NOT_FOUND', 'Member tidak ditemukan');
  }

  if (target.role === 'owner') {
    throw new AppError(403, 'CANNOT_MODIFY_OWNER', 'Role Owner hanya bisa diubah lewat transfer ownership');
  }

  if (target.role === 'admin' && requesterMembership.role !== 'owner') {
    throw new AppError(403, 'CANNOT_MODIFY_ADMIN', 'Admin tidak bisa mengubah role Admin lain');
  }

  target.role = newRole;
  await target.save();
  return target;
}

/**
 * PRD Fitur 04 §4.3 / §7.6 / §7.8 — remove a member from the org.
 *
 * Steps (§4.3):
 *   a. Soft delete: OrganizationMember.status = 'removed' (never hard
 *      delete — keeps ActivityLog/Comment history valid, per §4.3.a).
 *   b. Strip the user from every Project.memberIds in this org.
 *   c. Task assignments are intentionally left untouched (PRD Fitur 02
 *      §7.4 — assignee shows a "removed" badge instead of losing data).
 *   d. Revoke the user's refresh token(s) to force logout.
 *
 * Hierarchy guards (same rules as updateMemberRole, plus §7.8):
 *   - Target is the Owner AND is the requester themselves -> 403
 *     OWNER_MUST_TRANSFER_FIRST ("Transfer ownership terlebih dahulu").
 *   - Target is the Owner (any other case) -> 403 CANNOT_MODIFY_OWNER.
 *   - Target is an Admin and requester is not the Owner -> 403
 *     CANNOT_MODIFY_ADMIN (Admins can't remove other Admins).
 *
 * DEVIATION FROM PRD §6.2 NUANCE (documented, see final report): the
 * RefreshToken schema (Fitur 01) has no orgId — one refresh token per user
 * across ALL orgs they belong to (§6.2 confirms this is intentional: "tapi
 * authorization check tetap per-request berdasarkan orgId"). §4.3.d asks
 * to revoke tokens "UNTUK org context ini" while implying other-org
 * sessions stay intact — that per-org scoping is NOT representable with
 * the current schema. This implementation revokes ALL of the user's
 * refresh tokens (forces a full logout everywhere), which is the literal,
 * safe interpretation given the schema as-is; scoping this further would
 * require adding orgId to RefreshToken, which is out of this task's scope
 * (Fitur 01 model, "jangan rombak").
 *
 * @param {{ orgId: string, memberId: string, requesterMembership: import('mongoose').Document }} params
 */
export async function removeMember({ orgId, memberId, requesterMembership }) {
  const target = await OrganizationMember.findOne({ _id: memberId, orgId, status: 'active' });
  if (!target) {
    throw new AppError(404, 'MEMBER_NOT_FOUND', 'Member tidak ditemukan');
  }

  if (target.role === 'owner') {
    if (target.userId.toString() === requesterMembership.userId.toString()) {
      throw new AppError(
        403,
        'OWNER_MUST_TRANSFER_FIRST',
        'Transfer ownership terlebih dahulu sebelum keluar dari organisasi'
      );
    }
    throw new AppError(403, 'CANNOT_MODIFY_OWNER', 'Owner tidak bisa dihapus lewat endpoint ini');
  }

  if (target.role === 'admin' && requesterMembership.role !== 'owner') {
    throw new AppError(403, 'CANNOT_MODIFY_ADMIN', 'Admin tidak bisa menghapus Admin lain');
  }

  target.status = 'removed';
  await target.save();

  // b. Strip from every project in this org.
  const orgProjects = await Project.find({ orgId }).select('_id');
  await Project.updateMany({ orgId }, { $pull: { memberIds: target.userId } });

  // d. Revoke refresh tokens (see DEVIATION note above).
  await RefreshToken.updateMany(
    { userId: target.userId, revokedAt: null },
    { revokedAt: new Date() }
  );

  // PRD Fitur 05 §5/§6.4 — this is an ORG-level removal, which per
  // members.service.js's own step (b) above strips the user from every
  // project in the org at once. Broadcast 'member.removed' to each of those
  // projects' streams (so anyone else currently viewing sees it happen),
  // then force-close every SSE connection the removed user has open to any
  // of this org's projects (§6.4 — "koneksi SSE user yang di-remove ...
  // langsung ter-disconnect"). excludeUserId = the requester (the admin/
  // owner who performed the removal), never the removed user themselves
  // (their own connections are force-closed below, not "excluded").
  const removedUser = await User.findById(target.userId).select('name');
  for (const project of orgProjects) {
    const eventId = uuidv4();
    sseConnectionManager.broadcastToProject(
      project._id,
      'member.removed',
      { userId: target.userId, userName: removedUser?.name || null, orgId, eventId },
      requesterMembership.userId
    );
    sseConnectionManager.closeUserProjectConnections(project._id, target.userId);
  }

  return target;
}

export default { listMembers, updateMemberRole, removeMember };
