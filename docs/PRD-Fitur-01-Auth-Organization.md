# PRD Fitur 01: Authentication & Organization Onboarding

**Parent PRD:** PRD-SaaS-Project-Management.md
**Versi:** 1.0
**Status:** Siap implementasi
**Fase:** MVP (Fase 1)

---

## 1. Ringkasan

Fitur fondasi: user bisa register/login, lalu membuat atau bergabung ke Organization (tenant). Tanpa fitur ini, tidak ada fitur lain yang bisa jalan (semua data di-scope by `orgId`).

## 2. Scope

**In scope:**
- Register (email + password)
- Login / Logout
- Refresh token
- Verifikasi email
- Create Organization (saat onboarding)
- Struktur dasar OrganizationMember + role

**Out of scope (fitur lain):**
- Invite member (dibahas di PRD Fitur 02)
- OAuth Google (fase 2 — dicatat sebagai future work, bukan MVP awal kecuali dikonfirmasi)
- Forgot password (harus tetap ada di MVP — lihat 4.5, jangan skip demi kecepatan)

---

## 3. Data Model

```javascript
// User
{
  _id: ObjectId,
  name: String, required,
  email: String, required, unique, lowercase, index,
  passwordHash: String, required,
  avatarUrl: String, default: null,
  emailVerifiedAt: Date, default: null,
  status: enum ['active', 'suspended'], default: 'active',
  createdAt: Date,
  updatedAt: Date
}

// Organization
{
  _id: ObjectId,
  name: String, required,
  slug: String, required, unique, index, // untuk display, bukan subdomain (lihat keputusan #5 parent PRD)
  ownerId: ObjectId, ref: 'User', required,
  plan: enum ['free', 'pro'], default: 'free',
  planLimits: {
    maxProjects: Number, default: 3,
    maxMembers: Number, default: 5,
    storageMb: Number, default: 500
  },
  createdAt: Date,
  updatedAt: Date
}

// OrganizationMember
{
  _id: ObjectId,
  orgId: ObjectId, ref: 'Organization', required, index,
  userId: ObjectId, ref: 'User', required, index,
  role: enum ['owner', 'admin', 'project_manager', 'member'], required,
  status: enum ['active', 'invited', 'removed'], default: 'active',
  invitedAt: Date, default: null,
  joinedAt: Date, default: Date.now,
  createdAt: Date,
  updatedAt: Date
}
// Compound unique index: { orgId: 1, userId: 1 }

// EmailVerificationToken
{
  _id: ObjectId,
  userId: ObjectId, ref: 'User', required, index,
  token: String, required, unique,
  expiresAt: Date, required, // now + 24 jam
  usedAt: Date, default: null,
  createdAt: Date
}

// RefreshToken
{
  _id: ObjectId,
  userId: ObjectId, ref: 'User', required, index,
  tokenHash: String, required, // simpan hash, bukan plain token
  expiresAt: Date, required, // now + 30 hari
  revokedAt: Date, default: null,
  createdAt: Date
}

// PasswordResetToken
{
  _id: ObjectId,
  userId: ObjectId, ref: 'User', required, index,
  token: String, required, unique,
  expiresAt: Date, required, // now + 1 jam
  usedAt: Date, default: null,
  createdAt: Date
}
```

---

## 4. User Flow Detail

### 4.1 Register

```
1. User isi form: name, email, password, confirm password
2. Validasi client-side: email format, password min 8 char (1 huruf besar, 1 angka)
3. Submit → POST /api/auth/register
4. Backend:
   a. Cek email belum terdaftar → jika sudah, return 409
   b. Hash password (bcrypt, cost 12)
   c. Buat User (emailVerifiedAt: null)
   d. Generate EmailVerificationToken, kirim email verifikasi
   e. Return user (tanpa passwordHash) + pesan "cek email"
5. User TIDAK bisa create Organization sebelum verifikasi email (lihat edge case 5.3)
```

### 4.2 Verifikasi Email

```
1. User klik link di email: /verify-email?token=xxx
2. Frontend call GET /api/auth/verify-email/:token
3. Backend: cek token valid & belum expired & belum used
   → set emailVerifiedAt, set token.usedAt
4. Redirect ke halaman "Buat Organization"
```

### 4.3 Login

```
1. User isi email + password
2. POST /api/auth/login
3. Backend: cek email ada, compare passwordHash
   → jika salah, return 401 generic ("email atau password salah" — JANGAN bedakan pesan error email-tidak-ada vs password-salah, untuk keamanan)
4. Generate access token (JWT, expire 15 menit) + refresh token (expire 30 hari, simpan hash di DB)
5. Return access token di response body, refresh token di httpOnly secure cookie
6. Frontend redirect:
   - Jika user belum punya Organization → wizard create org
   - Jika sudah punya → dashboard org terakhir diakses
```

### 4.4 Create Organization (onboarding)

```
1. User (email sudah verified) isi form: nama organisasi
2. POST /api/organizations
3. Backend:
   a. Generate slug dari nama (lowercase, dash-separated, cek uniqueness, tambah suffix angka jika bentrok)
   b. Buat Organization (plan: free, planLimits default)
   c. Buat OrganizationMember { orgId, userId, role: 'owner', status: 'active' }
4. Return organization → frontend redirect ke dashboard org, prompt "buat project pertama"
```

### 4.5 Forgot Password

