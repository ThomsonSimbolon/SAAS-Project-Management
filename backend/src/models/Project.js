import { prisma } from '../config/db.js';

async function formatProject(doc) {
  if (!doc) return null;
  const members = doc.members || (await prisma.projectMember.findMany({ where: { projectId: doc.id } }));
  const memberIds = members.map((m) => m.userId);

  return {
    ...doc,
    _id: doc.id,
    memberIds,
    save: async function () {
      const updated = await prisma.project.update({
        where: { id: this.id },
        data: {
          name: this.name,
          description: this.description,
          status: this.status,
          deadline: this.deadline,
        },
        include: { members: true },
      });
      // update project members if memberIds changed
      if (this.memberIds) {
        await prisma.projectMember.deleteMany({ where: { projectId: this.id } });
        if (this.memberIds.length > 0) {
          await prisma.projectMember.createMany({
            data: this.memberIds.map((uId) => ({ projectId: this.id, userId: String(uId) })),
          });
        }
      }
      const formatted = await formatProject(updated);
      Object.assign(this, formatted);
      return this;
    },
  };
}

export class ProjectQuery {
  constructor(where = {}) {
    this._where = where;
    this._sort = null;
    this._skip = null;
    this._limit = null;
    this._select = null;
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

  select(selStr) {
    this._select = selStr;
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

      const docs = await prisma.project.findMany({
        where: this._where,
        include: { members: { include: { user: true } } },
        orderBy,
        skip: this._skip ?? undefined,
        take: this._limit ?? undefined,
      });

      const formatted = await Promise.all(docs.map(formatProject));
      resolve(formatted);
    } catch (err) {
      reject(err);
    }
  }
}

export class ProjectModel {
  static _buildWhere(query) {
    let where = {};
    if (query._id) where.id = String(query._id);
    if (query.id) where.id = String(query.id);
    if (query.orgId) {
      if (typeof query.orgId === 'object' && query.orgId.$in) {
        where.orgId = { in: query.orgId.$in.map(String) };
      } else {
        where.orgId = String(query.orgId);
      }
    }
    if (query.status) where.status = query.status;
    if (query.memberIds) {
      where.members = { some: { userId: String(query.memberIds) } };
    }
    if (query.userId) {
      where.OR = [
        { createdBy: String(query.userId) },
        { members: { some: { userId: String(query.userId) } } },
      ];
    }
    return where;
  }

  static async findById(id) {
    if (!id) return null;
    const doc = await prisma.project.findUnique({
      where: { id: String(id) },
      include: { members: { include: { user: true } } },
    });
    return await formatProject(doc);
  }

  static async findOne(query) {
    const where = this._buildWhere(query);
    const doc = await prisma.project.findFirst({
      where,
      include: { members: { include: { user: true } } },
    });
    return await formatProject(doc);
  }

  static find(query = {}) {
    const where = this._buildWhere(query);
    return new ProjectQuery(where);
  }

  static async countDocuments(query = {}) {
    const where = this._buildWhere(query);
    return await prisma.project.count({ where });
  }

  static async create(data) {
    const doc = await prisma.project.create({
      data: {
        ...(data._id ? { id: String(data._id) } : {}),
        ...(data.id ? { id: String(data.id) } : {}),
        orgId: String(data.orgId),
        name: data.name,
        description: data.description || '',
        status: data.status || 'active',
        deadline: data.deadline || null,
        createdBy: String(data.createdBy),
        members: data.memberIds && data.memberIds.length > 0 ? {
          create: data.memberIds.map((uId) => ({ userId: String(uId) })),
        } : undefined,
      },
      include: { members: { include: { user: true } } },
    });
    return await formatProject(doc);
  }

  static async findByIdAndUpdate(id, update) {
    let data = {};
    if (update.name !== undefined) data.name = update.name;
    if (update.description !== undefined) data.description = update.description;
    if (update.status !== undefined) data.status = update.status;
    if (update.deadline !== undefined) data.deadline = update.deadline;

    if (update.$addToSet && update.$addToSet.memberIds) {
      const uId = String(update.$addToSet.memberIds);
      await prisma.projectMember.upsert({
        where: { projectId_userId: { projectId: String(id), userId: uId } },
        create: { projectId: String(id), userId: uId },
        update: {},
      });
    }

    if (update.$pull && update.$pull.memberIds) {
      const uId = String(update.$pull.memberIds);
      await prisma.projectMember.deleteMany({
        where: { projectId: String(id), userId: uId },
      });
    }

    const doc = await prisma.project.update({
      where: { id: String(id) },
      data,
      include: { members: { include: { user: true } } },
    });
    return await formatProject(doc);
  }

  static async updateMany(query, update) {
    const where = this._buildWhere(query);
    if (update.$pull && update.$pull.memberIds) {
      const uId = String(update.$pull.memberIds);
      // find projects matching query
      const projects = await prisma.project.findMany({ where, select: { id: true } });
      const pIds = projects.map((p) => p.id);
      if (pIds.length > 0) {
        await prisma.projectMember.deleteMany({
          where: { projectId: { in: pIds }, userId: uId },
        });
      }
      return;
    }

    let data = {};
    if (update.status !== undefined) data.status = update.status;
    return await prisma.project.updateMany({ where, data });
  }

  static async deleteMany(query = {}) {
    const where = this._buildWhere(query);
    return await prisma.project.deleteMany({ where });
  }
}

export default ProjectModel;
