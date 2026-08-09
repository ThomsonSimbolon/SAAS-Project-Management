import { prisma } from '../config/db.js';

const ACTION_TO_PRISMA = {
  'project.created': 'project_created',
  'task.created': 'task_created',
  'task.moved': 'task_moved',
  'task.assigned': 'task_assigned',
  'task.updated': 'task_updated',
  'task.archived': 'task_archived',
  'comment.created': 'comment_created',
  'comment.updated': 'comment_updated',
  'comment.deleted': 'comment_deleted',
  'attachment.added': 'attachment_added',
  'attachment.removed': 'attachment_removed',
};

const PRISMA_TO_ACTION = {
  project_created: 'project.created',
  task_created: 'task.created',
  task_moved: 'task.moved',
  task_assigned: 'task.assigned',
  task_updated: 'task.updated',
  task_archived: 'task.archived',
  comment_created: 'comment.created',
  comment_updated: 'comment.updated',
  comment_deleted: 'comment.deleted',
  attachment_added: 'attachment.added',
  attachment_removed: 'attachment.removed',
};

function formatActivityLog(doc) {
  if (!doc) return null;
  return {
    ...doc,
    _id: doc.id,
    action: PRISMA_TO_ACTION[doc.action] || doc.action,
  };
}

export class ActivityLogQuery {
  constructor(where = {}) {
    this._where = where;
    this._sort = null;
  }

  sort(sortObj) {
    this._sort = sortObj;
    return this;
  }

  async then(resolve, reject) {
    try {
      let orderBy = undefined;
      if (this._sort) {
        orderBy = Object.entries(this._sort).map(([key, value]) => ({
          [key === '_id' ? 'id' : key]: value === -1 || value === 'desc' ? 'desc' : 'asc',
        }));
      }

      const docs = await prisma.activityLog.findMany({
        where: this._where,
        orderBy,
      });

      resolve(docs.map(formatActivityLog));
    } catch (err) {
      reject(err);
    }
  }
}

export class ActivityLogModel {
  static _buildWhere(query) {
    let where = {};
    if (query._id) where.id = String(query._id);
    if (query.id) where.id = String(query.id);
    if (query.projectId) where.projectId = String(query.projectId);
    if (query.taskId) where.taskId = String(query.taskId);
    return where;
  }

  static find(query = {}) {
    const where = this._buildWhere(query);
    return new ActivityLogQuery(where);
  }

  static async create(data) {
    const doc = await prisma.activityLog.create({
      data: {
        ...(data._id ? { id: String(data._id) } : {}),
        ...(data.id ? { id: String(data.id) } : {}),
        projectId: String(data.projectId),
        taskId: data.taskId ? String(data.taskId) : null,
        actorId: String(data.actorId),
        action: ACTION_TO_PRISMA[data.action] || data.action,
        meta: data.meta || {},
      },
    });
    return formatActivityLog(doc);
  }

  static async deleteMany(query = {}) {
    const where = this._buildWhere(query);
    return await prisma.activityLog.deleteMany({ where });
  }
}

export default ActivityLogModel;
