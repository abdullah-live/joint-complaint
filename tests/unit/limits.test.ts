import { scryptSync } from 'node:crypto';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { dataUrl, jpeg, signaturePng } from '../helpers';

/** The cookies of one browser */
let jar = new Map<string, string>();
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
    set: (name: string, value: string) => jar.set(name, value),
  }),
}));
vi.mock('next/navigation', () => ({ redirect: vi.fn() }));

const PASSWORD = 'unit-test-password';
// Much weaker than a real hash, so that more than 100 sign-ins do not take a minute.
const HASH = `scrypt:1024:8:1:c2FsdA:${scryptSync(PASSWORD, 'salt', 32, { N: 1024 }).toString('base64url')}`;
let server: MongoMemoryServer;
let store: typeof import('@/lib/store');
let db: typeof import('@/lib/db').db;
let limits: typeof import('@/lib/rate-limit');
let address: typeof import('@/lib/client-ip');
let routes: Record<'session' | 'sign' | 'withdraw' | 'photo', (request: Request, context: never) => Promise<Response>>;

beforeAll(async () => {
  server = await MongoMemoryServer.create();
  Object.assign(process.env, {
    APP_URL: 'http://localhost:3000',
    MONGODB_URI: server.getUri(),
    ADMIN_PASSWORD_HASH: HASH,
    SESSION_SECRET: 'unit-test-secret-unit-test-secret-1',
    TRUSTED_IP_HEADER: 'x-test-ip',
  });
  store = await import('@/lib/store');
  ({ db } = await import('@/lib/db'));
  limits = await import('@/lib/rate-limit');
  address = await import('@/lib/client-ip');
  routes = {
    session: (await import('@/app/api/session/route')).POST,
    sign: (await import('@/app/api/sign/[slug]/route')).POST,
    withdraw: (await import('@/app/api/withdraw/route')).POST,
    photo: (await import('@/app/api/photos/[slug]/[photoId]/route')).GET,
  };
});
beforeEach(() => void (jar = new Map()));
afterAll(async () => {
  await (await db()).close();
  await server.stop();
});

const post = async (name: 'session' | 'sign' | 'withdraw', ip: string, data: object, slug = '') => {
  const headers = { Origin: 'http://localhost:3000', 'Content-Type': 'application/json', 'x-test-ip': ip };
  const request = new Request('http://localhost:3000/api', { method: 'POST', headers, body: JSON.stringify(data) });
  return routes[name](request, { params: Promise.resolve({ slug }) } as never);
};
const status = async (...args: Parameters<typeof post>) => (await post(...args)).status;
const times = async (count: number, run: (i: number) => Promise<number>) => {
  const found: number[] = [];
  for (let i = 0; i < count; i++) found.push(await run(i));
  return found;
};
const person = { name: 'Ann Lee', unit: '4', consent: true, version: 1, signature: dataUrl(signaturePng()) };
const open = async () => {
  const id = await store.createComplaint({
    lang: 'en', subject: 'Broken lift', recipient: 'Example Housing', place: 'Sample Street 1', letter: 'The lift has been broken for months.',
    organiser: 'Residents', contact: 'a@example.org', deadline: null, goal: null, translations: [],
  });
  await store.setStatus(id, 'open');
  return (await store.getComplaint(id))!;
};

describe('client address', () => {
  it('uses the last entry and only real addresses', () => {
    for (const [header, expected] of [
      ['1.1.1.1, 203.0.113.7', '203.0.113.7'], ['203.0.113.7:4711', '203.0.113.7'], ['[2001:db8::1]:4711', '2001:db8::1'],
      ['2001:db8::1', '2001:db8::1'], ['203.0.113.7, made-up', 'unknown'], ['999.1.1.1', 'unknown'], ['', 'unknown'], [null, 'unknown'],
    ] as const) expect(address.lastAddress(header)).toBe(expected);
  });

  it('also counts the wider IPv6 ranges, with more generous limits', () => {
    expect(address.networks('2001:db8:1:12ff::1')).toEqual([
      { id: '2001:db8:1:12ff::/64', times: 1 }, { id: '2001:db8:1:1200::/56', times: 5 }, { id: '2001:db8:1::/48', times: 20 },
    ]);
    expect(address.networks('203.0.113.7')).toEqual([{ id: '203.0.113.7', times: 1 }]);
  });

  it('stops a client that changes between the networks of one range', async () => {
    const limit = { name: 'range', max: 2, minutes: 15 };
    const attempt = (i: number) => limits.allow(limits.forClient(limit, address.networks(`2001:db8:2:${i.toString(16)}::1`)));
    const results: boolean[] = [];
    for (let i = 0; i < 12; i++) results.push(await attempt(i));
    expect(results.filter(Boolean)).toHaveLength(10);
    // The next /56 still works.
    expect(await attempt(0x100)).toBe(true);
  });
});

