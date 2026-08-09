import { prisma } from '../config/db.js';

function formatToken(doc) {
  if (!doc) return null;
  return {
    ...doc,
    _id: doc.id,
    save: async function () {
      const updated = await prisma.emailVerificationToken.update({
        where: { id: this.id },
        data: { usedAt: this.usedAt },
      });
      Object.assign(this, formatToken(updated));
      return this;
    },
  };
}

export class EmailVerificationTokenQuery {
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

      const doc = await prisma.emailVerificationToken.findFirst({
        where: this._where,
        orderBy,
      });

      resolve(formatToken(doc));
    } catch (err) {
      reject(err);
    }
  }
}

export class EmailVerificationTokenModel {
  static findOne(query) {
    let where = {};
    if (query.token) where.token = query.token;
    if (query.userId) where.userId = String(query.userId);
    if (query.usedAt === null) where.usedAt = null;

    return new EmailVerificationTokenQuery(where);
  }

  static async create(data) {
    const doc = await prisma.emailVerificationToken.create({
      data: {
        ...(data._id ? { id: String(data._id) } : {}),
        ...(data.id ? { id: String(data.id) } : {}),
        userId: String(data.userId),
        token: data.token,
        expiresAt: data.expiresAt,
        usedAt: data.usedAt || null,
      },
    });
    return formatToken(doc);
  }

  static async deleteMany(query = {}) {
    let where = {};
    if (query.userId) where.userId = String(query.userId);
    if (query.usedAt === null) where.usedAt = null;
    return await prisma.emailVerificationToken.deleteMany({ where });
  }
}

export default EmailVerificationTokenModel;
