import { prisma } from '../config/db.js';

function formatMember(doc) {
  if (!doc) return null;
  const obj = {
    ...doc,
    _id: doc.id,
    orgId: doc.orgId,
    userId: doc.userId,
    user: doc.user ? { ...doc.user, _id: doc.user.id } : doc.user,
    save: async function () {
      const updated = await prisma.organizationMember.update({
        where: { id: this.id },
        data: {
          role: this.role,
          status: this.status,
          invitedAt: this.invitedAt,
          joinedAt: this.joinedAt,
        },
        include: { user: true },
      });
      Object.assign(this, formatMember(updated));
      return this;
    },
  };

  // Helper mock to support Mongoose populate chain if called directly
  obj.populate = async function (path, select) {
    if (path === 'userId' || path === 'user') {
      const user = await prisma.user.findUnique({ where: { id: String(doc.userId) } });
      if (user) {
        this.userId = { ...user, _id: user.id };
      }
    }
    return this;
  };

  return obj;
}

export class OrganizationMemberQuery {
  constructor(where = {}, includeUser = false) {
    this._where = where;
    this._includeUser = includeUser;
    this._sort = null;
    this._skip = null;
    this._limit = null;
  }

  populate(path, select) {
    if (path === 'userId' || path === 'user') {
      this._includeUser = true;
    }
    return this;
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

      const docs = await prisma.organizationMember.findMany({
        where: this._where,
        include: this._includeUser ? { user: true } : undefined,
        orderBy,
        skip: this._skip ?? undefined,
        take: this._limit ?? undefined,
      });

      const formatted = docs.map(formatMember);
      resolve(formatted);
    } catch (err) {
      reject(err);
    }
  }
}

export class OrganizationMemberModel {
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
    if (query.userId) {
      if (typeof query.userId === 'object' && query.userId.$in) {
        where.userId = { in: query.userId.$in.map(String) };
      } else {
        where.userId = String(query.userId);
      }
    }
    if (query.role) where.role = query.role;
    if (query.status) where.status = query.status;
    return where;
  }

  static async findOne(query) {
    const where = this._buildWhere(query);
    const doc = await prisma.organizationMember.findFirst({
      where,
      include: { user: true },
    });
    return formatMember(doc);
  }

  static find(query = {}) {
    const where = this._buildWhere(query);
    return new OrganizationMemberQuery(where);
  }

  static async countDocuments(query = {}) {
    const where = this._buildWhere(query);
    return await prisma.organizationMember.count({ where });
  }

  static async exists(query = {}) {
    const count = await this.countDocuments(query);
    return count > 0 ? { _id: 'exists' } : null;
  }

  static async create(data, options = {}) {
    const dbClient = options.session ? options.session : prisma;
    const doc = await dbClient.organizationMember.create({
      data: {
        ...(data._id ? { id: String(data._id) } : {}),
        ...(data.id ? { id: String(data.id) } : {}),
        orgId: String(data.orgId),
        userId: String(data.userId),
        role: data.role,
        status: data.status || 'active',
        invitedAt: data.invitedAt || null,
        joinedAt: data.joinedAt || new Date(),
      },
      include: { user: true },
    });
    return formatMember(doc);
  }

  static async findOneAndUpdate(query, update, options = {}) {
    const where = this._buildWhere(query);
    const existing = await prisma.organizationMember.findFirst({ where });
    if (!existing) return null;

    let data = {};
    if (update.role !== undefined) data.role = update.role;
    if (update.status !== undefined) data.status = update.status;
    if (update.invitedAt !== undefined) data.invitedAt = update.invitedAt;
    if (update.joinedAt !== undefined) data.joinedAt = update.joinedAt;

    const updated = await prisma.organizationMember.update({
      where: { id: existing.id },
      data,
      include: { user: true },
    });
    return formatMember(updated);
  }

  static async deleteMany(query = {}) {
    const where = this._buildWhere(query);
    return await prisma.organizationMember.deleteMany({ where });
  }
}

export default OrganizationMemberModel;
