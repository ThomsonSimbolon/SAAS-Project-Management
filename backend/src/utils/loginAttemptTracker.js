/**
 * In-memory login brute-force tracker — PRD Fitur 01 §5.7.
 * "max 5 percobaan gagal per email per 15 menit -> lock sementara".
 *
 * Per CLAUDE.md's cache convention (in-memory, per-instance, single backend
 * instance for MVP). Documented technical debt: this state is lost on
 * restart and not shared across instances — migrate to Redis if/when scaling
 * horizontally.
 */

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;

/** @type {Map<string, { count: number, firstAttemptAt: number, lockedUntil: number | null }>} */
const attempts = new Map();

function normalize(email) {
  return email.trim().toLowerCase();
}

function getRecord(email) {
  const key = normalize(email);
  const record = attempts.get(key);
  if (!record) return null;

  const now = Date.now();
  const lockExpired = record.lockedUntil && now > record.lockedUntil;
  const windowExpired = !record.lockedUntil && now - record.firstAttemptAt > WINDOW_MS;

  if (lockExpired || windowExpired) {
    attempts.delete(key);
    return null;
  }

  return record;
}

/**
 * @param {string} email
 * @returns {boolean} true if this email is currently locked out
 */
export function isLocked(email) {
  const record = getRecord(email);
  return Boolean(record && record.lockedUntil);
}

/**
 * @param {string} email
 * @returns {number} seconds remaining until the lock is lifted (0 if not locked)
 */
export function getRetryAfterSeconds(email) {
  const record = getRecord(email);
  if (!record || !record.lockedUntil) return 0;
  return Math.max(0, Math.ceil((record.lockedUntil - Date.now()) / 1000));
}

/**
 * Record a failed login attempt. Locks the email out once MAX_ATTEMPTS is
 * reached within the rolling window.
 * @param {string} email
 */
export function registerFailure(email) {
  const key = normalize(email);
  const now = Date.now();
  const existing = getRecord(email);

  const record = existing || { count: 0, firstAttemptAt: now, lockedUntil: null };
  record.count += 1;

  if (record.count >= MAX_ATTEMPTS) {
    record.lockedUntil = now + WINDOW_MS;
  }

  attempts.set(key, record);
}

/**
 * Clear all tracked failures for an email (called on successful login).
 * @param {string} email
 */
export function resetAttempts(email) {
  attempts.delete(normalize(email));
}
