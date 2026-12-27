import { MongoMemoryServer } from 'mongodb-memory-server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { hashPassword } from '../../scripts/hash-password.mjs';
import { dataUrl, jpeg, signaturePng } from '../helpers';
import type { ComplaintInput } from '@/lib/schemas';

vi.mock('next/headers', () => ({ cookies: vi.fn() }));
vi.mock('next/navigation', () => ({ redirect: vi.fn() }));

let server: MongoMemoryServer;
let store: typeof import('@/lib/store');
let db: typeof import('@/lib/db').db;

beforeAll(async () => {
  server = await MongoMemoryServer.create();
  Object.assign(process.env, {
    APP_URL: 'http://localhost:3000',
    MONGODB_URI: server.getUri(),
    ADMIN_PASSWORD_HASH: hashPassword('unit-test-password'),
    SESSION_SECRET: 'unit-test-secret-unit-test-secret-1',
    RETENTION_DAYS: '30',
    MAX_SIGNATURES: '3',
  });
  store = await import('@/lib/store');
  ({ db } = await import('@/lib/db'));
});
afterAll(async () => {
  await (await db()).close();
  await server.stop();
});

const input: ComplaintInput = {
  lang: 'en', subject: 'Broken lift', recipient: 'Example Housing', place: 'Sample Street 1',
  letter: 'The lift has been broken for months.', organiser: 'Residents', contact: 'a@example.org', deadline: null, goal: null, translations: [],
};
const png = signaturePng();
const person = { name: 'Ann Lee', unit: '4', consent: true as const, version: 1, signature: dataUrl(png) };
const create = async (change: Partial<ComplaintInput> = {}) => {
  const id = await store.createComplaint({ ...input, ...change });
  expect(await store.setStatus(id, 'open')).toBe('ok');
  return { id, complaint: (await store.getComplaint(id))! };
};

describe('signing', () => {
  it('stores a signature and only the hash of its withdrawal token', async () => {
    const { complaint } = await create();
    const result = await store.addSignature(complaint.slug, person, png);
    if (!result.ok) throw new Error(result.reason);
    const [saved] = await store.listSignatures(complaint._id);
    expect(saved).toMatchObject({ name: 'Ann Lee', consentVersion: '1', expiresAt: complaint.expiresAt });
    expect(JSON.stringify(saved)).not.toContain(result.token);
    expect(await store.withdrawSignature(result.token)).toBe(true);
    expect(await store.withdrawSignature(result.token)).toBe(false);
    expect(await store.countSignatures(complaint._id)).toBe(0);
  });

  it('refuses text that changed after the signer opened it', async () => {
    const { id, complaint } = await create();
    expect(await store.updateComplaint(id, { ...input, subject: 'Something else' })).toBe('ok');
    expect(await store.addSignature(complaint.slug, person, png)).toEqual({ ok: false, reason: 'changed' });
  });

  it('locks the text after the first signature', async () => {
    const { id, complaint } = await create();
    await store.addSignature(complaint.slug, person, png);
    expect(await store.updateComplaint(id, input)).toBe('locked');
  });

  it('never lets an edit and a signature both win a race', async () => {
    for (let i = 0; i < 15; i++) {
      const { id, complaint } = await create();
      const [edit, signed] = await Promise.all([
        store.updateComplaint(id, { ...input, subject: 'Edited' }),
        store.addSignature(complaint.slug, person, png),
      ]);
      expect([edit === 'ok', signed.ok].filter(Boolean)).toHaveLength(1);
    }
  });

  it('never stores more signatures than allowed, also when people sign together', async () => {
    const { complaint } = await create();
    const sign = () => store.addSignature(complaint.slug, person, png);
    const first = await sign();
    expect(await store.signRefusal(complaint.slug, 1)).toBeNull();
    await Promise.all(Array.from({ length: 8 }, sign));
    expect(await store.countSignatures(complaint._id)).toBeLessThanOrEqual(3);
    while ((await store.countSignatures(complaint._id)) < 3) await sign();
    expect(await store.signRefusal(complaint.slug, 1)).toBe('full');
    expect(await sign()).toEqual({ ok: false, reason: 'full' });
    expect(await store.countSignatures(complaint._id)).toBe(3);
    // A withdrawal makes room again.
    await store.withdrawSignature(first.ok ? first.token : '');
    expect((await sign()).ok).toBe(true);
  });

  it('refuses closed and expired complaints', async () => {
    const { id, complaint } = await create();
    await store.setStatus(id, 'closed');
    expect(await store.addSignature(complaint.slug, person, png)).toEqual({ ok: false, reason: 'closed' });
    const past = await create();
    await (await db()).complaints.updateOne({ _id: past.complaint._id }, { $set: { deadline: '2020-01-01' } });
    expect(await store.addSignature(past.complaint.slug, person, png)).toEqual({ ok: false, reason: 'closed' });
  });
});

