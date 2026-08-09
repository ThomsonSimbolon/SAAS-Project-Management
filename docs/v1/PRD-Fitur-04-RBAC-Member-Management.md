# PRD Fitur 04: RBAC & Member Management (Invite Flow)

**Parent PRD:** PRD-SaaS-Project-Management.md
**Depends on:** PRD-Fitur-01-Auth-Organization.md, PRD-Fitur-02-Project-Task-Kanban.md
**Versi:** 1.0
**Status:** Siap implementasi
**Fase:** MVP (Fase 1–2)

---

## 1. Ringkasan

Fitur untuk mengundang anggota baru ke Organization, mengelola role mereka, menambahkan/menghapus mereka dari Project tertentu, dan transfer ownership. Melengkapi RBAC dasar yang sudah didefinisikan sejak PRD Fitur 01 & 02.

## 2. Scope

**In scope:**
- Invite member ke Organization via email
- Accept/reject invitation
- Update role member
- Remove member dari Organization
- Tambah/hapus member dari Project tertentu
- Transfer ownership Organization

**Out of scope:**
- Custom/granular permission per user (dikunci ditunda ke fase 2+ di PRD utama)
- Viewer role read-only (dicatat sebagai future work fase 2, schema role sudah disiapkan agar gampang ditambah)
- SSO/SAML enterprise (jauh di luar MVP)

---

## 3. Data Model

Melengkapi `OrganizationMember` dari PRD Fitur 01, tambahan:

```javascript
// OrganizationInvitation
{
  _id: ObjectId,
  orgId: ObjectId, ref: 'Organization', required, index,
  email: String, required, lowercase, index,
  role: enum ['admin', 'project_manager', 'member'], required, // owner tidak bisa diundang langsung, hanya via transfer
  invitedBy: ObjectId, ref: 'User', required,
  token: String, required, unique,
  status: enum ['pending', 'accepted', 'expired', 'revoked'], default: 'pending', index,
  expiresAt: Date, required, // now + 7 hari
  acceptedAt: Date, default: null,
  createdAt: Date
}
// Compound index: { orgId: 1, email: 1, status: 1 } — cegah duplicate pending invite ke email sama

// Project.memberIds sudah ada di PRD Fitur 02 — fitur ini menambah endpoint untuk kelola field tsb

// OwnershipTransferLog (audit trail, bukan operational table besar)
{
  _id: ObjectId,
  orgId: ObjectId, ref: 'Organization', required,
  fromUserId: ObjectId, ref: 'User', required,
  toUserId: ObjectId, ref: 'User', required,
  transferredAt: Date, default: Date.now
}
```

---

## 4. User Flow Detail

### 4.1 Invite Member Baru

```
1. Admin/Owner buka Settings → Members → "Invite Member"
2. Isi: email, pilih role (admin/project_manager/member)
3. Submit → POST /api/organizations/:orgId/invitations
4. Backend:
   a. Cek RBAC: hanya owner/admin yang boleh invite
   b. Cek plan limit: hitung active member, bandingkan planLimits.maxMembers
      → jika sudah mencapai limit, 403 dengan pesan upgrade
   c. Cek belum ada pending invitation untuk email sama di org ini → jika ada, return existing (jangan duplikat)
   d. Cek email belum jadi member aktif di org ini
   e. Generate token, buat OrganizationInvitation (status: pending, expire 7 hari)
   f. Kirim email invitation berisi link: /invite/accept?token=xxx
5. Toast "Invitation terkirim" + tampil di list "Pending Invitations"
```

### 4.2 Accept Invitation

```
1. Penerima klik link di email → GET /invite/:token (halaman frontend)
2. Frontend call GET /api/invitations/:token untuk validasi & preview (nama org, role yang ditawarkan, siapa yang invite)
3. Cabang:
   a. User belum punya akun → tampilkan form register dengan email prefilled (readonly), setelah register otomatis lanjut ke accept
   b. User sudah login dengan email yang cocok → langsung tampilkan tombol "Accept Invitation"
   c. User sudah login TAPI dengan email berbeda dari yang diundang → tampilkan pesan jelas "Invitation ini untuk email lain, silakan logout dan login/daftar dengan email yang benar"
4. Klik Accept → POST /api/invitations/:token/accept
5. Backend:
   a. Validasi token valid, belum expired, status masih pending
   b. Buat OrganizationMember { orgId, userId, role dari invitation, status: active }
   c. Update invitation status: accepted, acceptedAt
   d. Buat Notification untuk inviter: "X telah bergabung"
6. Redirect ke dashboard organisasi
```

### 4.3 Kelola Member (Update Role / Remove)

