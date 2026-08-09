# PRD: SaaS Project Management Platform

**Versi:** 1.1
**Tanggal:** 8 Agustus 2026
**Status:** Keputusan kunci sudah dikunci — siap breakdown ke PRD per-fitur

> Perubahan v1.1: 5 keputusan besar (model bisnis, payment gateway, mobile timing, stack, custom domain) sudah dikunci. Bagian Design Guidelines ditambahkan. Dokumen ini jadi acuan (source of truth) untuk breakdown PRD per-fitur.

---

## 1. Latar Belakang & Tujuan

### 1.1 Problem Statement
Tim kecil-menengah (5–50 orang) sering menggunakan kombinasi tools terpisah (chat, spreadsheet, dokumen) untuk mengelola project, menyebabkan informasi tersebar, status kerja tidak transparan, dan sulit melacak progress terhadap deadline.

### 1.2 Tujuan Produk
Membangun platform manajemen proyek berbasis web yang **fully responsive** (nyaman dipakai di desktop maupun browser mobile) yang memungkinkan tim membuat project, memecah pekerjaan jadi task, melacak progress secara real-time, dan berkolaborasi dalam satu tempat.

### 1.3 Target Pengguna
- **Primary:** Tim software/kreatif kecil-menengah (startup, agency, in-house IT team)
- **Personas:**
  - **Admin/Owner** — mengatur workspace, billing, anggota tim
  - **Project Manager** — membuat project, mengatur task, memantau progress
  - **Member/Contributor** — mengerjakan task, update status, komentar
  - **Viewer/Client** *(opsional, fase 2)* — read-only akses ke progress project tertentu

### 1.4 Goals & Non-Goals

**Goals (MVP):**
- Multi-tenant workspace (SaaS, per-organisasi)
- Manajemen project & task dengan board (Kanban) dan list view
- Kolaborasi: komentar, mention, notifikasi real-time
- Role-based access control (RBAC)
- Dashboard progress per project

**Non-Goals (di luar scope MVP):**
- Time tracking & invoicing
- Gantt chart / resource planning kompleks
- Integrasi pihak ketiga (Slack, GitHub, dst.) — fase 3+
- White-label / custom branding per tenant

---

## 2. Tech Stack ✅ **Terkunci**

**Keputusan:** Tetap pakai stack Node.js/Express/MongoDB/React — konsisten dengan AIRA Dashboard, memanfaatkan sistem 12-agent Claude Code, konvensi SSE, dan `PaginationCache` hook yang sudah battle-tested. Eksplorasi .NET ditunda, tidak dipakai untuk produk ini agar delivery cepat.

| Layer | Teknologi |
|---|---|
| Backend | Node.js + Express |
| Database | MongoDB + Mongoose |
| Real-time | Server-Sent Events (SSE) — konsisten dengan pola `<fitur>.<aksi>` yang sudah kamu pakai |
| Frontend Web | ReactJS (fully responsive — desktop, tablet, mobile browser; tidak ada aplikasi native terpisah) |
| Auth | JWT (access + refresh token) |
| File storage | S3-compatible (mis. Cloudflare R2 / AWS S3) |
| Cache | In-memory cache per instance (mengikuti keputusan arsitektur AIRA — single instance, bukan Redis) di MVP; Redis dipertimbangkan saat scale multi-instance |
| Deployment | Docker + VPS / cloud (Railway, Render, atau setara) |

---

## 3. Model Multi-Tenancy & RBAC

### 3.1 Struktur Data Inti (Entity Relationship — ringkas)

```
Organization (tenant)
 └── Workspace (opsional: 1 org bisa multi-workspace)
      └── Project
           └── Board (Kanban) ── Column (status) ── Task
                                                       ├── Subtask
                                                       ├── Comment
                                                       ├── Attachment
                                                       └── ActivityLog
 └── User (member of Organization, dengan Role)
 └── Invitation
 └── Subscription/Plan (billing)
```

### 3.2 Role & Permission (RBAC)

| Role | Scope | Permission Utama |
|---|---|---|
| **Owner** | Organization | Full access, billing, hapus org |
| **Admin** | Organization | Kelola member, kelola semua project |
| **Project Manager** | Project | CRUD project miliknya, atur task, atur member project |
| **Member** | Project | CRUD task yang di-assign, komentar, update status |
| **Viewer** *(fase 2)* | Project | Read-only |

