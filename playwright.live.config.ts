import { defineConfig, devices } from '@playwright/test'

const loginRequested = process.argv.some(
  (argument, index, args) =>
    argument === '--project=login' || (argument === '--project' && args[index + 1] === 'login'),
)

export default defineConfig({
  testDir: './e2e-live',
  outputDir: './test-results-live',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['json', { outputFile: 'test-results-live/results.json' }]],
  use: {
    ...devices['Desktop Chrome'],
    viewport: { width: 1366, height: 800 },
    baseURL: 'http://localhost:5173',
    locale: 'en-US',
    timezoneId: 'UTC',
    trace: 'retain-on-failure',
    video: 'off',
    screenshot: 'off',
  },
  // Playwright traces can include authorization headers, request bodies and DOM snapshots.
  // The login and authenticated projects both handle secrets, so disable traces for them.
  projects: loginRequested
    ? [{ name: 'login', testMatch: 'login.setup.ts', timeout: 0, use: { headless: false, trace: 'off' } }]
    : [{ name: 'live', testMatch: 'live.spec.ts', use: { trace: 'off' } }],
})
