import { useEffect, useRef, useState } from 'react';
import Skeleton from '../ui/Skeleton';
import Alert from '../ui/Alert';
import ConfirmDialog from '../ui/ConfirmDialog';
import EmptyState from '../EmptyState';
import AttachmentItem from './AttachmentItem';
import useAttachments from '../../hooks/useAttachments';
import { useToast } from '../../hooks/useToast';
import * as attachmentService from '../../services/attachmentService';

let queueIdCounter = 0;

const VALIDATION_MESSAGES = {
  FILE_TOO_LARGE: 'Ukuran file melebihi batas 10MB.',
  FILE_TYPE_NOT_ALLOWED: 'Tipe file ini tidak diizinkan.',
};

/**
 * Attachments tab in the task detail panel (PRD-Fitur-03 §4.4/§4.5):
 * drag-drop or click-to-pick upload with a per-file progress row, following
 * the presign -> upload-to-S3 -> confirm flow, then the final attachment
 * list with per-file delete. Client-side type/size validation is a UX
 * nicety only — the backend re-validates mimeType/size/quota and is the
 * real gate (§6.3, CLAUDE.md §6).
 *
 * `streamEvent` (optional `{ type, payload }`) is the latest
 * `attachment.added`/`attachment.removed` SSE event forwarded down from
 * ProjectBoard's single per-project subscription (PRD-Fitur-05 §5) —
 * ignored unless it's for this task.
 */
