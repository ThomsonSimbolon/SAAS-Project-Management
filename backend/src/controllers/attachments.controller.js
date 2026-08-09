import { z } from 'zod';
import * as attachmentsService from '../services/attachments.service.js';
import * as storageService from '../services/storageService.js';

/**
 * Controllers only parse req, call the service, and shape res.json() —
 * no business logic here (CLAUDE.md §4). Note: mimeType/fileSizeBytes are
 * validated for SHAPE here (zod), but the actual whitelist/quota business
 * rules (PRD §6.3/§7.4/§7.5) live in services/attachments.service.js.
 */

const presignSchema = z.object({
  fileName: z.string().trim().min(1, 'Nama file wajib diisi').max(255),
  mimeType: z.string().trim().min(1, 'Tipe file wajib diisi'),
  fileSizeBytes: z.coerce.number().int().positive('Ukuran file tidak valid'),
});

const confirmSchema = z.object({
  fileName: z.string().trim().min(1, 'Nama file wajib diisi').max(255),
  fileUrl: z.string().trim().min(1, 'fileUrl wajib diisi'),
  fileSizeBytes: z.coerce.number().int().positive('Ukuran file tidak valid'),
  mimeType: z.string().trim().min(1, 'Tipe file wajib diisi'),
});

/**
 * GET /api/tasks/:taskId/attachments — see services/attachments.service.js's
 * `listAttachments` for why this exists despite not being in PRD §8's
 * table (mirrors comments.controller.js's `listComments` shape).
 */
export async function listAttachments(req, res, next) {
  try {
    const attachments = await attachmentsService.listAttachments({ taskId: req.task._id });
    res.status(200).json({ attachments });
  } catch (err) {
    next(err);
  }
}

export async function presign(req, res, next) {
  try {
    const body = presignSchema.parse(req.body);

    const result = await attachmentsService.presignUpload({
      task: req.task,
      project: req.project,
      ...body,
    });

    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function confirm(req, res, next) {
  try {
    const body = confirmSchema.parse(req.body);

    const attachment = await attachmentsService.confirmUpload({
      task: req.task,
      project: req.project,
      userId: req.user.id,
      ...body,
    });

    res.status(201).json({ attachment });
  } catch (err) {
    next(err);
  }
}

export async function deleteAttachment(req, res, next) {
  try {
    await attachmentsService.deleteAttachment({
      attachment: req.attachment,
      userId: req.user.id,
      membership: req.membership,
    });

    res.status(200).json({ success: true });
  } catch (err) {
    next(err);
  }
}

/**
 * PUT /api/attachments/upload/:key*
 * Menerima file upload langsung dari frontend (menggantikan S3 presigned PUT).
 * Frontend mengirim file sebagai multipart/form-data (field: "file") atau raw body.
 */
export async function uploadFile(req, res, next) {
  try {
    // Key diambil dari path param wildcard setelah /upload/
    const rawPath = req.path.replace(/^\/upload\//, '');
    const key = decodeURIComponent(rawPath);

    if (!key) {
      return res.status(400).json({ error: 'INVALID_KEY', message: 'File key tidak valid' });
    }

    let buffer;
    if (req.file) {
      // multipart/form-data via multer
      buffer = req.file.buffer;
    } else if (req.body && Buffer.isBuffer(req.body)) {
      // raw binary body
      buffer = req.body;
    } else {
      // Try reading raw body
      buffer = Buffer.from(req.body || '');
    }

    if (!buffer || buffer.length === 0) {
      return res.status(400).json({ error: 'NO_FILE', message: 'Tidak ada file yang dikirim' });
    }

    await storageService.saveFile({ key, buffer });

    res.status(200).json({ success: true, key });
  } catch (err) {
    next(err);
  }
}

export default { listAttachments, presign, confirm, deleteAttachment, uploadFile };
