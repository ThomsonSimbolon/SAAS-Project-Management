import { formatFileSize } from '../../services/attachmentService';
import { canDeleteAttachment } from '../../lib/rbac';

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/svg+xml'];

function iconFor(mimeType) {
  if (mimeType === 'application/pdf') return '📄';
  if (mimeType?.includes('word')) return '📝';
  if (mimeType?.includes('sheet') || mimeType?.includes('excel')) return '📊';
  if (mimeType?.includes('zip')) return '🗜️';
  return '📎';
}

/**
 * One attachment row (PRD-Fitur-03 §4.4/§4.5): thumbnail preview for images,
 * a type icon otherwise, filename linking to the file, size, and a delete
 * button gated by `src/lib/rbac.js` (uploader, or PM/Admin/Owner).
 */
export default function AttachmentItem({ attachment, currentUserId, myRole, onDeleteRequest }) {
  const isImage = IMAGE_TYPES.includes(attachment.mimeType);
  const uploaderId = typeof attachment.uploadedBy === 'object' ? attachment.uploadedBy?._id : attachment.uploadedBy;
  const isUploader = Boolean(currentUserId) && uploaderId === currentUserId;
  const canDelete = canDeleteAttachment(myRole, isUploader);

  return (
    <div className="flex items-center gap-3 rounded-md border border-border p-2.5">
      {isImage ? (
        <a href={attachment.fileUrl} target="_blank" rel="noreferrer" className="shrink-0">
          <img src={attachment.fileUrl} alt={attachment.fileName} className="h-10 w-10 rounded object-cover" />
        </a>
      ) : (
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded bg-bg-subtle text-lg" aria-hidden="true">
          {iconFor(attachment.mimeType)}
        </span>
      )}

      <div className="min-w-0 flex-1">
        <a
          href={attachment.fileUrl}
          target="_blank"
          rel="noreferrer"
          className="block truncate text-sm font-medium text-text hover:text-accent hover:underline"
        >
          {attachment.fileName}
        </a>
        <p className="text-xs text-text-muted">{formatFileSize(attachment.fileSizeBytes)}</p>
      </div>

      {canDelete && (
        <button
          type="button"
          onClick={onDeleteRequest}
          aria-label={`Hapus ${attachment.fileName}`}
          className="shrink-0 rounded-md p-1.5 text-text-muted hover:bg-bg-subtle hover:text-status-danger"
        >
          🗑
        </button>
      )}
    </div>
  );
}
