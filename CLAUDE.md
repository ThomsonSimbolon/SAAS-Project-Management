# CLAUDE.md — SaaS Project Management Platform

This file orients Claude Code (and any developer) working in this repo. Source of truth for
product scope lives in `docs/`; this file is about **how the code is organized and built**.

> Status: skeleton only. No auth, no domain models, no business routes are implemented yet.
> Follow the implementation order in "Docs & Implementation Order" below.

---

## 1. Tech Stack

| Layer | Technology |
|---|---|
| Backend | Node.js 22 + Express (ESM, `"type": "module"`) |
| Database | MySQL + Prisma ORM |
| Real-time | Server-Sent Events (SSE), native `EventSource` on the client — no WebSocket |
| Frontend | React + Vite (JavaScript, not TS), Tailwind CSS v4, react-router-dom, axios |
| Auth | JWT (short-lived access token + httpOnly refresh token cookie) |
| File storage | S3-compatible (AWS S3 / Cloudflare R2) via `@aws-sdk/client-s3` |
| Email | Resend |
| Validation | zod |
| Cache | In-memory, per-instance (single-instance MVP; Redis considered later at scale) |

> **Note:** MySQL + Prisma digunakan sebagai ORM/database layer. Untuk local dev/testing, digunakan MySQL via Docker atau local MySQL instance. Schema Prisma ada di `backend/prisma/schema.prisma`.

Full product rationale: `docs/PRD-SaaS-Project-Management.md`.

---

## 2. Repository Layout

```
backend/
  prisma/
    schema.prisma    # Prisma schema untuk MySQL
  src/
    config/       # env-driven setup (db.js, etc.)
    models/       # Prisma client wrapper classes (User.js, Project.js, dll.)
    routes/       # Express routers — thin, map HTTP verb+path to controller
    controllers/  # request/response handling, calls services, no business logic
    services/     # business logic, DB calls via Prisma, SSE emits — the "real" code
    middleware/   # auth, RBAC, rate limiting, error handling
    utils/        # pure helpers (slug generation, etc.)
    app.js        # builds & exports the Express app (NO app.listen here)
    server.js     # connects to MySQL + app.listen
  scripts/
    dev-db.js     # spins up MySQL container + Prisma migrate + app.listen
  .env.example
  .env            # local dev only, dummy secrets, git-ignored

frontend/
  src/
    components/   # reusable, presentational UI pieces
    pages/        # route-level views (one file/folder per route)
    hooks/        # custom React hooks (e.g. useProjectStream, usePaginationCache-style hooks)
    services/     # API call wrappers per domain (authService.js, projectService.js, ...)
    lib/          # cross-cutting utilities (apiClient.js, formatters, etc.)
    App.jsx       # <Routes> tree
    main.jsx      # ReactDOM root + <BrowserRouter>
  vite.config.js  # @tailwindcss/vite plugin + /api -> http://localhost:5000 proxy
  .env.example
  .env            # local dev only, git-ignored

docs/             # PRDs — product source of truth, read before implementing a feature
CLAUDE.md         # this file
```

---

## 3. Naming Conventions

- **Files:** `camelCase.js` for JS modules (`userService.js`, `apiClient.js`); Prisma wrapper model
  files are `PascalCase.js` matching the exported model name (`User.js`, `Project.js`,
  `OrganizationMember.js`).
- **React components:** `PascalCase.jsx` (`TaskCard.jsx`, `KanbanBoard.jsx`); hooks are
  `useXxx.js` (`useProjectStream.js`, `useNotificationStream.js`).
- **Routes:** one router file per resource, named after the resource in kebab/plural where it
  reads naturally (`auth.routes.js`, `organizations.routes.js`, `projects.routes.js`,
  `tasks.routes.js`, `comments.routes.js`).
- **Controllers/Services:** mirror the route resource name (`projects.controller.js`,
  `projects.service.js`).
- **Prisma/DB fields:** `camelCase`, always store tenant scope explicitly (`orgId`, `projectId`) —
  every query touching org-scoped data MUST filter by `orgId` derived from the authenticated
  user's token/session, never trust `orgId` from request body/query alone (cross-tenant leak
  prevention, see PRD Fitur 01 §8).
