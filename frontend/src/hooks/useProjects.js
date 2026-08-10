import { useCallback, useEffect, useState } from 'react';
import * as projectService from '../services/projectService';

/**
 * Loads the current org's project list — shared by the Sidebar
 * (project switcher) and the Dashboard page. Each consumer gets its own
 * fetch (no shared cache) which is acceptable at MVP scale (PRD free plan
 * limit: max 3 projects/org).
 *
 * `orgId` is required — `GET /api/projects` needs it as an explicit query
 * param (see src/services/projectService.js's corrected doc comment; the
 * access token carries no `orgId` claim). Same guard pattern as
 * useMembers(orgId): skip fetching (stay in a resolving state, not an
 * error state) until the caller has one, typically from
 * src/hooks/useResolvedOrgId.js.
 *
 * @param {string} orgId - Organization ID
 * @param {'active'|'archived'} status - Filter by project status (default: 'active')
 */
export default function useProjects(orgId, status = 'active') {
  const [projects, setProjects] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const refresh = useCallback(async () => {
    if (!orgId) return;
    setIsLoading(true);
    setError(null);
    try {
      const data = await projectService.listProjects({ orgId, status });
      setProjects(data.projects || []);
    } catch (err) {
      setError(err);
    } finally {
      setIsLoading(false);
    }
  }, [orgId, status]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { projects, isLoading, error, refresh, setProjects };
}
