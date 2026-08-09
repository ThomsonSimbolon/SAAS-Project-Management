import { Router } from 'express';
import { authenticateSSE } from '../middleware/auth.js';
import { requireProjectAccess } from '../middleware/rbac.js';
import * as streamController from '../controllers/stream.controller.js';

/**
 * SSE stream endpoints — PRD Fitur 05 §4.1/§4.5/§7.
 *
 * IMPORTANT — mounting order (see app.js): this router MUST be mounted
 * BEFORE routes/projects.routes.js and routes/notifications.routes.js.
 * Both of those routers apply `router.use(authenticate)` — HEADER-based
 * auth — to every request that enters them, including requests that don't
 * match any of their own routes (Express runs a router's `.use()`
 * middleware for ANY sub-path before it even attempts to match a specific
 * route). A header-less `EventSource` request to
 * `/api/projects/:projectId/stream` would therefore be rejected with 401 by
 * projects.routes.js's blanket `authenticate` BEFORE ever reaching this
 * router's own query-token auth, if this router were registered after it.
 *
 * Registering the two full, concrete paths below FIRST means Express
 * matches and fully handles them right here; requests for every other
 * `/api/projects/*` or `/api/notifications/*` path simply don't match
 * either `router.get()` below and fall through to the routers mounted
 * afterward, unaffected.
 */
const router = Router();

// GET /api/projects/:projectId/stream?token=<accessToken>
// Order matters: authenticateSSE (token -> req.user) THEN requireProjectAccess
// (project-membership check) THEN the handler — both run to completion
// (or reject with a plain JSON 401/403) before controllers/stream.controller.js
// ever calls res.flushHeaders() (PRD §3/§7).
router.get(
  '/api/projects/:projectId/stream',
  authenticateSSE,
  requireProjectAccess('member'),
  streamController.projectStream
);

// GET /api/notifications/stream?token=<accessToken>
// Per-user stream — no project/org scoping needed, just "is this a valid
// access token" (PRD §4.5).
router.get('/api/notifications/stream', authenticateSSE, streamController.notificationStream);

export default router;