**Keputusan:** 4 role di atas cukup untuk MVP. Custom/granular permission ditunda ke fase 2+ jika ada demand nyata dari user.

---

## 4. Fitur & User Flow

### 4.1 Flow Onboarding (User Baru)

```
1. Landing page → klik "Sign Up"
2. Isi form (nama, email, password) atau OAuth (Google)
3. Verifikasi email (link/OTP)
4. Buat Organization pertama (nama org, slug/subdomain opsional)
5. Wizard singkat: "Buat project pertama" (nama, template: Kanban kosong / Scrum sederhana)
6. Redirect ke Dashboard project
7. (Opsional) Prompt invite anggota tim via email
```

### 4.2 Flow Invite Anggota Tim

```
1. Admin/Owner buka Settings → Members → Invite
2. Input email + pilih role
3. Sistem kirim email invitation (link berisi token, expired 7 hari)
4. Penerima klik link:
   a. Jika belum punya akun → redirect ke Sign Up dengan email prefilled
   b. Jika sudah punya akun → langsung diarahkan accept invite (login dulu jika perlu)
5. Setelah accept → user masuk jadi member Organization dengan role yang ditentukan
6. Notifikasi ke Admin bahwa invite diterima
```

### 4.3 Flow Membuat Project & Task

```
1. Dashboard → "New Project"
2. Isi: nama project, deskripsi, deadline (opsional), pilih member awal
3. Sistem otomatis buat default board dengan kolom: To Do / In Progress / Review / Done
4. User buka project → klik "Add Task"
5. Isi: judul, deskripsi, assignee, due date, priority, label
6. Task muncul di kolom "To Do"
7. Drag-and-drop task antar kolom → update status → trigger SSE event ke semua member yang sedang buka project (real-time sync)
8. Klik task → detail panel: komentar, attachment, subtask, activity log
```

### 4.4 Flow Kolaborasi (Comment & Mention)

```
1. User buka detail task → tab "Comments"
2. Tulis komentar, bisa @mention anggota lain
3. Submit → simpan ke DB, broadcast via SSE ke user yang sedang lihat task ini
4. User yang di-mention dapat notifikasi (in-app + email opsional)
5. Notifikasi center menampilkan history, bisa mark as read
```

### 4.5 Flow Dashboard & Reporting (MVP sederhana)

```
1. Dashboard organisasi: ringkasan semua project (progress %, task overdue, task selesai minggu ini)
2. Dashboard per project: burndown sederhana (jumlah task per status dari waktu ke waktu), daftar task overdue, aktivitas terbaru
3. Filter task: by assignee, by priority, by due date, by label
```

### 4.6 Flow Billing/Subscription (jika SaaS berbayar) **[KONFIRMASI]**

```
1. Organization baru otomatis masuk "Free Trial" (14 hari) atau "Free Tier" terbatas (mis. max 3 project, 5 member)
2. Saat limit tercapai / trial habis → prompt upgrade
3. Owner buka Settings → Billing → pilih plan (Starter/Pro/Business)
4. Integrasi payment gateway (Midtrans/Xendit untuk lokal, atau Stripe untuk global) **[KONFIRMASI mana yang dipakai]**
5. Setelah bayar → plan aktif, limit ter-update
6. Reminder invoice, auto-downgrade jika payment gagal setelah grace period
```

---

## 5. Data Model (Mongoose Schema — ringkas)

```
Organization {
  _id, name, slug, ownerId, plan, planLimits, createdAt
}

User {
  _id, name, email, passwordHash, avatarUrl, createdAt
}

OrganizationMember {
  _id, orgId, userId, role, status (active/invited), invitedAt, joinedAt
}

Project {
  _id, orgId, name, description, status, deadline, createdBy, memberIds[], createdAt
}

Board {
  _id, projectId, columns: [{ id, name, order }]
}

Task {
  _id, projectId, boardId, columnId, title, description,
  assigneeIds[], priority, labels[], dueDate, status,
  order, createdBy, createdAt, updatedAt
}

Comment {
  _id, taskId, authorId, content, mentions[], createdAt
}

Attachment {
  _id, taskId, fileUrl, fileName, uploadedBy, createdAt
}

ActivityLog {
  _id, projectId, taskId, actorId, action, meta, createdAt
}

Notification {
  _id, userId, type, payload, isRead, createdAt
}
```

---

## 6. API Endpoints (ringkas, mengikuti pola REST + SSE ala AIRA)

