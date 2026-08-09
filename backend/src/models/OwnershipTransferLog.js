import { prisma } from '../config/db.js';

function formatLog(doc) {
  if (!doc) return null;
  return {
    ...doc,
    _id: doc.id,
  };
}

export class OwnershipTransferLogModel {
  static async create(data, options = {}) {
    const dbClient = options.session ? options.session : prisma;
    const doc = await dbClient.ownershipTransferLog.create({
      data: {
        ...(data._id ? { id: String(data._id) } : {}),
        ...(data.id ? { id: String(data.id) } : {}),
        orgId: String(data.orgId),
        fromUserId: String(data.fromUserId),
        toUserId: String(data.toUserId),
        transferredAt: data.transferredAt || new Date(),
      },
    });
    return formatLog(doc);
  }

  static async find(query = {}) {
    let where = {};
    if (query.orgId) where.orgId = String(query.orgId);
    const docs = await prisma.ownershipTransferLog.findMany({ where });
    return docs.map(formatLog);
  }

  static async deleteMany(query = {}) {
    let where = {};
    if (query.orgId) where.orgId = String(query.orgId);
    return await prisma.ownershipTransferLog.deleteMany({ where });
  }
}

export default OwnershipTransferLogModel;
