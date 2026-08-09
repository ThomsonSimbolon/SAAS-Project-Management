# PRD Fitur 03: Comment & Collaboration

**Parent PRD:** PRD-SaaS-Project-Management.md
**Depends on:** PRD-Fitur-01-Auth-Organization.md, PRD-Fitur-02-Project-Task-Kanban.md
**Versi:** 1.0
**Status:** Siap implementasi
**Fase:** MVP (Fase 1)

---

## 1. Ringkasan

Fitur kolaborasi di level task: komentar dengan mention, notifikasi in-app, dan attachment file. Ini yang bikin tool terasa "hidup" — tempat diskusi terjadi, bukan cuma papan status statis.

## 2. Scope

**In scope:**
- CRUD Comment pada Task
- Mention (@user) dalam comment → trigger notifikasi
- Notification center (in-app)
- Attachment file pada Task (upload, list, delete)

**Out of scope (fitur lain):**
- Realtime broadcast comment (kontrak event didefinisikan di sini, implementasi infra SSE detail → PRD Fitur 05)
- Email notification (dicatat sebagai future work fase 2 — MVP hanya in-app)
- Rich text formatting comment (MVP: plain text + auto-link mention, bukan WYSIWYG editor penuh)
- Comment threading/reply nested (MVP: flat list per task, urut chronological)

---

## 3. Data Model

```javascript
// Comment
{
  _id: ObjectId,
  taskId: ObjectId, ref: 'Task', required, index,
  projectId: ObjectId, ref: 'Project', required, index, // denormalized, buat query cepat + validasi akses
  authorId: ObjectId, ref: 'User', required,
  content: String, required, maxLength: 5000,
  mentionedUserIds: [ObjectId], ref: 'User', default: [], // extracted dari content saat create
  isEdited: Boolean, default: false,
  isDeleted: Boolean, default: false, // soft delete, konten diganti "[deleted]" saat ditampilkan
  createdAt: Date,
  updatedAt: Date
}
// Index: { taskId: 1, createdAt: 1 }

// Attachment
{
  _id: ObjectId,
  taskId: ObjectId, ref: 'Task', required, index,
  projectId: ObjectId, ref: 'Project', required, index,
  fileName: String, required,
  fileUrl: String, required, // URL di S3-compatible storage
  fileSizeBytes: Number, required,
  mimeType: String, required,
  uploadedBy: ObjectId, ref: 'User', required,
  createdAt: Date
}
// Index: { taskId: 1 }

// Notification
{
  _id: ObjectId,
  userId: ObjectId, ref: 'User', required, index, // penerima
  type: enum ['comment.mention', 'task.assigned', 'task.due_soon'], required,
  actorId: ObjectId, ref: 'User', required, // yang melakukan aksi
  payload: {
    taskId: ObjectId,
    taskTitle: String, // denormalized, biar notif tetap tampil walau task dihapus
    projectId: ObjectId,
    projectName: String,
    commentId: ObjectId, default: null,
    excerpt: String, default: null // potongan comment untuk preview
  },
  isRead: Boolean, default: false, index,
  createdAt: Date
}
// Index: { userId: 1, isRead: 1, createdAt: -1 }
```

---

## 4. User Flow Detail

### 4.1 Tulis Comment

```
1. User buka detail task → tab "Comments"
2. Ketik komentar di input box, bisa ketik "@" untuk trigger dropdown mention
   → dropdown menampilkan member project ini saja (bukan semua org member)
3. Submit → POST /api/tasks/:taskId/comments
4. Backend:
   a. Validasi user adalah member project (via task.projectId)
   b. Parse content, extract mentioned user (format: pola @[userId] tersimpan, ditampilkan sebagai @Nama)
   c. Simpan Comment
   d. Untuk tiap mentionedUserId (kecuali author sendiri) → buat Notification type 'comment.mention'
   e. Log ActivityLog (reuse dari PRD Fitur 02, action baru: bisa ditambahkan 'comment.created' jika perlu histori)
   f. Emit SSE event 'comment.created' ke client lain yang buka task ini
5. Comment muncul di list (optimistic update di frontend)
```

### 4.2 Edit / Delete Comment

```
1. User (HANYA author comment tsb, role apapun) klik "..." pada comment miliknya → Edit atau Delete
2. Edit: PATCH /api/comments/:commentId
   → update content, set isEdited: true, re-parse mention (jika mention berubah, notif baru dikirim hanya untuk mention yang BARU ditambahkan)
3. Delete: DELETE /api/comments/:commentId
   → soft delete (isDeleted: true), tampilan jadi "Comment ini telah dihapus" (bukan hilang total, supaya thread tidak bolong membingungkan)
4. Owner/Admin org JUGA bisa delete comment siapapun (moderasi) — tapi TIDAK bisa edit comment orang lain
```

### 4.3 Notifikasi

