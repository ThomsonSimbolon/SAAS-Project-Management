# PRD Fitur 02: Project & Task (Kanban Board)

**Parent PRD:** PRD-SaaS-Project-Management.md
**Depends on:** PRD-Fitur-01-Auth-Organization.md (butuh User, Organization, OrganizationMember, auth middleware)
**Versi:** 1.0
**Status:** Siap implementasi
**Fase:** MVP (Fase 1)

---

## 1. Ringkasan

Fitur inti produk: user membuat Project di dalam Organization, tiap Project punya Board dengan kolom (default: To Do / In Progress / Review / Done), dan Task yang bisa di-drag-drop antar kolom. Ini fondasi value utama — tanpa ini produk belum bisa dipakai sama sekali.

## 2. Scope

**In scope:**
- CRUD Project
- Board dengan kolom default + custom kolom (rename, reorder, tambah/hapus)
- CRUD Task, drag-drop antar kolom & reorder dalam kolom
- Assignee, priority, due date, label pada task
- Enforce plan limit (`maxProjects` dari Organization)

**Out of scope (fitur lain):**
- Comment & Attachment (PRD Fitur 03)
- Realtime sync via SSE (dicatat di sini sebagai kontrak event, implementasi detail SSE infra ada di PRD Fitur 05 — Realtime)
- Subtask (fase 2, dicatat sebagai future work)
- Dashboard/reporting (PRD terpisah)

---

## 3. Data Model

```javascript
// Project
{
  _id: ObjectId,
  orgId: ObjectId, ref: 'Organization', required, index,
  name: String, required, maxLength: 100,
  description: String, default: '',
  status: enum ['active', 'archived'], default: 'active',
  deadline: Date, default: null,
  memberIds: [ObjectId], ref: 'User', default: [], // subset of org members with access
  createdBy: ObjectId, ref: 'User', required,
  createdAt: Date,
  updatedAt: Date
}
// Index: { orgId: 1, status: 1 }

// Board
{
  _id: ObjectId,
  projectId: ObjectId, ref: 'Project', required, unique, index, // 1 project = 1 board di MVP
  columns: [
    {
      _id: ObjectId,
      name: String, required, maxLength: 40,
      order: Number, required,
      isDefault: Boolean, default: false // kolom default tidak bisa dihapus, hanya di-rename
    }
  ],
  createdAt: Date,
  updatedAt: Date
}

// Task
{
  _id: ObjectId,
  projectId: ObjectId, ref: 'Project', required, index,
  boardId: ObjectId, ref: 'Board', required,
  columnId: ObjectId, required, index, // reference ke Board.columns._id
  title: String, required, maxLength: 200,
  description: String, default: '',
  assigneeIds: [ObjectId], ref: 'User', default: [],
  priority: enum ['low', 'medium', 'high', 'urgent'], default: 'medium',
  labels: [String], default: [], // MVP: free-text label, bukan entity terpisah
  dueDate: Date, default: null,
  order: Number, required, // posisi dalam kolom, pakai fractional index (lihat 6.2)
  isArchived: Boolean, default: false, // soft-delete
  createdBy: ObjectId, ref: 'User', required,
  createdAt: Date,
  updatedAt: Date
}
// Index: { projectId: 1, columnId: 1, order: 1 }
// Index: { projectId: 1, assigneeIds: 1 } // untuk filter "task saya"

// ActivityLog
{
  _id: ObjectId,
  projectId: ObjectId, ref: 'Project', required, index,
  taskId: ObjectId, ref: 'Task', default: null,
  actorId: ObjectId, ref: 'User', required,
  action: enum ['project.created', 'task.created', 'task.moved', 'task.assigned', 'task.updated', 'task.archived'],
  meta: Object, default: {}, // mis. { fromColumn, toColumn } untuk task.moved
  createdAt: Date
}
```

---

## 4. User Flow Detail

### 4.1 Create Project

