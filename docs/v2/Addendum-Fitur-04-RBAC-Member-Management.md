# Addendum: PRD Fitur 04 — RBAC & Member Management

**Terkait:** PRD-Fitur-04-RBAC-Member-Management.md, PRD-Fitur-02-Project-Task-Kanban.md
**Status:** Draft keputusan — perlu direview sebelum implementasi
**Tanggal:** [ISI TANGGAL]

---

## A1. Definisi "Project Miliknya" untuk Role Project Manager

**Masalah:** RBAC di beberapa tempat (Fitur 02 §5 & §6.1, Fitur 04 §5) membatasi hak Project Manager ke "project miliknya", didefinisikan di Fitur 02 §6.1 sebagai "creator/member project ini". Ini ambigu: kalau seorang PM ditambahkan belakangan sebagai member ke project yang dibuat orang lain, apakah dia otomatis dapat privilege penuh PM (edit project, kelola kolom, tambah/hapus member project) hanya karena role org-nya `project_manager` dan kebetulan jadi member?

**Keputusan:** Ya, member-based — TIDAK menambah field baru (`managerId` terpisah). Definisi final: **user dengan role org `project_manager` yang statusnya `active` di `Project.memberIds` otomatis mendapat privilege penuh PM di project tersebut**, terlepas dari siapa `createdBy`-nya.

**Alasan:** Menambah pembedaan "PM yang mengelola" vs "member biasa berrole PM" menambah kompleksitas skema dan UI (perlu assign eksplisit "manager" per project) yang tidak sepadan untuk MVP dengan tim kecil — dalam praktiknya, kalau seseorang dengan role PM ditambahkan ke sebuah project, itu memang biasanya karena dia diminta ikut mengelola project tersebut. Kesederhanaan lebih diutamakan; pemisahan granular bisa ditambahkan di fase 2 jika ada kasus nyata "PM yang cuma boleh jadi member biasa di project tertentu" (kalau itu terjadi, sudah tercakup oleh rekomendasi Fitur 04 §2: custom/granular permission per user, fase 2+).

**Dampak implementasi:**
- Middleware `requireProjectAccess(minRole)` (Fitur 02 §6.1) langkah 4 disederhanakan menjadi: cek `OrganizationMember.role === 'project_manager'` DAN user ada di `Project.memberIds` dengan status aktif — tanpa perlu cek `createdBy` terpisah.
- Hapus referensi "creator/member" yang membingungkan di §6.1, ganti dengan definisi di atas.

---

## A2. Event SSE `member.removed` — Belum Terdefinisi

**Masalah:** PRD Fitur 05 (edge case 6.4, breakdown task #6) mengasumsikan ada event `member.removed` untuk memaksa disconnect SSE user yang di-remove dari project. Tapi tabel kontrak event lengkap di Fitur 05 §5 cuma mendaftarkan `member.joined`, tidak ada `member.removed`. PRD Fitur 04 sendiri juga tidak menyebut kewajiban emit SSE event sama sekali di flow manapun (§4.3 remove member, §4.4 remove dari project).

**Keputusan:** Tambahkan dua event baru ke kontrak SSE, dan wajibkan emit-nya di flow Fitur 04:

| Event | Trigger | Payload | Tujuan broadcast |
|---|---|---|---|
| `member.removed` | User di-remove dari **project tertentu** (Fitur 04 §4.4) ATAU dari **organisasi** (§4.3, yang otomatis remove dari semua project org) | `{ userId, projectId, eventId }` | Broadcast ke semua client yang subscribe project tsb (termasuk client milik user yang di-remove sendiri — tidak exclude actor di kasus ini, karena user yang di-remove justru HARUS menerima sinyal untuk force-disconnect) |
| `member.joined` *(sudah ada di §5, diperjelas di sini)* | User accept invitation (Fitur 04 §4.2) ATAU ditambahkan ke project (§4.4) | `{ userId, userName, orgId, projectId?, eventId }` | Broadcast ke project terkait (jika `projectId` ada) atau ke seluruh koneksi org (kalau baru join org, sebelum masuk project manapun) |

**Dampak implementasi:**
- Update Fitur 05 §5 (tabel kontrak event) — tambahkan baris `member.removed`, perjelas payload `member.joined` dengan `projectId` opsional.
- Update Fitur 04 §4.3 langkah (setelah b: hapus dari semua `Project.memberIds`) — tambahkan: *"e. Emit SSE event `member.removed` ke tiap project yang terdampak."*
- Update Fitur 04 §4.4 — tambahkan langkah emit `member.removed` / `member.joined` sesuai konteks.
- Backend perlu logic khusus: saat terima `member.removed` untuk dirinya sendiri, client `EventSource` di project itu WAJIB `es.close()` (bukan cuma update UI) — perjelas ini di React hook `useProjectStream` (Fitur 05 §4.4).

---

## A3. Follow-up

Setelah addendum ini disetujui, update:
- [ ] PRD-Fitur-02 §6.1 — sederhanakan definisi middleware sesuai A1
- [ ] PRD-Fitur-04 §4.3, §4.4 — tambah langkah emit SSE sesuai A2
- [ ] PRD-Fitur-05 §5 — tambah event `member.removed`, perjelas payload `member.joined`
- [ ] PRD-Fitur-05 §4.4 — tambah handling force-close saat terima `member.removed` untuk diri sendiri
