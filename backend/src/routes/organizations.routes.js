import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { requireOrgRole } from '../middleware/rbac.js';
import * as organizationsController from '../controllers/organizations.controller.js';
import * as invitationsController from '../controllers/invitations.controller.js';
import * as membersController from '../controllers/members.controller.js';
import * as aiController from '../controllers/ai.controller.js';

const router = Router();

router.post('/', authenticate, organizationsController.createOrganization);

router.use(authenticate);

// GET /api/organizations/:orgId — parent PRD §6/§8. Any active member of
// the org can view it (same "member can read, admin+ can mutate" pattern
// as the members list below). requireOrgRole reads :orgId from req.params
// here (see middleware/rbac.js) and enforces membership before anything
// else — never trust the route param alone.
router.get('/:orgId', requireOrgRole('member'), organizationsController.getOrganization);

// --- Invitations (PRD Fitur 04 §4.1/§4.6/§8) — Owner/Admin only ---
router.post('/:orgId/invitations', requireOrgRole('admin'), invitationsController.createInvitation);
router.get('/:orgId/invitations', requireOrgRole('admin'), invitationsController.listInvitations);
router.delete(
  '/:orgId/invitations/:invitationId',
  requireOrgRole('admin'),
  invitationsController.revokeInvitation
);

// --- Members (PRD Fitur 04 §4.3/§5/§8) ---
// Any active org member can view the member list; role change/remove is
// Owner/Admin only, with additional hierarchy checks inside the service
// (Admin can't touch Owner/other Admins — see members.service.js).
router.get('/:orgId/members', requireOrgRole('member'), membersController.listMembers);
router.patch('/:orgId/members/:memberId', requireOrgRole('admin'), membersController.updateMemberRole);
router.delete('/:orgId/members/:memberId', requireOrgRole('admin'), membersController.removeMember);

// --- Ownership transfer (PRD Fitur 04 §4.5/§5/§8) — Owner only ---
router.post(
  '/:orgId/transfer-ownership',
  requireOrgRole('owner'),
  organizationsController.transferOwnership
);

// --- AI Usage (PRD Fitur 06 §7) — Owner/Admin only ---
router.get('/:orgId/ai-usage', requireOrgRole('admin'), aiController.getUsage);

export default router;
