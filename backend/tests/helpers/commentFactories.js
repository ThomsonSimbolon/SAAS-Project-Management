/**
 * Comment, Notification, and Attachment factories for Fitur 03 regression tests.
 * Uses real API endpoints to ensure the full stack is tested (not direct DB inserts).
 */

import { request, completeOnboarding } from './index.js';
import { createProject, createTask, addColumn } from './projectTaskFactories.js';

/**
 * Create a comment on a task via API.
 * @param {{ accessToken: string, taskId: string, content: string }} params
 * @returns {Promise<{ comment: object }>}
 */
export async function createComment({ accessToken, taskId, content }) {
  const res = await request
    .post(`/api/tasks/${taskId}/comments`)
    .set('Authorization', `Bearer ${accessToken}`)
    .send({ content });

  if (res.status !== 201) {
    throw new Error(
      `createComment failed with status ${res.status}: ${res.body.error} — ${res.body.message}`
    );
  }

  return res.body;
}

/**
 * List comments on a task via API.
 * @param {{ accessToken: string, taskId: string }} params
 * @returns {Promise<{ comments: object[] }>}
 */
export async function listComments({ accessToken, taskId }) {
  const res = await request
    .get(`/api/tasks/${taskId}/comments`)
    .set('Authorization', `Bearer ${accessToken}`);

  if (res.status !== 200) {
    throw new Error(
      `listComments failed with status ${res.status}: ${res.body.error} — ${res.body.message}`
    );
  }

  return res.body;
}

/**
 * Update a comment via API.
 * @param {{ accessToken: string, commentId: string, content: string }} params
 * @returns {Promise<{ comment: object }>}
 */
export async function updateComment({ accessToken, commentId, content }) {
  const res = await request
    .patch(`/api/comments/${commentId}`)
    .set('Authorization', `Bearer ${accessToken}`)
    .send({ content });

  if (res.status !== 200) {
    throw new Error(
      `updateComment failed with status ${res.status}: ${res.body.error} — ${res.body.message}`
    );
  }

  return res.body;
}

/**
 * Delete a comment via API.
 * @param {{ accessToken: string, commentId: string }} params
 * @returns {Promise<{ success: boolean }>}
 */
export async function deleteComment({ accessToken, commentId }) {
  const res = await request
    .delete(`/api/comments/${commentId}`)
    .set('Authorization', `Bearer ${accessToken}`);

  if (res.status !== 200) {
    throw new Error(
      `deleteComment failed with status ${res.status}: ${res.body.error} — ${res.body.message}`
    );
  }

  return res.body;
}

/**
 * Get notifications for the authenticated user via API.
 * @param {{ accessToken: string, isRead?: boolean, limit?: number, page?: number }} params
 * @returns {Promise<{ notifications: object[], unreadCount: number, pagination: object }>}
 */
export async function listNotifications({ accessToken, isRead, limit = 20, page = 1 }) {
  const res = await request
    .get('/api/notifications')
    .set('Authorization', `Bearer ${accessToken}`)
    .query({
      ...(isRead !== undefined && { isRead }),
      limit,
      page,
    });

  if (res.status !== 200) {
    throw new Error(
      `listNotifications failed with status ${res.status}: ${res.body.error} — ${res.body.message}`
    );
  }

  return res.body;
}

/**
 * Mark a notification as read via API.
 * @param {{ accessToken: string, notificationId: string }} params
 * @returns {Promise<{ success: boolean }>}
 */
export async function markNotificationAsRead({ accessToken, notificationId }) {
  const res = await request
    .patch(`/api/notifications/${notificationId}/read`)
    .set('Authorization', `Bearer ${accessToken}`);

  if (res.status !== 200) {
    throw new Error(
      `markNotificationAsRead failed with status ${res.status}: ${res.body.error} — ${res.body.message}`
    );
  }

  return res.body;
}

/**
 * Mark all notifications as read for the authenticated user via API.
 * @param {{ accessToken: string }} params
 * @returns {Promise<{ success: boolean, count: number }>}
 */
export async function markAllNotificationsAsRead({ accessToken }) {
  const res = await request
    .patch('/api/notifications/mark-all-read')
    .set('Authorization', `Bearer ${accessToken}`);

  if (res.status !== 200) {
    throw new Error(
      `markAllNotificationsAsRead failed with status ${res.status}: ${res.body.error} — ${res.body.message}`
    );
  }

  return res.body;
}