```
1. User (role: owner/admin/project_manager) klik "New Project"
2. Isi: nama, deskripsi (opsional), deadline (opsional), pilih member awal dari daftar org member
3. Submit → POST /api/projects
4. Backend:
   a. Cek RBAC: role user punya permission create project (lihat 6.1)
   b. Cek plan limit: hitung project aktif di org, bandingkan dengan planLimits.maxProjects
      → jika sudah mencapai limit, return 403 dengan pesan upgrade
   c. Buat Project (status: active, memberIds termasuk creator)
   d. Buat Board dengan 4 kolom default: To Do (order:0), In Progress (order:1), Review (order:2), Done (order:3), semua isDefault: true
   e. Log ActivityLog 'project.created'
5. Return project + board → redirect ke halaman board
```

### 4.2 Kelola Kolom Board

```
1. User klik "+ Add Column" di ujung board → isi nama → PATCH /api/boards/:boardId/columns
2. Kolom baru ditambahkan dengan order = max(order) + 1, isDefault: false
3. User bisa drag-drop header kolom untuk reorder → PATCH /api/boards/:boardId/columns/reorder
4. User klik "..." pada kolom → Rename (semua kolom bisa di-rename) atau Delete
   - Delete HANYA untuk kolom isDefault: false
   - Jika kolom yang dihapus masih punya task → wajib pindahkan task dulu (block delete, tampilkan pesan + tombol "Pindahkan semua task ke kolom lain")
```

### 4.3 Create Task

```
1. User buka project → klik "+ Add Task" di kolom tertentu (atau tombol global "Add Task" dengan pilih kolom manual)
2. Isi: judul (wajib), deskripsi, assignee (multi-select dari project memberIds), priority, due date, label
3. Submit → POST /api/projects/:projectId/tasks
4. Backend:
   a. Cek user adalah member project (atau admin/owner org)
   b. Set order = max(order di kolom tsb) + 1000 (lihat 6.2 fractional indexing)
   c. Buat Task
   d. Log ActivityLog 'task.created'
   e. Emit SSE event 'task.created' ke semua client yang subscribe project ini (kontrak event, detail infra di PRD Fitur 05)
5. Task muncul di board (optimistic update di frontend + konfirmasi dari response)
```

### 4.4 Drag & Drop Task (pindah kolom / reorder)

```
1. User drag task card ke kolom lain atau posisi lain dalam kolom yang sama
2. Frontend: optimistic update UI dulu (langsung pindah di layar), lalu call API di background
3. PATCH /api/tasks/:taskId/move
   Body: { toColumnId, afterTaskId (opsional, untuk tentuin posisi) }
4. Backend:
   a. Hitung order baru pakai fractional indexing berdasarkan posisi before/after (lihat 6.2)
   b. Update task.columnId + task.order
   c. Log ActivityLog 'task.moved' dengan meta { fromColumn, toColumn }
   d. Emit SSE event 'task.moved' ke semua client lain yang buka project ini (BUKAN ke pengirim sendiri, untuk hindari double-update)
5. Jika API gagal → frontend rollback ke posisi semula + toast error
```

### 4.5 Edit / Archive Task

```
1. User klik task card → detail panel terbuka
2. Edit field apapun → PATCH /api/tasks/:taskId (partial update, per-field atau sekaligus)
3. Backend: validasi field, update, log ActivityLog 'task.updated', emit SSE 'task.updated'
4. Archive (bukan hard delete): user klik "Archive" → DELETE /api/tasks/:taskId
   → backend set isArchived: true (soft delete), task hilang dari board tapi tetap ada di DB untuk histori/undo
```

### 4.6 Filter & View Task

```
1. Di project, user bisa filter task by: assignee, priority, due date range, label
2. Filter dilakukan client-side jika task count kecil (<200), atau via query param API jika project besar:
   GET /api/projects/:projectId/tasks?assignee=xxx&priority=high&label=bug
3. Tersedia toggle "My Tasks" — filter cepat assigneeIds berisi current user
```

---

## 5. RBAC untuk Fitur Ini

| Aksi | Owner | Admin | Project Manager | Member |
|---|---|---|---|---|
| Create project | ✅ | ✅ | ✅ | ❌ |
| Edit/archive project | ✅ | ✅ | ✅ (project miliknya) | ❌ |
| Tambah/hapus member project | ✅ | ✅ | ✅ (project miliknya) | ❌ |
| Kelola kolom board | ✅ | ✅ | ✅ | ❌ |
| Create/edit task | ✅ | ✅ | ✅ | ✅ (hanya di project yang dia jadi member) |
| Move/reorder task | ✅ | ✅ | ✅ | ✅ |
| Archive task | ✅ | ✅ | ✅ | ✅ (hanya task yang dia buat atau di-assign — **[KONFIRMASI]** apakah member biasa boleh archive task orang lain?) |

