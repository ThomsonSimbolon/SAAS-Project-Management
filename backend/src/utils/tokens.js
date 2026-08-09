import crypto from 'crypto';

/**
 * Generate a random opaque token, hex-encoded.
 * @param {number} bytes
 * @returns {string}
 */
export function generateRawToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

/**
 * Deterministic hash of a raw token, used for looking up RefreshToken
 * documents by hash without ever storing the raw value in the DB.
 * @param {string} rawToken
 * @returns {string}
 */
export function hashToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}
