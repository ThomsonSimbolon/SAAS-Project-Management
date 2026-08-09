import { z } from 'zod';
import * as projectMembersService from '../services/projectMembers.service.js';

/**
 * Controllers only parse req, call the service, and shape res.json() —
 * no business logic here (CLAUDE.md §4).
 */

const objectId = z.string().min(1, 'ID tidak valid');

const addMemberSchema = z.object({ userId: objectId });
const removeMemberParamsSchema = z.object({ userId: objectId });

export async function addMember(req, res, next) {
  try {
    const { userId } = addMemberSchema.parse(req.body);
    const project = await projectMembersService.addProjectMember({
      project: req.project,
      userId,
      actorId: req.user.id,
    });

    res.status(200).json({ project });
  } catch (err) {
    next(err);
  }
}

export async function removeMember(req, res, next) {
  try {
    const { userId } = removeMemberParamsSchema.parse(req.params);
    const project = await projectMembersService.removeProjectMember({
      project: req.project,
      userId,
      actorId: req.user.id,
    });

    res.status(200).json({ project });
  } catch (err) {
    next(err);
  }
}
