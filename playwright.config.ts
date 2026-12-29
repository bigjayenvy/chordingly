import { defineConfig, devices } from '@playwright/test'

// Tests run against the production build, which is what gets deployed.
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: '75%',
  timeout: 12_000,
  maxFailures: 5,
  use: { baseURL: 'http://localhost:4173' },
  webServer: {
    command: 'npm run build && npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173',
    // Turns GetSongBPM on. The answers are faked, so any text will do.
    env: { VITE_GETSONGBPM_KEY: 'test-key' },
    reuseExistingServer: false,
  },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'] } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
  ],
})