describe('drafts', () => {
  const draft = async (change: Partial<ComplaintInput> = {}) => {
    const id = await store.createComplaint({ ...input, ...change });
    return { id, complaint: (await store.getComplaint(id))! };
  };

  it('cannot be signed or closed', async () => {
    const { id, complaint } = await draft();
    expect(complaint.status).toBe('draft');
    expect(await store.addSignature(complaint.slug, person, png)).toEqual({ ok: false, reason: 'missing' });
    expect(await store.setStatus(id, 'closed')).toBe('changed');
  });

  it('are published only without placeholders and with a current deadline', async () => {
    const { id } = await draft({ letter: 'The lift is broken since [date], please repair it.' });
    expect(await store.setStatus(id, 'open')).toBe('placeholders');
    expect(await store.updateComplaint(id, { ...input, deadline: '2020-01-01' })).toBe('ok');
    expect(await store.setStatus(id, 'open')).toBe('deadline');
    expect(await store.updateComplaint(id, input)).toBe('ok');
    expect(await store.setStatus(id, 'open')).toBe('ok');
    expect(await store.updateComplaint(id, { ...input, subject: 'About [topic]' })).toBe('placeholders');
  });

  it('never publish text that was edited at the same moment into an invalid one', async () => {
    for (let i = 0; i < 15; i++) {
      const { id } = await draft();
      await Promise.all([store.setStatus(id, 'open'), store.updateComplaint(id, { ...input, subject: 'About [topic]' })]);
      const after = (await store.getComplaint(id))!;
      expect(after.status === 'open' && after.subject.includes('[')).toBe(false);
    }
  });
});

const photo = { jpeg, width: 16, height: 12 };

describe('photos', () => {
  it('count as a change of the letter and lock with the first signature', async () => {
    const { id, complaint } = await create();
    expect(await store.addPhoto(id, photo, 'Broken door')).toBe('ok');
    expect(await store.addSignature(complaint.slug, person, png)).toEqual({ ok: false, reason: 'changed' });
    const now = (await store.getComplaint(id))!;
    expect(await store.getPhoto(now, now.photos[0]!.id.toHexString())).toEqual(jpeg);
    expect((await store.addSignature(complaint.slug, { ...person, version: now.version }, png)).ok).toBe(true);
    expect(await store.addPhoto(id, photo, 'Later')).toBe('locked');
    expect(await store.deletePhoto(id, now.photos[0]!.id.toHexString())).toBe('locked');
    expect(await (await db()).photos.countDocuments({ complaintId: now._id })).toBe(1);
  });

  it('never exceed the limit, also when added together, and leave nothing behind', async () => {
    const { id, complaint } = await create();
    const results = await Promise.all(Array.from({ length: 9 }, () => store.addPhoto(id, photo, 'Door')));
    expect(results.filter((r) => r === 'ok')).toHaveLength(6);
    expect(results.filter((r) => r === 'photoLimit')).toHaveLength(3);
    const { photos } = await db();
    expect(await photos.countDocuments({ complaintId: complaint._id })).toBe(6);
    const first = (await store.getComplaint(id))!.photos[0]!.id.toHexString();
    expect(await store.deletePhoto(id, first)).toBe('ok');
    expect(await photos.countDocuments({ complaintId: complaint._id })).toBe(5);
    await store.setStatus(id, 'closed');
    const { expiresAt } = (await store.getComplaint(id))!;
    expect(await photos.countDocuments({ complaintId: complaint._id, expiresAt })).toBe(5);
    await store.deleteComplaint(id, input.subject);
    expect(await photos.countDocuments({ complaintId: complaint._id })).toBe(0);
  });

  it('cannot be read through another complaint', async () => {
    const [a, b] = [await create(), await create()];
    await store.addPhoto(a.id, photo, 'Door');
    const photoId = (await store.getComplaint(a.id))!.photos[0]!.id.toHexString();
    expect(await store.getPhoto(b.complaint, photoId)).toBeNull();
  });
});

