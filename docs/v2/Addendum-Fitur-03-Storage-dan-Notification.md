# Addendum: PRD Fitur 03 — Storage Tracking & Notification Types

**Terkait:** PRD-Fitur-03-Comment-Collaboration.md, PRD-Fitur-01-Auth-Organization.md
**Status:** Draft keputusan — perlu direview sebelum implementasi
**Tanggal:** [ISI TANGGAL]

---

## A1. Storage Backend — Local Disk (bukan S3-compatible)

**Masalah:** PRD Fitur 03 §4.4, §6.4, dan §10 seluruhnya didesain di sekitar pola **presigned URL ke S3-compatible storage** (upload langsung dari browser ke storage, tidak lewat backend). Implementasi aktual menggunakan **local disk di server backend**, jadi pola presigned URL tidak berlaku — flow upload perlu didesain ulang, bukan cuma diganti nama variabel.

**Keputusan:** Upload file lewat backend (multipart form-data), bukan presigned URL. Flow baru:

```
1. Frontend validasi client: max file size 10MB, whitelist tipe file (sama seperti §4.4 poin 2)
2. Frontend kirim file langsung → POST /api/tasks/:taskId/attachments (multipart/form-data)
   Body: file (binary) + field lain jika perlu
3. Backend:
   a. Validasi user adalah member project (via task.projectId)
   b. Validasi ulang di server: file size, mimeType terhadap whitelist (JANGAN percaya client)
   c. Cek quota storage organisasi belum melebihi planLimits.storageMb (lihat A2)
   d. Simpan file ke disk lokal dengan nama unik (mis. `{uuid}-{originalFileName}`, JANGAN pakai originalFileName mentah untuk mencegah path traversal / overwrite)
      → path fisik: `/storage/uploads/{orgId}/{taskId}/{uuid}-{fileName}` (partisi per org+task memudahkan cleanup & quota audit manual)
   e. Simpan record Attachment dengan fileUrl = path relatif yang di-serve lewat endpoint terproteksi (lihat di bawah), BUKAN path absolut di disk
   f. Emit SSE 'attachment.added'
4. Return attachment record (fileUrl dipakai frontend untuk render/link download)
```

**Serving file (download/preview):** JANGAN serve folder upload sebagai static public folder (`express.static`) langsung — itu artinya siapapun yang tahu/tebak URL bisa akses file tanpa autentikasi, padahal attachment terikat ke project yang RBAC-nya sudah didefinisikan ketat di PRD ini. Sebagai gantinya:

```
GET /api/attachments/:attachmentId/download
→ Backend: validasi auth + validasi user adalah member project (task.projectId), baru stream file dari disk sebagai response
```

**Dampak pada bagian PRD lain:**
- §4.4 (Upload Attachment) — ganti seluruh flow presigned URL dengan flow multipart di atas. Hapus endpoint `presign` dan `confirm`, ganti jadi satu endpoint `POST /api/tasks/:taskId/attachments`.
- §6.3 (File Upload Security) — poin "Presigned URL expire 5 menit" tidak relevan lagi, hapus. Poin validasi mimeType server-side tetap berlaku.
- §8 (API Contract) — update endpoint attachment sesuai flow baru (lihat A3 di bawah untuk daftar lengkap).
- §10 (Non-Functional Notes) — ganti "File storage: pakai presigned URL pattern..." dengan catatan local disk + kebutuhan backup/disk monitoring (lihat di bawah).

**Konsekuensi operasional yang perlu disadari (local disk vs S3-compatible):**
- **Tidak scalable ke multi-instance** — kalau nanti backend di-deploy lebih dari 1 instance (load balanced), file yang diupload ke instance A tidak otomatis terlihat oleh instance B. Ini technical debt yang sama sifatnya dengan keputusan in-memory `ConnectionManager` di PRD Fitur 05 §9 — dicatat sebagai keputusan sadar: **single-instance dulu, migrasi ke object storage (S3-compatible) saat perlu scale**.
- **Backup jadi tanggung jawab manual** — tidak ada redundancy bawaan seperti S3. Perlu strategi backup berkala untuk folder upload (rsync ke storage terpisah, atau snapshot volume) — WAJIB ada sebelum production, disk lokal yang corrupt/hilang = data attachment hilang permanen.
- **Kapasitas disk server jadi hard limit tambahan** — di luar `planLimits.storageMb` per-org, ada batas fisik disk server yang menampung SEMUA org sekaligus. Perlu monitoring disk usage server (bukan cuma per-org quota) supaya tidak kehabisan ruang tiba-tiba.

---

## A2. Storage Quota Tracking untuk Attachment

**Masalah:** `Organization.planLimits.storageMb` adalah limit, tapi tidak ada field yang menyimpan *usage* saat ini. `Attachment` juga tidak punya `orgId` langsung — hitung total pemakaian harus join lewat `Project`, jadi aggregate query yang berat setiap kali ada upload. Delete attachment (§4.5) juga tidak menyebut update counter apapun. (Catatan: poin ini berlaku sama baik pakai local disk maupun S3-compatible — quota dihitung dari `fileSizeBytes` yang tercatat di DB, bukan dari storage backend-nya.)

