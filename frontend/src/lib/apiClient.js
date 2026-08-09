import axios from 'axios';

/**
 * Shared axios instance for all API calls.
 *
 * baseURL comes from VITE_API_URL (see .env.example). withCredentials is
 * required so the httpOnly refresh-token cookie (set by the backend auth
 * endpoints — see docs/PRD-Fitur-01-Auth-Organization.md) is sent/received.
 *
 * In local dev, Vite's dev server also proxies /api -> http://localhost:5000
 * (see vite.config.js), so relative request paths work without CORS issues.
 *
 * Access token handling:
 * - The access token is kept in memory only (never localStorage/sessionStorage),
 *   per PRD Fitur 01 security requirements. `setAccessToken`/`getAccessToken`
 *   below are the single source of truth; `useAuth` (src/hooks/useAuth.jsx)
 *   is the only consumer that should call `setAccessToken`.
 * - A request interceptor attaches `Authorization: Bearer <token>` when present.
 * - A response interceptor transparently retries a request once after a 401 by
 *   calling POST /api/auth/refresh (httpOnly refresh cookie), matching the
 *   refresh flow in PRD Fitur 01 §4.6. Concurrent 401s share a single in-flight
 *   refresh call instead of triggering a refresh stampede.
 */
/**
 * Same origin resolution axios uses for `baseURL` below, exported so
 * non-axios consumers (native `EventSource` for SSE, PRD Fitur 05) can build
 * absolute stream URLs pointing at the same backend instance.
 */
export const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
});

let accessToken = null;
/** Called when refresh fails (i.e. the session is truly gone) so useAuth can clear state/redirect. */
let onAuthLost = null;

export function setAccessToken(token) {
  accessToken = token;
}

export function getAccessToken() {
  return accessToken;
}

export function setOnAuthLost(callback) {
  onAuthLost = callback;
}

apiClient.interceptors.request.use((config) => {
  if (accessToken && !config._skipAuth) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

let refreshPromise = null;

const AUTH_ENDPOINTS_WITHOUT_RETRY = ['/api/auth/refresh', '/api/auth/login', '/api/auth/register'];

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const { config, response } = error;

    if (!config || !response || response.status !== 401 || config._retry || config._skipAuth) {
      return Promise.reject(error);
    }
    if (AUTH_ENDPOINTS_WITHOUT_RETRY.some((path) => config.url?.includes(path))) {
      return Promise.reject(error);
    }

    config._retry = true;

    try {
      if (!refreshPromise) {
        refreshPromise = apiClient
          .post('/api/auth/refresh', null, { _skipAuth: true })
          .then((res) => {
            const newToken = res.data.accessToken;
            setAccessToken(newToken);
            return newToken;
          })
          .finally(() => {
            refreshPromise = null;
          });
      }
      const newToken = await refreshPromise;
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${newToken}`;
      return apiClient(config);
    } catch {
      setAccessToken(null);
      if (onAuthLost) onAuthLost();
      return Promise.reject(error);
    }
  }
);

export default apiClient;
