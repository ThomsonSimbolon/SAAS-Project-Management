import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';

import User from '../models/User.js';
import Organization from '../models/Organization.js';
import OrganizationMember from '../models/OrganizationMember.js';
import EmailVerificationToken from '../models/EmailVerificationToken.js';
import RefreshToken from '../models/RefreshToken.js';
import PasswordResetToken from '../models/PasswordResetToken.js';
import AppError from '../utils/AppError.js';
import { generateRawToken, hashToken } from '../utils/tokens.js';
import * as emailService from './emailService.js';
import * as storageService from './storageService.js';
import {
  isLocked,
  getRetryAfterSeconds,
  registerFailure,
  resetAttempts,
} from '../utils/loginAttemptTracker.js';

const BCRYPT_COST = 12;
const ACCESS_TOKEN_TTL = '15m';
const EMAIL_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000; // 24 jam
const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 hari
const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000; // 1 jam

function signAccessToken(user) {
  return jwt.sign({ sub: user._id.toString(), email: user.email }, process.env.JWT_ACCESS_SECRET, {
    expiresIn: ACCESS_TOKEN_TTL,
  });
}

function publicUser(user) {
  return {
    _id: user._id,
    name: user.name,
    email: user.email,
    emailVerifiedAt: user.emailVerifiedAt,
  };
}

/**
 * GET /api/auth/me — closes the identity/org-resolution gap documented in
 * CLAUDE.md §8a: neither `/login` nor `/refresh` return `orgId`, and there
 * was previously no way for a returning user (fresh page load, no in-memory
 * state) to learn which organization(s) they belong to without a circular
 * "guess orgId from the first project" fallback (which itself needs orgId
 * to call `GET /api/projects`). This is a deliberate, separate endpoint
 * (never folded into `/login` or `/refresh` — their contracts are frozen)
 * that the frontend calls once after login and once after silent-refresh on
 * mount to hydrate `{ user, organizations }`.
 *
 * `organizations` includes only ACTIVE memberships (`status: 'active'`) —
 * invited-but-not-joined or removed memberships are invisible here, same
 * rule as `loginUser`'s `hasOrganization` check. A user with zero active
 * memberships gets `organizations: []`, not an error (PRD Fitur 01 has no
 * concept of a user who *must* belong to an org).
 *
 * Never returns `passwordHash` or any other sensitive field — reuses
 * `publicUser()` plus an explicit allowlist for the org shape below.
 *
 * @param {string} userId
 */
export async function getMe(userId) {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError(401, 'UNAUTHORIZED', 'User tidak ditemukan');
  }

  const memberships = await OrganizationMember.find({ userId, status: 'active' });
  const orgIds = memberships.map((membership) => membership.orgId);
  const orgs = await Organization.find({ _id: { $in: orgIds } });
  const orgById = new Map(orgs.map((org) => [org._id.toString(), org]));

  const organizations = memberships
    .map((membership) => {
      const org = orgById.get(membership.orgId.toString());
      if (!org) return null; // guard against a dangling ref to a deleted org
      return {
        _id: org._id,
        name: org.name,
        slug: org.slug,
        role: membership.role,
        plan: org.plan,
        planLimits: org.planLimits,
      };
    })
    .filter(Boolean);

  return {
    user: {
      _id: user._id,
      name: user.name,
      email: user.email,
      emailVerifiedAt: user.emailVerifiedAt,
      avatarUrl: user.avatarUrl,
    },
    organizations,
  };
}

/**
 * PRD Fitur 01 §4.1 / §5.1
 * @param {{ name: string, email: string, password: string }} params
 */
export async function registerUser({ name, email, password }) {
  const normalizedEmail = email.toLowerCase().trim();

  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    throw new AppError(409, 'EMAIL_TAKEN', 'Email sudah terdaftar');
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  const user = await User.create({ name, email: normalizedEmail, passwordHash });

  const rawToken = generateRawToken();
  await EmailVerificationToken.create({
    userId: user._id,
    token: rawToken,
    expiresAt: new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS),
  });

  try {
    await emailService.sendVerificationEmail(user.email, rawToken);
  } catch (err) {
    // Registration should not fail just because the email provider hiccuped.
    console.error('[auth.service] Failed to send verification email:', err);
  }

  return publicUser(user);
}