**Aturan dasar:** semua endpoint task/project WAJIB cek bahwa `req.user` adalah member dari `orgId` project tersebut DAN (untuk create/manage project) role-nya sesuai tabel di atas. Tidak cukup cek role saja tanpa cek keanggotaan org — cegah cross-tenant access.

---

## 6. Detail Teknis Penting

### 6.1 Middleware RBAC
Reuse pattern middleware yang sudah ada di AIRA Dashboard untuk role validation — buat middleware `requireProjectAccess(minRole)` yang:
1. Ambil `projectId` dari params
2. Load project, cek `project.orgId` sama dengan `req.user.orgId` (dari token/session)
3. Load `OrganizationMember` user tsb, cek role memenuhi `minRole`
4. Untuk project_manager, tambahan cek: apakah dia creator/member project ini (bukan sekadar role org-level)

### 6.2 Interaksi Drag-Drop di Mobile (Touch Device)
Karena produk ini web-responsive tanpa app native (lihat keputusan di parent PRD), drag-drop task WAJIB berfungsi baik dengan mouse maupun touch. Rekomendasi library: `@dnd-kit` (bukan `react-beautiful-dnd` yang sudah tidak maintained) — punya dukungan touch sensor bawaan. Di layar sempit (<640px), board di-scroll horizontal per kolom (1 kolom ≈ lebar layar), dan drag task antar kolom di touch screen butuh long-press aktivasi (≈200ms) untuk membedakan dari scroll gesture biasa.

### 6.3 Fractional Indexing untuk Order Task
Supaya reorder task tidak perlu re-index semua task di kolom (mahal & rawan race condition), pakai fractional index:
- Task baru: `order = lastOrder + 1000`
- Insert antara task A (order: 1000) dan B (order: 2000): `order = 1500`
- Jika gap terlalu kecil (mis. < 0.001 setelah banyak insert), lakukan rebalancing (re-index seluruh kolom ke kelipatan 1000) sebagai background job

### 6.4 Kontrak SSE Event (detail infra di PRD Fitur 05)
```
Event name pattern: <fitur>.<aksi>
- task.created   { taskId, projectId, columnId, eventId }
- task.moved     { taskId, fromColumnId, toColumnId, order, eventId }
- task.updated   { taskId, changedFields, eventId }
- task.archived  { taskId, eventId }
```
Semua event pakai `eventId` (UUID) untuk dedup di client, dan TIDAK dikirim balik ke actor yang melakukan aksi (client tsb sudah update optimistic).

### 6.5 Plan Limit Enforcement
Cek `maxProjects` HARUS dilakukan di backend saat create project (jangan andalkan validasi frontend saja — user bisa bypass via API langsung). Hitung `Project.countDocuments({ orgId, status: 'active' })` dibanding `organization.planLimits.maxProjects`.

---

## 7. Edge Cases & Error Handling

| # | Skenario | Behavior |
|---|---|---|
| 7.1 | Create project saat sudah mencapai limit plan | 403 `{ error: "PLAN_LIMIT_REACHED", limit: 3, current: 3 }`, frontend tampilkan CTA upgrade |
| 7.2 | Hapus kolom yang masih ada task-nya | 400 block, minta pindahkan task dulu (lihat 4.2) |
| 7.3 | Dua user drag task yang sama bersamaan (race condition) | Last-write-wins di level `order`, tapi kirim SSE event ke kedua client supaya UI sinkron ke state terbaru — tidak perlu locking kompleks di MVP |
| 7.4 | Assignee task adalah user yang sudah di-remove dari organisasi | Task tetap tampil, assignee ditampilkan dengan badge "removed" — tidak auto-unassign (histori tetap utuh) |
| 7.5 | Task dipindah ke kolom yang sudah dihapus (race: kolom dihapus di client lain saat drag terjadi) | Backend validasi `columnId` masih exist di board sebelum update → jika tidak, 400 `COLUMN_NOT_FOUND`, frontend refresh board state |
| 7.6 | Project di-archive tapi masih ada task aktif | Diizinkan — archive project tidak mempengaruhi task (task ikut "hidden" karena project-nya archived, tapi data tetap utuh untuk unarchive) |
| 7.7 | Member non-project mencoba akses task via API langsung (tahu ID-nya) | 403 — validasi membership di setiap request, bukan hanya render UI |
| 7.8 | Title task kosong / hanya whitespace | 400 validasi backend (jangan andalkan frontend saja) |