```
Auth
POST   /api/auth/register
POST   /api/auth/login
POST   /api/auth/refresh
POST   /api/auth/logout

Organization
POST   /api/organizations
GET    /api/organizations/:orgId
PATCH  /api/organizations/:orgId
POST   /api/organizations/:orgId/invite
POST   /api/organizations/invite/:token/accept

Project
GET    /api/projects?orgId=
POST   /api/projects
GET    /api/projects/:projectId
PATCH  /api/projects/:projectId
DELETE /api/projects/:projectId

Task
GET    /api/projects/:projectId/tasks
POST   /api/projects/:projectId/tasks
PATCH  /api/tasks/:taskId
DELETE /api/tasks/:taskId
PATCH  /api/tasks/:taskId/move   (drag-drop antar kolom)

Comment
GET    /api/tasks/:taskId/comments
POST   /api/tasks/:taskId/comments

Realtime (SSE) — mengikuti konvensi <fitur>.<aksi>
GET    /api/projects/:projectId/stream?role=<role>
  events: task.created, task.updated, task.moved, comment.created, member.joined

Notification
GET    /api/notifications
PATCH  /api/notifications/:id/read
```

---

## 7. Non-Functional Requirements

- **Security:** password hashing (bcrypt/argon2), JWT rotation, rate limiting pada auth endpoint, validasi role di setiap endpoint sebelum akses data (multi-tenant isolation — pastikan query selalu di-scope by `orgId`)
- **Performance:** list task/project pakai pagination (bisa reuse pattern `PaginationCache<T>` yang sudah kamu bangun di AIRA), index MongoDB pada `orgId`, `projectId`, `assigneeIds`
- **Realtime:** SSE dengan heartbeat 30 detik, dedup event pakai `eventId` UUID — sama seperti konvensi AIRA
- **Scalability:** single-instance dengan in-memory cache untuk MVP; desain schema agar mudah migrasi ke Redis/multi-instance nanti
- **Availability target:** 99% (MVP, belum perlu HA kompleks)

---

## 8. Roadmap Fase Implementasi

| Fase | Fitur | Estimasi |
|---|---|---|
| **Fase 1 — MVP** | Auth, Organization, Project, Task (Kanban board), Comment, RBAC dasar (Owner/Admin/Member) | 4–6 minggu |
| **Fase 2** | Notifikasi real-time (SSE), Invite flow, Dashboard/reporting sederhana, Viewer role | 2–3 minggu |
| **Fase 3** | Billing/subscription, Attachment/file upload, polish responsive mobile web | 2–3 minggu |
| **Fase 4** | Integrasi eksternal (Slack/GitHub), Gantt/timeline view, Custom fields | TBD |

---

## 9. Success Metrics

- Activation: % organisasi baru yang membuat ≥1 project dalam 24 jam pertama
- Retention: % organisasi aktif (≥1 task update) setelah 30 hari
- Engagement: rata-rata task diselesaikan per user per minggu
- (Jika berbayar) Conversion rate free trial → paid

---

## 10. Model Bisnis & Payment ✅ **Terkunci**

**Model bisnis:** Free Tier terlebih dahulu (bukan trial berbayar wajib). Tujuannya validasi produk dan kumpulkan feedback nyata sebelum monetisasi.

| Plan | Limit |
|---|---|
| Free | Max 3 project, 5 member, 1 workspace, storage 500MB |
| Pro *(fase 3)* | Unlimited project, unlimited member, storage lebih besar, harga TBD setelah ada traksi |

**Payment gateway:** **Midtrans** — dipilih karena target awal user lokal Indonesia, mendukung QRIS/transfer bank/e-wallet. Integrasi baru dikerjakan di **Fase 3**, tidak menghambat MVP.

Ringkasan flow billing (lihat juga 4.6):
```
Free tier default → limit tercapai / mau upgrade →
Owner buka Settings → Billing → pilih plan →
Redirect ke Midtrans Snap → bayar → webhook Midtrans update status →
Plan aktif, planLimits di-update di Organization
```

---

## 11. Design Guidelines

Referensi visual: clean, minimalis, ala **Linear / Notion / Height** — bukan dashboard admin generic bawaan template.

