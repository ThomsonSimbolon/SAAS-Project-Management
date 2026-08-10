import { Router } from 'express';
import { authenticate, optionalAuthenticate } from '../middleware/auth.js';
import * as invitationsController from '../controllers/invitations.controller.js';

/**
 * Standalone /api/invitations/* routes — PRD Fitur 04 §4.2/§8.
 * Unlike the org-scoped invitation endpoints in organizations.routes.js
 * (create/list/revoke), these are addressed by the invitation's own token
 * and are reachable BEFORE the invitee is necessarily logged in.
 */
const router = Router();

// Public preview (§4.2 step 2) — soft-auth so we can compute `emailMatches`
// when the caller happens to already be logged in, without requiring it.
router.get('/:token', optionalAuthenticate, invitationsController.getInvitationPreview);

// Resend expired invitation (§7.3) — generates a fresh token + sends new email.
router.post('/:token/resend', invitationsController.resendInvitation);

// Accepting requires being logged in as the invited user (§4.2 step 4).
router.post('/:token/accept', authenticate, invitationsController.acceptInvitation);

export default router;
