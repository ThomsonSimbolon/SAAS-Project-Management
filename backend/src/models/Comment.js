import { prisma } from '../config/db.js';

async function formatComment(doc) {
  if (!doc) return null;
  const mentions = doc.mentions || (await prisma.commentMention.findMany({ where: { commentId: doc.id } }));
  const mentionedUserIds = mentions.map((m) => m.userId);

  return {
    ...doc,
    _id: doc.id,
    mentionedUserIds,
    save: async function () {
      const updated = await prisma.comment.update({
        where: { id: this.id },
        data: {
          content: this.content,
          isEdited: Boolean(this.isEdited),
          isDeleted: Boolean(this.isDeleted),
        },
        include: { mentions: true },
      });

      if (this.mentionedUserIds) {
        await prisma.commentMention.deleteMany({ where: { commentId: this.id } });
        if (this.mentionedUserIds.length > 0) {
          await prisma.commentMention.createMany({
            data: this.mentionedUserIds.map((uId) => ({ commentId: this.id, userId: String(uId) })),
          });
        }
      }

      const formatted = await formatComment(updated);
      Object.assign(this, formatted);
      return this;
    },
  };
}

export class CommentQuery {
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

      const docs = await prisma.comment.findMany({
        where: this._where,
        include: { mentions: true },
        orderBy,
      });

      const formatted = await Promise.all(docs.map(formatComment));
      resolve(formatted);
    } catch (err) {
      reject(err);
    }
  }
}

export class CommentModel {
  static _buildWhere(query) {
    let where = {};
    if (query._id) where.id = String(query._id);
    if (query.id) where.id = String(query.id);
    if (query.taskId) where.taskId = String(query.taskId);
    if (query.projectId) where.projectId = String(query.projectId);
    if (query.authorId) where.authorId = String(query.authorId);
    return where;
  }

  static async findById(id) {
    if (!id) return null;
    const doc = await prisma.comment.findUnique({
      where: { id: String(id) },
      include: { mentions: true },
    });
    return await formatComment(doc);
  }

  static async findOne(query) {
    const where = this._buildWhere(query);
    const doc = await prisma.comment.findFirst({
      where,
      include: { mentions: true },
    });
    return await formatComment(doc);
  }

  static find(query = {}) {
    const where = this._buildWhere(query);
    return new CommentQuery(where);
  }

  static async create(data) {
    const doc = await prisma.comment.create({
      data: {
        ...(data._id ? { id: String(data._id) } : {}),
        ...(data.id ? { id: String(data.id) } : {}),
        taskId: String(data.taskId),
        projectId: String(data.projectId),
        authorId: String(data.authorId),
        content: data.content,
        isEdited: data.isEdited || false,
        isDeleted: data.isDeleted || false,
        mentions: data.mentionedUserIds && data.mentionedUserIds.length > 0 ? {
          create: data.mentionedUserIds.map((uId) => ({ userId: String(uId) })),
        } : undefined,
      },
      include: { mentions: true },
    });
    return await formatComment(doc);
  }

  static async deleteMany(query = {}) {
    const where = this._buildWhere(query);
    return await prisma.comment.deleteMany({ where });
  }
}

export default CommentModel;
