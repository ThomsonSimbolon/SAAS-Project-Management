import { prisma } from '../config/db.js';

async function formatTask(doc) {
  if (!doc) return null;
  const assignees = doc.assignees || (await prisma.taskAssignee.findMany({ where: { taskId: doc.id } }));
  const assigneeIds = assignees.map((a) => a.userId);
  const labels = Array.isArray(doc.labels) ? doc.labels : [];

  return {
    ...doc,
    _id: doc.id,
    assigneeIds,
    labels,
    save: async function () {
      const updated = await prisma.task.update({
        where: { id: this.id },
        data: {
          title: this.title,
          description: this.description,
          priority: this.priority,
          labels: this.labels,
          dueDate: this.dueDate,
          order: this.order,
          columnId: String(this.columnId),
          isArchived: Boolean(this.isArchived),
        },
        include: { assignees: true },
      });

      if (this.assigneeIds) {
        await prisma.taskAssignee.deleteMany({ where: { taskId: this.id } });
        if (this.assigneeIds.length > 0) {
          await prisma.taskAssignee.createMany({
            data: this.assigneeIds.map((uId) => ({ taskId: this.id, userId: String(uId) })),
          });
        }
      }

      const formatted = await formatTask(updated);
      Object.assign(this, formatted);
      return this;
    },
  };
}

export class TaskQuery {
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

      const docs = await prisma.task.findMany({
        where: this._where,
        include: { assignees: true },
        orderBy,
        skip: this._skip ?? undefined,
        take: this._limit ?? undefined,
      });

      const formatted = await Promise.all(docs.map(formatTask));
      resolve(formatted);
    } catch (err) {
      reject(err);
    }
  }
}

export class TaskModel {
  static _buildWhere(query) {
    let where = {};
    if (query._id) where.id = String(query._id);
    if (query.id) where.id = String(query.id);
    if (query.projectId) where.projectId = String(query.projectId);
    if (query.boardId) where.boardId = String(query.boardId);
    if (query.columnId) {
      if (typeof query.columnId === 'object' && query.columnId.$in) {
        where.columnId = { in: query.columnId.$in.map(String) };
      } else {
        where.columnId = String(query.columnId);
      }
    }
    if (query.isArchived !== undefined) where.isArchived = Boolean(query.isArchived);
    if (query.assigneeIds) {
      where.assignees = { some: { userId: String(query.assigneeIds) } };
    }
    if (query.priority) where.priority = query.priority;
    if (query.title && query.title.$regex) {
      where.title = { contains: String(query.title.$regex), mode: 'insensitive' };
    }
    if (query.labels) {
      where.labels = { array_contains: String(query.labels) };
    }
    return where;
  }

  static async findById(id) {
    if (!id) return null;
    const doc = await prisma.task.findUnique({
      where: { id: String(id) },
      include: { assignees: true },
    });
    return await formatTask(doc);
  }

  static async findOne(query) {
    const { _sort, ...restQuery } = query;
    const where = this._buildWhere(restQuery);
    let orderBy = undefined;

    if (_sort) {
      orderBy = Object.entries(_sort).map(([key, value]) => ({
        [key === '_id' ? 'id' : key]: value === -1 || value === 'desc' ? 'desc' : 'asc',
      }));
    }

    const doc = await prisma.task.findFirst({
      where,
      include: { assignees: true },
      orderBy,
    });
    return await formatTask(doc);
  }

  static find(query = {}) {
    const where = this._buildWhere(query);
    return new TaskQuery(where);
  }

  static async countDocuments(query = {}) {
    const where = this._buildWhere(query);
    return await prisma.task.count({ where });
  }

  static async create(data) {
    const doc = await prisma.task.create({
      data: {
        ...(data._id ? { id: String(data._id) } : {}),
        ...(data.id ? { id: String(data.id) } : {}),
        projectId: String(data.projectId),
        boardId: String(data.boardId),
        columnId: String(data.columnId),
        title: data.title,
        description: data.description || '',
        priority: data.priority || 'medium',
        labels: data.labels || [],
        dueDate: data.dueDate || null,
        order: data.order,
        isArchived: data.isArchived || false,
        createdBy: String(data.createdBy),
        assignees: data.assigneeIds && data.assigneeIds.length > 0 ? {
          create: data.assigneeIds.map((uId) => ({ userId: String(uId) })),
        } : undefined,
      },
      include: { assignees: true },
    });
    return await formatTask(doc);
  }

  static async bulkWrite(bulkOps) {
    const updates = bulkOps.map((op) => {
      const id = op.updateOne.filter._id || op.updateOne.filter.id;
      const order = op.updateOne.update.order;
      return prisma.task.update({
        where: { id: String(id) },
        data: { order },
      });
    });
    return await prisma.$transaction(updates);
  }

  static async deleteMany(query = {}) {
    const where = this._buildWhere(query);
    return await prisma.task.deleteMany({ where });
  }
}

export default TaskModel;
