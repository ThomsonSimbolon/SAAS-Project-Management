# Addendum: PRD Fitur 02 — Project & Task (Kanban Board)

**Terkait:** PRD-Fitur-02-Project-Task-Kanban.md
**Status:** Draft keputusan — perlu direview sebelum implementasi
**Tanggal:** [ISI TANGGAL]

---

## A1. Hak Archive Task untuk Role Member (menjawab [KONFIRMASI] §10)

**Masalah:** Tabel RBAC di §5 menulis member hanya boleh archive task "yang dia buat atau di-assign" (restriktif). Rekomendasi di §10 menulis sebaliknya — member boleh archive task siapa saja demi fleksibilitas kolaborasi. Dua aturan ini bertentangan dan perlu disatukan sebelum implementasi middleware RBAC.

**Keputusan:** Member boleh archive task siapa saja di project tempat dia menjadi member (mengikuti rekomendasi §10), dengan syarat setiap aksi archive tetap tercatat di `ActivityLog` dengan `actorId` yang jelas — sehingga tetap bisa ditelusuri siapa yang melakukan meski aksesnya longgar.

**Alasan:** Tool kolaborasi tim kecil (target MVP) biasanya lebih terganggu oleh friction "tidak bisa beresin task orang lain yang sudah selesai/salah kolom" dibanding risiko penyalahgunaan. Audit trail dari `ActivityLog` sudah cukup sebagai pengaman di level MVP; pembatasan lebih ketat bisa ditambahkan di fase 2 jika ada laporan penyalahgunaan nyata.

**Dampak implementasi:**
- Update tabel RBAC §5, baris "Archive task", kolom Member: ubah dari *"✅ (hanya task yang dia buat atau di-assign)"* menjadi *"✅ (task apapun di project ini)"*.
- Hapus baris `[KONFIRMASI]` di §10.
- Pastikan `ActivityLog` untuk action `task.archived` selalu diisi `actorId` sesuai user yang klik (bukan default ke assignee/creator).

---

## A2. Follow-up

Setelah addendum ini disetujui, update:
- [ ] PRD-Fitur-02 §5 (tabel RBAC) — sinkronkan dengan keputusan A1
- [ ] PRD-Fitur-02 §10 — hapus tanda [KONFIRMASI]
