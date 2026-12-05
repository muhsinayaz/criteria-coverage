import { defineConfig } from '@playwright/test';

const port = Number(process.env.PORT ?? 3123);

export default defineConfig({
  testDir: 'tests',
  fullyParallel: false,
  workers: 1,
  reporter: [
    ['list'],
    [
      'criteria-coverage/reporter',
      {
        requirements: 'requirements/',
        title: 'Training request: acceptance criteria coverage',
        // Make CI red when a criterion has a failing test. Use 'any' to also fail on untested criteria.
        failOn: 'failing',
      },
    ],
  ],
  use: { baseURL: `http://localhost:${port}` },
  webServer: {
    command: 'node app/server.mjs',
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
    env: { PORT: String(port) },
  },
});
