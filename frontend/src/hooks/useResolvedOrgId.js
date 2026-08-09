import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from './useAuth';

/**
 * Resolves the current organization's `_id` for pages that need it in a URL
 * path (every org-scoped endpoint in PRD-Fitur-04's API contract is
 * `/api/organizations/:orgId/...`) or as a query/body param (`GET
 * /api/projects?orgId=`, `POST /api/projects` — see
 * src/services/projectService.js).
 *
 * Source of truth: `useAuth().organizations`, hydrated from
 * `GET /api/auth/me` right after login and right after mount-time silent
 * refresh (see useAuth.jsx) — this replaced a previous circular fallback
 * ("guess orgId from the first project returned by GET /api/projects", which
 * itself requires orgId to call). `useAuth().organization` is preferred when
 * set (a page that already learned a more specific org, e.g. ProjectBoard
 * from the project it just loaded, or CreateOrganization right after
 * creating one), falling back to the first active membership from `/me`.
 *
 * `isResolving` stays true until `useAuth().isInitializing` settles. If it
 * turns out the user genuinely has zero active org memberships, this
 * redirects to the onboarding wizard instead of leaving the page to render
 * broken/empty org-scoped content.
 */
export default function useResolvedOrgId() {
  const { organization, organizations, isInitializing } = useAuth();
  const navigate = useNavigate();

  const resolvedOrgId = organization?._id || organizations[0]?._id || null;
  const genuinelyNoOrg = !isInitializing && !resolvedOrgId && organizations.length === 0;

  useEffect(() => {
    if (genuinelyNoOrg) {
      navigate('/onboarding/organization', { replace: true });
    }
  }, [genuinelyNoOrg, navigate]);

  return { orgId: resolvedOrgId, isResolving: isInitializing || genuinelyNoOrg, error: null };
}
