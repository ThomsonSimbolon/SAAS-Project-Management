import 'dotenv/config';

// Set test mode for feature flags (rate limiter skip, etc.)
process.env.NODE_ENV = 'test';

import { connectDB, disconnectDB, prisma } from '../src/config/db.js';

beforeAll(async () => {
  console.log('[test:setup] Connecting to test database...');
  await connectDB();
}, 60000);

beforeEach(async () => {
  try {
    const tables = [
      'activity_logs',
      'notifications',
      'attachments',
      'comment_mentions',
      'comments',
      'task_assignees',
      'tasks',
      'board_columns',
      'boards',
      'project_members',
      'projects',
      'ownership_transfer_logs',
      'organization_invitations',
      'organization_members',
      'organizations',
      'password_reset_tokens',
      'email_verification_tokens',
      'refresh_tokens',
      'users',
    ];

    await prisma.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 0');
    for (const table of tables) {
      await prisma.$executeRawUnsafe(`TRUNCATE TABLE \`${table}\``);
    }
    await prisma.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 1');
  } catch (err) {
    console.error('[test:setup] Error in beforeEach cleanup:', err);
  }
});

afterAll(async () => {
  console.log('[test:setup] Shutting down...');
  await disconnectDB();
}, 60000);
