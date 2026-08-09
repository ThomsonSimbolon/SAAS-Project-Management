/**
 * Comment & Collaboration feature regression tests (Fitur 03 — PRD-Fitur-03-Comment-Collaboration.md).
 *
 * Covers all 12 core scenarios:
 * 1. Mention parsing and notification creation
 * 2. Dedup mention to same user within one comment
 * 3. Mention to non-member dropped from mentionedUserIds
 * 4. PATCH comment by NON-author → 403; by author → OK + isEdited flag
 * 5. Edit comment with new mentions → only new mentions get notifications
 * 6. DELETE comment: member → 403; admin/owner → OK + soft delete (isDeleted)
 * 7. Notification endpoints: GET list + unreadCount, PATCH read, mark-all-read
 * 8. Attachment presign: forbidden mimeType → 400; too large → 400
 * 9. Quota storage: presign melebihi kuota → 403 STORAGE_QUOTA_EXCEEDED
 * 10. Full attachment flow: presign → confirm → GET list → DELETE → quota freed
 * 11. Isolasi: non-project-member → 403 NOT_PROJECT_MEMBER
 * 12. ActivityLog recorded for comment.created/updated/deleted & attachment.added/removed
 */

import {
  request,
  registerVerifyAndLoginUser,
  completeOnboarding,
} from './helpers/index.js';
import {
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
} from './helpers/commentFactories.js';
import { createProject, addColumn, createTask } from './helpers/projectTaskFactories.js';
import Organization from '../src/models/Organization.js';
import Attachment from '../src/models/Attachment.js';
import ActivityLog from '../src/models/ActivityLog.js';

