import { z } from 'zod';
import * as projectsService from '../services/projects.service.js';

/**
 * Controllers only parse req, call the service, and shape res.json() —
 * no business logic here (CLAUDE.md §4).
 */

const objectId = z.string().min(1, 'ID tidak valid');

const createProjectSchema = z.object({
  // NOTE: orgId is not listed in PRD Fitur 02 §8's POST /api/projects body
  // sample, but a project must belong to a specific org and the access
  // token (Fitur 01) does not carry an orgId claim — see final report for
  // this documented deviation. requireOrgRole() middleware already reads
  // orgId from the body and verifies membership before this ever runs.
  orgId: objectId,
  name: z.string().trim().min(1, 'Nama project wajib diisi').max(100),
  description: z.string().max(2000).optional(),
  deadline: z.coerce.date().optional().nullable(),
  memberIds: z.array(objectId).optional(),
});

const updateProjectSchema = z.object({
  name: z.string().trim().min(1, 'Nama project wajib diisi').max(100).optional(),
  description: z.string().max(2000).optional(),
  deadline: z.coerce.date().optional().nullable(),
  status: z.enum(['active', 'archived']).optional(),
});

export async function createProject(req, res, next) {
  try {
    const { orgId, name, description, deadline, memberIds } = createProjectSchema.parse(req.body);

    const { project, board } = await projectsService.createProject({
      orgId,
      userId: req.user.id,
      name,
      description,
      deadline,
      memberIds,
    });

    res.status(201).json({ project, board });
  } catch (err) {
    next(err);
  }
}

export async function listProjects(req, res, next) {
  try {
    const { status, page, limit } = req.query;
    const result = await projectsService.listProjects({
      orgId: req.orgId,
      userRole: req.membership?.role,
      userId: req.user?.id,
      status,
      page,
      limit,
    });

    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function getProject(req, res, next) {
  try {
    const { project, board } = await projectsService.getProjectById({
      projectId: req.params.projectId,
    });

    res.status(200).json({ project, board });
  } catch (err) {
    next(err);
  }
}

export async function updateProject(req, res, next) {
  try {
    const updates = updateProjectSchema.parse(req.body);
    const project = await projectsService.updateProject({ project: req.project, updates });

    res.status(200).json({ project });
  } catch (err) {
    next(err);
  }
}

export default { createProject, listProjects, getProject, updateProject };
