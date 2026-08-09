# PRD Fitur 05: Realtime Infrastructure (Server-Sent Events)

**Parent PRD:** PRD-SaaS-Project-Management.md
**Depends on:** PRD-Fitur-01, 02, 03, 04 (semua fitur yang emit event bergantung pada infra ini)
**Versi:** 1.0
**Status:** Siap implementasi
**Fase:** MVP (Fase 1–2)

---

## 1. Ringkasan

Infrastruktur realtime yang dipakai bersama oleh semua fitur (task move, comment baru, notifikasi, member joined) supaya user yang sedang membuka project yang sama melihat perubahan tanpa refresh manual. Mengikuti konvensi SSE yang sudah established di AIRA Dashboard: `native EventSource`, event naming `<fitur>.<aksi>`, heartbeat 30 detik, dedup via `eventId`.

## 2. Scope

**In scope:**
- SSE endpoint per project (`/api/projects/:projectId/stream`)
- SSE endpoint per user untuk notifikasi (`/api/notifications/stream`)
- Event broadcasting dari semua fitur (Fitur 02, 03, 04) ke client yang subscribe
- Reconnection handling di client
- Heartbeat & connection lifecycle management

**Out of scope:**
- WebSocket (SSE cukup untuk use case ini — komunikasi 1 arah server→client, browser native support, lebih simpel dari WebSocket untuk kebutuhan MVP)
- Multi-instance pub/sub (Redis) — MVP backend single-instance, jadi event broadcasting cukup in-memory (lihat 6.3, dicatat sebagai technical debt untuk saat scale)
- Presence indicator ("siapa yang sedang online di project ini") — dicatat sebagai future work fase 2

---

## 3. Arsitektur

```
Client (React)                Backend (Express)
─────────────                 ──────────────────
EventSource ──GET /stream──▶  1. Validasi role & auth (query param token, KARENA
  (per project)                  EventSource native tidak bisa kirim custom header)
                               2. res.flushHeaders() (SEBELUM validasi lain2 selesai
                                  untuk cegah timeout, tapi role check dilakukan
                                  DULU sebelum flush)
                               3. Register connection ke in-memory ConnectionManager
                                  (Map<projectId, Set<res>>)
                               4. Kirim heartbeat comment tiap 30 detik
                               5. Saat ada aksi (task moved, comment created, dst)
                                  → ConnectionManager.broadcast(projectId, event)
                                  → tulis ke semua res yang subscribe projectId ini
                               6. Saat client disconnect → cleanup dari Map
```

---

## 4. Detail Implementasi

### 4.1 Autentikasi SSE Connection

```
GET /api/projects/:projectId/stream?token=<accessToken>
```
- `EventSource` browser native tidak mendukung custom header `Authorization`, jadi token dikirim via query param
- Backend validasi token SAMA seperti middleware auth biasa (verify JWT), lalu validasi user adalah member project ini
- **Trade-off diketahui:** token di query param bisa muncul di access log server — mitigasi: pakai access token berumur pendek (15 menit, sudah sesuai keputusan di PRD Fitur 01), BUKAN refresh token, dan pastikan log server tidak menyimpan query string penuh untuk endpoint ini (redact di logging middleware)

### 4.2 Connection Manager (In-Memory)

```javascript
// server/services/sseConnectionManager.js — konsep struktur
class SSEConnectionManager {
  projectConnections = new Map(); // projectId -> Set<{res, userId, eventId}>
  userConnections = new Map();    // userId -> Set<res>  (untuk notification stream)

  subscribe(projectId, userId, res) { ... }
  unsubscribe(projectId, res) { ... }
  broadcastToProject(projectId, eventName, payload, excludeUserId) {
    // excludeUserId: actor yang melakukan aksi tidak menerima event-nya sendiri
    // (client tsb sudah optimistic update)
  }
  broadcastToUser(userId, eventName, payload) { ... } // untuk notification stream
}
```

### 4.3 Format Event (SSE wire format)

