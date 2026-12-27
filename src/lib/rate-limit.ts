import 'server-only';
import { MongoServerError } from 'mongodb';
import type { Network } from './client-ip';
import { hmac } from './crypto';
import { db } from './db';
import { env } from './env';

export type Limit = { name: string; max: number; minutes: number };

export const LIMITS = {
  // Sign-in limits count wrong passwords only.
  login: { name: 'login', max: 8, minutes: 15 },
  // For one browser that has signed in before. It replaces the shared limit below.
  loginDevice: { name: 'login-device', max: 8, minutes: 15 },
  // For all other visitors together, against guessing from many connections at once.
  loginTotal: { name: 'login-total', max: 100, minutes: 15 },
  // Stored signatures. Neighbours often share one internet connection, so this is not too strict.
  sign: { name: 'sign', max: 30, minutes: 60 },
  signComplaint: { name: 'sign-complaint', max: 500, minutes: 60 },
  // Refused attempts to sign. They never use up the limits for real signatures.
  signInvalid: { name: 'sign-invalid', max: 60, minutes: 60 },
  // Wrong codes only
  withdraw: { name: 'withdraw', max: 20, minutes: 60 },
} satisfies Record<string, Limit>;

/** One limit and whom it applies to. */
export type Use = [limit: Limit, subject: string];

/** The same limit for a connection and, more generously, for the wider ranges it belongs to. */
export const forClient = (limit: Limit, client: Network[]): Use[] =>
  client.map(({ id, times }) => [{ ...limit, max: limit.max * times }, id]);

const MAX_REMEMBERED = 50_000;
/** Limits known to be used up, so repeat offenders are refused without asking the database. */
const full = new Map<string, number>();

/** Counts one attempt, unless the limit is already used up. */
async function count(_id: string, max: number, expiresAt: Date): Promise<boolean> {
  const { rates } = await db();
  // A full counter does not match, so MongoDB tries to create a second one with the same id and fails.
  const hit = () => rates.updateOne({ _id, count: { $lt: max } }, { $inc: { count: 1 }, $setOnInsert: { expiresAt } }, { upsert: true });
  const isFull = (error: unknown) => {
    if (error instanceof MongoServerError && error.code === 11000) return false;
    throw error;
  };
  // Two first requests at the same moment fail in the same way, so a second try decides.
  return (await hit().catch(isFull)) !== false || (await hit().catch(isFull)) !== false;
}

/**
 * Counts one attempt against all given limits, or against none if one of them is used up (null).
 * The returned function takes the attempt back. Stores a keyed hash, never the IP.
 */
export async function reserve(uses: Use[], now = Date.now()): Promise<(() => Promise<void>) | null> {
  const counters = uses.map(([limit, subject]) => {
    const span = limit.minutes * 60_000;
    const window = Math.floor(now / span);
    const _id = `${limit.name}:${hmac(env().SESSION_SECRET, `${limit.name}:${subject}:${window}`)}`;
    return { _id, max: limit.max, end: (window + 1) * span };
  });
  if (counters.some(({ _id }) => (full.get(_id) ?? 0) > now)) return null;

  const counted: string[] = [];
  const undo = async () => {
    if (!counted.length) return;
    counted.forEach((_id) => full.delete(_id));
    await (await db()).rates.updateMany({ _id: { $in: counted } }, { $inc: { count: -1 } });
  };
  for (const { _id, max, end } of counters) {
    if (!(await count(_id, max, new Date(end)))) {
      if (full.size >= MAX_REMEMBERED) full.clear();
      // Checked again after a minute, because an attempt may have been taken back on another server.
      full.set(_id, Math.min(end, now + 60_000));
      await undo();
      return null;
    }
    counted.push(_id);
  }
  return undo;
}

/** Counts one attempt and tells whether it is still allowed. */
export const allow = async (uses: Use[], now = Date.now()): Promise<boolean> => (await reserve(uses, now)) !== null;
