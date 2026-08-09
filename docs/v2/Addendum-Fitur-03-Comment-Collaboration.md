# Addendum: PRD Fitur 03 — Comment & Collaboration

**Terkait:** PRD-Fitur-03-Comment-Collaboration.md
**Status:** Draft keputusan — perlu direview sebelum implementasi
**Tanggal:** [ISI TANGGAL]

---

## A1. Virus/Malware Scanning Attachment (menjawab [KONFIRMASI] §6.3, §10)

**Keputusan:** Ditunda ke fase 2 (tidak wajib di MVP), TAPI dengan mitigasi minimum berikut yang WAJIB ada di MVP:

- Whitelist `mimeType` divalidasi ketat di server (sudah ada di §6.3 — dipertahankan).
- File disajikan ke browser dengan header `Content-Disposition: attachment` (bukan `inline`) untuk semua tipe file kecuali gambar, supaya browser tidak otomatis mengeksekusi/merender konten mencurigakan.
- Storage bucket dikonfigurasi tanpa execute permission dan idealnya di domain/subdomain terpisah dari aplikasi utama (mencegah XSS via file yang di-serve dari origin yang sama).
- Sebelum organisasi baru dari luar tim internal diizinkan mendaftar (publicly open signup), integrasi virus scanning (ClamAV atau layanan setara) WAJIB sudah aktif — ini jadi **blocker eksplisit untuk go-to-market**, dicatat di parent PRD sebagai gate, bukan sekadar future work biasa.

**Alasan:** Risiko rendah selama user masih terbatas (invite-only, org kecil/dikenal), tapi kalau produk sudah publicly open, attachment upload adalah salah satu vektor serangan paling umum (malware distribution, XSS via file). Mitigasi minimum di atas mengurangi risiko jangka pendek tanpa menambah kompleksitas infra MVP.

**Dampak implementasi:**
- Tambahkan validasi `Content-Disposition` header saat generate presigned download URL / serving file.
- Catat sebagai item wajib di checklist "sebelum public launch" di parent PRD.

---

## A2. Follow-up

Setelah addendum ini disetujui, update:
- [ ] PRD-Fitur-03 §6.3 — hapus tanda [KONFIRMASI], catat keputusan + mitigasi
- [ ] PRD-Fitur-03 §10 — hapus tanda [KONFIRMASI]
- [ ] Parent PRD — tambahkan item "virus scanning attachment" ke checklist pre-public-launch

*(Lihat juga Addendum-Fitur-03-Storage-dan-Notification.md untuk isu skema data terkait fitur ini.)*
