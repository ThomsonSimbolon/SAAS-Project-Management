import Project from '../models/Project.js';
import Board from '../models/Board.js';
import Organization from '../models/Organization.js';
import AppError from '../utils/AppError.js';
import { logActivity } from './activityLog.service.js';

/** Default board columns created for every new project — PRD §4.1.d. */
const DEFAULT_COLUMNS = ['To Do', 'In Progress', 'Review', 'Done'];

/**
 * PRD Fitur 02 §4.1 / §6.5 / §7.1.
 * Plan limit enforcement happens here (never trust the frontend): count
 * active projects in the org and compare against
 * organization.planLimits.maxProjects.
 *
 * @param {{ orgId: string, userId: string, name: string, description?: string, deadline?: string|Date|null, memberIds?: string[] }} params
 */
export async function createProject({ orgId, userId, name, description, deadline, memberIds }) {
  const organization = await Organization.findById(orgId);
  if (!organization) {
    throw new AppError(404, 'ORG_NOT_FOUND', 'Organisasi tidak ditemukan');
  }

  const currentCount = await Project.countDocuments({ orgId, status: 'active' });
  const limit = organization.planLimits.maxProjects;

  if (currentCount >= limit) {
    throw new AppError(
      403,
      'PLAN_LIMIT_REACHED',
      `Batas ${limit} project untuk plan ${organization.plan} sudah tercapai. Upgrade plan untuk menambah project.`,
      { limit, current: currentCount }
    );
  }

  // Creator is always a project member; dedupe with any explicitly supplied members.
  const dedupedMemberIds = Array.from(
    new Set([userId.toString(), ...(memberIds || []).map((id) => id.toString())])
  );

  const project = await Project.create({
    orgId,
    name,
    description: description || '',
    deadline: deadline || null,
    memberIds: dedupedMemberIds,
    createdBy: userId,
    status: 'active',
  });

  const board = await Board.create({
    projectId: project._id,
    columns: DEFAULT_COLUMNS.map((colName, index) => ({
      name: colName,
      order: index,
      isDefault: true,
    })),
  });

  await logActivity({
    projectId: project._id,
    actorId: userId,
    action: 'project.created',
    meta: { name: project.name },
  });

  return { project, board };
}

/**
 * PRD Fitur 02 §8 — GET /api/projects?orgId=&status=active
 * @param {{ orgId: string, status?: string, page?: number, limit?: number }} params
 */
export async function listProjects({ orgId, userRole, userId, status, page = 1, limit = 20 }) {
  const query = { orgId };
  if (status) query.status = status;
  if ((userRole === 'project_manager' || userRole === 'member') && userId) {
    query.userId = userId;
  }

  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
  const skip = (safePage - 1) * safeLimit;

  const [projects, total] = await Promise.all([
    Project.find(query).sort({ createdAt: -1 }).skip(skip).limit(safeLimit),
    Project.countDocuments(query),
  ]);

  return {
    projects,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.ceil(total / safeLimit) || 1,
    },
  };
}

/**
 * PRD Fitur 02 §8 — GET /api/projects/:projectId
 * @param {{ projectId: string }} params
 */
export async function getProjectById({ projectId }) {
  const project = await Project.findById(projectId);
  if (!project) {
    throw new AppError(404, 'PROJECT_NOT_FOUND', 'Project tidak ditemukan');
  }

  const board = await Board.findOne({ projectId });

  return { project, board };
}

/**
 * PRD Fitur 02 §8 — PATCH /api/projects/:projectId
 * @param {{ project: import('mongoose').Document, updates: object }} params
 */
export async function updateProject({ project, updates }) {
  const allowedFields = ['name', 'description', 'deadline', 'status'];

  for (const field of allowedFields) {
    if (updates[field] !== undefined) {
      project[field] = updates[field];
    }
  }

  await project.save();
  return project;
}

export default { createProject, listProjects, getProjectById, updateProject };
