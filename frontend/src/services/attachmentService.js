import axios from 'axios';
import apiClient from '../lib/apiClient';

/**
 * Attachment API calls — docs/PRD-Fitur-03-Comment-Collaboration.md
 * §4.4/§4.5/§6.3/§8. Upload is a 3-step presigned-URL flow: request a
 * presigned URL from our backend, PUT the file straight to S3-compatible
 * storage (not proxied through our backend, §4.4 step 5), then confirm so
 * the backend persists the Attachment record.
 */

// PRD §4.4 step 2 whitelist: gambar, pdf, docx, xlsx, zip, md — never exe/sh/bat.
export const ALLOWED_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'image/svg+xml',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/markdown',
  'text/x-markdown',
  'text/plain',
  'application/zip',
  'application/x-zip-compressed',
  '.md',
];

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB, PRD §4.4 step 2

/**
 * Client-side pre-flight validation only — a UX nicety so users get instant
 * feedback instead of waiting for a round-trip. The backend re-validates
 * mimeType/size/quota and is the real security boundary (§6.3, CLAUDE.md
 * §6: "never trust the frontend").
 */
export function validateFile(file) {
  if (file.size > MAX_FILE_SIZE_BYTES) return { ok: false, error: 'FILE_TOO_LARGE' };
  const isMdExtension = file.name && file.name.toLowerCase().endsWith('.md');
  if (!ALLOWED_MIME_TYPES.includes(file.type) && !isMdExtension) return { ok: false, error: 'FILE_TYPE_NOT_ALLOWED' };
  return { ok: true };
}

export function formatFileSize(bytes) {
  if (bytes === null || bytes === undefined || Number.isNaN(bytes)) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * GET /api/tasks/:taskId/attachments
 * 200: { attachments: [...] }
 *
 * Not part of PRD §8's API contract table (only presign/confirm/delete are
 * listed there), but §4.4/§4.5's UI flow needs a list endpoint — confirmed
 * implemented backend side (backend/src/routes/attachments.routes.js),
 * mirroring the equivalent, explicitly contracted
 * `GET /api/tasks/:taskId/comments` shape 1:1.
 */
export async function listAttachments(taskId) {
  const { data } = await apiClient.get(`/api/tasks/${taskId}/attachments`);
  return data;
}

/**
 * POST /api/tasks/:taskId/attachments/presign
 * Body: { fileName, mimeType, fileSizeBytes }
 * 200: { uploadUrl, fileUrl }
 * 400: { error: 'FILE_TYPE_NOT_ALLOWED' }
 * 403: { error: 'STORAGE_QUOTA_EXCEEDED', quotaMb, usedMb }
 */
export async function presignAttachment(taskId, { fileName, mimeType, fileSizeBytes }) {
  const { data } = await apiClient.post(`/api/tasks/${taskId}/attachments/presign`, {
    fileName,
    mimeType,
    fileSizeBytes,
  });
  return data;
}

/**
 * PUTs the raw file straight to the presigned S3-compatible URL, reporting
 * upload progress (0-100) as it goes. Deliberately uses a bare axios
 * instance rather than `apiClient`: the presigned URL points at S3, not our
 * API — it must NOT carry our `Authorization` header or `withCredentials`
 * cookies (its own short-lived auth is baked into the URL's query string,
 * §6.3: "presigned URL expire 5 menit").
 */
export async function uploadToPresignedUrl(uploadUrl, file, onProgress) {
  await axios.put(uploadUrl, file, {
    headers: { 'Content-Type': file.type || 'application/octet-stream' },
    onUploadProgress: (event) => {
      if (!onProgress || !event.total) return;
      onProgress(Math.round((event.loaded / event.total) * 100));
    },
  });
}

/**
 * POST /api/tasks/:taskId/attachments/confirm
 * Body: { fileName, fileUrl, fileSizeBytes, mimeType }
 * 201: { attachment }
 */
export async function confirmAttachment(taskId, { fileName, fileUrl, fileSizeBytes, mimeType }) {
  const { data } = await apiClient.post(`/api/tasks/${taskId}/attachments/confirm`, {
    fileName,
    fileUrl,
    fileSizeBytes,
    mimeType,
  });
  return data;
}

/**
 * DELETE /api/attachments/:attachmentId
 * 200: { success: true }
 * 403: { error: 'FORBIDDEN' }
 */
export async function deleteAttachment(attachmentId) {
  const { data } = await apiClient.delete(`/api/attachments/${attachmentId}`);
  return data;
}
