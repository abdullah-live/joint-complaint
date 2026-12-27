// Turns an organiser password into the value for ADMIN_PASSWORD_HASH.
// The password is read from the prompt, so it does not end up in shell history.
import { randomBytes, scryptSync } from 'node:crypto';
import { pathToFileURL } from 'node:url';

export const MIN_LENGTH = 12;

export function hashPassword(password) {
  const [N, r, p] = [32768, 8, 1];
  const salt = randomBytes(16);
  const key = scryptSync(password.normalize('NFKC'), salt, 32, { N, r, p, maxmem: 128 * 1024 * 1024 });
  return `scrypt:${N}:${r}:${p}:${salt.toString('base64url')}:${key.toString('base64url')}`;
}

function askHidden(question) {
  return new Promise((resolve) => {
    const { stdin, stdout } = process;
    stdout.write(question);
    if (!stdin.isTTY) {
      let piped = '';
      stdin.on('data', (d) => (piped += d)).on('end', () => resolve(piped.replace(/\r?\n$/, '')));
      return;
    }
    let value = '';
    stdin.setRawMode(true);
    stdin.setEncoding('utf8');
    stdin.on('data', (chunk) => {
      for (const char of chunk) {
        if (char === '\u0003') process.exit(1);
        if (char === '\r' || char === '\n') {
          stdin.setRawMode(false);
          stdin.pause();
          stdout.write('\n');
          return resolve(value);
        }
        if (char === '\u007f' || char === '\b') value = value.slice(0, -1);
        else value += char;
      }
    });
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const password = await askHidden(`Organiser password (at least ${MIN_LENGTH} characters, not shown): `);
  if (password.length < MIN_LENGTH) {
    console.error(`Too short: use at least ${MIN_LENGTH} characters.`);
    process.exit(1);
  }
  console.log(`\nADMIN_PASSWORD_HASH=${hashPassword(password)}`);
}
