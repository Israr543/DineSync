import 'dotenv/config'
import { defineConfig } from '@playwright/test'
if (!process.env.DATABASE_URL?.split('?')[0].endsWith('_test'))
  throw Error('E2E requires a dedicated _test database')
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  timeout: 180000,
  expect: { timeout: 20000 },
  use: {
    baseURL: process.env.APP_URL || 'http://localhost:3100',
    channel: process.env.PLAYWRIGHT_CHROME ? 'chrome' : undefined,
    viewport: { width: 1440, height: 950 },
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run dev -- --port 3100',
    url: 'http://localhost:3100/health',
    reuseExistingServer: !process.env.CI,
    timeout: 120000,
  },
})
