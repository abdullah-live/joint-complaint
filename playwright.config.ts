import { randomUUID } from 'node:crypto';
import { defineConfig, devices } from '@playwright/test';

const port = process.env.E2E_PORT ?? '3459';
// Created once per run and passed on to the workers. No fixed password exists anywhere.
process.env.E2E_PASSWORD ??= randomUUID();
// Set PW_CHANNEL=msedge or chrome to use an installed browser instead of downloading one.
const channel = process.env.PW_CHANNEL;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: 3,
  timeout: 60_000,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: `http://localhost:${port}`, locale: 'en-GB', trace: 'retain-on-failure', channel },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel } },
    { name: 'phone', use: { ...devices['Pixel 7'], channel }, testMatch: 'flow.spec.ts' },
  ],
  webServer: {
    command: 'node tests/e2e/server.mjs',
    url: `http://localhost:${port}/`,
    timeout: 60_000,
    env: { E2E_PORT: port, E2E_PASSWORD: process.env.E2E_PASSWORD },
  },
});
