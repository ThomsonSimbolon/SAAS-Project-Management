import { prisma } from '../config/db.js';

function formatInvitation(doc) {
  if (!doc) return null;
  return {
    ...doc,
    _id: doc.id,
    save: async function () {
      const updated = await prisma.organizationInvitation.update({
        where: { id: this.id },
        data: {
          status: this.status,
          acceptedAt: this.acceptedAt,
        },
      });
      Object.assign(this, formatInvitation(updated));
      return this;
    },
  };
}

export class OrganizationInvitationQuery {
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

      const docs = await prisma.organizationInvitation.findMany({
        where: this._where,
        orderBy,
      });

      resolve(docs.map(formatInvitation));
    } catch (err) {
      reject(err);
    }
  }
}

export class OrganizationInvitationModel {
  static _buildWhere(query) {
    let where = {};
    if (query._id) where.id = String(query._id);
    if (query.id) where.id = String(query.id);
    if (query.orgId) where.orgId = String(query.orgId);
    if (query.email) where.email = String(query.email).toLowerCase().trim();
    if (query.token) where.token = query.token;
    if (query.status) where.status = query.status;
    return where;
  }

  static async findOne(query) {
    const where = this._buildWhere(query);
    const doc = await prisma.organizationInvitation.findFirst({ where });
    return formatInvitation(doc);
  }

  static find(query = {}) {
    const where = this._buildWhere(query);
    return new OrganizationInvitationQuery(where);
  }

  static async create(data) {
    const doc = await prisma.organizationInvitation.create({
      data: {
        ...(data._id ? { id: String(data._id) } : {}),
        ...(data.id ? { id: String(data.id) } : {}),
        orgId: String(data.orgId),
        email: String(data.email).toLowerCase().trim(),
        role: data.role,
        invitedBy: String(data.invitedBy),
        token: data.token,
        status: data.status || 'pending',
        expiresAt: data.expiresAt,
        acceptedAt: data.acceptedAt || null,
      },
    });
    return formatInvitation(doc);
  }

  static async deleteMany(query = {}) {
    const where = this._buildWhere(query);
    return await prisma.organizationInvitation.deleteMany({ where });
  }
}

export default OrganizationInvitationModel;
