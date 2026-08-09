import { prisma } from '../config/db.js';

function formatUser(doc) {
  if (!doc) return null;
  return {
    ...doc,
    _id: doc.id,
  };
}

export class UserModel {
  static async findById(id) {
    if (!id) return null;
    const doc = await prisma.user.findUnique({ where: { id: String(id) } });
    return formatUser(doc);
  }

  static async findOne(query) {
    let where = {};
    if (query.email) where.email = String(query.email).toLowerCase().trim();
    if (query._id) where.id = String(query._id);
    if (query.id) where.id = String(query.id);

    const doc = await prisma.user.findFirst({ where });
    return formatUser(doc);
  }

  static async find(query = {}) {
    let where = {};
    if (query._id && query._id.$in) {
      where.id = { in: query._id.$in.map(String) };
    }
    if (query.id && query.id.$in) {
      where.id = { in: query.id.$in.map(String) };
    }
    const docs = await prisma.user.findMany({ where });
    return docs.map(formatUser);
  }

  static async create(data) {
    const doc = await prisma.user.create({
      data: {
        ...(data._id ? { id: String(data._id) } : {}),
        ...(data.id ? { id: String(data.id) } : {}),
        name: data.name,
        email: String(data.email).toLowerCase().trim(),
        passwordHash: data.passwordHash,
        avatarUrl: data.avatarUrl || null,
        emailVerifiedAt: data.emailVerifiedAt || null,
        status: data.status || 'active',
      },
    });
    return formatUser(doc);
  }

  static async findByIdAndUpdate(id, update) {
    let data = {};
    if (update.emailVerifiedAt !== undefined) data.emailVerifiedAt = update.emailVerifiedAt;
    if (update.passwordHash !== undefined) data.passwordHash = update.passwordHash;
    if (update.name !== undefined) data.name = update.name;
    if (update.avatarUrl !== undefined) data.avatarUrl = update.avatarUrl;
    if (update.status !== undefined) data.status = update.status;

    const doc = await prisma.user.update({
      where: { id: String(id) },
      data,
    });
    return formatUser(doc);
  }

  static async deleteMany(query = {}) {
    let where = {};
    if (query._id && query._id.$in) {
      where.id = { in: query._id.$in.map(String) };
    }
    return await prisma.user.deleteMany({ where });
  }
}

export default UserModel;
