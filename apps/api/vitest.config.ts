import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    setupFiles: ['./test/helpers/test-setup.ts'],
    testTimeout: 30000,
    fileParallelism: false,
  },
});
