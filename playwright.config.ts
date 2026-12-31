import { defineConfig, devices } from '@playwright/test'
import { accountNumber, CLIENT_ID, FREE_PLAYERS, makeTestKey, REVIEWER } from './e2e/google'

makeTestKey()

// Tests run against the production build, which is what gets deployed.
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: '75%',
  timeout: 12_000,
  maxFailures: 5,
  use: {
    baseURL: 'http://localhost:4173',
    // Adding songs without an account is only for the tests, except the one about it.
    // This guide opens each time someone adds or edits a song. It has a test of its own.
    storageState: { cookies: [], origins: [{ origin: 'http://localhost:4173', localStorage: [{ name: 'chordingly-bars-guide', value: 'off' }, { name: 'no-account', value: 'on' }] }] },
  },
  webServer: [{
    command: 'npm run build && npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173',
    // Turns GetSongBPM on. The answers are faked, so any text will do.
    env: { VITE_GETSONGBPM_KEY: 'test-key', VITE_GROUP_URL: 'ws://localhost:8787', VITE_GOOGLE_CLIENT_ID: CLIENT_ID, VITE_TEST_LIMITS: 'yes' },
    reuseExistingServer: false,
  }, {
    // The real group server, on this computer. Needs `npm ci --prefix server` once.
    command: 'npm run dev --prefix server -- --persist-to ../test-results/.server',
    port: 8787,
    env: {
      WRANGLER_SEND_METRICS: 'false',
      // Lets the server read the two test values below.
      CLOUDFLARE_INCLUDE_PROCESS_ENV: 'true',
      TEST_CLIENT_ID: CLIENT_ID,
      TEST_KEYS: process.env.TEST_KEYS!,
      TEST_REVIEWERS: accountNumber(REVIEWER),
      TEST_LIMITED: FREE_PLAYERS.map(accountNumber).join(' '),
      TEST_FREE: 'yes',
      TEST_SUMMARY_AFTER: '1000',
      PAYPAL_LIVE: 'no',
      TEST_PAYPAL_URL: 'http://localhost:8790',
      TEST_EMAIL_URL: 'http://localhost:8790/emails',
      RESEND_API_KEY: 'mail-key',
      PAYPAL_CLIENT_ID: 'test-id',
      PAYPAL_SECRET: 'test-secret',
    },
    reuseExistingServer: false,
  }, {
    command: 'node e2e/outside.mjs',
    port: 8790,
    reuseExistingServer: false,
  }],
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'] } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
  ],
})