/**
 * Request presigned URL for file upload via API.
 * @param {{ accessToken: string, taskId: string, fileName: string, mimeType: string, fileSizeBytes: number }} params
 * @returns {Promise<{ uploadUrl: string, fileUrl: string }>}
 */
export async function presignAttachmentUpload({
  accessToken,
  taskId,
  fileName,
  mimeType,
  fileSizeBytes,
}) {
  const res = await request
    .post(`/api/tasks/${taskId}/attachments/presign`)
    .set('Authorization', `Bearer ${accessToken}`)
    .send({ fileName, mimeType, fileSizeBytes });

  // Do NOT throw on error — caller may want to assert the error response
  return { status: res.status, body: res.body };
}

/**
 * Confirm attachment upload via API.
 * @param {{ accessToken: string, taskId: string, fileName: string, fileUrl: string, fileSizeBytes: number, mimeType: string }} params
 * @returns {Promise<{ attachment: object }>}
 */
export async function confirmAttachmentUpload({
  accessToken,
  taskId,
  fileName,
  fileUrl,
  fileSizeBytes,
  mimeType,
}) {
  const res = await request
    .post(`/api/tasks/${taskId}/attachments/confirm`)
    .set('Authorization', `Bearer ${accessToken}`)
    .send({ fileName, fileUrl, fileSizeBytes, mimeType });

  if (res.status !== 201) {
    throw new Error(
      `confirmAttachmentUpload failed with status ${res.status}: ${res.body.error} — ${res.body.message}`
    );
  }

  return res.body;
}

/**
 * List attachments for a task via API.
 * @param {{ accessToken: string, taskId: string }} params
 * @returns {Promise<{ attachments: object[] }>}
 */
export async function listAttachments({ accessToken, taskId }) {
  const res = await request
    .get(`/api/tasks/${taskId}/attachments`)
    .set('Authorization', `Bearer ${accessToken}`);

  if (res.status !== 200) {
    throw new Error(
      `listAttachments failed with status ${res.status}: ${res.body.error} — ${res.body.message}`
    );
  }

  return res.body;
}

/**
 * Delete an attachment via API.
 * @param {{ accessToken: string, attachmentId: string }} params
 * @returns {Promise<{ success: boolean }>}
 */
export async function deleteAttachment({ accessToken, attachmentId }) {
  const res = await request
    .delete(`/api/attachments/${attachmentId}`)
    .set('Authorization', `Bearer ${accessToken}`);

  if (res.status !== 200) {
    throw new Error(
      `deleteAttachment failed with status ${res.status}: ${res.body.error} — ${res.body.message}`
    );
  }

  return res.body;
}

/**
 * Setup helper: Create a project with a task and return all necessary IDs.
 * Used across multiple tests to avoid duplication.
 * @param {{ accessToken: string, orgId: string, projectName?: string }} params
 * @returns {Promise<{ projectId: string, boardId: string, columnId: string, taskId: string }>}
 */
export async function setupProjectWithTask({ accessToken, orgId, projectName }) {
  const projectRes = await createProject({
    accessToken,
    orgId,
    name: projectName || `Test Project ${Date.now()}`,
  });

  const boardId = projectRes.board._id;
  const projectId = projectRes.project._id;

  // Add a column if needed (board might already have one from creation)
  let columnId = projectRes.board.columns?.[0]?._id;
  if (!columnId) {
    const colRes = await addColumn({
      accessToken,
      boardId,
      name: 'Test Column',
    });
    columnId = colRes.board.columns[0]._id;
  }

  // Create a task
  const taskRes = await createTask({
    accessToken,
    projectId,
    columnId,
    title: 'Test Task',
    description: 'Task for testing comments',
  });

  return {
    projectId,
    boardId,
    columnId,
    taskId: taskRes.task._id,
  };
}

export default {
  createComment,
  listComments,
  updateComment,
  deleteComment,
  listNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  presignAttachmentUpload,
  confirmAttachmentUpload,
  listAttachments,
  deleteAttachment,
  setupProjectWithTask,
};
