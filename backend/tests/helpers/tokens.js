import EmailVerificationToken from '../../src/models/EmailVerificationToken.js';
import PasswordResetToken from '../../src/models/PasswordResetToken.js';
import RefreshToken from '../../src/models/RefreshToken.js';

/**
 * Utilities for extracting one-time use tokens from the database.
 *
 * In development, email is a no-op console.log (see emailService.js), so tests
 * cannot parse tokens from email. Instead, these helpers query the database
 * directly to retrieve tokens for use in subsequent test steps.
 *
 * All helpers assume exactly one valid token exists in the DB (not expired,
 * not already used). They throw if the token cannot be found.
 */

/**
 * Fetch the most recent verification token for a user.
 * @param {string} userId — ObjectId from User doc
 * @returns {Promise<string>} — raw token value (never used, not expired)
 */
export async function getVerificationToken(userId) {
  const doc = await EmailVerificationToken.findOne({
    userId,
    usedAt: null, // not yet used
    expiresAt: { $gt: new Date() }, // not expired
  }).sort({ createdAt: -1 });

  if (!doc) {
    throw new Error(`No valid verification token found for user ${userId}`);
  }

  return doc.token;
}

/**
 * Fetch the most recent password reset token for a user.
 * @param {string} userId — ObjectId from User doc
 * @returns {Promise<string>} — raw token value (never used, not expired)
 */
export async function getPasswordResetToken(userId) {
  const doc = await PasswordResetToken.findOne({
    userId,
    usedAt: null,
    expiresAt: { $gt: new Date() },
  }).sort({ createdAt: -1 });

  if (!doc) {
    throw new Error(`No valid password reset token found for user ${userId}`);
  }

  return doc.token;
}

/**
 * Fetch all active refresh tokens (raw token hashes) for a user.
 * Useful for testing token rotation and revocation.
 * @param {string} userId
 * @returns {Promise<Array<string>>} — tokenHash values (not revoked, not expired)
 */
export async function getRefreshTokens(userId) {
  const docs = await RefreshToken.find({
    userId,
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  });

  return docs.map((doc) => doc.tokenHash);
}