---

## 8. API Contract

```
POST /api/projects
Body: { name, description?, deadline?, memberIds? }
201: { project }
403: { error: "PLAN_LIMIT_REACHED", limit, current }
403: { error: "INSUFFICIENT_ROLE" }

GET /api/projects?orgId=&status=active
200: { projects: [...], pagination }

GET /api/projects/:projectId
200: { project, board }
403: { error: "NOT_PROJECT_MEMBER" }

PATCH /api/projects/:projectId
Body: { name?, description?, deadline?, status? }
200: { project }

PATCH /api/boards/:boardId/columns
Body: { name }  // add new column
200: { board }

PATCH /api/boards/:boardId/columns/:columnId
Body: { name?, order? }
200: { board }

DELETE /api/boards/:boardId/columns/:columnId
200: { board }
400: { error: "COLUMN_HAS_TASKS", taskCount }

GET /api/projects/:projectId/tasks?assignee=&priority=&label=&dueBefore=
200: { tasks: [...] }

POST /api/projects/:projectId/tasks
Body: { title, description?, columnId, assigneeIds?, priority?, dueDate?, labels? }
201: { task }

PATCH /api/tasks/:taskId
Body: { title?, description?, assigneeIds?, priority?, dueDate?, labels? }
200: { task }

PATCH /api/tasks/:taskId/move
Body: { toColumnId, afterTaskId? }
200: { task }
400: { error: "COLUMN_NOT_FOUND" }

DELETE /api/tasks/:taskId
200: { success: true }  // soft delete, isArchived: true
```

---

## 9. Acceptance Criteria

- [ ] Project baru otomatis punya board dengan 4 kolom default
- [ ] Create project di-block dengan pesan jelas saat limit plan tercapai
- [ ] Drag-drop task antar kolom tersimpan dengan benar dan urutannya konsisten setelah refresh
- [ ] Reorder task dalam kolom yang sama tidak memicu re-index seluruh kolom (kecuali saat rebalancing)
- [ ] Member yang bukan bagian dari project tidak bisa akses task project tersebut via API (403), walau tahu task ID-nya
- [ ] Hapus kolom yang masih berisi task ditolak dengan pesan yang actionable
- [ ] Semua perubahan task (create/move/update/archive) tercatat di ActivityLog
- [ ] Filter task (assignee/priority/label) mengembalikan hasil yang benar
- [ ] Archive project tidak menghapus data task (bisa di-unarchive nanti)

---

## 10. Non-Functional Notes

- Index wajib: `Project.{orgId,status}`, `Task.{projectId,columnId,order}`, `Task.{projectId,assigneeIds}`
- Pagination: pakai `PaginationCache<T>` hook (sudah ada patternnya dari AIRA) untuk list project & task saat project besar (>100 task)
- **[KONFIRMASI]** Apakah member biasa boleh archive task milik orang lain di project yang sama? (rekomendasi: boleh, karena kolaborasi tim biasanya butuh fleksibilitas ini — tapi dicatat di ActivityLog siapa yang melakukan)

---

*Breakdown task untuk Claude Code (single-task per instruksi + verifikasi ls/cat):*
1. *Schema Project, Board, Task, ActivityLog*
2. *Endpoint CRUD Project + plan limit enforcement*
3. *Endpoint kelola kolom board*
4. *Endpoint create/edit task*
5. *Endpoint move task (fractional indexing) + validasi race condition*
6. *Endpoint filter task + query param*
7. *Middleware RBAC project-level*
8. *Integrasi SSE event emit (setelah PRD Fitur 05 selesai)*
