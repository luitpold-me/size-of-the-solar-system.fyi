import { defineConfig, devices } from '@playwright/test'

// Runs against the development server, because only there `window.app` gives access to the camera and the positions.
const port = 5173

export default defineConfig({
  testDir: 'tests/browser',
  testMatch: '*.e2e.ts',
  fullyParallel: true,
  // Every page draws in 3D. More at once and they slow each other down until tests about time fail.
  workers: 4,
  forbidOnly: !!process.env.CI,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${port}`, viewport: { width: 1200, height: 800 }, contextOptions: { reducedMotion: 'reduce' },
    // The clock shows local time. Tests compare it with dates in UTC, wherever they run.
    timezoneId: 'UTC',
    // Nobody is here for the first time, except where a test says so.
    storageState: { cookies: [], origins: [{ origin: `http://localhost:${port}`, localStorage: [{ name: 'settings', value: '{"intro":false}' }] }] },
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1200, height: 800 }, launchOptions: { args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] } } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: { width: 1200, height: 800 } } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1200, height: 800 }, deviceScaleFactor: 1 } },
  ],
  webServer: { command: `npm run dev -- --port ${port} --strictPort`, port, reuseExistingServer: !process.env.CI },
})