```
1. User dapat notifikasi baru → badge counter muncul di icon lonceng (top bar)
2. Klik icon → dropdown/panel list notifikasi terbaru (20 terakhir, sorted by createdAt desc)
3. Klik satu notifikasi → mark as read (PATCH) + navigate ke task terkait, scroll ke comment yang di-mention
4. Tombol "Mark all as read" → PATCH /api/notifications/mark-all-read
5. Polling atau SSE untuk update counter realtime (kontrak event: 'notification.created' — detail infra di PRD Fitur 05)
```

### 4.4 Upload Attachment

```
1. User di detail task → tab "Attachments" → drag-drop file atau klik "Upload"
2. Validasi client: max file size 10MB, tipe file diizinkan (gambar, pdf, docx, xlsx, zip — TIDAK exe/sh/bat demi keamanan)
3. Frontend request presigned URL → POST /api/tasks/:taskId/attachments/presign
   Body: { fileName, mimeType, fileSizeBytes }
4. Backend:
   a. Validasi ukuran & tipe file (validasi lagi di server, jangan percaya client)
   b. Cek quota storage organisasi belum melebihi planLimits.storageMb
   c. Generate presigned upload URL ke S3-compatible storage
5. Frontend upload file langsung ke storage pakai presigned URL (tidak lewat backend, hemat bandwidth server)
6. Setelah upload sukses → POST /api/tasks/:taskId/attachments/confirm
   Body: { fileName, fileUrl, fileSizeBytes, mimeType }
   → Backend simpan record Attachment, emit SSE 'attachment.added'
```

### 4.5 Hapus Attachment

```
1. User (uploader ATAU project_manager/admin/owner) klik delete pada attachment
2. DELETE /api/attachments/:attachmentId
3. Backend: hapus file dari storage + hapus record DB
```

---

## 5. RBAC untuk Fitur Ini

| Aksi | Owner | Admin | Project Manager | Member |
|---|---|---|---|---|
| Tulis comment | ✅ | ✅ | ✅ | ✅ (jika member project) |
| Edit comment | Hanya milik sendiri (semua role sama) |
| Delete comment milik sendiri | ✅ | ✅ | ✅ | ✅ |
| Delete comment orang lain (moderasi) | ✅ | ✅ | ❌ | ❌ |
| Upload attachment | ✅ | ✅ | ✅ | ✅ (jika member project) |
| Delete attachment | ✅ | ✅ | ✅ | Hanya milik sendiri |

---

## 6. Detail Teknis Penting

### 6.1 Parsing Mention
Format penyimpanan: content disimpan dengan token `@[userId:DisplayName]` (bukan raw text nama, supaya tidak ambigu kalau ada 2 user nama sama, dan supaya rename user tidak merusak histori comment lama — tampilkan `DisplayName` dari User record terkini saat render, token hanya untuk extract `mentionedUserIds`).

Regex extract saat submit: `/@\[([a-f0-9]{24}):[^\]]+\]/g` → ambil semua userId, validasi tiap ID adalah member project ini (abaikan yang bukan, jangan error keras).

### 6.2 Notifikasi Dedup
Jika user yang sama di-mention 2x dalam komentar yang sama (mis. typo lalu diketik ulang), buat notifikasi HANYA sekali per comment per user (dedup di level aplikasi sebelum insert, bukan unique index — karena user bisa re-mention di comment berbeda).

### 6.3 File Upload Security
- Validasi mimeType di server terhadap whitelist, JANGAN percaya extension file saja
- Presigned URL expire 5 menit (cukup untuk upload, cegah URL disalahgunakan)
- Scan virus/malware: **[KONFIRMASI]** — apakah perlu integrasi virus scanning (mis. ClamAV) di MVP, atau ditunda ke fase berikutnya? (rekomendasi: tunda, risiko rendah untuk MVP dengan user terbatas, tapi WAJIB ada sebelum buka pendaftaran publik luas)

### 6.4 Kontrak SSE Event (detail infra di PRD Fitur 05)
```
- comment.created     { commentId, taskId, authorId, eventId }
- comment.updated     { commentId, taskId, eventId }
- comment.deleted     { commentId, taskId, eventId }
- attachment.added    { attachmentId, taskId, eventId }
- attachment.removed  { attachmentId, taskId, eventId }
- notification.created { notificationId, userId, eventId }  // dikirim khusus ke stream milik userId tsb, bukan broadcast project
```

---

## 7. Edge Cases & Error Handling