```
1. User klik "Forgot Password" di login page, isi email
2. POST /api/auth/forgot-password
3. Backend: jika email ada → generate PasswordResetToken, kirim email
   → SELALU return response sukses generic ("jika email terdaftar, kami kirim link") baik email ada atau tidak (mencegah email enumeration)
4. User klik link → /reset-password?token=xxx
5. Isi password baru → POST /api/auth/reset-password
6. Backend: validasi token valid & belum expired → update passwordHash, set token.usedAt, revoke SEMUA refresh token user ini (paksa re-login di semua device)
```

### 4.6 Refresh Token & Logout

```
Refresh:
1. Access token expired → frontend otomatis call POST /api/auth/refresh (kirim httpOnly cookie)
2. Backend: cek refresh token hash ada di DB, belum revoked, belum expired
   → generate access token baru
   → (rotasi opsional: generate refresh token baru juga, revoke yang lama)

Logout:
1. POST /api/auth/logout
2. Backend: revoke refresh token yang dipakai (set revokedAt)
3. Frontend: hapus access token dari memory, clear cookie
```

---

## 5. Edge Cases & Error Handling

| # | Skenario | Behavior |
|---|---|---|
| 5.1 | Email sudah terdaftar saat register | 409 Conflict, pesan jelas "Email sudah terdaftar" |
| 5.2 | Login sebelum verifikasi email | Tetap boleh login, tapi banner "verifikasi email dulu" tampil terus + fitur create org di-block |
| 5.3 | User coba create Organization sebelum verified | 403, pesan "Verifikasi email terlebih dahulu" |
| 5.4 | Token verifikasi email expired (>24 jam) | Halaman error dengan tombol "Kirim ulang email verifikasi" |
| 5.5 | Refresh token expired/revoked | 401 → frontend redirect ke login |
| 5.6 | Password reset token dipakai 2x | Token `usedAt` sudah terisi → tolak dengan 400 "Link sudah tidak berlaku" |
| 5.7 | Brute-force login | Rate limit: max 5 percobaan gagal per email per 15 menit → lock sementara + pesan jelas |
| 5.8 | Slug organisasi bentrok | Auto-append angka (`acme`, `acme-2`, `acme-3`) — transparan ke user, tidak perlu prompt manual |
| 5.9 | User owner satu-satunya coba hapus akunnya sendiri | Block dengan pesan "Transfer ownership organisasi dulu" (detail transfer ownership → PRD fitur Organization Settings, dicatat sebagai future work) |

---

## 6. API Contract

```
POST /api/auth/register
Body: { name, email, password }
201: { user: { _id, name, email, emailVerifiedAt } }
409: { error: "EMAIL_TAKEN" }

GET /api/auth/verify-email/:token
200: { verified: true }
400: { error: "TOKEN_INVALID_OR_EXPIRED" }

POST /api/auth/login
Body: { email, password }
200: { accessToken, user: {...}, hasOrganization: boolean }
Set-Cookie: refreshToken (httpOnly, secure, sameSite=strict)
401: { error: "INVALID_CREDENTIALS" }
429: { error: "TOO_MANY_ATTEMPTS", retryAfter: seconds }

POST /api/auth/refresh
Cookie: refreshToken
200: { accessToken }
401: { error: "REFRESH_INVALID" }

POST /api/auth/logout
200: { success: true }

POST /api/auth/forgot-password
Body: { email }
200: { message: "Jika email terdaftar, link reset telah dikirim" }

POST /api/auth/reset-password
Body: { token, newPassword }
200: { success: true }
400: { error: "TOKEN_INVALID_OR_EXPIRED" }

POST /api/organizations
Headers: Authorization Bearer <accessToken>
Body: { name }
201: { organization: { _id, name, slug, plan, planLimits } }
403: { error: "EMAIL_NOT_VERIFIED" }
```

---

## 7. Acceptance Criteria

- [ ] User bisa register, menerima email verifikasi dalam <1 menit (via provider email — mis. Resend/SendGrid)
- [ ] User tidak bisa create Organization sebelum email terverifikasi
- [ ] Login gagal 5x berturut-turut → akun ter-lock sementara 15 menit
- [ ] Access token expire 15 menit, refresh token expire 30 hari, refresh flow jalan tanpa user re-login manual
- [ ] Reset password merevoke semua sesi aktif user tersebut
- [ ] Slug organisasi selalu unik, auto-generate tanpa perlu input manual dari user
- [ ] Semua endpoint auth punya rate limiting
- [ ] Password di-hash dengan bcrypt cost 12, tidak pernah dikirim balik di response manapun

---

## 8. Non-Functional Notes

- Email provider: **[KONFIRMASI]** — Resend, SendGrid, atau Amazon SES? (Resend direkomendasikan untuk kemudahan setup + free tier cukup untuk MVP)
- Index wajib: `User.email` (unique), `Organization.slug` (unique), `OrganizationMember.{orgId,userId}` (compound unique)
- Semua query yang menyentuh data org-scoped WAJIB filter by `orgId` dari token/context — tidak boleh trust `orgId` dari request body/query param begitu saja (cegah cross-tenant data leak)

---

*File ini siap dipakai sebagai instruksi single-task ke Claude Code (sesuai preferensi: satu instruksi CLI per task, dengan verifikasi `ls`/`cat` setelah tiap langkah). Rekomendasi breakdown task: (1) schema & model, (2) endpoint register+verify, (3) endpoint login+refresh+logout, (4) endpoint forgot/reset password, (5) endpoint create organization, (6) rate limiting middleware.*
