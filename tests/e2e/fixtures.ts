import { randomInt } from 'node:crypto';
import { expect, test as base, type APIRequestContext, type Page } from '@playwright/test';
import { dataUrl, signaturePng } from '../helpers';

/** Every test gets its own client address, so rate limits do not leak between tests. */
export const test = base.extend<{ problems: string[] }>({
  extraHTTPHeaders: async ({}, provide) => {
    await provide({ 'x-test-ip': `10.${randomInt(256)}.${randomInt(256)}.${randomInt(256)}` });
  },
  // Fails a test on any browser error, including Content-Security-Policy violations.
  problems: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on('pageerror', (e) => problems.push(e.message));
      page.on('console', (m) => {
        if (m.type() === 'error' && !m.text().includes('Failed to load resource')) problems.push(m.text());
      });
      await use(problems);
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

export const complaint = {
  lang: 'en', subject: 'Broken lift', recipient: 'Example Housing Ltd\n1 Sample Road', place: 'Sample Street 1',
  letter: 'Dear Sir or Madam,\n\nThe lift has been broken for months.', organiser: 'Residents of Sample Street 1',
  contact: 'privacy@example.org', deadline: null,
};

export const origin = (baseURL: string | undefined) => ({ Origin: baseURL! });

export const signature = (change: object = {}) => ({
  name: 'Ann Lee', unit: 'Flat 4', consent: true, version: 1, signature: dataUrl(signaturePng()), ...change,
});

export async function login(request: APIRequestContext, baseURL: string | undefined) {
  const answer = await request.post('/api/session', { headers: origin(baseURL), data: { password: process.env.E2E_PASSWORD } });
  expect(answer.status()).toBe(200);
}

/** Creates and publishes a complaint through the API. */
export async function publish(request: APIRequestContext, baseURL: string | undefined, change: object = {}) {
  await login(request, baseURL);
  const answer = await request.post('/api/complaints', { headers: origin(baseURL), data: { ...complaint, ...change } });
  expect(answer.status()).toBe(201);
  const { id } = await answer.json();
  const published = await request.post(`/api/complaints/${id}/status`, { headers: origin(baseURL), data: { status: 'open' } });
  expect(published.status()).toBe(200);
  const html = await (await request.get(`/admin/complaints/${id}`)).text();
  return { id, slug: /\/c\/([\w-]{22})/.exec(html)![1]! };
}

export async function draw(page: Page) {
  const pad = page.getByRole('img', { name: 'Signature' });
  await pad.scrollIntoViewIfNeeded();
  const box = (await pad.boundingBox())!;
  await page.mouse.move(box.x + 30, box.y + 100);
  await page.mouse.down();
  for (let i = 1; i <= 20; i++) await page.mouse.move(box.x + 30 + i * 9, box.y + 75 + Math.sin(i) * 35);
  await page.mouse.up();
}
