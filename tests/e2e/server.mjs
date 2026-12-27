// Starts the production build with a throwaway database. Used only by Playwright.
import { spawn } from 'node:child_process';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { hashPassword } from '../../scripts/hash-password.mjs';

const { E2E_PORT, E2E_PASSWORD } = process.env;
const mongo = await MongoMemoryServer.create();
const app = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', E2E_PORT], {
  stdio: 'inherit',
  env: {
    ...process.env,
    APP_URL: `http://localhost:${E2E_PORT}`,
    MONGODB_URI: mongo.getUri(),
    MONGODB_DB: 'e2e',
    ADMIN_PASSWORD_HASH: hashPassword(E2E_PASSWORD),
    SESSION_SECRET: 'only-for-automated-tests-0123456789',
    MAX_SIGNATURES: '31',
    TRUSTED_IP_HEADER: 'x-test-ip',
  },
});
const stop = async () => {
  app.kill();
  await mongo.stop();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
app.on('exit', stop);
