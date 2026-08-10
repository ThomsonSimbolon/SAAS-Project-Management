import Project from '../models/Project.js';
import Board from '../models/Board.js';
import Task from '../models/Task.js';
import Comment from '../models/Comment.js';
import Attachment from '../models/Attachment.js';
import OrganizationMember from '../models/OrganizationMember.js';
import AppError from '../utils/AppError.js';

/**
 * RBAC middleware — PRD Fitur 02 §6.1.
 *
 * Reusable across Fitur 02 (project/task/board), Fitur 03 (comments —
 * project membership gates who can comment/mention) and Fitur 04
 * (member management builds on the same org-role hierarchy). Do not
 * duplicate this logic elsewhere — import from here.
 *
 * Role hierarchy (org/project scoped), highest first:
 *   owner > admin > project_manager > member
 * ('viewer' is phase 2, not implemented in MVP — CLAUDE.md §6).
 */
export const ROLE_RANK = {
  member: 0,
  project_manager: 1,
  admin: 2,
  owner: 3,
};

function rankOf(role) {
  return Object.prototype.hasOwnProperty.call(ROLE_RANK, role) ? ROLE_RANK[role] : -1;
}

/**
 * Shared authorization check used by both requireOrgRole and
 * requireProjectAccess/requireBoardAccess once a `project` document has
 * been loaded. Steps (PRD §6.1):
 *   1. Membership check FIRST — requester must be an `active`
 *      OrganizationMember of `project.orgId` (the org the project belongs
 *      to, never a client-supplied orgId) before anything else is
 *      evaluated. This is what prevents cross-tenant access even if a
 *      caller guesses a valid projectId that belongs to a different org.
 *   2. Role check SECOND — membership.role must rank >= minRole in the
 *      hierarchy above.
 *   3. `project_manager` and `member` are additionally scoped to the
 *      specific project they participate in (creator or in
 *      project.memberIds) — having the role at the org level is not
 *      enough by itself (PRD §5 table: "Project Manager (project
 *      miliknya)", "Member (project yang dia jadi member)").
 *      `owner`/`admin` bypass this extra check (full org-wide access).
 *
 * @param {import('mongoose').Document} project
 * @param {string} userId
 * @param {'member'|'project_manager'|'admin'|'owner'} minRole
 * @returns {Promise<import('mongoose').Document>} the OrganizationMember doc
 * @throws {AppError} 403 NOT_PROJECT_MEMBER / 403 INSUFFICIENT_ROLE
 */
async function authorizeAgainstProject(project, userId, minRole) {
  const membership = await OrganizationMember.findOne({
    orgId: project.orgId,
    userId,
    status: 'active',
  });

  if (!membership) {
    throw new AppError(403, 'NOT_PROJECT_MEMBER', 'Anda bukan anggota project ini');
  }

  if (rankOf(membership.role) < rankOf(minRole)) {
    throw new AppError(403, 'INSUFFICIENT_ROLE', 'Role Anda tidak cukup untuk aksi ini');
  }

  if (membership.role === 'project_manager' || membership.role === 'member') {
    const isParticipant =
      project.createdBy.toString() === userId.toString() ||
      project.memberIds.some((id) => id.toString() === userId.toString());

    if (!isParticipant) {
      throw new AppError(403, 'NOT_PROJECT_MEMBER', 'Anda bukan anggota project ini');
    }
  }

  return membership;
}

/**
 * For endpoints NOT yet scoped to an existing project (e.g. "create
 * project", "list projects") — orgId is read from req.body.orgId /
 * req.query.orgId / req.params.orgId (checked in that order).
 *
 * Membership check always happens first (is req.user an active member of
 * this org at all?), role check second. Attaches `req.membership` and
 * `req.orgId`.
 *
 * @param {'member'|'project_manager'|'admin'|'owner'} minRole
 */