```
event: task.moved
id: <eventId-uuid>
data: {"taskId":"...","fromColumnId":"...","toColumnId":"...","order":1500}

: heartbeat
```
(baris `: heartbeat` adalah SSE comment, dikirim tiap 30 detik untuk jaga koneksi tetap hidup melewati proxy/load balancer timeout)

### 4.4 Client-Side (React) — Pola Reusable Hook

```javascript
// hooks/useProjectStream.js — konsep
function useProjectStream(projectId, { onEvent }) {
  useEffect(() => {
    const token = getAccessToken();
    const es = new EventSource(`/api/projects/${projectId}/stream?token=${token}`);

    const eventTypes = ['task.created', 'task.moved', 'task.updated', 'task.archived',
                         'comment.created', 'comment.updated', 'comment.deleted',
                         'attachment.added', 'attachment.removed', 'member.joined'];

    eventTypes.forEach(type => {
      es.addEventListener(type, (e) => {
        const data = JSON.parse(e.data);
        if (seenEventIds.has(data.eventId)) return; // dedup
        seenEventIds.add(data.eventId);
        onEvent(type, data);
      });
    });

    es.onerror = () => {
      // EventSource browser native SUDAH auto-reconnect dengan backoff,
      // tidak perlu reconnect logic manual kecuali mau custom backoff strategy
    };

    return () => es.close();
  }, [projectId]);
}
```

### 4.5 Notification Stream Terpisah

```
GET /api/notifications/stream?token=<accessToken>
```
Stream per-user (bukan per-project) — dipakai untuk update badge counter notifikasi realtime tanpa harus subscribe ke semua project sekaligus. Dibuka sekali saat user login, tetap aktif selama sesi (terpisah dari stream project yang dibuka/ditutup sesuai project mana yang sedang dilihat).

---

## 5. Kontrak Event Lengkap (Gabungan dari Semua Fitur)

| Event | Sumber (PRD) | Payload |
|---|---|---|
| `task.created` | Fitur 02 | `{ taskId, projectId, columnId, eventId }` |
| `task.moved` | Fitur 02 | `{ taskId, fromColumnId, toColumnId, order, eventId }` |
| `task.updated` | Fitur 02 | `{ taskId, changedFields, eventId }` |
| `task.archived` | Fitur 02 | `{ taskId, eventId }` |
| `comment.created` | Fitur 03 | `{ commentId, taskId, authorId, eventId }` |
| `comment.updated` | Fitur 03 | `{ commentId, taskId, eventId }` |
| `comment.deleted` | Fitur 03 | `{ commentId, taskId, eventId }` |
| `attachment.added` | Fitur 03 | `{ attachmentId, taskId, eventId }` |
| `attachment.removed` | Fitur 03 | `{ attachmentId, taskId, eventId }` |
| `notification.created` | Fitur 03 | dikirim ke user stream, bukan project stream |
| `member.joined` | Fitur 04 | `{ userId, userName, orgId, eventId }` — broadcast ke semua project di org, atau cukup di level org dashboard |

**Aturan konsisten di semua event:** setiap event WAJIB punya `eventId` (UUID v4, di-generate saat aksi terjadi, dipakai juga sebagai SSE `id:` field) dan TIDAK dikirim balik ke `actorId` yang melakukan aksi tersebut (client itu sudah optimistic update duluan).

---

## 6. Edge Cases & Error Handling

