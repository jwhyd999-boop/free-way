import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'off'
  },
  projects: [{ name: 'mobile', use: { ...devices['Pixel 7'] } }],
  webServer: [
    {
      command: 'node scripts/serve.mjs 4173 dist',
      url: 'http://127.0.0.1:4173/next.html',
      reuseExistingServer: true,
      timeout: 60_000
    },
    {
      // the static pages that GitHub Pages publishes (reset password, privacy)
      command: 'node scripts/serve.mjs 4174 docs',
      url: 'http://127.0.0.1:4174/reset.html',
      reuseExistingServer: true,
      timeout: 60_000
    }
  ]
})
