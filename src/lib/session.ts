import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { hmac, randomToken, safeEqual, sha256 } from './crypto';
import { db } from './db';
import { env } from './env';

const HOURS = 8;
const secure = () => env().APP_URL.startsWith('https:');
const cookieName = () => (secure() ? '__Host-session' : 'session');
// The password hash is part of the key: changing the password signs everyone out.
const key = () => `${env().SESSION_SECRET}:${env().ADMIN_PASSWORD_HASH}`;

export function createSession(now = Date.now()) {
  const [expires, id] = [now + HOURS * 3_600_000, randomToken(16)];
  const body = `${expires}.${id}`;
  return { id, expiresAt: new Date(expires), value: `${body}.${hmac(key(), `session:${body}`)}` };
}

/** The id of an untouched cookie that has not expired. Whether the session still exists is a second question. */
export function sessionId(value: string | undefined, now = Date.now()): string | null {
  const [expires, id, signature] = (value ?? '').split('.');
  if (!expires || !id || !signature) return null;
  return safeEqual(signature, hmac(key(), `session:${expires}.${id}`)) && Number(expires) > now ? id : null;
}

const currentId = async () => sessionId((await cookies()).get(cookieName())?.value);

async function setCookie(value: string, maxAge: number) {
  (await cookies()).set(cookieName(), value, { httpOnly: true, secure: secure(), sameSite: 'strict', path: '/', maxAge });
}

/** The database remembers a hash of each session, so signing out also ends copies of the cookie. */
export async function startSession() {
  const { id, value, expiresAt } = createSession();
  await (await db()).sessions.insertOne({ _id: sha256(id), expiresAt });
  await setCookie(value, HOURS * 3600);
}

export async function endSession() {
  const id = await currentId();
  if (id) await (await db()).sessions.deleteOne({ _id: sha256(id) });
  await setCookie('', 0);
}

const DEVICE_DAYS = 365;
const deviceCookie = () => (secure() ? '__Host-device' : 'device');
const deviceMark = (id: string) => hmac(key(), `device:${id}`);

/**
 * Remembers that this browser has signed in before. The cookie does not let anyone in: it only keeps
 * strangers who use up the shared sign-in attempts from locking out the organiser.
 */
export async function rememberDevice(id = randomToken(16)) {
  (await cookies()).set(deviceCookie(), `${id}.${deviceMark(id)}`, {
    httpOnly: true, secure: secure(), sameSite: 'strict', path: '/', maxAge: DEVICE_DAYS * 86_400,
  });
}

/** The id of a browser that has signed in before, or null. */
export async function knownDevice(): Promise<string | null> {
  const [id, mark] = ((await cookies()).get(deviceCookie())?.value ?? '').split('.');
  return id && mark && safeEqual(mark, deviceMark(id)) ? id : null;
}

/** Asks the database at most once per page, and only for visitors with a genuine cookie. */
export const isOrganiser = cache(async (): Promise<boolean> => {
  const id = await currentId();
  return id !== null && (await (await db()).sessions.findOne({ _id: sha256(id) })) !== null;
});

/** For pages: sends visitors without a session to the sign-in page. */
export async function requireOrganiserPage() {
  if (!(await isOrganiser())) redirect('/admin/login');
}
