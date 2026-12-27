import { randomBytes, randomInt } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import { chunk, dataUrl, header, jpeg, jpegUrl, MAGIC } from '../helpers';
import { complaint, expect, login, origin, publish, signature, test } from './fixtures';

test('organiser pages and data need a session', async ({ page, request, playwright, baseURL }) => {
  const { id, slug } = await publish(request, baseURL);
  await request.post(`/api/sign/${slug}`, { headers: origin(baseURL), data: signature({ name: 'Secret Person' }) });
  const anonymous = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { ...origin(baseURL), 'x-test-ip': 'anon' } });
  const base = `/api/complaints/${id}`;
  const answers = await Promise.all([
    anonymous.get(`${base}/export`),
    anonymous.post('/api/complaints', { data: complaint }),
    anonymous.put(base, { data: complaint }),
    anonymous.delete(base),
    anonymous.post(`${base}/status`, { data: { status: 'closed' } }),
    anonymous.delete(`${base}/signatures/${'a'.repeat(24)}`),
    anonymous.get(`${base}/signatures?ids=${'a'.repeat(24)}`),
    anonymous.get(`${base}/signatures/${'a'.repeat(24)}`),
    anonymous.get(`${base}/export`, { headers: { Cookie: 'session=9999999999999.x.y' } }),
  ]);
  expect(answers.map((a) => a.status())).toEqual(answers.map(() => 401));
  for (const path of ['/admin', '/admin/new', `/admin/complaints/${id}`, `/admin/complaints/${id}/edit`]) {
    // Also as the data request that Next.js uses for client-side navigation.
    for (const headers of [{}, { RSC: '1' }] as Record<string, string>[]) {
      expect(await (await anonymous.get(path, { headers, maxRedirects: 0 })).text()).not.toContain('Secret Person');
    }
    await page.goto(path);
    await expect(page).toHaveURL(/\/admin\/login$/);
  }
  expect(await (await anonymous.get(`/c/${slug}`)).text()).not.toContain('Secret Person');
  await anonymous.dispose();
});

test('hides drafts from everyone else', async ({ page, request, playwright, baseURL }) => {
  await login(request, baseURL);
  const answer = await request.post('/api/complaints', { headers: origin(baseURL), data: { ...complaint, subject: 'Unfinished secret draft' } });
  const { id } = await answer.json();
  const html = await (await request.get(`/admin/complaints/${id}`)).text();
  const slug = /\/c\/([\w-]{22})/.exec(html)![1];
  expect(await (await request.get(`/c/${slug}`)).text()).toContain('Preview. Only you can see this page.');
  for (const path of [`/c/${slug}`, `/c/${slug}/privacy`]) {
    expect((await page.goto(path))?.status()).toBe(404);
    expect(await page.content()).not.toContain('Unfinished secret draft');
  }
  const anonymous = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { ...origin(baseURL), 'x-test-ip': 'draft' } });
  expect((await anonymous.post(`/api/sign/${slug}`, { data: signature() })).status()).toBe(404);
  await anonymous.dispose();
});

test('shows photos of a draft to the organiser only', async ({ request, playwright, baseURL }) => {
  await login(request, baseURL);
  const { id } = await (await request.post('/api/complaints', { headers: origin(baseURL), data: complaint })).json();
  const add = (photo: string) => request.post(`/api/complaints/${id}/photos`, { headers: origin(baseURL), data: { photo, caption: 'Door' } });
  expect((await add(jpegUrl(Buffer.from('<script>alert(1)</script>')))).status()).toBe(400);
  expect((await add(jpegUrl(jpeg))).status()).toBe(201);
  const html = await (await request.get(`/admin/complaints/${id}`)).text();
  const path = /\/api\/photos\/[\w-]{22}\/[a-f\d]{24}/.exec(html)![0];
  const own = await request.get(path);
  expect(own.headers()).toMatchObject({ 'content-type': 'image/jpeg', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  const anonymous = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { ...origin(baseURL), 'x-test-ip': 'photo' } });
  expect((await anonymous.get(path)).status()).toBe(404);
  for (const [url, data] of [
    [`/api/complaints/${id}/photos`, { photo: jpegUrl(jpeg), caption: 'Door' }], [`/api/complaints/${id}/progress`, { action: 'undo' }],
    [`/api/complaints/${id}/copy`, { kind: 'revision' }],
  ] as const) expect((await anonymous.post(url, { data })).status()).toBe(401);
  expect((await anonymous.delete(`/api/complaints/${id}/photos/${path.split('/').at(-1)}`)).status()).toBe(401);
  await anonymous.dispose();
});