export function requireOrgRole(minRole = 'member') {
  return async function orgRoleMiddleware(req, res, next) {
    try {
      const orgId = req.body?.orgId || req.query?.orgId || req.params?.orgId;
      if (!orgId) {
        return next(new AppError(400, 'ORG_ID_REQUIRED', 'orgId wajib disertakan'));
      }

      const membership = await OrganizationMember.findOne({
        orgId,
        userId: req.user.id,
        status: 'active',
      });

      if (!membership) {
        return next(new AppError(403, 'NOT_ORG_MEMBER', 'Anda bukan anggota organisasi ini'));
      }

      if (rankOf(membership.role) < rankOf(minRole)) {
        return next(new AppError(403, 'INSUFFICIENT_ROLE', 'Role Anda tidak cukup untuk aksi ini'));
      }

      req.membership = membership;
      req.orgId = orgId;
      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * For endpoints scoped to an existing project via `:projectId` in params.
 * Loads the project, runs the shared authorization check, and attaches
 * `req.project` + `req.membership` for downstream controllers/services.
 *
 * @param {'member'|'project_manager'|'admin'|'owner'} minRole
 */
export function requireProjectAccess(minRole = 'member') {
  return async function projectAccessMiddleware(req, res, next) {
    try {
      const { projectId } = req.params;
      if (!projectId) {
        return next(new AppError(400, 'PROJECT_ID_REQUIRED', 'projectId wajib ada di parameter'));
      }

      const project = await Project.findById(projectId);
      if (!project) {
        return next(new AppError(404, 'PROJECT_NOT_FOUND', 'Project tidak ditemukan'));
      }

      // PRD §7.6: archived projects cannot be accessed for any task operations
      if (project.status === 'archived') {
        return next(new AppError(404, 'PROJECT_ARCHIVED', 'Project sudah di-archive dan tidak bisa diakses'));
      }

      const membership = await authorizeAgainstProject(project, req.user.id, minRole);

      req.project = project;
      req.membership = membership;
      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * For board-scoped endpoints via `:boardId` in params (column management,
 * PRD §4.2/§8) — resolves board -> project, then runs the same
 * authorization check as requireProjectAccess. Attaches `req.board`,
 * `req.project`, `req.membership`.
 *
 * @param {'member'|'project_manager'|'admin'|'owner'} minRole
 */
export function requireBoardAccess(minRole = 'member') {
  return async function boardAccessMiddleware(req, res, next) {
    try {
      const { boardId } = req.params;
      if (!boardId) {
        return next(new AppError(400, 'BOARD_ID_REQUIRED', 'boardId wajib ada di parameter'));
      }

      const board = await Board.findById(boardId);
      if (!board) {
        return next(new AppError(404, 'BOARD_NOT_FOUND', 'Board tidak ditemukan'));
      }

      const project = await Project.findById(board.projectId);
      if (!project) {
        return next(new AppError(404, 'PROJECT_NOT_FOUND', 'Project tidak ditemukan'));
      }

      const membership = await authorizeAgainstProject(project, req.user.id, minRole);

      req.board = board;
      req.project = project;
      req.membership = membership;
      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * For task-scoped endpoints via `:taskId` in params (PATCH /tasks/:taskId,
 * PATCH /tasks/:taskId/move, DELETE /tasks/:taskId) — resolves
 * task -> project, then runs the same authorization check as
 * requireProjectAccess. Attaches `req.task`, `req.project`, `req.membership`.
 *
 * Includes archived tasks so an "archive" call is idempotent/inspectable;
 * services decide what to do with an already-archived task.
 *
 * @param {'member'|'project_manager'|'admin'|'owner'} minRole
 */
export function requireTaskAccess(minRole = 'member') {
  return async function taskAccessMiddleware(req, res, next) {
    try {
      const { taskId } = req.params;
      if (!taskId) {
        return next(new AppError(400, 'TASK_ID_REQUIRED', 'taskId wajib ada di parameter'));
      }

      const task = await Task.findById(taskId);
      if (!task) {
        return next(new AppError(404, 'TASK_NOT_FOUND', 'Task tidak ditemukan'));
      }

      const project = await Project.findById(task.projectId);
      if (!project) {
        return next(new AppError(404, 'PROJECT_NOT_FOUND', 'Project tidak ditemukan'));
      }

      // PRD §7.6: tasks in archived projects cannot be accessed
      if (project.status === 'archived') {
        return next(new AppError(404, 'PROJECT_ARCHIVED', 'Task tidak bisa diakses karena project sudah di-archive'));
      }

      const membership = await authorizeAgainstProject(project, req.user.id, minRole);

      req.task = task;
      req.project = project;
      req.membership = membership;
      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * For comment-scoped endpoints via `:commentId` in params (PATCH/DELETE
 * /api/comments/:commentId) — PRD Fitur 03 §4.2/§5/§7.8. Resolves
 * comment -> task -> project, then runs the same authorization check as
 * requireProjectAccess (this only gates "is the requester even allowed to
 * touch comments in this project at all" — the fine-grained "only the
 * author can edit, but owner/admin can also delete anyone's" rule is
 * enforced in services/comments.service.js, since it depends on the
 * specific action, not just on being a project participant). Attaches
 * `req.comment`, `req.task`, `req.project`, `req.membership`.
 *
 * @param {'member'|'project_manager'|'admin'|'owner'} minRole
 */
export function requireCommentAccess(minRole = 'member') {
  return async function commentAccessMiddleware(req, res, next) {
    try {
      const { commentId } = req.params;
      if (!commentId) {
        return next(new AppError(400, 'COMMENT_ID_REQUIRED', 'commentId wajib ada di parameter'));
      }

      const comment = await Comment.findById(commentId);
      if (!comment) {
        return next(new AppError(404, 'COMMENT_NOT_FOUND', 'Comment tidak ditemukan'));
      }

      const task = await Task.findById(comment.taskId);
      if (!task) {
        return next(new AppError(404, 'TASK_NOT_FOUND', 'Task tidak ditemukan'));
      }

      const project = await Project.findById(task.projectId);
      if (!project) {
        return next(new AppError(404, 'PROJECT_NOT_FOUND', 'Project tidak ditemukan'));
      }

      const membership = await authorizeAgainstProject(project, req.user.id, minRole);

      req.comment = comment;
      req.task = task;
      req.project = project;
      req.membership = membership;
      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * For attachment-scoped endpoints via `:attachmentId` in params (DELETE
 * /api/attachments/:attachmentId) — PRD Fitur 03 §4.5/§5. Same pattern as
 * requireCommentAccess: loads attachment -> task -> project, verifies
 * project membership; the uploader-vs-moderator distinction for delete is
 * enforced in services/attachments.service.js. Attaches `req.attachment`,
 * `req.task`, `req.project`, `req.membership`.
 *
 * @param {'member'|'project_manager'|'admin'|'owner'} minRole
 */
export function requireAttachmentAccess(minRole = 'member') {
  return async function attachmentAccessMiddleware(req, res, next) {
    try {
      const { attachmentId } = req.params;
      if (!attachmentId) {
        return next(new AppError(400, 'ATTACHMENT_ID_REQUIRED', 'attachmentId wajib ada di parameter'));
      }

      const attachment = await Attachment.findById(attachmentId);
      if (!attachment) {
        return next(new AppError(404, 'ATTACHMENT_NOT_FOUND', 'Attachment tidak ditemukan'));
      }

      const task = await Task.findById(attachment.taskId);
      if (!task) {
        return next(new AppError(404, 'TASK_NOT_FOUND', 'Task tidak ditemukan'));
      }

      const project = await Project.findById(task.projectId);
      if (!project) {
        return next(new AppError(404, 'PROJECT_NOT_FOUND', 'Project tidak ditemukan'));
      }

      const membership = await authorizeAgainstProject(project, req.user.id, minRole);

      req.attachment = attachment;
      req.task = task;
      req.project = project;
      req.membership = membership;
      next();
    } catch (err) {
      next(err);
    }
  };
}

export default {
  requireOrgRole,
  requireProjectAccess,
  requireBoardAccess,
  requireTaskAccess,
  requireCommentAccess,
  requireAttachmentAccess,
  ROLE_RANK,
};