describe('counting', () => {
  const limit = { name: 'undo', max: 2, minutes: 15 };

  it('takes attempts back and counts nothing when one limit is used up', async () => {
    const undo = await limits.reserve([[limit, 'a']]);
    await undo!();
    expect([await limits.allow([[limit, 'a']]), await limits.allow([[limit, 'a']]), await limits.allow([[limit, 'a']])]).toEqual([true, true, false]);
    for (let i = 0; i < 5; i++) expect(await limits.allow([[limit, 'b'], [limit, 'a']])).toBe(false);
    expect(await limits.allow([[limit, 'b']])).toBe(true);
  });

  it('refuses repeat offenders without asking the database', async () => {
    while (await limits.allow([[limit, 'c']]));
    const { rates } = await db();
    const asked = vi.spyOn(rates, 'updateOne');
    expect(await limits.allow([[limit, 'c']])).toBe(false);
    expect(asked).not.toHaveBeenCalled();
    asked.mockRestore();
  });
});

describe('sign-in', () => {
  it('counts only wrong passwords', async () => {
    expect(await times(12, () => status('session', '203.0.113.1', { password: PASSWORD }))).toEqual(Array(12).fill(200));
    expect(await times(9, () => status('session', '203.0.113.1', { password: 'guess' }))).toEqual([...Array(8).fill(401), 429]);
  });

  it('keeps working in a known browser while others use up the shared limit', async () => {
    expect(await status('session', '203.0.113.2', { password: PASSWORD })).toBe(200);
    const known = jar;
    jar = new Map();
    await (await db()).rates.deleteMany({});
    const guesses = await times(101, (i) => status('session', `198.51.100.${Math.floor(i / 8)}`, { password: 'guess' }));
    expect(guesses).toEqual([...Array(100).fill(401), 429]);
    expect(await status('session', '203.0.113.3', { password: PASSWORD })).toBe(429);

    // An invented cookie does not help.
    jar = new Map([['device', 'invented.invented']]);
    expect(await status('session', '203.0.113.3', { password: PASSWORD })).toBe(429);
    // The genuine one does, also from another connection, but gives only a few guesses.
    jar = new Map([['device', known.get('device')!]]);
    expect(await status('session', '203.0.113.3', { password: PASSWORD })).toBe(200);
    expect(await times(9, (i) => status('session', `203.0.113.${10 + i}`, { password: 'guess' }))).toEqual([...Array(8).fill(401), 429]);
  });
});

describe('signing', () => {
  it('does not count refused attempts as signatures', async () => {
    const { slug, _id } = await open();
    const { max } = limits.LIMITS.signComplaint;
    limits.LIMITS.signComplaint.max = 3;
    expect(await times(5, (i) => status('sign', `192.0.2.${i}`, { ...person, version: 9 }, slug))).toEqual(Array(5).fill(409));
    expect(await times(4, (i) => status('sign', `192.0.2.${i}`, person, slug))).toEqual([201, 201, 201, 429]);
    expect(await store.countSignatures(_id)).toBe(3);
    limits.LIMITS.signComplaint.max = max;
  });

  it('lets neighbours sign after many invalid requests from their connection', async () => {
    const { slug } = await open();
    // Counted earlier, because more than 60 requests in one minute are a flood.
    const { reserve, forClient, LIMITS } = limits;
    for (let i = 0; i < 59; i++) await reserve(forClient(LIMITS.signInvalid, address.networks('192.0.2.50')));
    expect(await times(2, () => status('sign', '192.0.2.50', {}, slug))).toEqual([400, 429]);
    expect(await status('sign', '192.0.2.50', person, slug)).toBe(201);
  });

  it('stops floods in memory', async () => {
    const found = await times(130, () => status('sign', '192.0.2.60', {}, 'x'));
    expect(found.filter((s) => s === 400).length).toBeLessThanOrEqual(60);
    const { rates } = await db();
    const asked = vi.spyOn(rates, 'updateOne');
    expect(await status('sign', '192.0.2.60', {}, 'x')).toBe(429);
    expect(asked).not.toHaveBeenCalled();
    asked.mockRestore();
  });
});

it('always accepts a valid withdrawal code', async () => {
  const { slug } = await open();
  const { token } = await (await post('sign', '192.0.2.70', person, slug)).json();
  const wrong = await times(22, () => status('withdraw', '192.0.2.70', { token: 'x'.repeat(43) }));
  expect(wrong).toEqual([...Array(20).fill(404), 429, 429]);
  expect(await status('withdraw', '192.0.2.70', { token })).toBe(200);
});

it('lets browsers keep photos of published complaints only', async () => {
  const cache = async (publish: boolean) => {
    const { _id } = await open();
    const id = _id.toHexString();
    await store.addPhoto(id, { jpeg, width: 16, height: 12 }, 'Door');
    if (!publish) await (await db()).complaints.updateOne({ _id }, { $set: { status: 'draft' } });
    const { slug, photos } = (await store.getComplaint(id))!;
    const params = Promise.resolve({ slug, photoId: photos[0]!.id.toHexString() });
    return (await routes.photo(new Request('http://localhost:3000/api'), { params } as never)).headers.get('cache-control');
  };
  // Without the sign-in form, whose shared limit an earlier test has used up
  await (await import('@/lib/session')).startSession();
  expect([await cache(true), await cache(false)]).toEqual(['private, max-age=300', 'no-store']);
});
