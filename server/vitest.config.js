import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.js'],
    globalSetup: './test/globalSetup.js',
    testTimeout: 20_000,
    hookTimeout: 120_000,
  },
})
