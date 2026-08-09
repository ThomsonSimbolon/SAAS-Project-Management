import { prisma } from '../config/db.js';

function formatOrg(doc) {
  if (!doc) return null;
  return {
    ...doc,
    _id: doc.id,
    planLimits: {
      maxProjects: doc.maxProjects,
      maxMembers: doc.maxMembers,
      storageMb: doc.storageMb,
    },
    save: async function () {
      const updated = await prisma.organization.update({
        where: { id: this.id },
        data: {
          name: this.name,
          slug: this.slug,
          ownerId: String(this.ownerId),
          plan: this.plan,
          maxProjects: this.planLimits?.maxProjects ?? this.maxProjects,
          maxMembers: this.planLimits?.maxMembers ?? this.maxMembers,
          storageMb: this.planLimits?.storageMb ?? this.storageMb,
        },
      });
      Object.assign(this, formatOrg(updated));
      return this;
    },
  };
}

export class OrganizationModel {
  static async findById(id, options = {}) {
    if (!id) return null;
    const doc = await prisma.organization.findUnique({ where: { id: String(id) } });
    return formatOrg(doc);
  }

  static async findOne(query) {
    let where = {};
    if (query._id) where.id = String(query._id);
    if (query.id) where.id = String(query.id);
    if (query.slug) where.slug = query.slug;

    const doc = await prisma.organization.findFirst({ where });
    return formatOrg(doc);
  }

  static async find(query = {}) {
    let where = {};
    if (query._id && query._id.$in) {
      where.id = { in: query._id.$in.map(String) };
    }
    if (query.id && query.id.$in) {
      where.id = { in: query.id.$in.map(String) };
    }
    const docs = await prisma.organization.findMany({ where });
    return docs.map(formatOrg);
  }

  static async exists(query = {}) {
    let where = {};
    if (query.slug) where.slug = query.slug;
    if (query._id) where.id = String(query._id);
    if (query.id) where.id = String(query.id);

    const count = await prisma.organization.count({ where });
    return count > 0 ? { _id: query._id || query.id } : null;
  }

  static async create(data, options = {}) {
    const dbClient = options.session ? options.session : prisma;
    const doc = await dbClient.organization.create({
      data: {
        ...(data._id ? { id: String(data._id) } : {}),
        ...(data.id ? { id: String(data.id) } : {}),
        name: data.name,
        slug: data.slug,
        ownerId: String(data.ownerId),
        plan: data.plan || 'free',
        maxProjects: data.planLimits?.maxProjects ?? 3,
        maxMembers: data.planLimits?.maxMembers ?? 5,
        storageMb: data.planLimits?.storageMb ?? 500,
      },
    });
    return formatOrg(doc);
  }

  static async findByIdAndUpdate(id, update, options = {}) {
    const dbClient = options.session ? options.session : prisma;
    let data = {};
    if (update.name !== undefined) data.name = update.name;
    if (update.slug !== undefined) data.slug = update.slug;
    if (update.ownerId !== undefined) data.ownerId = String(update.ownerId);
    if (update.plan !== undefined) data.plan = update.plan;
    if (update.planLimits) {
      if (update.planLimits.maxProjects !== undefined) data.maxProjects = update.planLimits.maxProjects;
      if (update.planLimits.maxMembers !== undefined) data.maxMembers = update.planLimits.maxMembers;
      if (update.planLimits.storageMb !== undefined) data.storageMb = update.planLimits.storageMb;
    }

    const doc = await dbClient.organization.update({
      where: { id: String(id) },
      data,
    });
    return formatOrg(doc);
  }

  static async deleteMany(query = {}) {
    let where = {};
    if (query._id && query._id.$in) {
      where.id = { in: query._id.$in.map(String) };
    }
    return await prisma.organization.deleteMany({ where });
  }
}

export default OrganizationModel;
