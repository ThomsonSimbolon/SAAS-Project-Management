import { v4 as uuidv4 } from 'uuid';
import Comment from '../models/Comment.js';
import OrganizationMember from '../models/OrganizationMember.js';
import AppError from '../utils/AppError.js';
import { logActivity } from './activityLog.service.js';
import { createMentionNotifications } from './notifications.service.js';
import sseConnectionManager from './sseConnectionManager.js';

/**
 * PRD Fitur 03 §6.1: content is stored with `@[userId:DisplayName]` tokens.
 * `userId` is a 24-char lowercase hex ObjectId; `DisplayName` is free text
 * up to (but not including) the closing `]`. Regex matches PRD §6.1 EXACTLY.
 */
const MENTION_REGEX = /@\[([a-f0-9]{24}):[^\]]+\]/g;

/**
 * Extracts every mentioned userId token from `content`, deduped (PRD §6.2 —
 * the same user mentioned twice in one comment must not produce two
 * notifications; a Set naturally collapses duplicate tokens here). Does NOT
 * validate project membership — see `filterValidMentionIds` for that.
 *
 * @param {string} content
 * @returns {string[]}
 */
export function extractMentionCandidateIds(content) {
  const ids = new Set();
  let match;
  MENTION_REGEX.lastIndex = 0;
  // eslint-disable-next-line no-cond-assign
  while ((match = MENTION_REGEX.exec(content)) !== null) {
    ids.add(match[1]);
  }
  return Array.from(ids);
}

/**
 * PRD §6.1/§7.1: "validasi tiap ID adalah member project ini (abaikan yang
 * bukan, jangan error keras)". A candidate userId counts as a valid mention
 * target when they have real access to this project: an active
 * OrganizationMember of the project's org, AND either org-wide access
 * (owner/admin — same bypass rule as middleware/rbac.js's
 * `authorizeAgainstProject`) or an actual participant of this specific
 * project (in `project.memberIds` or the project's creator).
 *
 * Invalid candidates are silently dropped (never thrown) — they still
 * appear as plain `@[userId:Name]` text in the raw `content` string, they
 * just never become a "real" mention (no entry in `mentionedUserIds`, no
 * notification) — PRD §7.1.
 *
 * @param {import('mongoose').Document} project
 * @param {string[]} candidateIds
 * @returns {Promise<string[]>}
 */
async function filterValidMentionIds(project, candidateIds) {
  if (!candidateIds || candidateIds.length === 0) return [];

  const memberships = await OrganizationMember.find({
    orgId: project.orgId,
    userId: { $in: candidateIds },
    status: 'active',
  });
  const membershipByUserId = new Map(memberships.map((m) => [m.userId.toString(), m]));

  const projectMemberIds = new Set(project.memberIds.map((id) => id.toString()));
  const creatorId = project.createdBy.toString();

  return candidateIds.filter((id) => {
    const membership = membershipByUserId.get(id);
    if (!membership) return false; // not even an org member -> never valid
    if (membership.role === 'owner' || membership.role === 'admin') return true; // org-wide access
    return projectMemberIds.has(id) || id === creatorId;
  });
}

/**
 * PRD Fitur 03 §8 — GET /api/tasks/:taskId/comments. Includes soft-deleted
 * comments (the controller replaces their `content` with "[deleted]" when
 * shaping the response — PRD §8's contract note), sorted `createdAt` asc
 * (flat chronological thread, PRD §2/§7.7).
 *
 * @param {{ taskId: string }} params
 */
export async function listComments({ taskId }) {
  return Comment.find({ taskId }).sort({ createdAt: 1 });
}

/**
 * PRD Fitur 03 §4.1 / §8 — POST /api/tasks/:taskId/comments.
 * `task`/`project` are pre-loaded by `middleware/rbac.js`'s
 * `requireTaskAccess` (which already validated the requester is an active
 * project participant — PRD §4.1 step 4.a).
 *
 * @param {{ task: import('mongoose').Document, project: import('mongoose').Document, userId: string, content: string }} params
 */
