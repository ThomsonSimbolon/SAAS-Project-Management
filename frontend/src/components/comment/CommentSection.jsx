import { useEffect, useState } from 'react';
import CommentItem from './CommentItem';
import CommentComposer from './CommentComposer';
import ConfirmDialog from '../ui/ConfirmDialog';
import Skeleton from '../ui/Skeleton';
import EmptyState from '../EmptyState';
import * as commentService from '../../services/commentService';
import { useToast } from '../../hooks/useToast';

/**
 * Comments tab in the task detail panel (PRD-Fitur-03 §4.1/§4.2). Owns
 * fetch/create/edit/delete state; <CommentItem>/<CommentComposer> stay
 * presentational.
 *
 * `streamEvent` (optional `{ type, payload }`) is the latest
 * `comment.created`/`comment.updated`/`comment.deleted` SSE event forwarded
 * down from ProjectBoard's single per-project subscription (PRD-Fitur-05
 * §5) — ignored unless it's for this task.
 */
export default function CommentSection({ taskId, projectMembers = [], currentUserId, myRole, focusCommentId, streamEvent }) {
  const { showToast } = useToast();
  const [comments, setComments] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [isPosting, setIsPosting] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setLoadError(null);
    commentService
      .listComments(taskId)
      .then((data) => {
        if (!cancelled) setComments(data.comments || []);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [taskId]);

  // Reconcile with `comment.created`/`comment.updated`/`comment.deleted` SSE
  // events (PRD-Fitur-05 §5). `comment.deleted` carries the id, so it's
  // patched directly and idempotently; `comment.created`/`comment.updated`
  // don't carry the comment body, so we fall back to a silent re-fetch,
  // which is likewise idempotent (a full-list replace) even if this echoes
  // our own optimistic update.
  useEffect(() => {
    if (!streamEvent || streamEvent.payload?.taskId !== taskId) return;
    const { type, payload } = streamEvent;
    if (type === 'comment.deleted') {
      setComments((prev) =>
        prev.map((comment) => (comment._id === payload.commentId ? { ...comment, isDeleted: true, content: '' } : comment))
      );
      return;
    }
    if (type === 'comment.created' || type === 'comment.updated') {
      commentService
        .listComments(taskId)
        .then((data) => setComments(data.comments || []))
        .catch(() => {
          // Non-fatal: the next successful fetch (or manual refresh) will catch up.
        });
    }
  }, [streamEvent, taskId]);

  useEffect(() => {
    if (!focusCommentId || isLoading) return undefined;
    const node = document.getElementById(`comment-${focusCommentId}`);
    if (!node) return undefined;
    node.scrollIntoView({ behavior: 'smooth', block: 'center' });
    node.classList.add('ring-2', 'ring-accent', 'rounded-md');
    const timer = setTimeout(() => node.classList.remove('ring-2', 'ring-accent'), 2500);
    return () => clearTimeout(timer);
  }, [focusCommentId, isLoading, comments.length]);

  const membersById = {};
  for (const member of projectMembers) {
    if (member && typeof member === 'object') membersById[member._id] = member;
  }

  async function handleSubmit(content) {
    setIsPosting(true);
    try {
      const data = await commentService.createComment(taskId, content);
      setComments((prev) => [...prev, data.comment]);
      // The backend also emits `comment.created` over SSE, excluding us as
      // the actor — other clients with this task open pick it up via the
      // `streamEvent` effect above.
    } catch (err) {
      const code = err.response?.data?.error;
      showToast(code === 'NOT_PROJECT_MEMBER' ? 'Kamu bukan anggota project ini.' : 'Gagal mengirim komentar.', { variant: 'danger' });
      throw err;
    } finally {
      setIsPosting(false);
    }
  }

  async function handleSaveEdit(commentId, content) {
    setIsSavingEdit(true);
    const previous = comments;
    setComments((prev) => prev.map((comment) => (comment._id === commentId ? { ...comment, content, isEdited: true } : comment)));
    try {
      const data = await commentService.updateComment(commentId, content);
      setComments((prev) => prev.map((comment) => (comment._id === commentId ? data.comment : comment)));
      setEditingId(null);
    } catch (err) {
      setComments(previous);
      const code = err.response?.data?.error;
      showToast(code === 'NOT_COMMENT_AUTHOR' ? 'Kamu tidak bisa mengedit komentar ini.' : 'Gagal menyimpan perubahan.', { variant: 'danger' });
    } finally {
      setIsSavingEdit(false);
    }
  }

  async function handleConfirmDelete() {
    if (!pendingDelete) return;
    setIsDeleting(true);
    const previous = comments;
    setComments((prev) =>
      prev.map((comment) => (comment._id === pendingDelete._id ? { ...comment, isDeleted: true, content: '' } : comment))
    );
    try {
      await commentService.deleteComment(pendingDelete._id);
      setPendingDelete(null);
    } catch {
      setComments(previous);
      showToast('Gagal menghapus komentar.', { variant: 'danger' });
    } finally {
      setIsDeleting(false);
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
      </div>
    );
  }

  if (loadError) {
    return <p className="text-sm text-status-danger">Gagal memuat komentar. Coba muat ulang halaman.</p>;
  }

  return (
    <div className="space-y-4">
      {comments.length === 0 ? (
        <EmptyState className="border-none bg-transparent py-6" title="Belum ada komentar" description="Jadi yang pertama berdiskusi di task ini." />
      ) : (
        <div className="space-y-4">
          {comments.map((comment) => (
            <CommentItem
              key={comment._id}
              comment={comment}
              membersById={membersById}
              currentUserId={currentUserId}
              myRole={myRole}
              isEditing={editingId === comment._id}
              projectMembers={projectMembers}
              isSavingEdit={isSavingEdit}
              onStartEdit={() => setEditingId(comment._id)}
              onCancelEdit={() => setEditingId(null)}
              onSaveEdit={(content) => handleSaveEdit(comment._id, content)}
              onDeleteRequest={() => setPendingDelete(comment)}
            />
          ))}
        </div>
      )}

      <CommentComposer projectMembers={projectMembers} onSubmit={handleSubmit} isSubmitting={isPosting} />

      <ConfirmDialog
        isOpen={Boolean(pendingDelete)}
        title="Hapus komentar?"
        description="Komentar akan diganti dengan placeholder &quot;Komentar ini telah dihapus&quot; dan tidak bisa dikembalikan."
        confirmLabel="Ya, hapus"
        isSubmitting={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