describe('after collecting', () => {
  const day = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Berlin' });
  const stage = async (id: string) => store.stageOf((await store.getComplaint(id))!);

  it('goes from sending to a result, and back', async () => {
    const { id, complaint } = await create();
    expect(await store.recordProgress(id, { action: 'sent', day: day() })).toBe('changed');
    await store.setStatus(id, 'closed');
    expect(await store.recordProgress(id, { action: 'resolved' })).toBe('changed');
    expect(await store.recordProgress(id, { action: 'sent', day: '2999-01-01' })).toBe('dates');
    expect(await store.recordProgress(id, { action: 'sent', day: '2000-01-01' })).toBe('dates');
    expect(await stage(id)).toBe('closed');
    expect(await store.recordProgress(id, { action: 'sent', day: day() })).toBe('ok');
    expect(await stage(id)).toBe('waiting');
    expect(await store.setStatus(id, 'open')).toBe('changed');
    expect(await store.addSignature(complaint.slug, person, png)).toEqual({ ok: false, reason: 'closed' });
    expect(await store.recordProgress(id, { action: 'unresolved' })).toBe('ok');
    expect(await stage(id)).toBe('unresolved');
    await store.recordProgress(id, { action: 'undo' });
    expect(await stage(id)).toBe('waiting');
    await store.recordProgress(id, { action: 'undo' });
    expect(await stage(id)).toBe('closed');
    expect(await store.setStatus(id, 'open')).toBe('ok');
  });

  it('is never sent and reopened at the same time', async () => {
    for (let i = 0; i < 10; i++) {
      const { id } = await create();
      await store.setStatus(id, 'closed');
      await Promise.all([store.recordProgress(id, { action: 'sent', day: day() }), store.setStatus(id, 'open')]);
      const now = (await store.getComplaint(id))!;
      expect(now.sentOn !== null && now.status === 'open').toBe(false);
    }
  });

  it('starts a follow-up letter that cannot be published unread', async () => {
    const { id, complaint } = await create({ goal: 5 });
    await store.addSignature(complaint.slug, person, png);
    expect(await store.copyComplaint(id, 'followup')).toBe('changed');
    await store.setStatus(id, 'closed');
    await store.recordProgress(id, { action: 'sent', day: day() });
    const copy = await store.copyComplaint(id, 'followup');
    if (typeof copy === 'string') throw new Error(copy);
    const draft = (await store.getComplaint(copy.id))!;
    expect(draft).toMatchObject({ status: 'draft', subject: 'Follow-up: Broken lift', recipient: input.recipient, goal: 5 });
    expect(draft.letter).toContain('with one signature');
    expect(await store.setStatus(copy.id, 'open')).toBe('placeholders');
  });

  it('keeps the signed original when a revised version is made', async () => {
    const { id, complaint } = await create({ translations: [{ lang: 'tr', subject: 'Asansör bozuk', letter: 'Asansör aylardır çalışmıyor.' }] });
    await store.addPhoto(id, photo, 'Door');
    await store.addSignature(complaint.slug, { ...person, version: 2 }, png);
    const copy = await store.copyComplaint(id, 'revision');
    if (typeof copy === 'string') throw new Error(copy);
    const [original, draft] = [(await store.getComplaint(id))!, (await store.getComplaint(copy.id))!];
    expect(draft).toMatchObject({ status: 'draft', locked: false, letter: input.letter, translations: original.translations });
    expect(await store.countSignatures(draft._id)).toBe(0);
    expect(await store.countSignatures(original._id)).toBe(1);
    expect(draft.photos[0]!.id).not.toEqual(original.photos[0]!.id);
    expect(await store.updateComplaint(copy.id, { ...input, subject: 'Changed' })).toBe('ok');
    expect((await store.getComplaint(id))!.subject).toBe('Broken lift');
    expect((await store.relatedComplaints(original)).newer.map((c) => c.subject)).toEqual(['Changed']);
    expect((await store.listSignatures(original._id))[0]!.complaintVersion).toBe(2);
  });

  it('still reads complaints saved by an earlier version of the app', async () => {
    const { id } = await create();
    const { complaints } = await db();
    await complaints.updateOne({ slug: (await store.getComplaint(id))!.slug }, { $unset: { goal: 1, translations: 1, photos: 1, sentOn: 1, outcome: 1, basedOn: 1 } });
    expect(await store.getComplaint(id)).toMatchObject({ goal: null, translations: [], photos: [], sentOn: null, basedOn: null });
    expect((await store.listComplaints()).length).toBeGreaterThan(0);
    expect(await store.addPhoto(id, photo, 'Door')).toBe('ok');
    expect(await store.setStatus(id, 'closed')).toBe('ok');
    expect(await store.recordProgress(id, { action: 'sent', day: day() })).toBe('ok');
    expect(await stage(id)).toBe('waiting');
  });
});

