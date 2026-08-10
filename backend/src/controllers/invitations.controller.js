import { z } from 'zod';
import * as invitationsService from '../services/invitations.service.js';

/**
 * Controllers only parse req, call the service, and shape res.json() —
 * no business logic here (CLAUDE.md §4).
 */

const createInvitationSchema = z.object({
  email: z.string().trim().email('Format email tidak valid'),
  role: z.enum(['admin', 'project_manager', 'member'], {
    errorMap: () => ({ message: "Role harus salah satu dari: admin, project_manager, member" }),
  }),
});

export async function createInvitation(req, res, next) {
  try {
    const { email, role } = createInvitationSchema.parse(req.body);
    const { invitation, isNew } = await invitationsService.createInvitation({
      orgId: req.orgId,
      email,
      role,
      invitedBy: req.user.id,
    });

    // §6.3 idempotency: returning the pre-existing pending invite is not a
    // "new resource created" — 200 instead of 201 in that case.
    res.status(isNew ? 201 : 200).json({ invitation });
  } catch (err) {
    next(err);
  }
}

export async function listInvitations(req, res, next) {
  try {
    const invitations = await invitationsService.listInvitations({
      orgId: req.orgId,
      status: req.query.status,
    });

    res.status(200).json({ invitations });
  } catch (err) {
    next(err);
  }
}

export async function revokeInvitation(req, res, next) {
  try {
    await invitationsService.revokeInvitation({
      orgId: req.orgId,
      invitationId: req.params.invitationId,
    });

    res.status(200).json({ success: true });
  } catch (err) {
    next(err);
  }
}

export async function getInvitationPreview(req, res, next) {
  try {
    const preview = await invitationsService.getInvitationPreview({
      token: req.params.token,
      currentEmail: req.user?.email,
    });

    res.status(200).json(preview);
  } catch (err) {
    next(err);
  }
}

export async function acceptInvitation(req, res, next) {
  try {
    const { organization, member } = await invitationsService.acceptInvitation({
      token: req.params.token,
      userId: req.user.id,
    });

    res.status(200).json({ organization, member });
  } catch (err) {
    next(err);
  }
}

export async function resendInvitation(req, res, next) {
  try {
    const invitation = await invitationsService.resendInvitation({
      token: req.params.token,
    });

    res.status(200).json({ invitation });
  } catch (err) {
    next(err);
  }
}
