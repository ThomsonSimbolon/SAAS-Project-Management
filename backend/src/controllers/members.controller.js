import { z } from 'zod';
import * as membersService from '../services/members.service.js';

/**
 * Controllers only parse req, call the service, and shape res.json() —
 * no business logic here (CLAUDE.md §4).
 */

// 'owner' is deliberately excluded — promoting to Owner only happens via
// POST /api/organizations/:orgId/transfer-ownership (PRD Fitur 04 §7.9).
const updateRoleSchema = z.object({
  role: z.enum(['admin', 'project_manager', 'member'], {
    errorMap: () => ({ message: "Role harus salah satu dari: admin, project_manager, member" }),
  }),
});

export async function listMembers(req, res, next) {
  try {
    const members = await membersService.listMembers({
      orgId: req.orgId,
      status: req.query.status,
    });

    res.status(200).json({ members });
  } catch (err) {
    next(err);
  }
}

export async function updateMemberRole(req, res, next) {
  try {
    const { role } = updateRoleSchema.parse(req.body);
    const member = await membersService.updateMemberRole({
      orgId: req.orgId,
      memberId: req.params.memberId,
      newRole: role,
      requesterMembership: req.membership,
    });

    res.status(200).json({ member });
  } catch (err) {
    next(err);
  }
}

export async function removeMember(req, res, next) {
  try {
    await membersService.removeMember({
      orgId: req.orgId,
      memberId: req.params.memberId,
      requesterMembership: req.membership,
    });

    res.status(200).json({ success: true });
  } catch (err) {
    next(err);
  }
}
