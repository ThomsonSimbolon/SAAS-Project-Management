import { prisma } from '../config/db.js';

const TYPE_TO_PRISMA = {
  'comment.mention': 'comment_mention',
  'task.assigned': 'task_assigned',
  'task.due_soon': 'task_due_soon',
  'member.joined': 'member_joined',
  'invitation.accept_failed': 'invitation_accept_failed',
  'ownership.transferred': 'ownership_transferred',
};

const PRISMA_TO_TYPE = {
  comment_mention: 'comment.mention',
  task_assigned: 'task.assigned',
  task_due_soon: 'task.due_soon',
  member_joined: 'member.joined',
  invitation_accept_failed: 'invitation.accept_failed',
  ownership_transferred: 'ownership.transferred',
};

function formatNotification(doc) {
  if (!doc) return null;
  return {
    ...doc,
    _id: doc.id,
    type: PRISMA_TO_TYPE[doc.type] || doc.type,
    payload: {
      taskId: doc.taskId,
      taskTitle: doc.taskTitle,
      projectId: doc.projectId,
      projectName: doc.projectName,
      commentId: doc.commentId,
      excerpt: doc.excerpt,
    },
    save: async function () {
      const updated = await prisma.notification.update({
        where: { id: this.id },
        data: {
          isRead: Boolean(this.isRead),
        },
      });
      Object.assign(this, formatNotification(updated));
      return this;
    },
  };
}

export class NotificationQuery {
  constructor(where = {}) {
    this._where = where;
    this._sort = null;
    this._skip = null;
    this._limit = null;
  }

  sort(sortObj) {
    this._sort = sortObj;
    return this;
  }

  skip(n) {
    this._skip = n;
    return this;
  }

  limit(n) {
    this._limit = n;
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

      const docs = await prisma.notification.findMany({
        where: this._where,
        orderBy,
        skip: this._skip ?? undefined,
        take: this._limit ?? undefined,
      });

      resolve(docs.map(formatNotification));
    } catch (err) {
      reject(err);
    }
  }
}

export class NotificationModel {
  static _buildWhere(query) {
    let where = {};
    if (query._id) where.id = String(query._id);
    if (query.id) where.id = String(query.id);
    if (query.userId) where.userId = String(query.userId);
    if (query.isRead !== undefined) where.isRead = Boolean(query.isRead);
    return where;
  }

  static async findById(id) {
    if (!id) return null;
    const doc = await prisma.notification.findUnique({ where: { id: String(id) } });
    return formatNotification(doc);
  }

  static async findOne(query) {
    const where = this._buildWhere(query);
    const doc = await prisma.notification.findFirst({ where });
    return formatNotification(doc);
  }

  static find(query = {}) {
    const where = this._buildWhere(query);
    return new NotificationQuery(where);
  }

  static async countDocuments(query = {}) {
    const where = this._buildWhere(query);
    return await prisma.notification.count({ where });
  }

  static async create(data) {
    const payload = data.payload || {};
    const doc = await prisma.notification.create({
      data: {
        ...(data._id ? { id: String(data._id) } : {}),
        ...(data.id ? { id: String(data.id) } : {}),
        userId: String(data.userId),
        type: TYPE_TO_PRISMA[data.type] || data.type,
        actorId: String(data.actorId),
        taskId: payload.taskId ? String(payload.taskId) : null,
        taskTitle: payload.taskTitle || null,
        projectId: payload.projectId ? String(payload.projectId) : null,
        projectName: payload.projectName || null,
        commentId: payload.commentId ? String(payload.commentId) : null,
        excerpt: payload.excerpt || null,
        isRead: data.isRead || false,
      },
    });
    return formatNotification(doc);
  }

  static async updateMany(query, update) {
    const where = this._buildWhere(query);
    let data = {};
    if (update.$set && update.$set.isRead !== undefined) {
      data.isRead = Boolean(update.$set.isRead);
    } else if (update.isRead !== undefined) {
      data.isRead = Boolean(update.isRead);
    }

    const res = await prisma.notification.updateMany({ where, data });
    return { modifiedCount: res.count };
  }

  static async deleteMany(query = {}) {
    const where = this._buildWhere(query);
    return await prisma.notification.deleteMany({ where });
  }
}

export default NotificationModel;
