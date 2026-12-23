import { defineConfig, devices } from '@playwright/test';

const SIMULATION_PORT = 4040;
const LOGIN_PORT = 4041;
const DEMO_PORT = 4042;

const simulation = { VM_COUNT: '200', EVENTS_PER_SECOND: '50', SNAPSHOT_DELAY_MS: '50', TASK_FAILURE_CHANCE: '0' };
const server = (command, port, env = {}) => ({
  command,
  url: `http://127.0.0.1:${port}`,
  env: { ...env, API_PORT: String(port) },
  reuseExistingServer: false,
});

export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.e2e.ts',
  // The tests share the servers, and some of them break connections on purpose.
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    ...devices['Desktop Chrome'],
    channel: process.env.PLAYWRIGHT_CHANNEL,
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'simulation',
      testIgnore: ['login.e2e.ts', 'demo.e2e.ts'],
      use: { baseURL: `http://127.0.0.1:${SIMULATION_PORT}` },
    },
    { name: 'login', testMatch: 'login.e2e.ts', use: { baseURL: `http://127.0.0.1:${LOGIN_PORT}` } },
    { name: 'demo', testMatch: 'demo.e2e.ts', use: { baseURL: `http://127.0.0.1:${DEMO_PORT}` } },
  ],
  webServer: [
    server('node server/index.js', SIMULATION_PORT, simulation),
    server('node e2e/loginServer.js', LOGIN_PORT, simulation),
    {
      ...server(
        `npx vite preview --mode demo --outDir dist-demo --host 127.0.0.1 --port ${DEMO_PORT} --strictPort`,
        DEMO_PORT,
      ),
      url: `http://127.0.0.1:${DEMO_PORT}/vm-dashboard-demo/`,
    },
  ],
});
