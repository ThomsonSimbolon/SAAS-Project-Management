import { useCallback, useEffect, useState } from 'react';
import * as memberService from '../services/memberService';

/**
 * Loads active members + pending invitations for the Settings > Members page
 * (PRD-Fitur-04 §4.1/§4.3/§4.6). Exposes setters so the page can apply
 * optimistic updates after invite/revoke/update-role/remove actions without
 * a full refetch.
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
      const [membersData, invitationsData] = await Promise.all([
        memberService.listMembers(orgId),
        memberService.listInvitations(orgId, 'pending'),
      ]);
      setMembers(membersData.members || []);
      setInvitations(invitationsData.invitations || []);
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