| # | Skenario | Behavior |
|---|---|---|
| 6.1 | Access token expired saat SSE connection masih terbuka | Koneksi SSE tetap terbuka sampai ditutup manual (SSE tidak re-validasi token per event) — mitigasi: set max connection duration 20 menit di server, lalu server kirim event khusus `connection.expiring` dan tutup koneksi, client re-connect dengan token baru (setelah refresh) |
| 6.2 | User buka project yang sama di 2 tab browser | Masing-masing tab = 1 koneksi SSE terpisah, keduanya terdaftar di `Set<res>` untuk project yang sama — tidak masalah, keduanya dapat event yang sama |
| 6.3 | Backend restart/deploy (semua koneksi SSE putus) | Client `EventSource` otomatis reconnect (built-in browser behavior) setelah beberapa detik — tidak perlu penanganan khusus, tapi user mungkin lihat gap singkat data tidak realtime (dianggap acceptable untuk MVP single-instance) |
| 6.4 | User tidak lagi jadi member project (di-remove) tapi SSE connection masih terbuka | Saat `member.removed` terjadi, backend cek `projectConnections`, jika user yg di-remove punya koneksi aktif ke project itu → paksa close koneksinya (`res.end()`) |
| 6.5 | Terlalu banyak koneksi SSE bersamaan (server resource) | Set limit reasonable per instance (mis. cek jumlah total koneksi, log warning jika mendekati batas OS file descriptor) — untuk MVP scope kecil ini belum jadi masalah nyata, tapi dicatat sebagai monitoring point |
| 6.6 | Event terkirim tapi client sedang tidak subscribe (project belum dibuka) | Event hilang (tidak ada queue/replay di MVP) — TIDAK masalah karena saat client buka project, dia fetch data terkini via REST API dulu (SSE hanya utk update inkremental setelahnya, bukan sumber kebenaran state) |
| 6.7 | Proxy/load balancer di depan server memotong koneksi lama (idle timeout) | Heartbeat 30 detik mencegah ini di kebanyakan setup standar — jika masih terjadi di provider hosting tertentu, turunkan interval heartbeat |

---

## 7. API Contract

```
GET /api/projects/:projectId/stream?token=<accessToken>
Response: text/event-stream
403: (jika bukan project member — koneksi ditolak sebelum flushHeaders, response JSON biasa)
{ error: "NOT_PROJECT_MEMBER" }

GET /api/notifications/stream?token=<accessToken>
Response: text/event-stream
```

---

## 8. Acceptance Criteria

- [ ] User A memindah task di board, User B yang sedang membuka project yang sama melihat perubahan tanpa refresh, dalam <2 detik
- [ ] Actor yang melakukan aksi TIDAK menerima event dari aksinya sendiri (cegah double-update di client)
- [ ] Koneksi SSE reconnect otomatis setelah backend restart, tanpa perlu reload halaman manual
- [ ] Heartbeat mencegah koneksi terputus karena idle timeout proxy
- [ ] User yang di-remove dari project langsung ter-disconnect dari stream project tersebut
- [ ] Membuka project yang sama di 2 tab browser, keduanya tetap menerima event dengan benar
- [ ] Event duplikat (mis. akibat reconnect) tidak menyebabkan UI update dua kali (dedup via `eventId` di client)
- [ ] SSE endpoint menolak koneksi dari user yang bukan member project (403 sebelum stream dibuka)

---

## 9. Non-Functional Notes

- **Technical debt yang disengaja:** in-memory `ConnectionManager` hanya bekerja untuk single-instance backend. Jika nanti scale ke multi-instance, WAJIB migrasi broadcast layer ke Redis Pub/Sub (setiap instance subscribe ke channel Redis, bukan cuma broadcast ke koneksi lokalnya sendiri) — dicatat di parent PRD sebagai keputusan arsitektur sadar (konsisten dengan keputusan cache AIRA: single-instance dulu, Redis saat perlu)
- Monitoring: log jumlah koneksi aktif secara periodik untuk early warning sebelum resource server jadi bottleneck
- Testing: karena SSE sulit di-unit-test dengan cara konvensional, sediakan integration test dengan `EventSource` polyfill atau raw HTTP client yang baca stream response

---

*Breakdown task untuk Claude Code (single-task per instruksi + verifikasi ls/cat):*
1. *SSEConnectionManager service (in-memory, project & user channel)*
2. *Endpoint GET /stream per project + auth via query token + role validation*
3. *Endpoint GET /notifications/stream per user*
4. *Integrasi emit event di Fitur 02 (task.*), pastikan tidak broadcast ke actor sendiri*
5. *Integrasi emit event di Fitur 03 (comment.*, attachment.*, notification.created)*
6. *Integrasi emit event di Fitur 04 (member.joined, force-disconnect saat member.removed)*
7. *React hook `useProjectStream` + `useNotificationStream` dengan dedup eventId*
8. *Heartbeat mechanism + connection lifecycle (max duration, graceful close)*
