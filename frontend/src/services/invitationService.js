import apiClient from '../lib/apiClient';

/**
 * Public invitation lookup + accept API calls —
 * docs/PRD-Fitur-04-RBAC-Member-Management.md §8 (API Contract). These are
 * deliberately NOT namespaced under /api/organizations/:orgId — a logged-out
 * visitor doesn't know the orgId yet, only the `token` from their email
 * link (see §4.2).
 */

/**
 * GET /api/invitations/:token
 * 200: { orgName, role, invitedByName, emailMatches }
 * 400: { error: 'INVITATION_EXPIRED' | 'INVITATION_REVOKED' | 'INVITATION_NOT_FOUND' }
 *
 * KNOWN GAP: the contract does not return the invited email address itself
 * (only `emailMatches`, presumably compared server-side against the
 * requester's own identity when an Authorization header is present). That
 * means the frontend cannot prefill the invited email on the register form
 * per §4.2.3a — see src/pages/AcceptInvitation.jsx for how this is handled.
 */
export async function getInvitation(token) {
  const { data } = await apiClient.get(`/api/invitations/${encodeURIComponent(token)}`);
  return data;
}

/**
 * POST /api/invitations/:token/accept
 * 200: { organization, member }
 * 400: { error: 'ORG_FULL_AT_ACCEPT_TIME' | 'INVITATION_EXPIRED' | 'INVITATION_REVOKED' }
 *
 * Requires an authenticated session (the backend needs to know which user is
 * accepting) — callers must only invoke this once `useAuth().isAuthenticated`
 * is true.
 */
export async function acceptInvitation(token) {
  const { data } = await apiClient.post(`/api/invitations/${encodeURIComponent(token)}/accept`);
  return data;
}

/**
 * POST /api/invitations/:token/resend (§7.3)
 * 200: { invitation }
 * 400: { error: 'INVITATION_NOT_FOUND' | 'INVITATION_REVOKED' | 'INVITATION_ALREADY_ACCEPTED' | 'INVITATION_NOT_EXPIRED' }
 *
 * Generates a fresh token and sends a new invitation email for expired invitations.
 */
export async function resendInvitation(token) {
  const { data } = await apiClient.post(`/api/invitations/${encodeURIComponent(token)}/resend`);
  return data;
}