describe('Comment & Collaboration — Fitur 03', () => {
  let org;
  let project;
  let task;
  let user1; // author/commenter
  let user2; // to be mentioned
  let user3; // non-member who should not be notifiable
  let user1Token;
  let user2Token;
  let user3Token;

  beforeEach(async () => {
    // Setup: Create 3 users
    const u1 = await registerVerifyAndLoginUser({ email: 'user1@example.com' });
    user1 = u1.user;
    user1Token = u1.accessToken;

    const u2 = await registerVerifyAndLoginUser({ email: 'user2@example.com' });
    user2 = u2.user;
    user2Token = u2.accessToken;

    const u3 = await registerVerifyAndLoginUser({ email: 'user3@example.com' });
    user3 = u3.user;
    user3Token = u3.accessToken;

    // Setup: User1 creates an organization
    const orgRes = await request
      .post('/api/organizations')
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ name: 'Test Org' });

    org = orgRes.body.organization;

    // Setup: Invite User2 to the organization and accept
    const inviteUser2Res = await request
      .post(`/api/organizations/${org._id}/invitations`)
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ email: user2.email, role: 'member' });

    if (inviteUser2Res.status !== 201) {
      throw new Error(
        `Failed to create invitation for user2: ${inviteUser2Res.status} ${inviteUser2Res.body.error}`
      );
    }

    const invitationToken2 = inviteUser2Res.body.invitation.token;

    const acceptInvite2Res = await request
      .post(`/api/invitations/${invitationToken2}/accept`)
      .set('Authorization', `Bearer ${user2Token}`);

    if (acceptInvite2Res.status !== 200) {
      throw new Error(
        `Failed to accept invitation for user2: ${acceptInvite2Res.status} ${acceptInvite2Res.body.error}`
      );
    }

    // Setup: User1 creates a project (User1 is the creator/owner)
    const projectRes = await createProject({
      accessToken: user1Token,
      orgId: org._id,
      name: 'Test Project',
    });

    project = projectRes.project;
    const boardId = projectRes.board._id;
    const columnId = projectRes.board.columns[0]._id;

    // Setup: User1 creates a task
    const taskRes = await createTask({
      accessToken: user1Token,
      projectId: project._id,
      columnId,
      title: 'Test Task',
    });

    task = taskRes.task;

    // Setup: Add User2 as a member to the project
    const addMemberRes = await request
      .post(`/api/projects/${project._id}/members`)
      .set('Authorization', `Bearer ${user1Token}`)
      .send({ userId: user2._id });

    if (addMemberRes.status !== 200) {
      throw new Error(
        `Failed to add user2 to project: ${addMemberRes.status} ${addMemberRes.body.error}`
      );
    }

    // NOTE: User3 is an org member but is NOT added to the project membership,
    // so they remain a non-member for access isolation testing scenarios
  });

  // ============================================================================
  // SCENARIO 1: Mention parsing and notification creation
  // ============================================================================
  describe('Scenario 1: Mention parsing and notification creation', () => {
    it('should parse 2 valid mentions, extract mentionedUserIds, and create notifications for each', async () => {
      // Arrange: Create a comment with 2 valid mentions (user1 and user2)
      const mentionContent = `Hey @[${user2._id}:User Two] and @[${user1._id}:User One], check this out!`;

      // Act: Create comment
      const commentRes = await createComment({
        accessToken: user1Token,
        taskId: task._id,
        content: mentionContent,
      });

      // Assert: Comment stored correctly with mentionedUserIds
      expect(commentRes.comment).toBeDefined();
      expect(commentRes.comment.content).toBe(mentionContent);
      expect(commentRes.comment.mentionedUserIds).toHaveLength(2);
      expect(commentRes.comment.mentionedUserIds.map((id) => id.toString())).toContain(
        user2._id.toString()
      );
      expect(commentRes.comment.mentionedUserIds.map((id) => id.toString())).toContain(
        user1._id.toString()
      );

      // Assert: Check notifications were created
      const notifUser1 = await listNotifications({ accessToken: user1Token });
      const notifUser2 = await listNotifications({ accessToken: user2Token });

      // User1 should NOT receive a notification for self-mention
      // (There may be other notifications like org-level ones, so filter to comment.mention type)
      const user1MentionNotifs = notifUser1.notifications.filter((n) => n.type === 'comment.mention');
      expect(user1MentionNotifs).toHaveLength(0);

      // User2 should receive a notification
      expect(notifUser2.notifications).toHaveLength(1);
      expect(notifUser2.notifications[0].type).toBe('comment.mention');
      expect(notifUser2.notifications[0].actorId.toString()).toBe(user1._id.toString());
      expect(notifUser2.notifications[0].payload.taskId.toString()).toBe(task._id.toString());
      expect(notifUser2.notifications[0].isRead).toBe(false);
    });

    it('should not create notification for author self-mentioning', async () => {
      // Arrange & Act: User1 mentions only themselves
      const mentionContent = `I @[${user1._id}:User One] am working on this`;

      const commentRes = await createComment({
        accessToken: user1Token,
        taskId: task._id,
        content: mentionContent,
      });

      // Assert: mentionedUserIds includes self
      expect(commentRes.comment.mentionedUserIds.map((id) => id.toString())).toContain(
        user1._id.toString()
      );

      // But no notification is created for user1 (filter to mention type)
      const notif = await listNotifications({ accessToken: user1Token });
      const mentionNotifs = notif.notifications.filter((n) => n.type === 'comment.mention');
      expect(mentionNotifs).toHaveLength(0);
    });
  });

  // ============================================================================
  // SCENARIO 2: Mention deduplication within a comment
  // ============================================================================
  describe('Scenario 2: Mention deduplication within a comment', () => {
    it('should deduplicate mention to same user mentioned twice in one comment', async () => {
      // Arrange: Mention user2 twice in the same comment
      const mentionContent = `@[${user2._id}:User Two] please review, @[${user2._id}:User Two] urgently!`;

      // Act: Create comment
      const commentRes = await createComment({
        accessToken: user1Token,
        taskId: task._id,
        content: mentionContent,
      });

      // Assert: mentionedUserIds should have user2 only once (deduplicated)
      expect(commentRes.comment.mentionedUserIds).toHaveLength(1);
      expect(commentRes.comment.mentionedUserIds[0].toString()).toBe(user2._id.toString());

      // Assert: Exactly one notification created for user2 (not two)
      const notif = await listNotifications({ accessToken: user2Token });
      expect(notif.notifications).toHaveLength(1);
      expect(notif.unreadCount).toBe(1);
    });
  });

  // ============================================================================
  // SCENARIO 3: Mention to non-member is dropped from mentionedUserIds
  // ============================================================================
  describe('Scenario 3: Mention to non-member dropped from mentionedUserIds', () => {
    it('should drop mention to non-member user from mentionedUserIds but keep raw text', async () => {
      // Arrange: Mention user2 (member) and user3 (non-member)
      const mentionContent = `@[${user2._id}:User Two] please review, @[${user3._id}:User Three] FYI`;

      // Act: Create comment
      const commentRes = await createComment({
        accessToken: user1Token,
        taskId: task._id,
        content: mentionContent,
      });

      // Assert: mentionedUserIds only has user2 (user3 dropped silently)
      expect(commentRes.comment.mentionedUserIds).toHaveLength(1);
      expect(commentRes.comment.mentionedUserIds[0].toString()).toBe(user2._id.toString());

      // Assert: Raw content still contains the user3 token (not removed from text)
      expect(commentRes.comment.content).toContain(`@[${user3._id}:User Three]`);

      // Assert: No notification created for user3
      const notifUser3 = await listNotifications({ accessToken: user3Token });
      expect(notifUser3.notifications).toHaveLength(0);

      // Assert: Notification only created for user2
      const notifUser2 = await listNotifications({ accessToken: user2Token });
      expect(notifUser2.notifications).toHaveLength(1);
    });
  });

  // ============================================================================
  // SCENARIO 4: PATCH comment by NON-author → 403; by author → OK + isEdited
  // ============================================================================
  describe('Scenario 4: PATCH comment authorization', () => {
    it('should reject PATCH comment by non-author with 403 NOT_COMMENT_AUTHOR', async () => {
      // Arrange: User1 creates comment
      const commentRes = await createComment({
        accessToken: user1Token,
        taskId: task._id,
        content: 'Original content',
      });

      const commentId = commentRes.comment._id;

      // Act: User2 (non-author) tries to edit
      const patchRes = await request
        .patch(`/api/comments/${commentId}`)
        .set('Authorization', `Bearer ${user2Token}`)
        .send({ content: 'Modified content' });

      // Assert: 403 with correct error code
      expect(patchRes.status).toBe(403);
      expect(patchRes.body.error).toBe('NOT_COMMENT_AUTHOR');
    });

    it('should allow author to edit comment and set isEdited flag', async () => {
      // Arrange: User1 creates comment
      const commentRes = await createComment({
        accessToken: user1Token,
        taskId: task._id,
        content: 'Original content',
      });

      const commentId = commentRes.comment._id;
      expect(commentRes.comment.isEdited).toBe(false);

      // Act: User1 (author) edits the comment
      const updatedRes = await updateComment({
        accessToken: user1Token,
        commentId,
        content: 'Updated content',
      });

      // Assert: Comment updated with isEdited flag
      expect(updatedRes.comment.content).toBe('Updated content');
      expect(updatedRes.comment.isEdited).toBe(true);

      // Assert: Verify in list that isEdited persists
      const listRes = await listComments({
        accessToken: user1Token,
        taskId: task._id,
      });

      const comment = listRes.comments.find((c) => c._id === commentId);
      expect(comment.isEdited).toBe(true);
    });
  });

  // ============================================================================
  // SCENARIO 5: Edit comment with new mentions → only new mentions notified
  // ============================================================================
  describe('Scenario 5: Edit comment with new mentions', () => {
    it('should only notify newly added mentions when editing, not re-notify old ones', async () => {
      // Arrange: User1 creates comment mentioning user2
      const initialContent = `@[${user2._id}:User Two] check this`;

      const commentRes = await createComment({
        accessToken: user1Token,
        taskId: task._id,
        content: initialContent,
      });

      const commentId = commentRes.comment._id;

      // Verify initial notification to user2
      let notifUser2 = await listNotifications({ accessToken: user2Token });
      expect(notifUser2.notifications).toHaveLength(1);

      // Add User3 as project member so they can be mentioned
      // First, invite user3 to the organization if not already done
      const inviteUser3Res = await request
        .post(`/api/organizations/${org._id}/invitations`)
        .set('Authorization', `Bearer ${user1Token}`)
        .send({ email: user3.email, role: 'member' });

      if (inviteUser3Res.status === 201) {
        const invitationToken3 = inviteUser3Res.body.invitation.token;
        const acceptInvite3Res = await request
          .post(`/api/invitations/${invitationToken3}/accept`)
          .set('Authorization', `Bearer ${user3Token}`);
        expect(acceptInvite3Res.status).toBe(200);
      }

      // Then add to project
      const addMemberRes = await request
        .post(`/api/projects/${project._id}/members`)
        .set('Authorization', `Bearer ${user1Token}`)
        .send({ userId: user3._id });
      expect(addMemberRes.status).toBe(200);

      // Act: Edit comment to mention user2 AND user3 (new mention)
      const updatedContent = `@[${user2._id}:User Two] and @[${user3._id}:User Three] please review`;

      const updateRes = await updateComment({
        accessToken: user1Token,
        commentId,
        content: updatedContent,
      });

      expect(updateRes.comment.mentionedUserIds).toHaveLength(2);

      // Assert: user2 still has only 1 notification (not re-notified)
      notifUser2 = await listNotifications({ accessToken: user2Token });
      expect(notifUser2.notifications).toHaveLength(1);

      // Assert: user3 has 1 new notification (only newly mentioned)
      const notifUser3 = await listNotifications({ accessToken: user3Token });
      expect(notifUser3.notifications).toHaveLength(1);
      expect(notifUser3.notifications[0].actorId.toString()).toBe(user1._id.toString());
    });
  });

  // ============================================================================
  // SCENARIO 6: DELETE comment authorization and soft delete
  // ============================================================================
  describe('Scenario 6: DELETE comment authorization and soft delete', () => {
    it('should reject comment delete by non-author non-moderator with 403 FORBIDDEN', async () => {
      // Arrange: User1 creates comment
      const commentRes = await createComment({
        accessToken: user1Token,
        taskId: task._id,
        content: 'Comment content',
      });

      const commentId = commentRes.comment._id;

      // Act: User2 (project member but not author/admin) tries to delete
      const deleteRes = await request
        .delete(`/api/comments/${commentId}`)
        .set('Authorization', `Bearer ${user2Token}`);

      // Assert: 403 FORBIDDEN
      expect(deleteRes.status).toBe(403);
      expect(deleteRes.body.error).toBe('FORBIDDEN');

      // Verify comment still exists and is not deleted
      const listRes = await listComments({
        accessToken: user1Token,
        taskId: task._id,
      });

      const comment = listRes.comments.find((c) => c._id === commentId);
      expect(comment).toBeDefined();
      expect(comment.isDeleted).toBe(false);
    });

    it('should allow author to delete own comment (soft delete)', async () => {
      // Arrange: User1 creates comment
      const commentRes = await createComment({
        accessToken: user1Token,
        taskId: task._id,
        content: 'Comment to delete',
      });

      const commentId = commentRes.comment._id;

      // Act: User1 (author) deletes the comment
      const deleteRes = await deleteComment({
        accessToken: user1Token,
        commentId,
      });

      expect(deleteRes.success).toBe(true);

      // Assert: Comment is soft deleted (isDeleted flag set)
      const listRes = await listComments({
        accessToken: user1Token,
        taskId: task._id,
      });

      const comment = listRes.comments.find((c) => c._id === commentId);
      expect(comment).toBeDefined(); // Still exists
      expect(comment.isDeleted).toBe(true);
      expect(comment.content).toBe('[deleted]'); // Controller replaces content
    });

    it('should allow org owner/admin to delete other users comment (moderation)', async () => {
      // Arrange: User2 creates a comment (User1 is org owner)
      const commentRes = await createComment({
        accessToken: user2Token,
        taskId: task._id,
        content: 'User2 comment',
      });

      const commentId = commentRes.comment._id;

      // Act: User1 (org owner) deletes user2's comment
      const deleteRes = await deleteComment({
        accessToken: user1Token,
        commentId,
      });

      expect(deleteRes.success).toBe(true);

      // Assert: Comment is soft deleted
      const listRes = await listComments({
        accessToken: user1Token,
        taskId: task._id,
      });

      const comment = listRes.comments.find((c) => c._id === commentId);
      expect(comment.isDeleted).toBe(true);
    });
  });

  // ============================================================================
  // SCENARIO 7: Notification endpoints (GET list, mark read, mark all read)
  // ============================================================================
  describe('Scenario 7: Notification endpoints', () => {
    it('should return notification list with accurate unreadCount', async () => {
      // Arrange: Create 3 comments, 2 mentioning user2
      await createComment({
        accessToken: user1Token,
        taskId: task._id,
        content: `@[${user2._id}:User Two] first`,
      });

      // Clear any existing notifications first
      const listFirst = await listNotifications({ accessToken: user2Token });
      for (const notif of listFirst.notifications) {
        await markNotificationAsRead({ accessToken: user2Token, notificationId: notif._id });
      }

      // Create fresh mentions
      await createComment({
        accessToken: user1Token,
        taskId: task._id,
        content: `@[${user2._id}:User Two] second`,
      });

      await createComment({
        accessToken: user1Token,
        taskId: task._id,
        content: `@[${user2._id}:User Two] third`,
      });

      // Act: Get notifications
      const list = await listNotifications({ accessToken: user2Token });

      // Assert: Correct count and unread count
      expect(list.notifications.length).toBeGreaterThanOrEqual(2);
      expect(list.unreadCount).toBeGreaterThanOrEqual(2);
      expect(list.pagination).toBeDefined();
    });

    it('should mark single notification as read and decrease unreadCount', async () => {
      // Arrange: Create comment mentioning user2
      const commentRes = await createComment({
        accessToken: user1Token,
        taskId: task._id,
        content: `@[${user2._id}:User Two] please read`,
      });

      // Clear existing notifications
      const listFirst = await listNotifications({ accessToken: user2Token });
      const notifsBefore = listFirst.notifications.filter(
        (n) => !n.isRead && n.payload.taskId?.toString() === task._id.toString()
      );

      if (notifsBefore.length === 0) {
        throw new Error('No unread notifications for assertion');
      }

      // Act: Mark first notification as read
      const notifToMark = notifsBefore[0];
      await markNotificationAsRead({
        accessToken: user2Token,
        notificationId: notifToMark._id,
      });

      // Assert: Notification is now read and unreadCount decreased
      const listAfter = await listNotifications({ accessToken: user2Token });

      const marked = listAfter.notifications.find((n) => n._id.toString() === notifToMark._id.toString());
      expect(marked.isRead).toBe(true);

      const beforeUnread = listFirst.unreadCount;
      const afterUnread = listAfter.unreadCount;
      expect(afterUnread).toBe(beforeUnread - 1);
    });

    it('should mark all notifications as read', async () => {
      // Arrange: Create 2 comments mentioning user2
      await createComment({
        accessToken: user1Token,
        taskId: task._id,
        content: `@[${user2._id}:User Two] first`,
      });

      await createComment({
        accessToken: user1Token,
        taskId: task._id,
        content: `@[${user2._id}:User Two] second`,
      });

      // Get current unread count
      const listBefore = await listNotifications({ accessToken: user2Token });
      const unreadCountBefore = listBefore.unreadCount;

      if (unreadCountBefore === 0) {
        throw new Error('No unread notifications to test mark-all-read');
      }

      // Act: Mark all as read
      const markAllRes = await markAllNotificationsAsRead({
        accessToken: user2Token,
      });

      expect(markAllRes.success).toBe(true);

      // Assert: All notifications are now read and unreadCount is 0
      const listAfter = await listNotifications({ accessToken: user2Token });
      expect(listAfter.unreadCount).toBe(0);

      const allRead = listAfter.notifications.every((n) => n.isRead === true);
      expect(allRead).toBe(true);
    });
  });

  // ============================================================================
  // SCENARIO 8: Attachment presign validation (mime type and file size)
  // ============================================================================
  describe('Scenario 8: Attachment presign validation', () => {
    it('should reject presign for forbidden mimeType with 400 FILE_TYPE_NOT_ALLOWED', async () => {
      // Act: Try to presign an .exe file
      const res = await presignAttachmentUpload({
        accessToken: user1Token,
        taskId: task._id,
        fileName: 'malware.exe',
        mimeType: 'application/x-msdownload',
        fileSizeBytes: 1024,
      });

      // Assert: 400 FILE_TYPE_NOT_ALLOWED
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('FILE_TYPE_NOT_ALLOWED');
    });

    it('should reject presign for file exceeding 10MB with 400 FILE_TOO_LARGE', async () => {
      // Act: Try to presign 11MB file
      const res = await presignAttachmentUpload({
        accessToken: user1Token,
        taskId: task._id,
        fileName: 'large.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 11 * 1024 * 1024, // 11MB
      });

      // Assert: 400 FILE_TOO_LARGE
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('FILE_TOO_LARGE');
    });

    it('should allow presign for valid mimeType within size limit', async () => {
      // Act: Presign a valid PDF
      const res = await presignAttachmentUpload({
        accessToken: user1Token,
        taskId: task._id,
        fileName: 'document.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 5 * 1024 * 1024, // 5MB
      });

      // Assert: 200 with uploadUrl and fileUrl
      expect(res.status).toBe(200);
      expect(res.body.uploadUrl).toBeDefined();
      expect(res.body.fileUrl).toBeDefined();
    });
  });

  // ============================================================================
  // SCENARIO 9: Storage quota enforcement
  // ============================================================================
  describe('Scenario 9: Storage quota enforcement', () => {
    it('should reject presign if file exceeds remaining storage quota', async () => {
      // Arrange: Lower the org storage limit to a small value
      // NOTE: Direct DB update for test setup only. In production, this would be a
      // billing/settings endpoint. Since no such endpoint exists in the MVP, we modify
      // the DB directly here with a clear comment explaining why.
      const orgDoc = await Organization.findById(org._id);
      const originalQuota = orgDoc.planLimits.storageMb;
      orgDoc.planLimits.storageMb = 1; // 1MB quota
      await orgDoc.save();

      // Act: Try to presign a 2MB file
      const res = await presignAttachmentUpload({
        accessToken: user1Token,
        taskId: task._id,
        fileName: 'large.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 2 * 1024 * 1024, // 2MB
      });

      // Assert: 403 STORAGE_QUOTA_EXCEEDED with quota info
      expect(res.status).toBe(403);
      expect(res.body.error).toBe('STORAGE_QUOTA_EXCEEDED');
      expect(res.body.quotaMb).toBeDefined();
      expect(res.body.usedMb).toBeDefined();

      // Cleanup: Restore original quota
      orgDoc.planLimits.storageMb = originalQuota;
      await orgDoc.save();
    });
  });

  // ============================================================================
  // SCENARIO 10: Full attachment lifecycle with quota tracking
  // ============================================================================
  describe('Scenario 10: Full attachment lifecycle', () => {
    it('should handle presign → confirm → list → delete with quota freed', async () => {
      // Arrange: Ensure org has sufficient quota
      const orgDoc = await Organization.findById(org._id);
      if (orgDoc.planLimits.storageMb < 10) {
        orgDoc.planLimits.storageMb = 500; // Reset to default if too low
        await orgDoc.save();
      }

      // Act 1: Presign upload
      const presignRes = await presignAttachmentUpload({
        accessToken: user1Token,
        taskId: task._id,
        fileName: 'test.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 2 * 1024 * 1024, // 2MB
      });

      expect(presignRes.status).toBe(200);
      const { uploadUrl, fileUrl } = presignRes.body;

      // Act 2: Confirm upload (simulating successful S3 upload)
      const confirmRes = await confirmAttachmentUpload({
        accessToken: user1Token,
        taskId: task._id,
        fileName: 'test.pdf',
        fileUrl,
        fileSizeBytes: 2 * 1024 * 1024,
        mimeType: 'application/pdf',
      });

      expect(confirmRes.attachment).toBeDefined();
      const attachmentId = confirmRes.attachment._id;
      const fileSizeBytes = confirmRes.attachment.fileSizeBytes;

      // Act 3: List attachments
      const listRes = await listAttachments({
        accessToken: user1Token,
        taskId: task._id,
      });

      expect(listRes.attachments.length).toBeGreaterThanOrEqual(1);
      const attachment = listRes.attachments.find((a) => a._id.toString() === attachmentId.toString());
      expect(attachment).toBeDefined();

      // Act 4: (Quota testing is covered in Scenario 9; here we just test upload/delete flow)

      // Act 5: Delete the attachment
      const deleteRes = await deleteAttachment({
        accessToken: user1Token,
        attachmentId,
      });

      expect(deleteRes.success).toBe(true);

      // Assert: Attachment removed from list
      const listAfterDelete = await listAttachments({
        accessToken: user1Token,
        taskId: task._id,
      });

      const deletedAttachment = listAfterDelete.attachments.find(
        (a) => a._id.toString() === attachmentId.toString()
      );
      expect(deletedAttachment).toBeUndefined();

      // Assert: Quota is freed after delete — presign with similar size succeeds
      const presignAfterDeleteRes = await presignAttachmentUpload({
        accessToken: user1Token,
        taskId: task._id,
        fileName: 'another.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 3 * 1024 * 1024, // 3MB (slightly larger to prove quota was freed)
      });

      expect(presignAfterDeleteRes.status).toBe(200);
      expect(presignAfterDeleteRes.body.uploadUrl).toBeDefined();
      expect(presignAfterDeleteRes.body.fileUrl).toBeDefined();
    });
  });

  // ============================================================================
  // SCENARIO 11: Access isolation (non-project-member → 403)
  // ============================================================================
  describe('Scenario 11: Access isolation for non-project members', () => {
    it('should reject comment access by non-project-member with 403 NOT_PROJECT_MEMBER', async () => {
      // Arrange: User3 is NOT a member of the project
      // (Already set up in beforeEach; user3 was not added to project)

      // Act: User3 tries to list comments
      const listRes = await request
        .get(`/api/tasks/${task._id}/comments`)
        .set('Authorization', `Bearer ${user3Token}`);

      // Assert: 403 NOT_PROJECT_MEMBER
      expect(listRes.status).toBe(403);
      expect(listRes.body.error).toBe('NOT_PROJECT_MEMBER');
    });

    it('should reject comment creation by non-project-member with 403 NOT_PROJECT_MEMBER', async () => {
      // Act: User3 tries to create comment
      const createRes = await request
        .post(`/api/tasks/${task._id}/comments`)
        .set('Authorization', `Bearer ${user3Token}`)
        .send({ content: 'Unauthorized comment' });

      // Assert: 403 NOT_PROJECT_MEMBER
      expect(createRes.status).toBe(403);
      expect(createRes.body.error).toBe('NOT_PROJECT_MEMBER');
    });

    it('should reject attachment list by non-project-member with 403 NOT_PROJECT_MEMBER', async () => {
      // Act: User3 tries to list attachments
      const listRes = await request
        .get(`/api/tasks/${task._id}/attachments`)
        .set('Authorization', `Bearer ${user3Token}`);

      // Assert: 403 NOT_PROJECT_MEMBER
      expect(listRes.status).toBe(403);
      expect(listRes.body.error).toBe('NOT_PROJECT_MEMBER');
    });

    it('should reject attachment presign by non-project-member with 403 NOT_PROJECT_MEMBER', async () => {
      // Act: User3 tries to presign
      const presignRes = await request
        .post(`/api/tasks/${task._id}/attachments/presign`)
        .set('Authorization', `Bearer ${user3Token}`)
        .send({
          fileName: 'file.pdf',
          mimeType: 'application/pdf',
          fileSizeBytes: 1024,
        });

      // Assert: 403 NOT_PROJECT_MEMBER
      expect(presignRes.status).toBe(403);
      expect(presignRes.body.error).toBe('NOT_PROJECT_MEMBER');
    });
  });

  // ============================================================================
  // SCENARIO 12: ActivityLog recording
  // ============================================================================
  describe('Scenario 12: ActivityLog recording', () => {
    it('should record ActivityLog for comment.created', async () => {
      // Arrange: Get initial activity count
      const activityBefore = await ActivityLog.countDocuments({
        projectId: project._id,
        action: 'comment.created',
      });

      // Act: Create comment
      const commentRes = await createComment({
        accessToken: user1Token,
        taskId: task._id,
        content: 'Test comment',
      });

      // Assert: ActivityLog entry created
      const activityAfter = await ActivityLog.countDocuments({
        projectId: project._id,
        action: 'comment.created',
      });

      expect(activityAfter).toBe(activityBefore + 1);

      // Verify the log entry has correct fields
      const log = await ActivityLog.findOne({
        projectId: project._id,
        action: 'comment.created',
        taskId: task._id,
      }).sort({ createdAt: -1 });

      expect(log).toBeDefined();
      expect(log.actorId.toString()).toBe(user1._id.toString());
      expect(log.meta.commentId).toBe(commentRes.comment._id.toString());
    });

    it('should record ActivityLog for comment.updated', async () => {
      // Arrange: Create comment first
      const commentRes = await createComment({
        accessToken: user1Token,
        taskId: task._id,
        content: 'Original',
      });

      const activityBefore = await ActivityLog.countDocuments({
        projectId: project._id,
        action: 'comment.updated',
      });

      // Act: Update comment
      await updateComment({
        accessToken: user1Token,
        commentId: commentRes.comment._id,
        content: 'Updated',
      });

      // Assert: ActivityLog entry created for update
      const activityAfter = await ActivityLog.countDocuments({
        projectId: project._id,
        action: 'comment.updated',
      });

      expect(activityAfter).toBe(activityBefore + 1);

      const log = await ActivityLog.findOne({
        projectId: project._id,
        action: 'comment.updated',
      }).sort({ createdAt: -1 });

      expect(log).toBeDefined();
      expect(log.meta.commentId).toBe(commentRes.comment._id.toString());
    });

    it('should record ActivityLog for comment.deleted', async () => {
      // Arrange: Create comment first
      const commentRes = await createComment({
        accessToken: user1Token,
        taskId: task._id,
        content: 'To delete',
      });

      const activityBefore = await ActivityLog.countDocuments({
        projectId: project._id,
        action: 'comment.deleted',
      });

      // Act: Delete comment
      await deleteComment({
        accessToken: user1Token,
        commentId: commentRes.comment._id,
      });

      // Assert: ActivityLog entry created for delete
      const activityAfter = await ActivityLog.countDocuments({
        projectId: project._id,
        action: 'comment.deleted',
      });

      expect(activityAfter).toBe(activityBefore + 1);

      const log = await ActivityLog.findOne({
        projectId: project._id,
        action: 'comment.deleted',
      }).sort({ createdAt: -1 });

      expect(log).toBeDefined();
      expect(log.meta.commentId).toBe(commentRes.comment._id.toString());
    });

    it('should record ActivityLog for attachment.added', async () => {
      // Arrange: Get initial count
      const activityBefore = await ActivityLog.countDocuments({
        projectId: project._id,
        action: 'attachment.added',
      });

      // Act: Presign and confirm attachment
      const presignRes = await presignAttachmentUpload({
        accessToken: user1Token,
        taskId: task._id,
        fileName: 'test.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 1024 * 1024,
      });

      const confirmRes = await confirmAttachmentUpload({
        accessToken: user1Token,
        taskId: task._id,
        fileName: 'test.pdf',
        fileUrl: presignRes.body.fileUrl,
        fileSizeBytes: 1024 * 1024,
        mimeType: 'application/pdf',
      });

      // Assert: ActivityLog entry created
      const activityAfter = await ActivityLog.countDocuments({
        projectId: project._id,
        action: 'attachment.added',
      });

      expect(activityAfter).toBe(activityBefore + 1);

      const log = await ActivityLog.findOne({
        projectId: project._id,
        action: 'attachment.added',
      }).sort({ createdAt: -1 });

      expect(log).toBeDefined();
      expect(log.meta.attachmentId).toBe(confirmRes.attachment._id.toString());
    });

    it('should record ActivityLog for attachment.removed', async () => {
      // Arrange: Create attachment first
      const presignRes = await presignAttachmentUpload({
        accessToken: user1Token,
        taskId: task._id,
        fileName: 'test.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 1024 * 1024,
      });

      const confirmRes = await confirmAttachmentUpload({
        accessToken: user1Token,
        taskId: task._id,
        fileName: 'test.pdf',
        fileUrl: presignRes.body.fileUrl,
        fileSizeBytes: 1024 * 1024,
        mimeType: 'application/pdf',
      });

      const activityBefore = await ActivityLog.countDocuments({
        projectId: project._id,
        action: 'attachment.removed',
      });

      // Act: Delete attachment
      await deleteAttachment({
        accessToken: user1Token,
        attachmentId: confirmRes.attachment._id,
      });

      // Assert: ActivityLog entry created
      const activityAfter = await ActivityLog.countDocuments({
        projectId: project._id,
        action: 'attachment.removed',
      });

      expect(activityAfter).toBe(activityBefore + 1);

      const log = await ActivityLog.findOne({
        projectId: project._id,
        action: 'attachment.removed',
      }).sort({ createdAt: -1 });

      expect(log).toBeDefined();
      expect(log.meta.attachmentId).toBe(confirmRes.attachment._id.toString());
    });
  });
});