describe('deletion', () => {
  it('deletes a complaint with all its signatures', async () => {
    const { id, complaint } = await create();
    await store.addSignature(complaint.slug, person, png);
    expect(await store.deleteComplaint(id, 'Broken')).toBe('confirm');
    expect(await store.countSignatures(complaint._id)).toBe(1);
    expect(await store.deleteComplaint(id, ' broken  LIFT ')).toBe('ok');
    expect(await store.deleteComplaint(id, 'Broken lift')).toBe('missing');
    expect(await store.countSignatures(complaint._id)).toBe(0);
  });

  it('cannot delete a signature through another complaint', async () => {
    const [a, b] = [await create(), await create()];
    await store.addSignature(a.complaint.slug, person, png);
    const [saved] = await store.listSignatures(a.complaint._id);
    expect(await store.deleteSignature(b.id, saved!._id.toHexString())).toBe(false);
    expect(await store.deleteSignature(a.id, saved!._id.toHexString())).toBe(true);
  });

  it('brings automatic deletion forward when a complaint closes, also for signatures', async () => {
    const { id, complaint } = await create();
    await store.addSignature(complaint.slug, person, png);
    await store.setStatus(id, 'closed');
    const closed = (await store.getComplaint(id))!;
    expect(closed.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(30 * 86_400_000);
    expect((await store.listSignatures(complaint._id))[0]!.expiresAt).toEqual(closed.expiresAt);
  });

  it('has expiry indexes on everything that holds personal data', async () => {
    const { complaints, signatures, photos, rates, sessions } = await db();
    for (const c of [complaints, signatures, photos, rates, sessions]) {
      expect((await c.indexes()).some((i) => i.expireAfterSeconds === 0)).toBe(true);
    }
  });
});

describe('sign-in', () => {
  it('checks passwords', async () => {
    const { verifyPassword } = await import('@/lib/crypto');
    const hash = hashPassword('unit-test-password');
    expect(await verifyPassword('unit-test-password', hash)).toBe(true);
    expect(await verifyPassword('unit-test-passwort', hash)).toBe(false);
    expect(await verifyPassword('', 'scrypt:broken')).toBe(false);
  });

  it('accepts only untouched, current sessions', async () => {
    const { createSession, sessionId } = await import('@/lib/session');
    const { id, value } = createSession();
    expect(sessionId(value)).toBe(id);
    expect(sessionId(value.replace(/^\d/, '9'))).toBeNull();
    expect(sessionId(value, Date.now() + 9 * 3_600_000)).toBeNull();
    for (const bad of [undefined, '', '..', 'a.b.c']) expect(sessionId(bad)).toBeNull();
  });

  it('refuses a genuine cookie whose session the database does not know', async () => {
    const { cookies } = await import('next/headers');
    const { createSession, isOrganiser } = await import('@/lib/session');
    const { sha256 } = await import('@/lib/crypto');
    const { id, value, expiresAt } = createSession();
    vi.mocked(cookies).mockResolvedValue({ get: () => ({ name: 'session', value }) } as never);
    expect(await isOrganiser()).toBe(false);
    await (await db()).sessions.insertOne({ _id: sha256(id), expiresAt });
    expect(await isOrganiser()).toBe(true);
  });

  it('counts a whole IPv6 connection as one client', async () => {
    const { network } = await import('@/lib/client-ip');
    for (const ip of ['2001:db8:1:2::1', '2001:0DB8:0001:0002:aaaa:bbbb:cccc:dddd', '2001:db8:1:2:3::%eth0']) {
      expect(network(ip)).toBe('2001:db8:1:2::/64');
    }
    expect(network('2001:db8:1:3::1')).toBe('2001:db8:1:3::/64');
    expect(network('2001:db8::1')).toBe('2001:db8:0:0::/64');
    expect(network('::1')).toBe('0:0:0:0::/64');
    expect([network('::ffff:203.0.113.7'), network('203.0.113.7'), network('unknown')]).toEqual(['203.0.113.7', '203.0.113.7', 'unknown']);
  });

  it('limits page views for each connection and minute', async () => {
    const { allowView } = await import('@/lib/view-limit');
    const now = 1_800_000_000_000;
    const views = (client: string, at = now) => Array.from({ length: 310 }, () => allowView([{ id: client, times: 1 }], at)).filter(Boolean).length;
    expect([views('a'), views('b'), views('unknown'), views('a', now + 60_000)]).toEqual([300, 300, 310, 300]);
  });

  it('limits attempts, also when they arrive together', async () => {
    const { allow } = await import('@/lib/rate-limit');
    const limit = { name: 'test', max: 5, minutes: 15 };
    const now = Date.now();
    const results = await Promise.all(Array.from({ length: 12 }, () => allow([[limit, '203.0.113.7']], now)));
    expect(results.filter(Boolean)).toHaveLength(5);
    expect(await allow([[limit, '203.0.113.8']], now)).toBe(true);
    expect(await allow([[limit, '203.0.113.7']], now + 15 * 60_000)).toBe(true);
    const stored = await (await db()).rates.find().toArray();
    expect(JSON.stringify(stored)).not.toContain('203.0.113');
  });
});