```
1. Owner/Admin buka Settings → Members → list semua member aktif
2. Update role: dropdown role di baris member → PATCH /api/organizations/:orgId/members/:memberId
   - Owner tidak bisa diubah rolenya lewat endpoint ini (harus lewat transfer ownership)
   - Admin tidak bisa mengubah role Owner atau role Admin lain menjadi lebih tinggi dari dirinya sendiri
3. Remove member: klik "Remove" → konfirmasi modal → DELETE /api/organizations/:orgId/members/:memberId
   Backend:
   a. Set OrganizationMember.status = 'removed' (bukan hard delete — jaga histori ActivityLog/Comment tetap valid)
   b. Hapus userId tsb dari SEMUA Project.memberIds di org ini
   c. Task yang di-assign ke user ini TETAP ada (lihat edge case 7.4 di PRD Fitur 02 — assignee "removed" badge)
   d. Revoke semua refresh token milik user ini UNTUK org context ini (paksa logout dari org, tapi jika user itu member di org lain, sesi org lain tidak terganggu)
```

### 4.4 Kelola Member per Project

```
1. Project Manager/Admin/Owner buka Project → Settings → Members
2. Tambah member: pilih dari daftar Organization member yang belum jadi member project → POST /api/projects/:projectId/members
3. Hapus member dari project: DELETE /api/projects/:projectId/members/:userId
   → task yang di-assign ke user ini di project tsb TETAP ada (sama seperti 4.3.c)
```

### 4.5 Transfer Ownership

```
1. Owner buka Settings → Danger Zone → "Transfer Ownership"
2. Pilih target dari member yang sudah role admin (hanya admin yang eligible jadi owner baru — mencegah transfer ke role rendah tanpa pengalaman kelola org)
3. Konfirmasi dengan re-enter password (extra security untuk aksi kritis)
4. POST /api/organizations/:orgId/transfer-ownership
5. Backend (dalam 1 transaction):
   a. Set OrganizationMember lama (owner) → role: admin
   b. Set OrganizationMember baru → role: owner
   c. Update Organization.ownerId
   d. Log OwnershipTransferLog
   e. Kirim notifikasi ke kedua pihak
```

### 4.6 Revoke Pending Invitation

```
1. Owner/Admin lihat list "Pending Invitations" → klik "Revoke"
2. DELETE /api/organizations/:orgId/invitations/:invitationId
3. Backend: set status: revoked (token jadi tidak valid lagi walau belum expired)
```

---

## 5. RBAC untuk Fitur Ini

| Aksi | Owner | Admin | Project Manager | Member |
|---|---|---|---|---|
| Invite member baru | ✅ | ✅ | ❌ | ❌ |
| Revoke pending invitation | ✅ | ✅ | ❌ | ❌ |
| Update role member (bukan owner) | ✅ | ✅ (kecuali menaikkan setara/lebih tinggi dari dirinya) | ❌ | ❌ |
| Remove member dari organisasi | ✅ | ✅ | ❌ | ❌ |
| Tambah/hapus member dari project tertentu | ✅ | ✅ | ✅ (project miliknya) | ❌ |
| Transfer ownership | ✅ (hanya owner sendiri) | ❌ | ❌ | ❌ |

**Aturan tambahan:** Admin TIDAK bisa remove atau demote Owner maupun Admin lain — hanya Owner yang punya kuasa penuh atas semua role. Ini mencegah "power struggle" antar admin.

---

## 6. Detail Teknis Penting

### 6.1 Konsistensi dengan Plan Limit
`maxMembers` dihitung dari `OrganizationMember.countDocuments({ orgId, status: 'active' })` — invitation yang masih pending TIDAK dihitung ke limit (supaya admin bisa invite banyak orang sekaligus tanpa takut invitation "makan kuota" sebelum diterima), tapi validasi ulang saat accept: jika limit sudah penuh saat invitation di-accept (kondisi race, org terisi penuh di antara waktu invite dan accept), tolak accept dengan pesan jelas ke user dan notifikasi ke admin.

### 6.2 Konsistensi Multi-Org per User
Satu User bisa jadi member di lebih dari satu Organization (banyak kasus dev freelance ikut beberapa tim). Maka:
- Login tidak langsung bind ke 1 org — ada "org switcher" di UI
- Semua endpoint API WAJIB terima/tentukan context `orgId` yang sedang aktif (dari route param atau header, BUKAN disimpan permanen di session)
- Refresh token tetap 1 per user (bukan per org) — tapi authorization check tetap per-request berdasarkan `orgId` yang diakses

### 6.3 Idempotency Invite
Invite ke email yang sama sebelum invitation lama expired/di-revoke → return invitation yang sudah ada (bukan buat baru), supaya tidak ada spam email invitation berulang kalau admin klik invite 2x tidak sengaja.

---

## 7. Edge Cases & Error Handling

