import apiClient from '../lib/apiClient';

/**
 * Comment API calls — docs/PRD-Fitur-03-Comment-Collaboration.md §8.
 * `content` is expected to already contain `@[userId:DisplayName]` mention
 * tokens (see src/lib/mention.js's `buildMentionToken`) — the backend
 * re-extracts `mentionedUserIds` from the token itself server-side (§6.1),
 * it never trusts a client-supplied id list.
 */

/**
 * GET /api/tasks/:taskId/comments
 * 200: { comments: [...] } — includes soft-deleted ones (rendered as
 * "[deleted]" per §4.2), sorted createdAt asc.
 */
export async function listComments(taskId) {
  const { data } = await apiClient.get(`/api/tasks/${taskId}/comments`);
  return data;
}

/**
 * POST /api/tasks/:taskId/comments
 * Body: { content }
 * 201: { comment }
 * 403: { error: 'NOT_PROJECT_MEMBER' }
 */
export async function createComment(taskId, content) {
  const { data } = await apiClient.post(`/api/tasks/${taskId}/comments`, { content });
  return data;
}

/**
 * PATCH /api/comments/:commentId
 * Body: { content }
 * 200: { comment }
 * 403: { error: 'NOT_COMMENT_AUTHOR' }
 */
export async function updateComment(commentId, content) {
  const { data } = await apiClient.patch(`/api/comments/${commentId}`, { content });
  return data;
}

/**
 * DELETE /api/comments/:commentId — soft delete (§4.2).
 * 200: { success: true }
 * 403: { error: 'FORBIDDEN' } // not the author and not admin/owner
 */
export async function deleteComment(commentId) {
  const { data } = await apiClient.delete(`/api/comments/${commentId}`);
  return data;
}
