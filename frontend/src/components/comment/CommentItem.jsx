import { Avatar } from '../ui/Avatar';
import CommentContent from './CommentContent';
import CommentComposer from './CommentComposer';
import { formatRelativeTime } from '../../lib/dateFormat';
import { canEditComment, canDeleteComment } from '../../lib/rbac';

function getAuthorId(comment) {
  const author = comment.authorId;
  return author && typeof author === 'object' ? author._id : author;
}

/**
 * A single comment row (PRD-Fitur-03 §4.1/§4.2): avatar, author name,
 * relative time, "diedit" badge, content (with mention chips), and
 * Edit/Delete actions gated by `src/lib/rbac.js`. Soft-deleted comments
 * (`isDeleted`) render as a placeholder per §4.2 instead of disappearing,
 * so the thread doesn't have a confusing gap.
 */
export default function CommentItem({
  comment,
  membersById,
  currentUserId,
  myRole,
  isEditing,
  projectMembers,
  isSavingEdit,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onDeleteRequest,
}) {
  const authorId = getAuthorId(comment);
  const isAuthor = Boolean(currentUserId) && authorId === currentUserId;
  const populatedAuthor = comment.authorId && typeof comment.authorId === 'object' ? comment.authorId : comment.author;
  const authorMember = membersById[authorId];
  const authorName = populatedAuthor?.name || authorMember?.name || populatedAuthor?.email || authorMember?.email || 'Pengguna';

  if (comment.isDeleted) {
    return (
      <div id={`comment-${comment._id}`} className="flex gap-3 rounded-md transition-shadow">
        <Avatar user={{ _id: authorId }} size="sm" className="opacity-40" />
        <p className="pt-1 text-sm italic text-text-muted">Komentar ini telah dihapus.</p>
      </div>
    );
  }

  const canEdit = canEditComment(isAuthor);
  const canDelete = canDeleteComment(myRole, isAuthor);

  function resolveName(userId) {
    return membersById[userId]?.name || membersById[userId]?.email;
  }

  return (
    <div id={`comment-${comment._id}`} className="flex gap-3 rounded-md p-1 transition-shadow">
      <Avatar user={populatedAuthor || { _id: authorId, name: authorName }} size="sm" />
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-baseline gap-1.5">
          <span className="text-sm font-medium text-text-heading">{authorName}</span>
          <span className="text-xs text-text-muted">{formatRelativeTime(comment.createdAt)}</span>
          {comment.isEdited && <span className="text-xs text-text-muted">· diedit</span>}
        </div>

        {isEditing ? (
          <CommentComposer
            projectMembers={projectMembers}
            initialValue={comment.content}
            submitLabel="Simpan"
            isSubmitting={isSavingEdit}
            autoFocus
            onSubmit={onSaveEdit}
            onCancel={onCancelEdit}
          />
        ) : (
          <>
            <CommentContent content={comment.content} resolveName={resolveName} />
            {(canEdit || canDelete) && (
              <div className="flex gap-3 pt-0.5 text-xs font-medium text-text-muted">
                {canEdit && (
                  <button type="button" onClick={onStartEdit} className="hover:text-accent">
                    Edit
                  </button>
                )}
                {canDelete && (
                  <button type="button" onClick={onDeleteRequest} className="hover:text-status-danger">
                    Hapus
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