| # | Skenario | Behavior |
|---|---|---|
| 7.1 | Invite email yang sudah jadi member aktif | 400 `{ error: "ALREADY_MEMBER" }` |
| 7.2 | Invite saat limit member org sudah penuh | 403 `{ error: "PLAN_LIMIT_REACHED" }` |
| 7.3 | Accept invitation yang sudah expired (>7 hari) | 400 `{ error: "INVITATION_EXPIRED" }`, tampilkan tombol "Minta invite ulang" (kirim notifikasi ke inviter) |
| 7.4 | Accept invitation yang sudah di-revoke | 400 `{ error: "INVITATION_REVOKED" }` |
| 7.5 | User accept invitation, tapi ternyata di antara waktu invite & accept, org sudah full (race condition) | 400 `{ error: "ORG_FULL_AT_ACCEPT_TIME" }`, notifikasi ke admin org |
| 7.6 | Admin coba remove/demote Owner | 403 `{ error: "CANNOT_MODIFY_OWNER" }` |
| 7.7 | Admin coba menaikkan role member lain jadi Admin (setara dirinya) | Diizinkan — Admin BOLEH promote ke sesama Admin, tidak boleh ke Owner (hanya lewat transfer ownership) |
| 7.8 | Owner mencoba remove dirinya sendiri dari organisasi | 403, block dengan pesan "Transfer ownership terlebih dahulu" (konsisten dengan edge case 5.9 di PRD Fitur 01) |
| 7.9 | Transfer ownership ke user yang bukan admin | 400 `{ error: "TARGET_MUST_BE_ADMIN" }` — user harus di-promote ke admin dulu sebelum bisa jadi kandidat owner |
| 7.10 | Remove member yang sedang jadi satu-satunya project_manager di suatu project aktif | Diizinkan tapi tampilkan warning konfirmasi "Project X akan tanpa PM aktif" — tidak block (Owner/Admin masih bisa manage project tsb) |

---

## 8. API Contract

```
POST /api/organizations/:orgId/invitations
Body: { email, role }
201: { invitation }
400: { error: "ALREADY_MEMBER" }
403: { error: "PLAN_LIMIT_REACHED" }

GET /api/organizations/:orgId/invitations?status=pending
200: { invitations: [...] }

DELETE /api/organizations/:orgId/invitations/:invitationId
200: { success: true }

GET /api/invitations/:token
200: { orgName, role, invitedByName, emailMatches: boolean }
400: { error: "INVITATION_EXPIRED" | "INVITATION_REVOKED" | "INVITATION_NOT_FOUND" }

POST /api/invitations/:token/accept
200: { organization, member }
400: { error: "ORG_FULL_AT_ACCEPT_TIME" }

GET /api/organizations/:orgId/members
200: { members: [...] }

PATCH /api/organizations/:orgId/members/:memberId
Body: { role }
200: { member }
403: { error: "CANNOT_MODIFY_OWNER" }

DELETE /api/organizations/:orgId/members/:memberId
200: { success: true }
403: { error: "CANNOT_MODIFY_OWNER" }

POST /api/projects/:projectId/members
Body: { userId }
200: { project }

DELETE /api/projects/:projectId/members/:userId
200: { project }

POST /api/organizations/:orgId/transfer-ownership
Body: { targetUserId, password }
200: { organization }
400: { error: "TARGET_MUST_BE_ADMIN" }
401: { error: "INVALID_PASSWORD" }
```

---

## 9. Acceptance Criteria

- [ ] Invite member terkirim via email dengan link valid 7 hari
- [ ] Invite ke email yang sudah member aktif ditolak dengan pesan jelas
- [ ] Invite duplikat (masih pending) tidak membuat record baru, mengembalikan invitation yang sama
- [ ] Accept invitation dengan akun email berbeda ditolak dengan pesan actionable
- [ ] Admin tidak bisa remove atau demote Owner maupun Admin lain
- [ ] Owner tidak bisa keluar dari organisasi tanpa transfer ownership dulu
- [ ] Transfer ownership hanya ke user dengan role Admin, dan butuh konfirmasi password
- [ ] Remove member dari organisasi otomatis menghapusnya dari semua project di org tsb
- [ ] Task yang di-assign ke member yang sudah di-remove tetap tampil (tidak hilang datanya)
- [ ] Semua endpoint member management memvalidasi role & org membership request, bukan hanya UI

---

## 10. Non-Functional Notes

- Index wajib: `OrganizationInvitation.{orgId,email,status}`, `OrganizationMember.{orgId,userId}` (sudah ada dari Fitur 01)
- Transfer ownership WAJIB dalam 1 database transaction (Mongoose session) — jangan sampai state setengah-jalan jika salah satu step gagal
- Email invitation pakai template terpisah dari email verifikasi (PRD Fitur 01) tapi provider sama (Resend, sesuai keputusan di Fitur 01)

---

*Breakdown task untuk Claude Code (single-task per instruksi + verifikasi ls/cat):*
1. *Schema OrganizationInvitation, OwnershipTransferLog*
2. *Endpoint invite + accept invitation + email template*
3. *Endpoint update role & remove member (dengan validasi hierarki role)*
4. *Endpoint kelola member per project*
5. *Endpoint transfer ownership (dengan Mongoose transaction)*
6. *Middleware validasi multi-org context (orgId dari route, bukan session permanen)*
