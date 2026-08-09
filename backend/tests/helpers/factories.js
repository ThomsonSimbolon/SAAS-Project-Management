import request from './request.js';
import { getVerificationToken, getPasswordResetToken } from './tokens.js';

/**
 * Test factories — API-based helpers to set up test state.
 *
 * CRITICAL: These use real API endpoints, not direct DB inserts. This ensures
 * that the full flow (including validation, hooks, side effects) is tested
 * alongside the test setup itself. A broken factory reveals bugs in the
 * production code, not just bad test setup.
 *
 * Each factory returns a plain object with the created resource and/or auth
 * tokens needed for subsequent steps. Return values are kept minimal and
 * predictable so they're easy to consume in test assertions.
 *
 * All factories throw descriptively if they fail — don't swallow errors.
 */

/**
 * Register a user via POST /api/auth/register.
 * @param {{ name?: string, email?: string, password?: string }} overrides
 * @returns {Promise<{ user: object, email: string, password: string }>}
 */
export async function registerUser(overrides = {}) {
  const email = overrides.email || `user.${Date.now()}@example.com`;
  const password = overrides.password || 'TestPassword123';
  const name = overrides.name || 'Test User';

  const res = await request
    .post('/api/auth/register')
    .send({ name, email, password });

  if (res.status !== 201) {
    throw new Error(
      `registerUser failed: ${res.status} ${res.body.error} — ${res.body.message}`
    );
  }

  return {
    user: res.body.user,
    email,
    password,
  };
}

/**
 * Verify a user's email via GET /api/auth/verify-email/:token.
 * Retrieves the token from the database (since email is mocked).
 * @param {string} userId
 * @returns {Promise<boolean>} — true on success
 */
export async function verifyUser(userId) {
  const token = await getVerificationToken(userId);

  const res = await request.get(`/api/auth/verify-email/${token}`);

  if (res.status !== 200) {
    throw new Error(
      `verifyUser failed: ${res.status} ${res.body.error} — ${res.body.message}`
    );
  }

  return true;
}

/**
 * Login a user via POST /api/auth/login.
 * Returns the access token and sets the refresh token cookie (managed by Supertest).
 * @param {{ email: string, password: string }} credentials
 * @returns {Promise<{ user: object, accessToken: string, hasOrganization: boolean }>}
 */
export async function loginUser(credentials) {
  const res = await request
    .post('/api/auth/login')
    .send(credentials);

  if (res.status !== 200) {
    throw new Error(
      `loginUser failed: ${res.status} ${res.body.error} — ${res.body.message}`
    );
  }

  return {
    user: res.body.user,
    accessToken: res.body.accessToken,
    hasOrganization: res.body.hasOrganization,
  };
}

/**
 * Get the authenticated user's details and organizations via GET /api/auth/me.
 * @param {string} accessToken
 * @returns {Promise<{ user: object, organizations: array }>}
 */
export async function getMe(accessToken) {
  const res = await request
    .get('/api/auth/me')
    .set('Authorization', `Bearer ${accessToken}`);

  if (res.status !== 200) {
    throw new Error(
      `getMe failed: ${res.status} ${res.body.error} — ${res.body.message}`
    );
  }

  return {
    user: res.body.user,
    organizations: res.body.organizations,
  };
}

/**
 * Create an organization via POST /api/organizations.
 * @param {{ accessToken: string, name?: string }} params
 * @returns {Promise<{ organization: object }>}
 */
export async function createOrganization({ accessToken, name } = {}) {
  const orgName = name || `Org ${Date.now()}`;

  const res = await request
    .post('/api/organizations')
    .set('Authorization', `Bearer ${accessToken}`)
    .send({ name: orgName });

  if (res.status !== 201) {
    throw new Error(
      `createOrganization failed: ${res.status} ${res.body.error} — ${res.body.message}`
    );
  }

  return {
    organization: res.body.organization,
  };
}

/**
 * Register, verify, and login a user in one call.
 * Useful for test setup when you need a fully authenticated user.
 * @param {{ name?: string, email?: string, password?: string }} overrides
 * @returns {Promise<{ user: object, email: string, password: string, accessToken: string }>}
 */
export async function registerVerifyAndLoginUser(overrides = {}) {
  const { user, email, password } = await registerUser(overrides);
  await verifyUser(user._id);
  const { accessToken } = await loginUser({ email, password });

  return {
    user,
    email,
    password,
    accessToken,
  };
}

/**
 * Complete onboarding: register, verify, login, and create an organization.
 * Useful for end-to-end feature tests that need a full org context.
 * @param {{ name?: string, email?: string, password?: string, orgName?: string }} overrides
 * @returns {Promise<{ user: object, accessToken: string, organization: object }>}
 */
export async function completeOnboarding(overrides = {}) {
  const { user, accessToken, password } = await registerVerifyAndLoginUser({
    name: overrides.name,
    email: overrides.email,
    password: overrides.password,
  });

  const { organization } = await createOrganization({
    accessToken,
    name: overrides.orgName,
  });

  return {
    user,
    accessToken,
    organization,
    password,
  };
}

/**
 * Reset a user's password.
 * @param {string} userId
 * @param {string} newPassword
 * @returns {Promise<boolean>}
 */
export async function resetPassword(userId, newPassword) {
  const token = await getPasswordResetToken(userId);

  const res = await request
    .post('/api/auth/reset-password')
    .send({ token, newPassword });

  if (res.status !== 200) {
    throw new Error(
      `resetPassword failed: ${res.status} ${res.body.error} — ${res.body.message}`
    );
  }

  return true;
}
