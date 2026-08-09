import jwt from 'jsonwebtoken';
import AppError from '../utils/AppError.js';

/**
 * Verifies the access token JWT sent in `Authorization: Bearer <token>`.
 * On success, attaches `{ id, email }` to `req.user`.
 *
 * Reusable across every protected route in the app (organizations, projects,
 * tasks, comments, ...) — import this, don't reimplement token verification.
 */
export function authenticate(req, res, next) {
  const header = req.headers.authorization;

  if (!header || !header.startsWith('Bearer ')) {
    return next(new AppError(401, 'UNAUTHORIZED', 'Token akses tidak ditemukan'));
  }

  const token = header.slice('Bearer '.length).trim();

  try {
    const payload = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
    req.user = { id: payload.sub, email: payload.email };
    next();
  } catch (err) {
    next(new AppError(401, 'UNAUTHORIZED', 'Token akses tidak valid atau sudah expired'));
  }
}

/**
 * Like authenticate(), but never rejects the request — used by public
 * endpoints (PRD Fitur 04 §4.2/§8: GET /api/invitations/:token) that need
 * to know the current user WHEN logged in (to compute `emailMatches`)
 * without requiring login. Silently ignores a missing/invalid/expired
 * token instead of erroring.
 */
export function optionalAuthenticate(req, res, next) {
  const header = req.headers.authorization;

  if (!header || !header.startsWith('Bearer ')) {
    return next();
  }

  const token = header.slice('Bearer '.length).trim();

  try {
    const payload = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
    req.user = { id: payload.sub, email: payload.email };
  } catch {
    // Soft-auth: an invalid/expired token on this path is not an error.
  }

  next();
}

/**
 * SSE-flavored auth — PRD Fitur 05 §4.1. Native browser `EventSource` cannot
 * send a custom `Authorization` header, so SSE endpoints
 * (GET /api/projects/:projectId/stream, GET /api/notifications/stream)
 * authenticate via `?token=<accessToken>` query param instead. Verifies the
 * SAME short-lived access token (never the refresh token) with the SAME JWT
 * secret as `authenticate()` — this is intentionally the only difference
 * between the two (where the token is read from), so it fails/succeeds
 * exactly like header-based auth otherwise.
 *
 * CRITICAL ordering requirement (PRD §3/§4.1/§7): this MUST run — and MUST
 * reject with a normal 401 JSON response via `next(err)` — BEFORE the SSE
 * route handler ever calls `res.flushHeaders()`. Because this is plain
 * Express middleware (not the handler itself), an auth failure here goes
 * straight to the centralized error handler in app.js and the stream
 * handler in controllers/stream.controller.js never even runs.
 *
 * Known trade-off (PRD §4.1, accepted for MVP): a token in a query string can
 * end up in server access logs. Mitigated by (a) using a short-lived (15
 * min) access token, never the refresh token, and (b) this app has no
 * request-logging middleware (e.g. morgan) configured that would persist
 * full query strings — if one is added later, the SSE routes' query string
 * MUST be redacted there.
 */
export function authenticateSSE(req, res, next) {
  const token = req.query?.token;

  if (!token) {
    return next(new AppError(401, 'UNAUTHORIZED', 'Token akses tidak ditemukan'));
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
    req.user = { id: payload.sub, email: payload.email };
    next();
  } catch (err) {
    next(new AppError(401, 'UNAUTHORIZED', 'Token akses tidak valid atau sudah expired'));
  }
}

export default authenticate;