export default function AttachmentSection({ taskId, currentUserId, myRole, streamEvent }) {
  const { attachments, isLoading, error, setAttachments, refresh } = useAttachments(taskId);
  const { showToast } = useToast();
  const [queue, setQueue] = useState([]);
  const [isDragOver, setIsDragOver] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!streamEvent || streamEvent.payload?.taskId !== taskId) return;
    if (streamEvent.type === 'attachment.removed') {
      // Payload carries the id, enough to patch directly — and it's
      // idempotent if the id is already gone (e.g. this was our own delete).
      setAttachments((prev) => prev.filter((attachment) => attachment._id !== streamEvent.payload.attachmentId));
    } else if (streamEvent.type === 'attachment.added') {
      // Payload doesn't carry the attachment's fields, so re-fetch — a
      // full-list replace is idempotent even if this echoes our own upload.
      refresh();
    }
  }, [streamEvent, taskId, setAttachments, refresh]);

  function updateQueueItem(id, patch) {
    setQueue((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }

  function removeQueueItem(id) {
    setQueue((prev) => prev.filter((item) => item.id !== id));
  }

  async function uploadOne(file) {
    const id = `upload-${(queueIdCounter += 1)}`;
    setQueue((prev) => [...prev, { id, name: file.name, progress: 0, status: 'validating', errorMessage: null }]);

    const validation = attachmentService.validateFile(file);
    if (!validation.ok) {
      updateQueueItem(id, { status: 'error', errorMessage: VALIDATION_MESSAGES[validation.error] || 'File tidak valid.' });
      return;
    }

    const mimeType = file.type || 'application/octet-stream';
    try {
      updateQueueItem(id, { status: 'presigning' });
      const { uploadUrl, fileUrl } = await attachmentService.presignAttachment(taskId, {
        fileName: file.name,
        mimeType,
        fileSizeBytes: file.size,
      });

      updateQueueItem(id, { status: 'uploading' });
      await attachmentService.uploadToPresignedUrl(uploadUrl, file, (progress) => updateQueueItem(id, { progress }));

      updateQueueItem(id, { status: 'confirming', progress: 100 });
      const { attachment } = await attachmentService.confirmAttachment(taskId, {
        fileName: file.name,
        fileUrl,
        fileSizeBytes: file.size,
        mimeType,
      });

      setAttachments((prev) => [attachment, ...prev]);
      // The backend also emits `attachment.added` over SSE, excluding us as
      // the actor — other clients with this task open pick it up via the
      // `streamEvent` effect above.
      removeQueueItem(id);
    } catch (err) {
      const data = err.response?.data;
      if (data?.error === 'STORAGE_QUOTA_EXCEEDED') {
        updateQueueItem(id, {
          status: 'error',
          errorMessage: `Kuota storage organisasi penuh (${data.usedMb ?? '?'}MB / ${data.quotaMb ?? '?'}MB terpakai). Upgrade plan untuk menambah kuota.`,
        });
      } else if (data?.error === 'FILE_TYPE_NOT_ALLOWED') {
        updateQueueItem(id, { status: 'error', errorMessage: 'Tipe file ini tidak diizinkan.' });
      } else {
        updateQueueItem(id, { status: 'error', errorMessage: 'Gagal mengunggah file. Coba lagi.' });
      }
    }
  }

  function handleFiles(fileList) {
    Array.from(fileList || []).forEach(uploadOne);
  }

  function handleDrop(event) {
    event.preventDefault();
    setIsDragOver(false);
    handleFiles(event.dataTransfer.files);
  }

  async function handleConfirmDelete() {
    if (!pendingDeleteId) return;
    setIsDeleting(true);
    const previous = attachments;
    setAttachments((prev) => prev.filter((attachment) => attachment._id !== pendingDeleteId));
    try {
      await attachmentService.deleteAttachment(pendingDeleteId);
      // The backend also emits `attachment.removed` over SSE (excluding us).
      showToast('Attachment dihapus', { variant: 'success' });
    } catch {
      setAttachments(previous);
      showToast('Gagal menghapus attachment.', { variant: 'danger' });
    } finally {
      setIsDeleting(false);
      setPendingDeleteId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === 'Enter') inputRef.current?.click();
        }}
        className={`cursor-pointer rounded-lg border-2 border-dashed p-6 text-center text-sm transition-colors ${
          isDragOver ? 'border-accent bg-accent/5 text-accent' : 'border-border text-text-muted hover:bg-bg-subtle'
        }`}
      >
        <p>Seret file ke sini, atau klik untuk memilih</p>
        <p className="mt-1 text-xs">Maks 10MB — gambar, PDF, Word, Excel, ZIP</p>
        <input
          ref={inputRef}
          type="file"
          multiple
          className="hidden"
          accept={attachmentService.ALLOWED_MIME_TYPES.join(',')}
          onChange={(event) => {
            handleFiles(event.target.files);
            event.target.value = '';
          }}
        />
      </div>

      {queue.length > 0 && (
        <div className="space-y-2">
          {queue.map((item) => (
            <div key={item.id} className="rounded-md border border-border p-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-medium text-text">{item.name}</span>
                {item.status === 'error' ? (
                  <button type="button" onClick={() => removeQueueItem(item.id)} className="shrink-0 text-status-danger hover:underline">
                    Tutup
                  </button>
                ) : (
                  <span className="shrink-0 text-text-muted">{item.progress}%</span>
                )}
              </div>
              {item.status === 'error' ? (
                <p className="mt-1 text-status-danger">{item.errorMessage}</p>
              ) : (
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-bg-subtle">
                  <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${item.progress}%` }} />
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {error && <Alert variant="danger">Gagal memuat attachment. Coba muat ulang halaman.</Alert>}

      {isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : attachments.length === 0 ? (
        <EmptyState className="border-none bg-transparent py-6" title="Belum ada attachment" description="Unggah file untuk melengkapi task ini." />
      ) : (
        <div className="space-y-2">
          {attachments.map((attachment) => (
            <AttachmentItem
              key={attachment._id}
              attachment={attachment}
              currentUserId={currentUserId}
              myRole={myRole}
              onDeleteRequest={() => setPendingDeleteId(attachment._id)}
            />
          ))}
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(pendingDeleteId)}
        title="Hapus attachment?"
        description="File akan dihapus permanen dari storage dan dari task ini."
        confirmLabel="Ya, hapus"
        isSubmitting={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDeleteId(null)}
      />
    </div>
  );
}
