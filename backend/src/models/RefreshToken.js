import { prisma } from '../config/db.js';

function formatToken(doc) {
  if (!doc) return null;
  return {
    ...doc,
    _id: doc.id,
    save: async function () {
      const updated = await prisma.refreshToken.update({
        where: { id: this.id },
        data: { revokedAt: this.revokedAt },
      });
      Object.assign(this, formatToken(updated));
      return this;
    },
  };
}

export class RefreshTokenModel {
  static async findOne(query) {
    let where = {};
    if (query.tokenHash) where.tokenHash = query.tokenHash;
    if (query.userId) where.userId = String(query.userId);

    const doc = await prisma.refreshToken.findFirst({ where });
    return formatToken(doc);
  }

  static async create(data) {
    const doc = await prisma.refreshToken.create({
      data: {
        ...(data._id ? { id: String(data._id) } : {}),
        ...(data.id ? { id: String(data.id) } : {}),
        userId: String(data.userId),
        tokenHash: data.tokenHash,
        expiresAt: data.expiresAt,
        revokedAt: data.revokedAt || null,
      },
    });
    return formatToken(doc);
  }

  static async updateOne(query, update) {
    let where = {};
    if (query.tokenHash) where.tokenHash = query.tokenHash;
    if (query.revokedAt === null) where.revokedAt = null;

    const existing = await prisma.refreshToken.findFirst({ where });
    if (!existing) return null;

    const doc = await prisma.refreshToken.update({
      where: { id: existing.id },
      data: { revokedAt: update.revokedAt },
    });
    return formatToken(doc);
  }

  static async updateMany(query, update) {
    let where = {};
    if (query.userId) where.userId = String(query.userId);
    if (query.revokedAt === null) where.revokedAt = null;

    let data = {};
    if (update.revokedAt !== undefined) data.revokedAt = update.revokedAt;

    return await prisma.refreshToken.updateMany({ where, data });
  }

  static async deleteMany(query = {}) {
    let where = {};
    if (query.userId) where.userId = String(query.userId);
    return await prisma.refreshToken.deleteMany({ where });
  }
}

export default RefreshTokenModel;
