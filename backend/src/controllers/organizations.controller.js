import { z } from 'zod';
import * as organizationsService from '../services/organizations.service.js';

const createOrganizationSchema = z.object({
  name: z.string().trim().min(1, 'Nama organisasi wajib diisi'),
});

const transferOwnershipSchema = z.object({
  targetUserId: z.string().min(1, 'targetUserId tidak valid'),
  password: z.string().min(1, 'Password wajib diisi'),
});

export async function createOrganization(req, res, next) {
  try {
    const { name } = createOrganizationSchema.parse(req.body);
    const organization = await organizationsService.createOrganization({
      userId: req.user.id,
      name,
    });

    res.status(201).json({
      organization: {
        _id: organization._id,
        name: organization.name,
        slug: organization.slug,
        plan: organization.plan,
        planLimits: organization.planLimits,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/organizations/:orgId — see services/organizations.service.js's
 * `getOrganizationById` for why this exists (parent PRD §6/§8, consumed by
 * frontend's `authService.getOrganization`). `req.orgId`/membership are
 * already validated by `requireOrgRole('member')` in
 * routes/organizations.routes.js.
 */
export async function getOrganization(req, res, next) {
  try {
    const organization = await organizationsService.getOrganizationById({ orgId: req.orgId });

    res.status(200).json({
      organization: {
        _id: organization._id,
        name: organization.name,
        slug: organization.slug,
        plan: organization.plan,
        planLimits: organization.planLimits,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function transferOwnership(req, res, next) {
  try {
    const { targetUserId, password } = transferOwnershipSchema.parse(req.body);
    const { organization } = await organizationsService.transferOwnership({
      orgId: req.orgId,
      currentOwnerUserId: req.user.id,
      targetUserId,
      password,
    });

    res.status(200).json({
      organization: {
        _id: organization._id,
        name: organization.name,
        slug: organization.slug,
        ownerId: organization.ownerId,
        plan: organization.plan,
        planLimits: organization.planLimits,
      },
    });
  } catch (err) {
    next(err);
  }
}
