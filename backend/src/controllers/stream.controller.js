import sseConnectionManager from '../services/sseConnectionManager.js';

/**
 * PRD Fitur 05 §4.3 — heartbeat every 30s to keep the connection alive
 * through proxies/load balancers that would otherwise idle-timeout it.
 */
const HEARTBEAT_INTERVAL_MS = 30 * 1000;

/**
 * PRD §6.1 — cap connection lifetime so a stale access token used to open
 * the connection can't keep an SSE stream "logged in" forever (SSE never
 * re-validates the token per-event once the connection is open). When this
 * fires we tell the client via a dedicated `connection.expiring` event and
 * close; the browser's native `EventSource` auto-reconnects (PRD §6.3),
 * which forces a fresh `?token=` query param (hopefully refreshed by then).
 */
const MAX_CONNECTION_DURATION_MS = 20 * 60 * 1000;

/**
 * Sets the exact SSE response headers required by the PRD (§4.3/§6.7):
 *   - Content-Type: text/event-stream
 *   - Cache-Control: no-cache        (never let a proxy cache the stream)
 *   - Connection: keep-alive
 *   - X-Accel-Buffering: no          (disable nginx's response buffering,
 *     which would otherwise batch/delay SSE frames instead of flushing them
 *     immediately)
 *
 * @param {import('express').Response} res
 */
function setSSEHeaders(res) {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
}

function writeConnectedEvent(res, payload) {
  res.write(`event: connected\n`);
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

function writeExpiringEvent(res) {
  res.write(`event: connection.expiring\n`);
  res.write(`data: ${JSON.stringify({ reason: 'max_duration_reached' })}\n\n`);
}

/**
 * GET /api/projects/:projectId/stream?token=<accessToken>
 *
 * By the time this handler runs, `middleware/auth.js`'s `authenticateSSE`
 * AND `middleware/rbac.js`'s `requireProjectAccess('member')` have ALREADY
 * verified the token and the caller's project membership (see
 * routes/sse.routes.js) — an unauthenticated/unauthorized request never
 * reaches this function at all (it gets a normal 401/403 JSON response from
 * the centralized error handler instead). So it's safe to flushHeaders()
 * here: auth-before-flush is enforced by MIDDLEWARE ORDER, not by anything
 * inside this handler.
 */
export function projectStream(req, res) {
  const { projectId } = req.params;
  const userId = req.user.id;

  setSSEHeaders(res);
  res.flushHeaders();

  const connection = sseConnectionManager.subscribeToProject(projectId, userId, res);
  console.log(
    `[sse] project ${projectId}: connection OPENED (user ${userId}), now ${sseConnectionManager.getProjectConnectionCount(projectId)} on this project`
  );

  writeConnectedEvent(res, { projectId, userId });

  const heartbeat = setInterval(() => {
    res.write(': heartbeat\n\n');
  }, HEARTBEAT_INTERVAL_MS);

  const maxDurationTimer = setTimeout(() => {
    writeExpiringEvent(res);
    res.end();
  }, MAX_CONNECTION_DURATION_MS);

  req.on('close', () => {
    clearInterval(heartbeat);
    clearTimeout(maxDurationTimer);
    sseConnectionManager.unsubscribeFromProject(projectId, connection);
    console.log(
      `[sse] project ${projectId}: connection CLOSED (user ${userId}), now ${sseConnectionManager.getProjectConnectionCount(projectId)} on this project`
    );
  });
}

/**
 * GET /api/notifications/stream?token=<accessToken>
 *
 * Per-user stream (PRD §4.5) — opened once at login, stays open for the
 * whole session independent of which project (if any) is currently being
 * viewed. Same auth-before-flush guarantee as projectStream, via
 * `authenticateSSE` running as middleware in routes/sse.routes.js.
 */
export function notificationStream(req, res) {
  const userId = req.user.id;

  setSSEHeaders(res);
  res.flushHeaders();

  sseConnectionManager.subscribeToUser(userId, res);
  console.log(
    `[sse] notifications: connection OPENED (user ${userId}), now ${sseConnectionManager.getUserConnectionCount(userId)} for this user`
  );

  writeConnectedEvent(res, { userId });

  const heartbeat = setInterval(() => {
    res.write(': heartbeat\n\n');
  }, HEARTBEAT_INTERVAL_MS);

  const maxDurationTimer = setTimeout(() => {
    writeExpiringEvent(res);
    res.end();
  }, MAX_CONNECTION_DURATION_MS);

  req.on('close', () => {
    clearInterval(heartbeat);
    clearTimeout(maxDurationTimer);
    sseConnectionManager.unsubscribeFromUser(userId, res);
    console.log(
      `[sse] notifications: connection CLOSED (user ${userId}), now ${sseConnectionManager.getUserConnectionCount(userId)} for this user`
    );
  });
}

export default { projectStream, notificationStream };
