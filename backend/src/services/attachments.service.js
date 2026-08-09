import { v4 as uuidv4 } from 'uuid';
import Attachment from '../models/Attachment.js';
import Organization from '../models/Organization.js';
import Project from '../models/Project.js';
import AppError from '../utils/AppError.js';
import { logActivity } from './activityLog.service.js';
import * as storageService from './storageService.js';
import sseConnectionManager from './sseConnectionManager.js';

/**
 * PRD Fitur 03 §4.4 step 2 — "gambar, pdf, docx, xlsx, zip — TIDAK exe/sh/bat
 * demi keamanan". Validated by mimeType (never by file extension alone —
 * PRD §6.3/§7.5: "Validasi mimeType di server terhadap whitelist, JANGAN
 * percaya extension file saja").
 */
const ALLOWED_MIME_TYPES = new Set([
  // Images
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/gif',
  'image/webp',
  'image/svg+xml',
  // Documents
  'application/pdf',
  'application/msword', // .doc
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // .docx
  'application/vnd.ms-excel', // .xls
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // .xlsx
  'text/markdown', // .md
  'text/x-markdown', // .md
  'text/plain', // .md / .txt
  // Archives
  'application/zip',
  'application/x-zip-compressed',
]);

// PRD §4.4 step 2 — "max file size 10MB".
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;

const MODERATOR_ROLES = new Set(['project_manager', 'admin', 'owner']);

/**
 * Total bytes already stored across every attachment in every project of
 * `orgId`. Attachment has no `orgId` field of its own (PRD §3 schema is
 * exact — projectId/taskId only), so usage is computed via a join through
 * Project (the source of truth for which projects belong to this org).
 *
 * @param {string} orgId
 * @returns {Promise<number>}
 */
export async function getOrgStorageUsageBytes(orgId) {
  const projects = await Project.find({ orgId }).select('_id');
  if (projects.length === 0) return 0;

  const projectIds = projects.map((p) => p._id);
  const result = await Attachment.aggregate([
    { $match: { projectId: { $in: projectIds } } },
    { $group: { _id: null, total: { $sum: '$fileSizeBytes' } } },
  ]);

  return result[0]?.total || 0;
}

function assertFileTypeAndSize({ mimeType, fileSizeBytes }) {
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    throw new AppError(400, 'FILE_TYPE_NOT_ALLOWED', `Tipe file "${mimeType}" tidak diizinkan`);
  }
  if (fileSizeBytes > MAX_FILE_SIZE_BYTES) {
    throw new AppError(400, 'FILE_TOO_LARGE', 'Ukuran file melebihi batas maksimum 10MB');
  }
}

async function assertStorageQuota({ orgId, additionalBytes }) {
  const organization = await Organization.findById(orgId);
  if (!organization) {
    throw new AppError(404, 'ORG_NOT_FOUND', 'Organisasi tidak ditemukan');
  }

  const quotaMb = organization.planLimits.storageMb;
  const quotaBytes = quotaMb * 1024 * 1024;
  const usedBytes = await getOrgStorageUsageBytes(orgId);
  const usedMb = Math.round((usedBytes / (1024 * 1024)) * 100) / 100;

  if (usedBytes + additionalBytes > quotaBytes) {
    // PRD §7.4 / §8: 403 { error: "STORAGE_QUOTA_EXCEEDED", quotaMb, usedMb }
    throw new AppError(
      403,
      'STORAGE_QUOTA_EXCEEDED',
      `Kuota storage organisasi (${quotaMb}MB) akan terlampaui. Sisa: ${Math.max(0, quotaMb - usedMb).toFixed(2)}MB`,
      { quotaMb, usedMb }
    );
  }

  return { quotaMb, usedMb };
}

/**
 * GET /api/tasks/:taskId/attachments — not in PRD §8's API contract (only
 * presign/confirm/delete are listed there), but §4.4/§4.5's UI flow needs a
 * way to load the current attachment list for a task, and the frontend
 * already calls this exact path (see attachmentService.js's `listAttachments`,
 * which documents the same gap). Mirrors comments.service.js's
 * `listComments` 1:1: sorted `createdAt` asc, no soft-delete concept here
 * (Attachment deletion is a hard delete per the model's own doc comment).
 *
 * @param {{ taskId: string }} params
 */