- **SSE event names:** `<fitur>.<aksi>` — see section 5 below.

---

## 4. Route → Controller → Service Pattern

```
routes/projects.routes.js       -> defines HTTP method + path + middleware chain
controllers/projects.controller.js -> parses req, calls service, shapes res.json()
services/projects.service.js    -> business logic, Prisma queries, plan-limit checks,
                                    SSE event emission (via sseConnectionManager)
```

Rules:
- Controllers never touch Prisma models directly — always go through a service.
- Services never touch `req`/`res` — they take plain arguments and return plain data/throw
  typed errors (`{ status, code, message }`), so they're unit-testable in isolation.
- Validation (zod schemas) lives at the top of the controller (or a dedicated
  `middleware/validate.js`), before the service is called.
- All new feature routes get mounted in `backend/src/app.js` under `/api/*` — nothing is
  mounted yet in the skeleton.

---

## 5. Realtime (SSE) Convention

Consistent with the AIRA Dashboard pattern (see `docs/PRD-Fitur-05-Realtime-SSE.md`):

- **Event naming:** `<fitur>.<aksi>` (e.g. `task.created`, `task.moved`, `comment.created`,
  `member.joined`, `notification.created`).
- **Every event payload includes `eventId`** — a UUID v4 generated at the moment the action
  happens, also used as the SSE `id:` field. Clients dedup on `eventId`.
- **Exclude actor:** the user who performed the action never receives their own event back
  (their client already did an optimistic update). `ConnectionManager.broadcastToProject(...,
  excludeUserId)`.
- **Heartbeat:** send a `: heartbeat` SSE comment every 30 seconds to keep the connection alive
  through proxies/load balancers.
- **Auth:** SSE endpoints authenticate via `?token=<accessToken>` query param (EventSource can't
  send custom headers) — use a short-lived access token only, never the refresh token.
- **Transport:** in-memory `ConnectionManager` (`Map<projectId, Set<res>>` and
  `Map<userId, Set<res>>`), single backend instance for MVP. Documented technical debt: migrate
  to Redis Pub/Sub if/when scaling to multiple instances.
- Two stream endpoints: `GET /api/projects/:projectId/stream` (per-project) and
  `GET /api/notifications/stream` (per-user, opened once at login).

---

## 6. RBAC & Plan Limits

**Roles (org/project scoped):** `owner` > `admin` > `project_manager` > `member` (`viewer` is
phase 2, not MVP). Full permission matrix: `docs/PRD-SaaS-Project-Management.md` §3.2 and the
per-fitur RBAC tables in `docs/PRD-Fitur-02-*.md` §5 and `docs/PRD-Fitur-04-*.md` §5.

Key rules to enforce on the backend (never trust the frontend for this):
- Every org-scoped endpoint checks the requester is an **active** `OrganizationMember` of the
  target `orgId` *before* checking role — membership check first, role check second.
- `project_manager` role additionally requires being the creator/member of that specific
  project, not just having the role at the org level.
- **Free plan limits** (`docs/PRD-SaaS-Project-Management.md` §10): max 3 projects, max 5
  members, 1 workspace, 500MB storage. Enforce with a DB count check
  (`Project.countDocuments({ orgId, status: 'active' })` vs
  `organization.planLimits.maxProjects`, similarly for members/storage) at the point of
  creation/upload — never rely on frontend validation alone.

---

## 6a. Deliberate Contract Addition: `GET /api/auth/me`

Not in the original Fitur 01 PRD's §6/§8 API contract tables — added after all 5 fiturs were
integration-tested, to close a real gap found during end-to-end verification, not an
ad-hoc/undocumented endpoint. Recorded here so it doesn't look like scope creep later.

**The gap:** `POST /api/auth/login` and `POST /api/auth/refresh` never returned `orgId` (or any
org info). A returning user who lands on/reloads `/dashboard` has no `orgId` in memory, and the
frontend's only fallback — "guess `orgId` from the user's first project" — is circular, because
`GET /api/projects` itself requires `orgId` as a query param. There was no endpoint at all for
"who am I, and which orgs do I belong to."

