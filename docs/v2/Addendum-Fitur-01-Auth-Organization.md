# Addendum: PRD Fitur 01 — Auth & Organization Onboarding

**Terkait:** PRD-Fitur-01-Auth-Organization.md, PRD-Fitur-04-RBAC-Member-Management.md
**Status:** Draft keputusan — perlu direview sebelum implementasi
**Tanggal:** [ISI TANGGAL]

---

## A1. Email Provider (menjawab [KONFIRMASI] §8)

**Keputusan:** Resend.

**Alasan:** Setup paling cepat untuk MVP, free tier cukup untuk volume awal (verifikasi email, invite, reset password). Migrasi ke SendGrid/SES bisa dilakukan nanti tanpa mengubah kontrak internal jika email dikirim lewat satu service layer (`EmailService`), bukan dipanggil langsung dari tiap controller.

**Dampak implementasi:** Tambahkan 1 layer abstraksi `EmailService.send(template, to, data)` supaya provider bisa diganti tanpa menyentuh flow register/invite/reset-password.

---

## A2. Skema Refresh Token — Global per-User vs Per-Organization

**Masalah:** `RefreshToken` di Fitur 01 didefinisikan 1 per user (tidak ada `orgId`). Tapi PRD Fitur 04 §4.3.d meminta "revoke semua refresh token milik user ini UNTUK org context ini" saat member di-remove dari organisasi — ini tidak bisa dilakukan secara selektif dengan skema saat ini, karena token tidak tahu context org mana yang sedang dipakai.

**Keputusan:** Refresh token TETAP global per-user (tidak ditambah `orgId`). Konsekuensinya diterima secara sadar:

- Saat user di-remove dari sebuah organisasi, TIDAK ada revoke refresh token sama sekali di level token.
- Yang terjadi: `OrganizationMember.status` di-set `'removed'`. Middleware auth WAJIB re-check status membership dari DB pada setiap request yang butuh `orgId` context (bukan hanya percaya isi JWT access token), sehingga akses ke org tersebut otomatis tertolak (403) di request berikutnya walau refresh token & access token masih valid — access token expire pendek (15 menit) jadi window inkonsistensi maksimal 15 menit.
- User tetap bisa refresh access token dan tetap login ke org lain tempat dia masih member (sesuai desain multi-org di Fitur 04 §6.2), tanpa terganggu.

**Alasan:** Menambah `orgId` ke refresh token akan memaksa 1 refresh token per org per device (kompleksitas tinggi, rawan bug di flow org-switcher), padahal middleware sudah WAJIB cek `orgId` di setiap request org-scoped (lihat Fitur 01 §8, Fitur 02 §6.1). Cek status membership real-time saat request jauh lebih sederhana dan cukup aman untuk skala MVP.

**Dampak implementasi:**
- Hapus kalimat "Revoke semua refresh token milik user ini UNTUK org context ini" dari PRD Fitur 04 §4.3.d, ganti dengan: *"Set `OrganizationMember.status = 'removed'`. Middleware `requireOrgMembership` akan otomatis menolak akses org ini pada request berikutnya (re-check status dari DB per-request, bukan dari JWT payload)."*
- Middleware auth harus selalu query `OrganizationMember` terkini per-request untuk endpoint org-scoped — jangan cache role/status di JWT payload lebih dari durasi access token (15 menit sudah aman).

---

## A3. Follow-up

Setelah addendum ini disetujui, update:
- [ ] PRD-Fitur-01 §8 (Non-Functional Notes) — catat keputusan email provider
- [ ] PRD-Fitur-04 §4.3 langkah (d) — ganti sesuai keputusan A2