export async function listAttachments({ taskId }) {
  return Attachment.find({ taskId }).sort({ createdAt: 1 });
}

/**
 * PRD Fitur 03 §4.4 step 4 / §8 — POST /api/tasks/:taskId/attachments/presign.
 * Order of checks per §4.4.4: (a) type/size validation, (b) storage quota,
 * (c) generate the presigned URL.
 *
 * @param {{ task: import('mongoose').Document, project: import('mongoose').Document, fileName: string, mimeType: string, fileSizeBytes: number }} params
 */
export async function presignUpload({ task, project, fileName, mimeType, fileSizeBytes }) {
  assertFileTypeAndSize({ mimeType, fileSizeBytes });
  await assertStorageQuota({ orgId: project.orgId, additionalBytes: fileSizeBytes });

  const { uploadUrl, fileUrl } = await storageService.generateUploadUrl({
    taskId: task._id,
    fileName,
    mimeType,
  });

  return { uploadUrl, fileUrl };
}

/**
 * PRD Fitur 03 §4.4 step 6 / §8 — POST /api/tasks/:taskId/attachments/confirm.
 * Re-validates type/size/quota (defense in depth — the confirm body is
 * client-supplied again and quota may have shifted since the presign call a
 * few seconds/minutes earlier) before persisting the Attachment record.
 *
 * @param {{ task: import('mongoose').Document, project: import('mongoose').Document, userId: string, fileName: string, fileUrl: string, fileSizeBytes: number, mimeType: string }} params
 */
export async function confirmUpload({ task, project, userId, fileName, fileUrl, fileSizeBytes, mimeType }) {
  assertFileTypeAndSize({ mimeType, fileSizeBytes });
  await assertStorageQuota({ orgId: project.orgId, additionalBytes: fileSizeBytes });

  const attachment = await Attachment.create({
    taskId: task._id,
    projectId: project._id,
    fileName,
    fileUrl,
    fileSizeBytes,
    mimeType,
    uploadedBy: userId,
  });

  await logActivity({
    projectId: project._id,
    taskId: task._id,
    actorId: userId,
    action: 'attachment.added',
    meta: { attachmentId: attachment._id.toString(), fileName },
  });

  sseConnectionManager.broadcastToProject(
    project._id,
    'attachment.added',
    { attachmentId: attachment._id, taskId: task._id, eventId: uuidv4() },
    userId
  );

  return attachment;
}

/**
 * PRD Fitur 03 §4.5 / §5 — DELETE /api/attachments/:attachmentId.
 * Allowed for: the uploader (any role), OR project_manager/admin/owner
 * moderating someone else's upload (§5's RBAC table — plain `member` may
 * only delete their own).
 *
 * @param {{ attachment: import('mongoose').Document, userId: string, membership: import('mongoose').Document }} params
 */
export async function deleteAttachment({ attachment, userId, membership }) {
  const isUploader = attachment.uploadedBy.toString() === userId.toString();
  const canModerate = MODERATOR_ROLES.has(membership.role);

  if (!isUploader && !canModerate) {
    throw new AppError(403, 'FORBIDDEN', 'Anda tidak berhak menghapus attachment ini');
  }

  // §4.5 step 3 — hapus file dari storage. Never let a "the object is
  // already gone" case fail this request (storageService.deleteObject
  // swallows/logs its own errors).
  const key = storageService.extractKeyFromFileUrl(attachment.fileUrl);
  if (key) {
    await storageService.deleteObject({ key });
  }

  await Attachment.deleteOne({ _id: attachment._id });

  await logActivity({
    projectId: attachment.projectId,
    taskId: attachment.taskId,
    actorId: userId,
    action: 'attachment.removed',
    meta: { attachmentId: attachment._id.toString() },
  });

  sseConnectionManager.broadcastToProject(
    attachment.projectId,
    'attachment.removed',
    { attachmentId: attachment._id, taskId: attachment.taskId, eventId: uuidv4() },
    userId
  );

  return attachment;
}

export default { getOrgStorageUsageBytes, listAttachments, presignUpload, confirmUpload, deleteAttachment };
