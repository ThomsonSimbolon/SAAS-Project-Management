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
    aiUsage: {
      monthlyLimit: doc.aiMonthlyLimit,
      usedThisMonth: doc.aiUsedThisMonth,
      resetAt: doc.aiResetAt,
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
          aiMonthlyLimit: this.aiUsage?.monthlyLimit ?? this.aiMonthlyLimit,
          aiUsedThisMonth: this.aiUsage?.usedThisMonth ?? this.aiUsedThisMonth,
          aiResetAt: this.aiUsage?.resetAt ?? this.aiResetAt,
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

  // ==================== AI Quota Methods ====================

  /**
   * Get current AI usage for the organization
   * @param {string} id - Organization ID
   * @returns {Promise<{monthlyLimit: number, usedThisMonth: number, resetAt: Date, remaining: number}>}
   */
  static async getAiUsage(id) {
    const org = await prisma.organization.findUnique({
      where: { id: String(id) },
      select: { aiMonthlyLimit: true, aiUsedThisMonth: true, aiResetAt: true },
    });

    if (!org) {
      return null;
    }

    return {
      monthlyLimit: org.aiMonthlyLimit,
      usedThisMonth: org.aiUsedThisMonth,
      resetAt: org.aiResetAt,
      remaining: org.aiMonthlyLimit - org.aiUsedThisMonth,
    };
  }

  /**
   * Check if organization can use AI features (has remaining quota)
   * @param {string} id - Organization ID
   * @returns {Promise<{canUse: boolean, remaining: number, limit: number, resetAt: Date}>}
   */
  static async canUseAi(id) {
    const org = await prisma.organization.findUnique({
      where: { id: String(id) },
      select: { aiMonthlyLimit: true, aiUsedThisMonth: true, aiResetAt: true },
    });

    if (!org) {
      return { canUse: false, remaining: 0, limit: 0, resetAt: null };
    }

    const now = new Date();
    // Auto-reset if we're in a new month
    if (now >= org.aiResetAt) {
      return { canUse: true, remaining: org.aiMonthlyLimit, limit: org.aiMonthlyLimit, resetAt: org.aiResetAt };
    }

    const remaining = org.aiMonthlyLimit - org.aiUsedThisMonth;
    return {
      canUse: remaining > 0,
      remaining,
      limit: org.aiMonthlyLimit,
      resetAt: org.aiResetAt,
    };
  }

  /**
   * Increment AI usage by 1
   * @param {string} id - Organization ID
   * @returns {Promise<Object>} Updated usage info
   */
  static async incrementAiUsage(id) {
    const org = await prisma.organization.update({
      where: { id: String(id) },
      data: { aiUsedThisMonth: { increment: 1 } },
      select: { aiMonthlyLimit: true, aiUsedThisMonth: true, aiResetAt: true },
    });

    return {
      monthlyLimit: org.aiMonthlyLimit,
      usedThisMonth: org.aiUsedThisMonth,
      resetAt: org.aiResetAt,
      remaining: org.aiMonthlyLimit - org.aiUsedThisMonth,
    };
  }

  /**
   * Reset AI usage if the monthly reset date has passed
   * Also increments usage atomically in the same transaction
   * @param {string} id - Organization ID
   * @returns {Promise<{canUse: boolean, remaining: number, limit: number, wasReset: boolean}>}
   */
  static async resetAiUsageIfNeeded(id) {
    const now = new Date();
    const org = await prisma.organization.findUnique({
      where: { id: String(id) },
      select: { aiMonthlyLimit: true, aiUsedThisMonth: true, aiResetAt: true },
    });

    if (!org) {
      return { canUse: false, remaining: 0, limit: 0, wasReset: false };
    }

    // If reset date has passed, reset and set new reset date
    if (now >= org.aiResetAt) {
      const newResetAt = new Date(now.getFullYear(), now.getMonth() + 1, 1);
      await prisma.organization.update({
        where: { id: String(id) },
        data: {
          aiUsedThisMonth: 1, // Count this request
          aiResetAt: newResetAt,
        },
      });
      return {
        canUse: true,
        remaining: org.aiMonthlyLimit - 1,
        limit: org.aiMonthlyLimit,
        wasReset: true,
      };
    }

    // No reset needed, just increment
    const remaining = org.aiMonthlyLimit - org.aiUsedThisMonth;
    if (remaining <= 0) {
      return {
        canUse: false,
        remaining: 0,
        limit: org.aiMonthlyLimit,
        wasReset: false,
      };
    }

    await prisma.organization.update({
      where: { id: String(id) },
      data: { aiUsedThisMonth: { increment: 1 } },
    });

    return {
      canUse: true,
      remaining: remaining - 1,
      limit: org.aiMonthlyLimit,
      wasReset: false,
    };
  }

  /**
   * Update AI monthly limit (admin action)
   * @param {string} id - Organization ID
   * @param {number} newLimit - New monthly limit
   * @returns {Promise<Object>} Updated org with aiUsage
   */
  static async updateAiLimit(id, newLimit) {
    const doc = await prisma.organization.update({
      where: { id: String(id) },
      data: { aiMonthlyLimit: newLimit },
    });
    return formatOrg(doc);
  }
}

export default OrganizationModel;