export async function createComment({ task, project, userId, content }) {
  const candidateIds = extractMentionCandidateIds(content);
  const validMentionIds = await filterValidMentionIds(project, candidateIds);

  const comment = await Comment.create({
    taskId: task._id,
    projectId: project._id,
    authorId: userId,
    content,
    mentionedUserIds: validMentionIds,
  });

  await logActivity({
    projectId: project._id,
    taskId: task._id,
    actorId: userId,
    action: 'comment.created',
    meta: { commentId: comment._id.toString() },
  });

  // PRD §4.1.d — one Notification per valid mention (except self-mentions).
  await createMentionNotifications({
    mentionedUserIds: validMentionIds,
    authorId: userId,
    task,
    project,
    comment,
  });

  sseConnectionManager.broadcastToProject(
    project._id,
    'comment.created',
    { commentId: comment._id, taskId: task._id, authorId: userId, eventId: uuidv4() },
    userId
  );

  return comment;
}

/**
 * PRD Fitur 03 §4.2 / §5 / §8 — PATCH /api/comments/:commentId. ONLY the
 * comment's author may edit it (403 NOT_COMMENT_AUTHOR otherwise — even
 * Owner/Admin, who may only DELETE another author's comment, never edit
 * it, per §4.2 step 4/§5's RBAC table).
 *
 * Re-parses mentions on every edit (§4.2 step 2): `mentionedUserIds` is
 * fully replaced by the freshly-extracted+validated set, but a NEW
 * Notification is only created for userIds that are newly present
 * (weren't in the comment's mentions before this edit) — §4.2/§6.2.
 * Mentions that were removed keep their already-sent Notification
 * untouched (PRD §7.3 — notification history is never retroactively
 * deleted).
 *
 * @param {{ comment: import('mongoose').Document, task: import('mongoose').Document, project: import('mongoose').Document, userId: string, content: string }} params
 */
export async function updateComment({ comment, task, project, userId, content }) {
  if (comment.authorId.toString() !== userId.toString()) {
    throw new AppError(403, 'NOT_COMMENT_AUTHOR', 'Hanya penulis comment yang bisa mengedit comment ini');
  }

  if (comment.isDeleted) {
    throw new AppError(400, 'COMMENT_DELETED', 'Comment yang sudah dihapus tidak bisa diedit');
  }

  const previousMentionIds = new Set(comment.mentionedUserIds.map((id) => id.toString()));

  const candidateIds = extractMentionCandidateIds(content);
  const validMentionIds = await filterValidMentionIds(project, candidateIds);

  comment.content = content;
  comment.mentionedUserIds = validMentionIds;
  comment.isEdited = true;
  await comment.save();

  await logActivity({
    projectId: project._id,
    taskId: task._id,
    actorId: userId,
    action: 'comment.updated',
    meta: { commentId: comment._id.toString() },
  });

  const newlyMentionedIds = validMentionIds.filter((id) => !previousMentionIds.has(id.toString()));
  await createMentionNotifications({
    mentionedUserIds: newlyMentionedIds,
    authorId: userId,
    task,
    project,
    comment,
  });

  sseConnectionManager.broadcastToProject(
    project._id,
    'comment.updated',
    { commentId: comment._id, taskId: task._id, eventId: uuidv4() },
    userId
  );

  return comment;
}

/**
 * PRD Fitur 03 §4.2 / §5 / §8 — DELETE /api/comments/:commentId. Soft
 * delete (`isDeleted: true`, content preserved in the DB) so the thread
 * doesn't have a confusing gap (§4.2 step 3).
 *
 * Allowed for: the comment's own author (any role), OR an org
 * owner/admin moderating someone else's comment (§4.2 step 4 / §5's RBAC
 * table — `project_manager`/`member` can only delete their own).
 *
 * @param {{ comment: import('mongoose').Document, userId: string, membership: import('mongoose').Document }} params
 */
export async function deleteComment({ comment, userId, membership }) {
  const isAuthor = comment.authorId.toString() === userId.toString();
  const isModerator = membership.role === 'owner' || membership.role === 'admin';

  if (!isAuthor && !isModerator) {
    throw new AppError(403, 'FORBIDDEN', 'Anda tidak berhak menghapus comment ini');
  }

  if (comment.isDeleted) {
    return comment; // idempotent
  }

  comment.isDeleted = true;
  await comment.save();

  await logActivity({
    projectId: comment.projectId,
    taskId: comment.taskId,
    actorId: userId,
    action: 'comment.deleted',
    meta: { commentId: comment._id.toString(), moderated: !isAuthor },
  });

  sseConnectionManager.broadcastToProject(
    comment.projectId,
    'comment.deleted',
    { commentId: comment._id, taskId: comment.taskId, eventId: uuidv4() },
    userId
  );

  return comment;
}

export default {
  extractMentionCandidateIds,
  listComments,
  createComment,
  updateComment,
  deleteComment,
};
