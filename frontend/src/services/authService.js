import apiClient from '../lib/apiClient';

/**
 * Auth API calls — one function per endpoint in
 * docs/PRD-Fitur-01-Auth-Organization.md §6 (API Contract).
 *
 * These functions only shape the request/response; token storage and
 * redirect/navigation decisions live in src/hooks/useAuth.jsx so this module
 * stays a thin, testable wrapper around apiClient.
 */

/**
 * POST /api/auth/register
 * 201: { user: { _id, name, email, emailVerifiedAt } }
 * 409: { error: 'EMAIL_TAKEN' }
 */
export async function register({ name, email, password }) {
  const { data } = await apiClient.post('/api/auth/register', { name, email, password });
  return data;
}

/**
 * GET /api/auth/verify-email/:token
 * 200: { verified: true }
 * 400: { error: 'TOKEN_INVALID_OR_EXPIRED' }
 */
export async function verifyEmail(token) {
  const { data } = await apiClient.get(`/api/auth/verify-email/${encodeURIComponent(token)}`);
  return data;
}

/**
 * POST /api/auth/login
 * 200: { accessToken, user, hasOrganization }
 * 401: { error: 'INVALID_CREDENTIALS' }
 * 429: { error: 'TOO_MANY_ATTEMPTS', retryAfter }
 */
export async function login({ email, password }) {
  const { data } = await apiClient.post('/api/auth/login', { email, password });
  return data;
}

/**
 * POST /api/auth/refresh (httpOnly refresh cookie sent automatically)
 * 200: { accessToken }
 * 401: { error: 'REFRESH_INVALID' }
 *
 * `_skipAuth` prevents the request interceptor from attaching a (possibly
 * stale) Authorization header and prevents the response interceptor from
 * trying to refresh-and-retry a refresh call itself.
 */
export async function refreshAccessToken() {
  const { data } = await apiClient.post('/api/auth/refresh', null, { _skipAuth: true });
  return data;
}

/**
 * POST /api/auth/logout
 * 200: { success: true }
 */
export async function logout() {
  const { data } = await apiClient.post('/api/auth/logout');
  return data;
}

/**
 * POST /api/auth/forgot-password
 * 200: { message } — always generic/success, even if the email doesn't exist
 * (anti email-enumeration, PRD §4.5).
 */
export async function forgotPassword(email) {
  const { data } = await apiClient.post('/api/auth/forgot-password', { email });
  return data;
}

/**
 * POST /api/auth/reset-password
 * 200: { success: true }
 * 400: { error: 'TOKEN_INVALID_OR_EXPIRED' }
 */
export async function resetPassword({ token, newPassword }) {
  const { data } = await apiClient.post('/api/auth/reset-password', { token, newPassword });
  return data;
}

/**
 * GET /api/auth/me (protected — Authorization header required)
 * 200: { user: { _id, name, email, emailVerifiedAt, avatarUrl },
 *         organizations: [{ _id, name, slug, role, plan, planLimits }] }
 * 401: { error: 'UNAUTHORIZED' }
 *
 * Added after Fitur 01-05 integration testing to close a real gap: neither
 * `/login` nor `/refresh` returns `orgId`, so a returning user landing/
 * reloading on `/dashboard` had no way to learn their org(s) — see CLAUDE.md
 * §6a. Called by useAuth.jsx right after login and after mount-time silent
 * refresh; useResolvedOrgId.js reads `organizations` from it.
 */
export async function getMe() {
  const { data } = await apiClient.get('/api/auth/me');
  return data;
}

/**
 * POST /api/organizations
 * 201: { organization: { _id, name, slug, plan, planLimits } }
 * 403: { error: 'EMAIL_NOT_VERIFIED' }
 */
export async function createOrganization({ name }) {
  const { data } = await apiClient.post('/api/organizations', { name });
  return data;
}

/**
 * GET /api/organizations/:orgId
 * 200: { organization: { _id, name, slug, plan, planLimits } }
 *
 * Documented in the parent PRD (docs/PRD-SaaS-Project-Management.md §6) as
 * part of the core Organization resource, reused by Settings > Members
 * (PRD Fitur 04) to display the org name and to power the "type org name to
 * confirm" step of Transfer Ownership (§4.5).
 */
export async function getOrganization(orgId) {
  const { data } = await apiClient.get(`/api/organizations/${orgId}`);
  return data;
}

/**
 * POST /api/auth/resend-verification
 * Body: { email }
 * 200: { message } — always generic/success, even if the email doesn't
 * exist or is already verified (anti email-enumeration, same pattern as
 * forgot-password, PRD §4.5).
 *
 * Not part of PRD §6's original API contract table, but §5.4 requires this
 * "resend verification email" affordance — confirmed implemented backend
 * side (backend/src/routes/auth.routes.js) using this exact path/body.
 */
export async function resendVerificationEmail(email) {
  const { data } = await apiClient.post('/api/auth/resend-verification', { email });
  return data;
}

/**
 * PATCH /api/auth/profile
 * Body: { name }
 */
export async function updateProfile({ name }) {
  const { data } = await apiClient.patch('/api/auth/profile', { name });
  return data;
}

/**
 * PATCH /api/auth/password
 * Body: { currentPassword, newPassword }
 */
export async function changePassword({ currentPassword, newPassword }) {
  const { data } = await apiClient.patch('/api/auth/password', { currentPassword, newPassword });
  return data;
}

/**
 * POST /api/auth/profile/avatar
 * Body: FormData with 'avatar' file field
 */
export async function uploadAvatar(formData) {
  const { data } = await apiClient.post('/api/auth/profile/avatar', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
}
