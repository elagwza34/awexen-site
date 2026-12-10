import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e-crm',
  workers: 2,
  use: { ...devices['Desktop Chrome'], baseURL: 'http://127.0.0.1:43719' },
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 43719 --strictPort',
    env: {
      VITE_SUPABASE_URL: 'https://crm-fixture.supabase.co',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_local_browser_fixture',
    },
    url: 'http://127.0.0.1:43719',
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
