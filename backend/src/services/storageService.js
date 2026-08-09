import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Local file storage — menyimpan file di folder uploads/ di backend.
 *
 * Struktur folder:
 *   backend/uploads/tasks/<taskId>/<timestamp>-<sanitizedFileName>
 *
 * File dapat diakses via:
 *   GET /uploads/tasks/<taskId>/<timestamp>-<sanitizedFileName>
 *
 * Konfigurasi:
 *   UPLOAD_DIR  — path folder uploads (default: ./uploads relatif terhadap root backend)
 *   API_URL     — URL basis backend (default: http://localhost:5000)
 */

const UPLOAD_BASE_DIR = process.env.UPLOAD_DIR
  ? path.resolve(process.env.UPLOAD_DIR)
  : path.resolve(__dirname, '..', '..', 'uploads');

/**
 * Nama file yang aman: hapus karakter selain huruf, angka, titik, strip, underscore.
 */
function sanitizeFileName(fileName) {
  return String(fileName).replace(/[^a-zA-Z0-9._-]/g, '_');
}

/**
 * Membangun path folder dan nama file lengkap untuk sebuah upload.
 *
 * @param {{ taskId: string, fileName: string }} params
 * @returns {{ dir: string, fileKey: string, absPath: string }}
 */
function buildFilePaths({ taskId, fileName }) {
  const safeName = sanitizeFileName(fileName);
  const fileKey = `tasks/${taskId}/${Date.now()}-${safeName}`;
  const dir = path.join(UPLOAD_BASE_DIR, 'tasks', taskId);
  const absPath = path.join(UPLOAD_BASE_DIR, fileKey.replace(/\//g, path.sep));
  return { dir, fileKey, absPath };
}

/**
 * Memastikan folder target ada, buat jika belum ada.
 */
function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

/**
 * Menghasilkan "uploadUrl" dan "fileUrl" untuk presign step.
 * Pada local storage, uploadUrl adalah endpoint PUT di backend:
 *   PUT /api/attachments/upload/<fileKey>
 * fileUrl adalah URL publik untuk mengakses file setelah upload:
 *   <API_URL>/uploads/<fileKey>
 *
 * @param {{ taskId: string, fileName: string, mimeType: string }} params
 * @returns {Promise<{ uploadUrl: string, fileUrl: string, key: string }>}
 */
export async function generateUploadUrl({ taskId, fileName, mimeType }) {
  const { fileKey } = buildFilePaths({ taskId, fileName });

  const apiUrl = (process.env.API_URL || 'http://localhost:5000').replace(/\/+$/, '');
  const uploadUrl = `${apiUrl}/api/attachments/upload/${encodeURIComponent(fileKey)}`;
  const fileUrl = `${apiUrl}/uploads/${fileKey}`;

  return { uploadUrl, fileUrl, key: fileKey };
}

/**
 * Menyimpan buffer file ke disk pada path yang dihitung dari key.
 *
 * @param {{ key: string, buffer: Buffer, mimeType: string }} params
 */
export async function saveFile({ key, buffer, mimeType }) {
  const absPath = path.join(UPLOAD_BASE_DIR, key.replace(/\//g, path.sep));
  const dir = path.dirname(absPath);
  ensureDir(dir);
  fs.writeFileSync(absPath, buffer);
}

/**
 * Menghasilkan URL download dari key.
 * Pada local storage, fileUrl sudah cukup — tidak ada TTL/presign.
 *
 * @param {{ key: string }} params
 * @returns {Promise<string>}
 */
export async function generateDownloadUrl({ key }) {
  const apiUrl = (process.env.API_URL || 'http://localhost:5000').replace(/\/+$/, '');
  return `${apiUrl}/uploads/${key}`;
}

/**
 * Menghapus file dari disk. Tidak melempar error jika file tidak ada
 * (konsisten dengan S3 implementation sebelumnya).
 *
 * @param {{ key: string }} params
 */
export async function deleteObject({ key }) {
  try {
    const absPath = path.join(UPLOAD_BASE_DIR, key.replace(/\//g, path.sep));
    if (fs.existsSync(absPath)) {
      fs.unlinkSync(absPath);
    }
    // Coba hapus folder taskId jika kosong
    const taskDir = path.dirname(absPath);
    try {
      const remaining = fs.readdirSync(taskDir);
      if (remaining.length === 0) {
        fs.rmdirSync(taskDir);
      }
    } catch {
      // Tidak apa-apa jika folder tidak bisa dihapus
    }
  } catch (err) {
    console.error('[storageService] Failed to delete local file (ignored):', err.message || err);
  }
}

/**
 * Mengekstrak object key dari fileUrl.
 * fileUrl format: <API_URL>/uploads/<key>
 *
 * @param {string} fileUrl
 * @returns {string|null}
 */
export function extractKeyFromFileUrl(fileUrl) {
  if (!fileUrl) return null;
  const marker = '/uploads/';
  const idx = fileUrl.indexOf(marker);
  if (idx === -1) return null;
  return fileUrl.slice(idx + marker.length);
}

/**
 * Mengembalikan path absolut folder uploads untuk digunakan di express.static.
 * @returns {string}
 */
export function getUploadBaseDir() {
  return UPLOAD_BASE_DIR;
}

/**
 * Saves a user avatar image to disk under uploads/avatars/
 * @param {{ userId: string, fileName: string, buffer: Buffer }} params
 * @returns {Promise<string>} avatarUrl
 */
export async function saveAvatar({ userId, fileName, buffer }) {
  const safeName = sanitizeFileName(fileName);
  const fileKey = `avatars/${userId}-${Date.now()}-${safeName}`;
  const absPath = path.join(UPLOAD_BASE_DIR, fileKey.replace(/\//g, path.sep));
  const dir = path.dirname(absPath);
  ensureDir(dir);
  fs.writeFileSync(absPath, buffer);

  const apiUrl = (process.env.API_URL || 'http://localhost:5000').replace(/\/+$/, '');
  return `${apiUrl}/uploads/${fileKey}`;
}

export default {
  generateUploadUrl,
  saveFile,
  generateDownloadUrl,
  deleteObject,
  extractKeyFromFileUrl,
  getUploadBaseDir,
  saveAvatar,
};
