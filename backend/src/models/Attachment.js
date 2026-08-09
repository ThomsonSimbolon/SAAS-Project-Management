import { prisma } from '../config/db.js';

function formatAttachment(doc) {
  if (!doc) return null;
  return {
    ...doc,
    _id: doc.id,
  };
}

export class AttachmentQuery {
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

      const docs = await prisma.attachment.findMany({
        where: this._where,
        orderBy,
      });

      resolve(docs.map(formatAttachment));
    } catch (err) {
      reject(err);
    }
  }
}

export class AttachmentModel {
  static _buildWhere(query) {
    let where = {};
    if (query._id) where.id = String(query._id);
    if (query.id) where.id = String(query.id);
    if (query.taskId) where.taskId = String(query.taskId);
    if (query.projectId) {
      if (typeof query.projectId === 'object' && query.projectId.$in) {
        where.projectId = { in: query.projectId.$in.map(String) };
      } else {
        where.projectId = String(query.projectId);
      }
    }
    return where;
  }

  static async findById(id) {
    if (!id) return null;
    const doc = await prisma.attachment.findUnique({ where: { id: String(id) } });
    return formatAttachment(doc);
  }

  static async findOne(query) {
    const where = this._buildWhere(query);
    const doc = await prisma.attachment.findFirst({ where });
    return formatAttachment(doc);
  }

  static find(query = {}) {
    const where = this._buildWhere(query);
    return new AttachmentQuery(where);
  }

  static async create(data) {
    const doc = await prisma.attachment.create({
      data: {
        ...(data._id ? { id: String(data._id) } : {}),
        ...(data.id ? { id: String(data.id) } : {}),
        taskId: String(data.taskId),
        projectId: String(data.projectId),
        fileName: data.fileName,
        fileUrl: data.fileUrl,
        fileSizeBytes: data.fileSizeBytes,
        mimeType: data.mimeType,
        uploadedBy: String(data.uploadedBy),
      },
    });
    return formatAttachment(doc);
  }

  static async deleteOne(query) {
    const where = this._buildWhere(query);
    const existing = await prisma.attachment.findFirst({ where });
    if (existing) {
      await prisma.attachment.delete({ where: { id: existing.id } });
    }
  }

  static async aggregate(pipeline) {
    // Pipeline match: [{ $match: { projectId: { $in: [...] } } }, { $group: { _id: null, totalBytes: { $sum: '$fileSizeBytes' } } }]
    let projectIds = [];
    for (const stage of pipeline) {
      if (stage.$match && stage.$match.projectId && stage.$match.projectId.$in) {
        projectIds = stage.$match.projectId.$in.map(String);
      }
    }

    const aggr = await prisma.attachment.aggregate({
      where: projectIds.length > 0 ? { projectId: { in: projectIds } } : undefined,
      _sum: { fileSizeBytes: true },
    });

    const totalBytes = aggr._sum.fileSizeBytes || 0;
    return [{ _id: null, totalBytes }];
  }

  static async deleteMany(query = {}) {
    const where = this._buildWhere(query);
    return await prisma.attachment.deleteMany({ where });
  }
}

export default AttachmentModel;