| # | Skenario | Behavior |
|---|---|---|
| 7.1 | Mention user yang bukan member project | Diabaikan saat extract (tidak dianggap mention valid, tidak dapat notifikasi) — tapi tetap tampil sebagai teks biasa di comment |
| 7.2 | User yang di-mention kemudian di-remove dari project/org | Notifikasi lama tetap ada di riwayat (denormalized data), tapi klik notif ke task yang sudah tidak bisa diakses → tampilkan pesan "Anda tidak lagi punya akses ke task ini" |
| 7.3 | Edit comment menghapus mention yang sudah ada | Notifikasi yang sudah terkirim TIDAK dihapus (histori tetap ada), hanya tidak ada notif baru |
| 7.4 | Upload file melebihi quota storage organisasi | 403 `{ error: "STORAGE_QUOTA_EXCEEDED" }`, tampilkan sisa kuota + CTA upgrade plan |
| 7.5 | Upload file dengan tipe berbahaya (.exe, .sh, .bat) | 400 ditolak di validasi server, pesan jelas tipe file tidak diizinkan |
| 7.6 | Comment sangat panjang (>5000 karakter) | 400 validasi, tampilkan counter karakter di UI sebelum submit supaya user tahu duluan |
| 7.7 | Race: 2 comment masuk bersamaan dari 2 user berbeda | Tidak ada konflik (masing-masing insert independen), urutan ditentukan `createdAt`, SSE broadcast keduanya ke semua client |
| 7.8 | Attachment/comment coba diakses via API untuk task di project yang user tidak punya akses | 403 — validasi `task.projectId` membership di setiap request |
| 7.9 | Delete task yang masih punya comment/attachment | Task archive = soft delete, comment/attachment TETAP ada di DB (tidak cascade delete), tapi tidak accessible dari UI karena task-nya archived |

---

## 8. API Contract

```
GET /api/tasks/:taskId/comments
200: { comments: [...] }  // termasuk yang isDeleted (tampil sebagai "[deleted]"), sorted createdAt asc

POST /api/tasks/:taskId/comments
Body: { content }  // content sudah include token @[userId:Name] dari frontend
201: { comment }
403: { error: "NOT_PROJECT_MEMBER" }

PATCH /api/comments/:commentId
Body: { content }
200: { comment }
403: { error: "NOT_COMMENT_AUTHOR" }

DELETE /api/comments/:commentId
200: { success: true }
403: { error: "FORBIDDEN" }  // bukan author dan bukan admin/owner

GET /api/notifications?isRead=&limit=20
200: { notifications: [...], unreadCount }

PATCH /api/notifications/:id/read
200: { success: true }

PATCH /api/notifications/mark-all-read
200: { success: true, count }

POST /api/tasks/:taskId/attachments/presign
Body: { fileName, mimeType, fileSizeBytes }
200: { uploadUrl, fileUrl }
400: { error: "FILE_TYPE_NOT_ALLOWED" }
403: { error: "STORAGE_QUOTA_EXCEEDED", quotaMb, usedMb }

POST /api/tasks/:taskId/attachments/confirm
Body: { fileName, fileUrl, fileSizeBytes, mimeType }
201: { attachment }

DELETE /api/attachments/:attachmentId
200: { success: true }
403: { error: "FORBIDDEN" }
```

---

## 9. Acceptance Criteria

- [ ] Mention @user dalam comment memicu notifikasi hanya untuk user yang valid (member project)
- [ ] Comment yang dihapus tampil sebagai placeholder "[deleted]", bukan hilang dari urutan thread
- [ ] User hanya bisa edit comment miliknya sendiri, tapi owner/admin bisa hapus comment siapapun
- [ ] Upload attachment ditolak jika melebihi quota storage organisasi, dengan pesan jelas sisa kuota
- [ ] Upload attachment ditolak untuk tipe file berbahaya (whitelist mimeType di server)
- [ ] Notification center menampilkan unread count yang akurat dan update real-time saat ada mention baru
- [ ] Semua akses comment/attachment tervalidasi terhadap project membership, bukan hanya tampil/sembunyi di UI
- [ ] Rename user tidak merusak histori comment lama (mention tetap merujuk ke user yang benar via userId)

---

## 10. Non-Functional Notes

- Index wajib: `Comment.{taskId,createdAt}`, `Notification.{userId,isRead,createdAt}`, `Attachment.{taskId}`
- File storage: pakai presigned URL pattern (upload langsung ke S3-compatible, bukan proxy lewat backend) — hemat resource server dan lebih scalable
- Pagination notification: cukup limit 20 + "load more", tidak perlu `PaginationCache<T>` penuh karena volume per user relatif kecil
- **[KONFIRMASI]** Virus scanning attachment — MVP tunda atau wajib dari awal? (lihat 6.3)

---

*Breakdown task untuk Claude Code (single-task per instruksi + verifikasi ls/cat):*
1. *Schema Comment, Attachment, Notification*
2. *Endpoint CRUD comment + mention parsing & extraction*
3. *Endpoint notification (list, mark read, mark all read)*
4. *Integrasi S3-compatible storage + presigned URL flow*
5. *Endpoint attachment (presign, confirm, delete) + quota check*
6. *Middleware validasi project membership untuk comment/attachment*
7. *Integrasi SSE event emit (setelah PRD Fitur 05 selesai)*
