import { PrismaClient } from '@prisma/client';

/**
 * Prisma Client singleton instance for MySQL connection.
 */
export const prisma = new PrismaClient();

/**
 * Connect to MySQL using Prisma.
 *
 * @returns {Promise<PrismaClient>}
 */
export async function connectDB() {
  try {
    await prisma.$connect();
    console.log('[db] Connected to MySQL database via Prisma');
    return prisma;
  } catch (error) {
    console.error('[db] Error connecting to MySQL:', error);
    throw error;
  }
}

/**
 * Gracefully disconnect from MySQL.
 * @returns {Promise<void>}
 */
export async function disconnectDB() {
  await prisma.$disconnect();
  console.log('[db] Disconnected from MySQL database');
}

export default connectDB;