/**
 * PRD Fitur 01 §4.2 / §5.4
 * @param {string} rawToken
 */
export async function verifyEmail(rawToken) {
  const tokenDoc = rawToken ? await EmailVerificationToken.findOne({ token: rawToken }) : null;

  if (!tokenDoc || tokenDoc.usedAt || tokenDoc.expiresAt.getTime() < Date.now()) {
    throw new AppError(400, 'TOKEN_INVALID_OR_EXPIRED', 'Token tidak valid atau sudah expired');
  }

  tokenDoc.usedAt = new Date();
  await tokenDoc.save();

  await User.findByIdAndUpdate(tokenDoc.userId, { emailVerifiedAt: new Date() });

  return true;
}

/**
 * PRD Fitur 01 §5.4 — "Kirim ulang email verifikasi" affordance for an
 * expired/invalid verification link. Not in §6's original API contract
 * table, but §5.4's edge-case behavior explicitly requires this action to
 * exist somewhere, and the frontend already calls
 * `POST /api/auth/resend-verification` (see authService.js) — so this
 * closes that gap rather than adding a new feature.
 *
 * Mirrors forgotPassword's anti-enumeration shape exactly (§4.5): always
 * resolves without throwing, regardless of whether the email exists or is
 * already verified, so a caller can never learn either fact from the
 * response. Already covered by auth.routes.js's blanket
 * IP-based rate limiter (50 req/15min) on top of that.
 *
 * @param {string} email
 */
export async function resendVerificationEmail(email) {
  const normalizedEmail = email.toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail });

  if (user && !user.emailVerifiedAt) {
    // Invalidate any still-pending token first so an old, possibly-shared
    // link can't be used after this newer one is issued.
    await EmailVerificationToken.deleteMany({ userId: user._id, usedAt: null });

    const rawToken = generateRawToken();
    await EmailVerificationToken.create({
      userId: user._id,
      token: rawToken,
      expiresAt: new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS),
    });

    try {
      await emailService.sendVerificationEmail(user.email, rawToken);
    } catch (err) {
      console.error('[auth.service] Failed to send verification email (resend):', err);
    }
  }
  // user === null, or already verified -> silently no-op (never reveal which).
}

/**
 * PRD Fitur 01 §4.3 / §5.7
 * @param {{ email: string, password: string }} params
 */
export async function loginUser({ email, password }) {
  const normalizedEmail = email.toLowerCase().trim();

  if (isLocked(normalizedEmail)) {
    throw new AppError(429, 'TOO_MANY_ATTEMPTS', 'Terlalu banyak percobaan login, coba lagi nanti', {
      retryAfter: getRetryAfterSeconds(normalizedEmail),
    });
  }

  const user = await User.findOne({ email: normalizedEmail });
  const passwordMatches = user ? await bcrypt.compare(password, user.passwordHash) : false;

  if (!user || !passwordMatches) {
    registerFailure(normalizedEmail);

    if (isLocked(normalizedEmail)) {
      throw new AppError(429, 'TOO_MANY_ATTEMPTS', 'Terlalu banyak percobaan login, coba lagi nanti', {
        retryAfter: getRetryAfterSeconds(normalizedEmail),
      });
    }

    // Deliberately generic — do not reveal whether the email exists.
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Email atau password salah');
  }

  resetAttempts(normalizedEmail);

  const accessToken = signAccessToken(user);

  const rawRefreshToken = generateRawToken(40);
  await RefreshToken.create({
    userId: user._id,
    tokenHash: hashToken(rawRefreshToken),
    expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
  });

  const hasOrganization = Boolean(
    await OrganizationMember.exists({ userId: user._id, status: 'active' })
  );

  return {
    accessToken,
    refreshToken: rawRefreshToken,
    user: publicUser(user),
    hasOrganization,
  };
}

/**
 * PRD Fitur 01 §4.6 / §5.5 — rotates the refresh token on every use.
 * @param {string} rawRefreshToken
 */
