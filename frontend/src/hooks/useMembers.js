import { useCallback, useEffect, useState } from 'react';
import * as memberService from '../services/memberService';

/**
 * Loads active members + pending invitations for the Settings > Members page
 * (PRD-Fitur-04 §4.1/§4.3/§4.6). Exposes setters so the page can apply
 * optimistic updates after invite/revoke/update-role/remove actions without
 * a full refetch.
 *
 * Note: GET /api/organizations/:orgId/invitations requires Admin+ role per
 * PRD RBAC table. For PM/Member, we gracefully handle the 403 error and
 * return empty invitations list instead of crashing the page.
 */
export default function useMembers(orgId) {
  const [members, setMembers] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const refresh = useCallback(async () => {
    if (!orgId) return;
    setIsLoading(true);
    setError(null);
    try {
      const [membersData] = await Promise.all([
        memberService.listMembers(orgId),
      ]);
      setMembers(membersData.members || []);

      // Invitations endpoint requires Admin+ role per PRD RBAC table.
      // For PM/Member, gracefully handle 403 by showing empty invitations.
      try {
        const invitationsData = await memberService.listInvitations(orgId, 'pending');
        setInvitations(invitationsData.invitations || []);
      } catch (invErr) {
        // 403 means user doesn't have permission to view invitations (PM/Member).
        // Show empty list instead of crashing the page.
        if (invErr.response?.status === 403) {
          setInvitations([]);
        } else {
          // Re-throw for unexpected errors (network, server, etc.)
          throw invErr;
        }
      }
    } catch (err) {
      setError(err);
    } finally {
      setIsLoading(false);
    }
  }, [orgId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { members, invitations, isLoading, error, refresh, setMembers, setInvitations };
}