**Keputusan:**
1. Tambahkan field `orgId: ObjectId, ref: 'Organization', required, index` ke schema `Attachment` (denormalized, konsisten dengan pola `Comment.projectId` yang sudah ada).
2. Tambahkan field `storageUsedMb: Number, default: 0` ke schema `Organization`.
3. Update `storageUsedMb` secara incremental (bukan aggregate query) di dua titik:
   - Saat upload attachment sukses (lihat flow A1 langkah 3d–3e) → `storageUsedMb += fileSizeBytes / (1024*1024)`
   - Saat `DELETE /api/attachments/:attachmentId` sukses (termasuk hapus file fisik dari disk) → `storageUsedMb -= fileSizeBytes / (1024*1024)`
4. Cek quota di flow A1 langkah 3c menjadi: `organization.storageUsedMb + newFileSizeMb <= organization.planLimits.storageMb`.

**Alasan:** Aggregate query (`SUM(fileSizeBytes)` lewat join ke semua task di semua project org) setiap kali ada upload tidak scalable dan rawan race condition kalau ada upload concurrent. Counter incremental jauh lebih murah, dengan trade-off harus dijaga konsistensinya.

**Catatan risiko:** Counter incremental bisa drift dari nilai sebenarnya kalau ada partial failure (misal file tersimpan di disk tapi insert record `Attachment` gagal, atau sebaliknya). Mitigasi: pastikan urutan operasi adalah simpan-file-fisik dulu → baru insert record + update counter dalam 1 transaction (Mongoose session) — kalau transaction gagal setelah file fisik tersimpan, file jadi orphan tapi tidak dihitung ke quota (lebih aman daripada sebaliknya). Untuk MVP awal, job reconciliation periodik (recompute dari aggregate `fileSizeBytes`, bandingkan dengan counter, dan cleanup file orphan di disk) bisa didaftarkan sebagai future work jika drift jadi masalah nyata.

---

## A3. Notification Type `task.assigned` dan `task.due_soon` — Scope MVP atau Fase 2?

**Masalah:** Schema `Notification.type` enum sudah mencantumkan `task.assigned` dan `task.due_soon`, tapi tidak ada user flow yang menjelaskan trigger-nya. `task.due_soon` khususnya butuh scheduled job (cron) yang belum disebut di infra manapun.

**Keputusan:**
- `task.assigned` **masuk scope MVP**. Trigger: setiap kali `assigneeIds` pada task bertambah user baru (baik saat create task maupun update), buat `Notification` type `task.assigned` untuk tiap user yang baru ditambahkan (kecuali actor menambahkan dirinya sendiri). Ini konsisten dengan pola `comment.mention` yang sudah terdefinisi baik di §4.1.
- `task.due_soon` **didrop dari MVP**, dipindah ke future work fase 2 (butuh scheduled job / cron infra yang belum ada di PRD manapun — di luar scope "SSE + REST API sinkron" yang jadi arsitektur MVP saat ini).

**Dampak implementasi:**
- Tambahkan flow singkat di Fitur 02 §4.3 (Create Task) dan §4.5 (Edit Task): saat `assigneeIds` bertambah, emit `Notification` type `task.assigned` — mirror pola mention di Fitur 03 §4.1.
- Hapus `task.due_soon` dari enum `Notification.type` di Fitur 03 §3 (atau beri komentar `// fase 2, belum diimplementasi`) supaya tidak membingungkan saat implementasi skema.

---

## A4. Follow-up

Setelah addendum ini disetujui, update:
- [ ] PRD-Fitur-03 §4.4 — ganti seluruh flow presigned URL dengan flow upload multipart lewat backend (A1)
- [ ] PRD-Fitur-03 §6.3 — hapus poin presigned URL expire, sesuaikan dengan security notes local disk
- [ ] PRD-Fitur-03 §8 (API Contract) — ganti endpoint `presign` + `confirm` menjadi 1 endpoint `POST /api/tasks/:taskId/attachments`, tambah endpoint `GET /api/attachments/:attachmentId/download`
- [ ] PRD-Fitur-03 §10 — ganti catatan storage jadi local disk + kebutuhan backup & disk monitoring
- [ ] PRD-Fitur-03 §3 — tambah `orgId` ke `Attachment`, tambah `storageUsedMb` ke `Organization` (skema ini didefinisikan di Fitur 01, jadi PRD Fitur 01 §3 juga perlu disentuh)
- [ ] PRD-Fitur-02 §4.3, §4.5 — tambah trigger notifikasi `task.assigned`
- [ ] PRD-Fitur-03 §3 — hapus atau beri catatan pada `task.due_soon` di enum
- [ ] Parent PRD / deployment notes — catat keputusan single-instance local disk sebagai technical debt sadar (konsisten dengan keputusan in-memory SSE di Fitur 05), plus rencana strategi backup