**The contract:**
```
GET /api/auth/me   (protected — Authorization: Bearer <accessToken>)
→ 200 {
    user: { _id, name, email, emailVerifiedAt, avatarUrl },
    organizations: [
      { _id, name, slug, role, plan, planLimits }
    ]
  }
```
- `organizations` = every `Organization` where the caller has an **active** `OrganizationMember`
  (`role` from the membership row, `plan`/`planLimits` from the `Organization` document itself).
  A user with no active membership gets `organizations: []` — not an error.
- Never returns `passwordHash` or any other sensitive field.
- `/login` and `/refresh` response shapes are intentionally left untouched — this is a separate
  endpoint, called once after login and once after silent-refresh-on-mount, not a field bolted
  onto an existing response.

Implementation: `backend/src/routes/auth.routes.js` (`GET /me`, behind `authenticate()`),
`backend/src/controllers/auth.controller.js` (`me`), `backend/src/services/auth.service.js`
(`getMe`). Frontend wiring: `frontend/src/hooks/useAuth.jsx` calls it after login and after
mount-time silent refresh; `frontend/src/hooks/useResolvedOrgId.js` reads `organizations` from it
instead of the old circular "first project" guess.

---

## 6b. Deliberate Contract Addition: `PATCH /api/boards/:boardId/columns/reorder`

`docs/PRD-Fitur-02-Project-Task-Kanban.md` has an internal inconsistency: §4.2 step 3 names
`PATCH /api/boards/:boardId/columns/reorder`, but §8 (API Contract) never defines it — only
`PATCH /api/boards/:boardId/columns/:columnId` with an optional `order` field exists there. The
original implementation followed §8 literally: a column drag-drop reorder was persisted as N
separate `updateColumn` calls (one per column), which is **not atomic** — if one of those N
requests failed partway through, the board was left with a half-applied column order.

**The fix:** added the endpoint §4.2 already names, closing the gap rather than picking a side.

**The contract:**
```
PATCH /api/boards/:boardId/columns/reorder   (requireBoardAccess('project_manager'), same RBAC
                                               as every other column-management endpoint)
Body: { columns: [{ columnId, order }, ...] }  // FULL new order for every column on the board
200: { board }
400: { error: "DUPLICATE_COLUMN_ID" }     // a columnId appears more than once in the payload
400: { error: "COLUMNS_INCOMPLETE" }      // payload doesn't cover every column on the board
400: { error: "INVALID_COLUMN_ORDER" }    // order values aren't a dense 0..n-1 permutation
404: { error: "COLUMN_NOT_FOUND" }        // a columnId doesn't belong to this board
```
- Applied as ONE atomic `board.save()` — `Board.columns` is an embedded subdocument array on a
  single document (see §2/models/Board.js), so a single save already gives document-level
  atomicity; no `withTransaction`/session is used. With MySQL/Prisma, the update uses
  `prisma.$transaction` for atomicity where needed. All validation runs before any mutation,
  so a rejected request never touches the board — a 400/404 on this endpoint always leaves
  the existing column order untouched.
- **Route registration order matters:** `/:boardId/columns/reorder` is registered BEFORE
  `/:boardId/columns/:columnId` in `boards.routes.js` — otherwise Express would match the literal
  path segment `"reorder"` as `:columnId` and misroute every reorder request into `updateColumn`.
- `PATCH /api/boards/:boardId/columns/:columnId` is untouched and still the contract for renaming
  a column (and for repositioning a single column) — this addition does not replace it.
- No SSE event is emitted for this endpoint — column add/rename/delete (`boards.service.js`)
  don't emit SSE events either, so reorder doesn't invent one to stay consistent with that.

Implementation: `backend/src/routes/boards.routes.js`, `backend/src/controllers/boards.controller.js`
(`reorderColumns`), `backend/src/services/boards.service.js` (`reorderColumns`). Frontend wiring:
`frontend/src/services/boardService.js` (`reorderColumns`, now a single API call instead of N),
consumed unchanged by `frontend/src/pages/ProjectBoard.jsx`'s `handleReorderColumns` (optimistic
update + rollback-on-failure + toast, same as before).

---

## 7. Running Locally

This environment uses MySQL + Prisma. Database connection is required.

