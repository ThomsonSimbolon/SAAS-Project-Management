import { defineConfig } from 'vitest/config';

/**
 * Vitest configuration for backend regression tests.
 * Runs test files sequentially (fileParallelism: false, maxWorkers: 1)
 * to avoid database race conditions when sharing a single MySQL database instance.
 */

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    setupFiles: ['./tests/setup.js'],
    testTimeout: 60000,
    hookTimeout: 120000,
    fileParallelism: false,
    maxWorkers: 1,
    minWorkers: 1,
    include: ['tests/**/*.test.js'],
  },
});
