import { defineConfig, devices } from '@playwright/test'

// Runs against the development server, because only there `window.app` gives access to the camera and the positions.
const port = 5173

/** On the machines of GitHub, where the processor has to draw. Everything takes longer there. */
const slow = !!process.env.CI

export default defineConfig({
  testDir: 'tests/browser',
  testMatch: '*.e2e.ts',
  fullyParallel: true,
  // Every page draws in 3D. More at once and they slow each other down until tests about time fail.
  workers: slow ? 2 : 4,
  forbidOnly: slow,
  // Those marked like that need a smooth picture or the pixels of a graphics card.
  grepInvert: slow ? /@local/ : undefined,
  // What passes the second time is called flaky in the summary.
  retries: slow ? 1 : 0,
  timeout: slow ? 120_000 : 30_000,
  expect: { timeout: slow ? 15_000 : 5_000 },
  reporter: slow ? [['list'], ['github']] : [['list']],
  use: {
    baseURL: `http://localhost:${port}`, viewport: { width: 1200, height: 800 }, contextOptions: { reducedMotion: 'reduce' },
    // The clock shows local time. Tests compare it with dates in UTC, wherever they run.
    timezoneId: 'UTC',
    // Nobody is here for the first time, except where a test says so.
    storageState: { cookies: [], origins: [{ origin: `http://localhost:${port}`, localStorage: [{ name: 'settings', value: '{"intro":false}' }] }] },
  },
  projects: [
    // Without a graphics card, this way leads to Mesa, which draws nearly three times as fast as the renderer that Chromium brings along.
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1200, height: 800 }, launchOptions: { args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] } } },
    // It refuses WebGL without a graphics card otherwise.
    { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: { width: 1200, height: 800 }, ...(slow && { launchOptions: { firefoxUserPrefs: { 'webgl.force-enabled': true } } }) } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1200, height: 800 }, deviceScaleFactor: 1 } },
  ],
  webServer: { command: `npm run dev -- --port ${port} --strictPort`, port, reuseExistingServer: !slow },
})