```bash
# Prerequisites
# - Docker installed and running
# - MySQL available via Docker or local installation

# Backend — real MySQL database
cd backend
cp .env.example .env   # then fill in real values (see env vars below)
npm install
npx prisma migrate dev   # run migrations (first time only)
npx prisma generate      # generate Prisma client
npm run dev              # nodemon src/server.js

# Backend — with Docker MySQL (if no local MySQL)
cd backend
docker run -d --name mysql-dev -p 3306:3306 \
  -e MYSQL_ROOT_PASSWORD=root -e MYSQL_DATABASE=saas_pm \
  mysql:8
# Then run migrations and dev as above

# Frontend
cd frontend
cp .env.example .env
npm install
npm run dev               # http://localhost:5173, proxies /api -> http://localhost:5000
npm run build              # production build (vite build)
```

Backend env vars (see `backend/.env.example`): `DATABASE_URL`, `PORT`, `JWT_ACCESS_SECRET`,
`JWT_REFRESH_SECRET`, `APP_URL`, `API_URL`, `RESEND_API_KEY`, `MAIL_FROM`, `S3_ENDPOINT`,
`S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_BUCKET`.

Frontend env vars (see `frontend/.env.example`): `VITE_API_URL`.

---

## 8. Docs & Implementation Order

All product/feature specs live in `docs/` and are execution-ready (schema, flows, RBAC, edge
cases, API contracts, acceptance criteria):

1. `docs/PRD-SaaS-Project-Management.md` — parent PRD, source of truth for architecture/scope
2. `docs/PRD-Fitur-01-Auth-Organization.md` — register/login/verify email/forgot password/create org
3. `docs/PRD-Fitur-02-Project-Task-Kanban.md` — project/board/column/task CRUD, drag-drop, fractional indexing
4. `docs/PRD-Fitur-03-Comment-Collaboration.md` — comments, mentions, in-app notifications, attachments
5. `docs/PRD-Fitur-04-RBAC-Member-Management.md` — invite member, role management, transfer ownership
6. `docs/PRD-Fitur-05-Realtime-SSE.md` — shared SSE infra consumed by fitur 02/03/04

**Recommended implementation order: 01 → 02 → 04 → 03 → 05.** RBAC/member management comes
before comments because mentions need the project member list; realtime comes last because it
wires together events already contracted in each feature PRD (integration, not redesign).

Design system guidelines (dark mode tokens, Kanban card style, responsive rules, empty states)
are in `docs/PRD-SaaS-Project-Management.md` §11 — already reflected in
`frontend/src/index.css`'s CSS variables (neutral palette, 1 accent, green/yellow/red status
colors, class-based `.dark` toggle, Inter font).

---

## 9. Testing

**Regression test suite infrastructure for backend API.** Regression tests capture manual verification scenarios to prevent silent breakage as the codebase evolves. All tests use real API endpoints (not direct DB mocks) to ensure the full flow is tested alongside the test setup.

### Quick start

```bash
cd backend
npm test              # run all tests once
npm run test:watch   # watch mode (re-run on file change)
npm run test:coverage # (coverage support: requires --coverage in vitest)
```

### Architecture

**Vitest + Supertest + MySQL test database (via Prisma)**

- **Vitest** (`vitest.config.js`): test runner, environment=node, globals=true, serial execution (`singleThread`)
- **Supertest** (`tests/helpers/request.js`): HTTP testing against the app without a listening server
- **MySQL test database** (`tests/setup.js`): Uses a separate test database via Prisma
  - Creates fresh schema at `beforeAll`
  - Uses `prisma.$executeRaw` TRUNCATE for test isolation at `beforeEach`
  - Drops all tables at `afterAll`

### Test structure

```
backend/tests/
  setup.js           # Vitest setup: Prisma test database lifecycle, table clearing
  auth.test.js       # Feature 01 (Fitur 01) — auth regression tests
  helpers/
    index.js         # Central export for all helpers
    request.js       # Supertest app wrapper
    factories.js     # API-based test factories (register, verify, login, etc.)
    tokens.js        # DB token extraction (verification, password reset, refresh)
```

### Helper contracts

**All helpers are in `backend/tests/helpers/index.js`** and must be consumed exactly as documented below. Do NOT add new helpers without updating this section.

#### `request`
- **Type**: Supertest instance
- **Usage**: `request.post('/api/auth/register').send({...})`
- **Returns**: Supertest response object with `.status`, `.body`, `.headers`
- **Note**: Manages cookies (refresh token) automatically across requests