test('refuses names the PDF cannot print, also without the form', async ({ request, baseURL }) => {
  const { slug } = await publish(request, baseURL);
  const sign = (change: object) => request.post(`/api/sign/${slug}`, { headers: { ...origin(baseURL), 'x-test-ip': 'letters' }, data: signature(change) });
  for (const change of [{ name: '王伟' }, { name: 'محمد' }, { unit: 'شقة ٣' }]) {
    const answer = await sign(change);
    expect([answer.status(), (await answer.json()).error]).toEqual([400, 'letters']);
  }
  for (const name of ['Müller-Groß', 'Łukasz Żółć', 'Олена Шевченко']) expect((await sign({ name })).status()).toBe(201);
});

test('stops password guessing', async ({ request, baseURL }) => {
  const statuses: number[] = [];
  for (let i = 0; i < 9; i++) {
    statuses.push((await request.post('/api/session', { headers: origin(baseURL), data: { password: `guess-${i}` } })).status());
  }
  expect(statuses).toEqual([...Array(8).fill(401), 429]);
  // Even the right password is refused while blocked.
  const right = await request.post('/api/session', { headers: origin(baseURL), data: { password: process.env.E2E_PASSWORD } });
  expect(right.status()).toBe(429);
});

test('stops password guessing from many addresses of one connection', async ({ request, baseURL }) => {
  const net = `2001:db8:${randomInt(65536).toString(16)}:${randomInt(65536).toString(16)}`;
  const guess = async (ip: string) =>
    (await request.post('/api/session', { headers: { ...origin(baseURL), 'x-test-ip': ip }, data: { password: 'guess' } })).status();
  const statuses: number[] = [];
  for (let i = 1; i <= 9; i++) statuses.push(await guess(`${net}::${i}`));
  expect(statuses).toEqual([...Array(8).fill(401), 429]);
});

test('signing out also ends copies of the cookie', async ({ request, playwright, baseURL }) => {
  const answer = await request.post('/api/session', { headers: origin(baseURL), data: { password: process.env.E2E_PASSWORD } });
  const copy = answer.headers()['set-cookie']!.split(';')[0]!;
  const thief = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { Cookie: copy } });
  const status = async () => (await thief.get('/admin', { maxRedirects: 0 })).status();
  expect(await status()).toBe(200);
  expect((await request.delete('/api/session', { headers: origin(baseURL) })).status()).toBe(200);
  expect(await status()).toBe(307);
  await thief.dispose();
});

test('stops floods of page views', async ({ request }) => {
  const statuses: number[] = [];
  // 660 views always exceed the limit of 300, even if a new minute starts in between.
  for (let i = 0; i < 22; i++) {
    const batch = await Promise.all(Array.from({ length: 30 }, () => request.get('/withdraw', { headers: { 'x-test-ip': '198.51.100.9' } })));
    statuses.push(...batch.map((a) => a.status()));
  }
  expect(statuses.filter((s) => s === 200).length).toBeLessThanOrEqual(600);
  expect(statuses).toContain(429);
  expect((await request.get('/withdraw')).status()).toBe(200);
});

test('does not offer the image service of Next.js', async ({ request }) => {
  expect((await request.get('/_next/image?url=%2Fapi%2Fphotos%2Fx&w=640&q=75')).status()).toBe(404);
});

test('loads many signatures in parts and refuses oversized drawings', async ({ page, baseURL }) => {
  const { id, slug } = await publish(page.request, baseURL);
  const sign = async (data: object) => (await page.request.post(`/api/sign/${slug}`, { headers: origin(baseURL), data })).status();
  const noise = Buffer.concat([MAGIC, header(200, 200), chunk('IDAT', deflateSync(Buffer.concat(Array.from({ length: 200 }, () => Buffer.concat([Buffer.alloc(1), randomBytes(800)]))))), chunk('IEND', Buffer.alloc(0))]);
  expect(await sign(signature({ signature: dataUrl(noise) }))).toBe(400);
  for (let i = 0; i < 25; i++) expect(await sign(signature({ name: `Signer ${String.fromCharCode(65 + i)}` }))).toBe(201);
  const parts: number[] = [];
  page.on('response', (r) => r.url().includes('/signatures?ids=') && parts.push(r.status()));
  await page.goto(`/admin/complaints/${id}`);
  const first = page.locator('.entry img').first();
  await first.scrollIntoViewIfNeeded();
  await expect.poll(() => first.evaluate((e: HTMLImageElement) => e.naturalWidth)).toBe(300);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /PDF/ }).last().click();
  expect((await download).suggestedFilename()).toBe('Broken-lift.pdf');
  expect(parts).toEqual([200, 200]);
});