**Prinsip:**
- **Whitespace lega**, hindari UI padat/berdesakan
- **Sidebar navigasi kiri** (persistent) untuk switch project/workspace, **top bar** untuk aksi kontekstual (search, notifikasi, avatar)
- **Kanban card minimalis**: judul, avatar assignee (max 2–3 + counter), badge priority/label warna solid (bukan gradient rame), due date kecil di pojok
- **Tipografi:** 1 font family modern (mis. Inter / Geist), max 2 ukuran heading + 1 body, hierarchy jelas
- **Warna:** palet netral (abu-abu/putih) sebagai basis, 1 warna aksen brand untuk CTA/highlight, warna status (hijau=done, kuning=in progress, merah=overdue) konsisten di semua tempat
- **Dark mode:** disiapkan dari awal di design token (bukan ditempel belakangan) — lebih murah dilakukan di awal daripada retrofit
- **Micro-interaction:** transisi halus saat drag-drop task, skeleton loading (bukan spinner polos) saat fetch data, toast notification untuk aksi (task created, comment added, dst.)
- **Empty states:** tiap list/board kosong punya ilustrasi + CTA jelas ("Belum ada task, klik + untuk mulai"), bukan halaman kosong membingungkan
- **Konsistensi komponen:** semua button/input/modal pakai 1 design system — rekomendasi adopsi **shadcn/ui** sebagai basis lalu kustomisasi token warna/radius agar tidak terlihat "template default"
- **Responsive (wajib, bukan opsional):** dirancang mobile-first di level CSS. Sidebar desktop → collapse jadi bottom nav atau hamburger drawer di mobile. Kanban board di mobile: scroll horizontal antar kolom, satu kolom penuh layar per swipe (bukan kolom dipaksa kecil-kecil). Modal detail task di desktop → full-screen sheet di mobile. Semua breakpoint pakai standar Tailwind (`sm`, `md`, `lg`, `xl`), ditest minimal di 3 ukuran: mobile (375px), tablet (768px), desktop (1280px)

**Catatan implementasi:** saat masuk fase coding React, gunakan skill `frontend-design` untuk memastikan hasil UI tidak generic dan konsisten dengan prinsip di atas.

---

## 12. Ringkasan Keputusan Terkunci

| # | Keputusan | Pilihan Final |
|---|---|---|
| 1 | Model bisnis | Free tier dulu, billing masuk fase 3 |
| 2 | Payment gateway | Midtrans |
| 3 | Mobile | Tidak ada app native — web fully responsive |
| 4 | Tech stack | Node.js/Express/MongoDB/React (tetap) |
| 5 | Custom domain | Tidak ada di MVP |

---

## 13. Daftar Dokumen PRD Per-Fitur (Fase 1 — MVP, lengkap)

Semua dokumen di bawah levelnya **execution-ready**: schema, user flow, RBAC, edge case, API contract, acceptance criteria, breakdown task untuk Claude Code.

| File | Isi | Depends on |
|---|---|---|
| `PRD-Fitur-01-Auth-Organization.md` | Register, login, verifikasi email, forgot password, create organization | — |
| `PRD-Fitur-02-Project-Task-Kanban.md` | CRUD project, board, kolom, task, drag-drop, fractional indexing | Fitur 01 |
| `PRD-Fitur-03-Comment-Collaboration.md` | Comment, mention, notifikasi in-app, attachment | Fitur 01, 02 |
| `PRD-Fitur-04-RBAC-Member-Management.md` | Invite member, kelola role, kelola member per project, transfer ownership | Fitur 01, 02 |
| `PRD-Fitur-05-Realtime-SSE.md` | Infra SSE bersama yang dipakai Fitur 02, 03, 04 untuk realtime sync | Fitur 01–04 |

**Urutan implementasi yang disarankan:** 01 → 02 → 04 → 03 → 05 (RBAC/member sebelum comment, karena mention butuh daftar member project; realtime paling akhir karena dia "menyambungkan" event dari semua fitur lain — tapi kontrak event sudah didefinisikan dari awal di tiap PRD supaya integrasinya tinggal pasang, bukan desain ulang).

**Yang masih belum dibuat (di luar Fase 1, untuk referensi roadmap):** Dashboard/reporting, Billing/Midtrans integration (Fase 3), Integrasi eksternal (Fase 4).

---

*Dokumen ini adalah source of truth untuk seluruh scope MVP. Kelima PRD fitur di atas siap dipakai sebagai instruksi bertahap ke Claude Code — jalankan satu-satu sesuai urutan yang disarankan, dengan verifikasi (`ls`/`cat`) di tiap task sesuai workflow yang biasa dipakai.*
