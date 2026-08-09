import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { setAccessToken, setOnAuthLost } from '../lib/apiClient';
import * as authService from '../services/authService';

const AuthContext = createContext(null);

/**
 * Auth state for the whole app. The access token itself is NOT kept in React
 * state (it lives in memory inside src/lib/apiClient.js, never localStorage —
 * see PRD Fitur 01 security notes); this context only tracks the *derived*
 * booleans/user info the UI needs to render.
 *
 * On mount, we attempt a silent POST /api/auth/refresh using the httpOnly
 * refresh cookie so a page reload doesn't force a full re-login. Neither
 * `/login` nor `/refresh` return the user's organizations (PRD-Fitur-01 §6
 * contract, intentionally left unchanged — see CLAUDE.md §6a), so right
 * after a successful login AND right after a successful silent refresh we
 * additionally call `GET /api/auth/me` to hydrate `user` + `organizations`.
 * `isInitializing` stays true until that whole sequence settles, so by the
 * time any page renders, `organizations` is authoritative (either populated
 * or genuinely empty) rather than "not known yet".
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [organizations, setOrganizations] = useState([]);
  const [hasOrganization, setHasOrganization] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isInitializing, setIsInitializing] = useState(true);
  // Current org context (PRD Fitur 04), derived from `organizations[0]` once
  // known (MVP: the app has no org-switcher UI, so the first active
  // membership is treated as "the" org). Pages that learn a more specific
  // org first (e.g. ProjectBoard, from the project it just loaded) may still
  // set this directly.
  const [organization, setOrganization] = useState(null);

  const clearSession = useCallback(() => {
    setAccessToken(null);
    setUser(null);
    setOrganizations([]);
    setHasOrganization(false);
    setIsAuthenticated(false);
    setOrganization(null);
  }, []);

  useEffect(() => {
    setOnAuthLost(clearSession);
  }, [clearSession]);

  const hydrateFromMe = useCallback(async () => {
    const data = await authService.getMe();
    setUser(data.user ?? null);
    const orgs = data.organizations || [];
    setOrganizations(orgs);
    setHasOrganization(orgs.length > 0);
    setOrganization((prev) => prev || orgs[0] || null);
    return data;
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await authService.refreshAccessToken();
        if (cancelled) return;
        setAccessToken(data.accessToken);
        setIsAuthenticated(true);
        await hydrateFromMe();
      } catch {
        // No valid session yet — expected for first-time/logged-out visitors.
      } finally {
        if (!cancelled) setIsInitializing(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const login = useCallback(
    async (credentials) => {
      const data = await authService.login(credentials);
      setAccessToken(data.accessToken);
      setUser(data.user ?? null);
      setHasOrganization(Boolean(data.hasOrganization));
      setIsAuthenticated(true);
      try {
        await hydrateFromMe();
      } catch {
        // Non-fatal: the caller's own `data.hasOrganization` (used for the
        // post-login redirect decision in pages/Login.jsx) is already
        // correct; `organizations`/`organization` just stay unhydrated until
        // the next successful call.
      }
      return data;
    },
    [hydrateFromMe]
  );

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const value = useMemo(
    () => ({
      user,
      setUser,
      organizations,
      hasOrganization,
      setHasOrganization,
      isAuthenticated,
      isInitializing,
      login,
      logout,
      organization,
      setOrganization,
    }),
    [user, organizations, hasOrganization, isAuthenticated, isInitializing, login, logout, organization]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an <AuthProvider>');
  }
  return ctx;
}