test('stops mass signing', async ({ request, baseURL }) => {
  const { slug } = await publish(request, baseURL);
  const answers = await Promise.all(
    Array.from({ length: 35 }, (_, i) => request.post(`/api/sign/${slug}`, { headers: origin(baseURL), data: signature({ name: `Bot ${i}` }) })),
  );
  expect(answers.filter((a) => a.status() === 201)).toHaveLength(30);
  expect(answers.filter((a) => a.status() === 429)).toHaveLength(5);
});

test('refuses requests from other sites', async ({ request, baseURL }) => {
  const { id, slug } = await publish(request, baseURL);
  for (const headers of [{ Origin: 'https://evil.example' }, { Origin: 'null' }, {}] as Record<string, string>[]) {
    expect((await request.delete(`/api/complaints/${id}`, { headers })).status()).toBe(403);
    expect((await request.post(`/api/sign/${slug}`, { headers, data: signature() })).status()).toBe(403);
  }
});

test('refuses bad input', async ({ request, playwright, baseURL }) => {
  const { slug } = await publish(request, baseURL);
  const post = async (data: unknown, headers = {}) =>
    (await request.post(`/api/sign/${slug}`, { headers: { ...origin(baseURL), ...headers }, data })).status();
  const fake = `data:image/png;base64,${Buffer.from('<script>alert(1)</script>').toString('base64')}`;
  expect(await post(signature({ signature: fake }))).toBe(400);
  expect(await post(signature({ consent: false }))).toBe(400);
  expect(await post(signature({ name: { $gt: '' } }))).toBe(400);
  expect(await post(signature({ version: 2 }))).toBe(409);
  expect(await post('{broken', { 'Content-Type': 'application/json' })).toBe(400);
  expect(await post('name=x', { 'Content-Type': 'text/plain' })).toBe(415);
  // Last, because the server drops the connection instead of reading the rest.
  expect(await post(signature({ signature: `data:image/png;base64,${'A'.repeat(600_000)}` }))).toBe(413);
  const fresh = await playwright.request.newContext({ baseURL });
  expect((await fresh.get('/')).status()).toBe(200);
  await fresh.dispose();
});

test('shows script text as plain text', async ({ page, baseURL }) => {
  const attack = '<img src=x onerror="document.title=\'hacked\'"><script>document.title="hacked"</script>';
  const { id, slug } = await publish(page.request, baseURL, { subject: attack.slice(0, 150), letter: attack, organiser: attack.slice(0, 120) });
  await page.request.post(`/api/sign/${slug}`, { headers: origin(baseURL), data: signature({ name: attack.slice(0, 100) }) });
  for (const path of [`/c/${slug}`, `/c/${slug}/privacy`, '/admin', `/admin/complaints/${id}`]) {
    await page.goto(path, { waitUntil: 'load' });
    await expect(page.getByText('onerror').first()).toBeVisible();
    expect(await page.title()).not.toBe('hacked');
    expect(await page.locator('img[src="x"]').count()).toBe(0);
  }
});

test('sends security headers and a safe cookie', async ({ page, request, baseURL }) => {
  const outside: string[] = [];
  page.on('request', (r) => !r.url().startsWith(baseURL!) && !/^(data|blob):/.test(r.url()) && outside.push(r.url()));
  const headers = (await page.goto('/'))!.headers();
  expect(headers['content-security-policy']).toMatch(/default-src 'none'.*script-src 'self' 'nonce-[^']+' 'strict-dynamic';/);
  expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(headers).toMatchObject({ 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'same-origin' });
  expect(headers['x-powered-by']).toBeUndefined();
  await page.waitForLoadState('networkidle');
  expect(outside).toEqual([]);

  const answer = await request.post('/api/session', { headers: origin(baseURL), data: { password: process.env.E2E_PASSWORD } });
  expect(answer.headers()['set-cookie']).toMatch(/HttpOnly/i);
  expect(answer.headers()['set-cookie']).toMatch(/SameSite=strict/i);
});
