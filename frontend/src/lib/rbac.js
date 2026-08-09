/**
 * UI-side RBAC gating for Member Management, mapped 1:1 from
 * docs/PRD-Fitur-04-RBAC-Member-Management.md §5 (RBAC table) + §7 edge
 * cases (7.6-7.9). This ONLY controls what's shown/enabled in the UI for a
 * better UX — the backend re-validates every one of these rules and is the
 * actual security boundary (see CLAUDE.md §6: "never trust the frontend").
 *
 * Role hierarchy (low -> high): member < project_manager < admin < owner.
 */

export const ROLES = ['member', 'project_manager', 'admin', 'owner'];

/** Roles that can be granted via invite or the update-role dropdown (owner is never assignable this way — only via Transfer Ownership, §4.5). */
export const ASSIGNABLE_ROLES = ['admin', 'project_manager', 'member'];

export const ROLE_LABELS = {
  owner: 'Owner',
  admin: 'Admin',
  project_manager: 'Project Manager',
  member: 'Member',
};

/** §5 row "Invite member baru": Owner, Admin only. */
export function canInviteMember(myRole) {
  return myRole === 'owner' || myRole === 'admin';
}

/** §5 row "Revoke pending invitation": same as invite. */
export function canRevokeInvitation(myRole) {
  return canInviteMember(myRole);
}

/**
 * §5 row "Update role member (bukan owner)" + §7.6/§7.7:
 * - Owner: can update anyone except another Owner (there's only one anyway).
 * - Admin: can promote member/project_manager to any assignable role
 *   (including up to Admin — §7.7 explicitly allows promoting to a peer
 *   Admin), but can NEVER touch a target who is currently Owner or Admin
 *   (no demoting/reassigning peer Admins or the Owner — §7.6 + the
 *   "power struggle" note under the table).
 * - Project Manager / Member: never.
 */
export function canUpdateMemberRole(myRole, targetRole, isSelf) {
  if (isSelf) return false; // role changes to your own account only via Transfer Ownership (owner) or not at all (others)
  if (targetRole === 'owner') return false;
  if (myRole === 'owner') return true;
  if (myRole === 'admin') return targetRole !== 'admin';
  return false;
}

/**
 * §5 row "Remove member dari organisasi" + §7.6/§7.8:
 * - Owner: can remove anyone except themselves (§7.8 — must transfer
 *   ownership first).
 * - Admin: can remove project_manager/member, never Owner or another Admin.
 * - Project Manager / Member: never.
 */
export function canRemoveMember(myRole, targetRole, isSelf) {
  if (isSelf) return false;
  if (myRole === 'owner') return true;
  if (myRole === 'admin') return targetRole !== 'owner' && targetRole !== 'admin';
  return false;
}

/** Roles selectable in the invite-member / update-role dropdowns for the current actor. */
export function assignableRolesFor(myRole) {
  if (myRole === 'owner' || myRole === 'admin') return ASSIGNABLE_ROLES;
  return [];
}

/** §5 row "Transfer ownership": Owner only, and only over themselves. */
export function canTransferOwnership(myRole) {
  return myRole === 'owner';
}

/** §5 row "Tambah/hapus member dari project tertentu": Owner/Admin (any project), Project Manager (their own project only — enforced server-side per-project, not knowable from org role alone). */
export function canManageAnyProjectMembers(myRole) {
  return myRole === 'owner' || myRole === 'admin';
}

/**
 * Comment moderation gating, mapped from
 * docs/PRD-Fitur-03-Comment-Collaboration.md §5: editing is author-only
 * regardless of role ("Edit comment | Hanya milik sendiri (semua role
 * sama)"), while delete additionally allows Owner/Admin moderation of
 * anyone's comment. Backend re-validates both (§8: `NOT_COMMENT_AUTHOR` /
 * `FORBIDDEN`) — this only drives what the UI shows/enables.
 */
export function canEditComment(isAuthor) {
  return isAuthor;
}

export function canDeleteComment(myRole, isAuthor) {
  if (isAuthor) return true;
  return myRole === 'owner' || myRole === 'admin';
}

/**
 * Attachment delete gating (PRD-Fitur-03 §5): the uploader can always delete
 * their own file; Owner/Admin/Project Manager can delete anyone's.
 */
export function canDeleteAttachment(myRole, isUploader) {
  if (isUploader) return true;
  return myRole === 'owner' || myRole === 'admin' || myRole === 'project_manager';
}
