import { Router } from 'express';
import multer from 'multer';
import { authenticate } from '../middleware/auth.js';
import { requireTaskAccess, requireAttachmentAccess } from '../middleware/rbac.js';
import * as attachmentsController from '../controllers/attachments.controller.js';

// Multer menyimpan file ke memori (buffer), kemudian storageService yang menulis ke disk.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
});

/**
 * Two routers, same pattern as routes/comments.routes.js (PRD Fitur 03 §8):
 *   - taskScoped: GET /api/tasks/:taskId/attachments (see
 *     services/attachments.service.js's listAttachments doc comment for why
 *     this exists despite not being in §8's table), POST
 *     .../attachments/presign|confirm — nested under tasks.routes.js's
 *     `taskScoped` router.
 *   - attachmentScoped: DELETE /api/attachments/:attachmentId — mounted
 *     standalone at /api/attachments in app.js.
 */

const taskScoped = Router({ mergeParams: true });

taskScoped.get('/', requireTaskAccess('member'), attachmentsController.listAttachments);
taskScoped.post('/presign', requireTaskAccess('member'), attachmentsController.presign);
taskScoped.post('/confirm', requireTaskAccess('member'), attachmentsController.confirm);

const attachmentScoped = Router();
attachmentScoped.use(authenticate);

attachmentScoped.delete(
  '/:attachmentId',
  requireAttachmentAccess('member'),
  attachmentsController.deleteAttachment
);

/**
 * PUT /api/attachments/upload/:key*
 * Endpoint upload file lokal menggantikan S3 presigned PUT.
 * Menerima file sebagai multipart/form-data (field: "file") atau raw binary body.
 * Tidak memerlukan autentikasi ulang karena key sudah di-generate saat presign
 * dengan validasi di service layer.
 */
const uploadScoped = Router();
uploadScoped.put('/upload/*', upload.single('file'), attachmentsController.uploadFile);

export default { taskScoped, attachmentScoped, uploadScoped };