#### Factories (API-based state builders)

```javascript
// User registration + email verification token
await registerUser({ name?, email?, password? })
  → { user: { _id, name, email, emailVerifiedAt }, email, password }

// Email verification (single-use)
await verifyUser(userId)
  → true

// User login
await loginUser({ email, password })
  → { user: {...}, accessToken, hasOrganization }

// Get authenticated user + organizations
await getMe(accessToken)
  → { user: {...}, organizations: [{...}] }

// Organization creation
await createOrganization({ accessToken, name? })
  → { organization: { _id, name, slug, plan, planLimits } }

// Combined: register → verify → login
await registerVerifyAndLoginUser({ name?, email?, password? })
  → { user, email, password, accessToken }

// Combined: register → verify → login → createOrganization
await completeOnboarding({ name?, email?, password?, orgName? })
  → { user, accessToken, organization }

// Password reset (after forgotPassword)
await resetPassword(userId, newPassword)
  → true
```

**Critical behavior:**
- All factories use real API endpoints, not DB inserts
- Factories throw descriptively on failure
- Factories return plain objects (no model instances)
- Factories handle email token extraction from DB automatically (since email is mocked)

#### Token extractors

```javascript
// Get email verification token from DB (latest, unused, not expired)
await getVerificationToken(userId)
  → "hex-encoded-token-string"

// Get password reset token from DB
await getPasswordResetToken(userId)
  → "hex-encoded-token-string"

// Get all active (not revoked, not expired) refresh tokens for a user
await getRefreshTokens(userId)
  → ["token-hash-1", "token-hash-2", ...]
```

**Note**: These extract from the DB because the dev environment has no real email provider. Never call these in production code.

### Test environment

- `NODE_ENV=test` in vitest setup to disable IP-based rate limiter (per-email brute-force is always active)
- Serial execution (`singleThread: true`) to avoid DB state races
- 60s timeout per test
- 120s timeout per setup/teardown hook

### Example test pattern (Arrange-Act-Assert)

```javascript
it('should create org with unique slug on name collision', async () => {
  // Arrange: set up two verified users with tokens
  const { accessToken: token1 } = await registerVerifyAndLoginUser({
    email: 'user1@example.com',
  });
  const { accessToken: token2 } = await registerVerifyAndLoginUser({
    email: 'user2@example.com',
  });

  // Act: both create orgs with same name
  const res1 = await request
    .post('/api/organizations')
    .set('Authorization', `Bearer ${token1}`)
    .send({ name: 'ACME Corp' });

  const res2 = await request
    .post('/api/organizations')
    .set('Authorization', `Bearer ${token2}`)
    .send({ name: 'ACME Corp' });

  // Assert: slugs are unique (base + suffix)
  expect(res1.status).toBe(201);
  expect(res2.status).toBe(201);
  expect(res1.body.organization.slug).toBe('acme-corp');
  expect(res2.body.organization.slug).toBe('acme-corp-2');
});
```

### Known limitations

1. **Rate limiter is skipped in tests** — The IP-based blanket rate limiter in `auth.routes.js` would block requests from localhost after ~50 calls. It's disabled when `NODE_ENV=test`. Per-email brute-force protection (loginAttemptTracker) is always active and tested separately.

2. **MySQL test database** — Tests use a separate test database configured via `DATABASE_URL` in test environment. Ensure test DB is accessible and has proper schema before running tests.

3. **Test-scoped state** — Factories (register, login, etc.) create records in the test DB that survive across multiple function calls within the same test. Use `beforeEach` table clearing (automatic via TRUNCATE) or explicit Prisma deletes to reset between tests if needed.

### Adding new test suites

For Fitur 02, 03, 04, 05 (future implementations):

1. Create `backend/tests/<feature>.test.js`
2. Import helpers from `backend/tests/helpers/index.js`
3. Follow the Arrange-Act-Assert pattern
4. Factories should use API endpoints, not direct DB inserts
5. Use the existing factories (registerVerifyAndLoginUser, completeOnboarding) where possible
6. If you need a new factory (e.g., createProject, inviteMember), add it to `factories.js` and update this documentation
