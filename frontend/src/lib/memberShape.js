/**
 * Normalizers for the `member` objects returned by
 * GET /api/organizations/:orgId/members (PRD-Fitur-04 §8). The contract only
 * guarantees `{ members: [...] }` without pinning down each entry's exact
 * fields.
 *
 * CONFIRMED ACTUAL SHAPE (backend's members.service.js does
 * `OrganizationMember.find(...).populate('userId', 'name email avatarUrl')`):
 * Mongoose's `.populate()` replaces the `userId` field in place rather than
 * adding a separate `user` field, so a member over the wire looks like
 * `{ _id, orgId, userId: { _id, name, email, avatarUrl }, role, status,
 * joinedAt }` — `userId` is an OBJECT, not a string, once populated. These
 * helpers were originally written against a `{ userId, user: {...} }`
 * two-field guess that doesn't match; fixed here (smallest-safe fix per
 * this task's brief: adapt the frontend normalizer rather than changing the
 * backend's populate shape or every call site) to also unwrap that case,
 * while still degrading gracefully for a flatter `{ _id, name, email }`
 * shape or an already-a-string `userId` (e.g. a lean/unpopulated query).
 */

/** The OrganizationMember document's own _id — used for PATCH/DELETE .../members/:memberId. */
export function getMembershipId(member) {
  return member?._id;
}

/** True when `value` looks like a populated User sub-document rather than a raw ObjectId string. */
function isPopulatedUser(value) {
  return Boolean(value) && typeof value === 'object';
}

/** The underlying User's _id — used for "is this me?" checks and Transfer Ownership's targetUserId. */
export function getMemberUserId(member) {
  if (isPopulatedUser(member?.userId)) return member.userId._id;
  return member?.userId || member?.user?._id || member?._id;
}

export function getMemberName(member) {
  const populatedUserId = isPopulatedUser(member?.userId) ? member.userId : null;
  return (
    member?.user?.name ||
    populatedUserId?.name ||
    member?.name ||
    member?.email ||
    populatedUserId?.email ||
    member?.user?.email ||
    'Tanpa nama'
  );
}

export function getMemberEmail(member) {
  const populatedUserId = isPopulatedUser(member?.userId) ? member.userId : null;
  return member?.user?.email || populatedUserId?.email || member?.email || '';
}

export function isSameMember(member, userId) {
  if (!userId) return false;
  return getMemberUserId(member) === userId;
}
