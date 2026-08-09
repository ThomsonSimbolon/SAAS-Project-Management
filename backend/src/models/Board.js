import { prisma } from '../config/db.js';

async function formatBoard(doc) {
  if (!doc) return null;
  const cols = doc.columns || (await prisma.boardColumn.findMany({ where: { boardId: doc.id }, orderBy: { order: 'asc' } }));
  const formattedCols = cols.map((col) => ({
    _id: col.id,
    id: col.id,
    name: col.name,
    order: col.order,
    isDefault: col.isDefault,
  }));
  formattedCols.id = function (colId) {
    return this.find((c) => String(c._id || c.id) === String(colId));
  };

  return {
    ...doc,
    _id: doc.id,
    columns: formattedCols,
    save: async function () {
      const updated = await prisma.board.update({
        where: { id: this.id },
        data: {},
        include: { columns: { orderBy: { order: 'asc' } } },
      });

      if (this.columns) {
        for (const col of this.columns) {
          if (col._id || col.id) {
            await prisma.boardColumn.update({
              where: { id: String(col._id || col.id) },
              data: { name: col.name, order: col.order, isDefault: Boolean(col.isDefault) },
            });
          } else {
            await prisma.boardColumn.create({
              data: {
                boardId: this.id,
                name: col.name,
                order: col.order,
                isDefault: Boolean(col.isDefault),
              },
            });
          }
        }
      }

      const formatted = await formatBoard(updated);
      Object.assign(this, formatted);
      return this;
    },
  };
}

export class BoardModel {
  static async findById(id) {
    if (!id) return null;
    const doc = await prisma.board.findUnique({
      where: { id: String(id) },
      include: { columns: { orderBy: { order: 'asc' } } },
    });
    return await formatBoard(doc);
  }

  static async findOne(query) {
    let where = {};
    if (query._id) where.id = String(query._id);
    if (query.id) where.id = String(query.id);
    if (query.projectId) where.projectId = String(query.projectId);

    const doc = await prisma.board.findFirst({
      where,
      include: { columns: { orderBy: { order: 'asc' } } },
    });
    return await formatBoard(doc);
  }

  static async create(data) {
    const doc = await prisma.board.create({
      data: {
        ...(data._id ? { id: String(data._id) } : {}),
        ...(data.id ? { id: String(data.id) } : {}),
        projectId: String(data.projectId),
        columns: data.columns && data.columns.length > 0 ? {
          create: data.columns.map((c) => ({
            ...(c._id ? { id: String(c._id) } : {}),
            name: c.name,
            order: c.order,
            isDefault: Boolean(c.isDefault),
          })),
        } : undefined,
      },
      include: { columns: { orderBy: { order: 'asc' } } },
    });
    return await formatBoard(doc);
  }

  static async deleteMany(query = {}) {
    let where = {};
    if (query.projectId) where.projectId = String(query.projectId);
    return await prisma.board.deleteMany({ where });
  }
}

export default BoardModel;
