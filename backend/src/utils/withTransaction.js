import { prisma } from '../config/db.js';

/**
 * Runs `fn(tx)` inside a MySQL transaction using Prisma $transaction.
 *
 * @template T
 * @param {(tx: any) => Promise<T>} fn
 * @returns {Promise<T>}
 */
export async function withTransaction(fn) {
  return await prisma.$transaction(async (tx) => {
    return await fn(tx);
  });
}

export default withTransaction;