export async function refreshAccessToken(rawRefreshToken) {
  if (!rawRefreshToken) {
    throw new AppError(401, 'REFRESH_INVALID', 'Refresh token tidak valid');
  }

  const tokenHash = hashToken(rawRefreshToken);
  const tokenDoc = await RefreshToken.findOne({ tokenHash });

  if (!tokenDoc || tokenDoc.revokedAt || tokenDoc.expiresAt.getTime() < Date.now()) {
    throw new AppError(401, 'REFRESH_INVALID', 'Refresh token tidak valid');
  }

  const user = await User.findById(tokenDoc.userId);
  if (!user) {
    throw new AppError(401, 'REFRESH_INVALID', 'Refresh token tidak valid');
  }

  tokenDoc.revokedAt = new Date();
  await tokenDoc.save();

  const newRawRefreshToken = generateRawToken(40);
  await RefreshToken.create({
    userId: user._id,
    tokenHash: hashToken(newRawRefreshToken),
    expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
  });

  return {
    accessToken: signAccessToken(user),
    refreshToken: newRawRefreshToken,
  };
}

/**
 * PRD Fitur 01 §4.6
 * @param {string | undefined} rawRefreshToken
 */
export async function logoutUser(rawRefreshToken) {
  if (!rawRefreshToken) return;

  const tokenHash = hashToken(rawRefreshToken);
  await RefreshToken.updateOne({ tokenHash, revokedAt: null }, { revokedAt: new Date() });
}

/**
 * PRD Fitur 01 §4.5 — always resolves; never reveals whether the email exists.
 * @param {string} email
 */
export async function forgotPassword(email) {
  const normalizedEmail = email.toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail });

  if (user) {
    const rawToken = generateRawToken();
    await PasswordResetToken.create({
      userId: user._id,
      token: rawToken,
      expiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MS),
    });

    try {
      await emailService.sendPasswordResetEmail(user.email, rawToken);
    } catch (err) {
      console.error('[auth.service] Failed to send password reset email:', err);
    }
  }
}

/**
 * PRD Fitur 01 §4.5 / §5.6 — revokes every active refresh token for the user.
 * @param {{ token: string, newPassword: string }} params
 */
export async function resetPassword({ token, newPassword }) {
  const tokenDoc = token ? await PasswordResetToken.findOne({ token }) : null;

  if (!tokenDoc || tokenDoc.usedAt || tokenDoc.expiresAt.getTime() < Date.now()) {
    throw new AppError(400, 'TOKEN_INVALID_OR_EXPIRED', 'Link sudah tidak berlaku');
  }

  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_COST);
  await User.findByIdAndUpdate(tokenDoc.userId, { passwordHash });

  tokenDoc.usedAt = new Date();
  await tokenDoc.save();

  await RefreshToken.updateMany(
    { userId: tokenDoc.userId, revokedAt: null },
    { revokedAt: new Date() }
  );
}

/**
 * Updates user profile name.
 * @param {{ userId: string, name: string }} params
 */
export async function updateProfile({ userId, name }) {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User tidak ditemukan');
  }

  user.name = name.trim();
  await user.save();

  return formatUserResponse(user);
}

/**
 * Changes user password with current password verification.
 * @param {{ userId: string, currentPassword: string, newPassword: string }} params
 */
export async function changePassword({ userId, currentPassword, newPassword }) {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User tidak ditemukan');
  }

  const matches = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!matches) {
    throw new AppError(401, 'INVALID_CURRENT_PASSWORD', 'Password saat ini tidak sesuai');
  }

  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_COST);
  user.passwordHash = passwordHash;
  await user.save();

  return { success: true };
}

/**
 * Uploads & updates user profile avatar photo.
 * @param {{ userId: string, fileName: string, buffer: Buffer }} params
 */
export async function updateAvatar({ userId, fileName, buffer }) {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User tidak ditemukan');
  }

  const avatarUrl = await storageService.saveAvatar({ userId, fileName, buffer });
  user.avatarUrl = avatarUrl;
  await user.save();

  return formatUserResponse(user);
}
