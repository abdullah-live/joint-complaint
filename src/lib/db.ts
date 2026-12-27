import 'server-only';
import { MongoClient, type Binary, type Collection, type ObjectId } from 'mongodb';
import { env } from './env';
import type { ComplaintInput, Locale } from './schemas';

export type PhotoInfo = { id: ObjectId; caption: string; width: number; height: number };

export type ComplaintDoc = ComplaintInput & {
  _id: ObjectId;
  slug: string;
  lang: Locale;
  /** A draft is visible to the organiser only. */
  status: 'draft' | 'open' | 'closed';
  /** Set by the first signature. The text can no longer change after that. */
  locked: boolean;
  /** Increases with each edit, so nobody signs text they have not seen. */
  version: number;
  photos: PhotoInfo[];
  /** The day the organiser sent the letter. Its list of signatures is final from then on. */
  sentOn: string | null;
  outcome: 'resolved' | 'unresolved' | null;
  basedOn: { id: ObjectId; kind: 'revision' | 'followup' } | null;
  createdAt: Date;
  expiresAt: Date;
};

export type SignatureDoc = {
  _id: ObjectId;
  complaintId: ObjectId;
  name: string;
  unit: string;
  png: Binary;
  signedAt: Date;
  consentVersion: string;
  /** The version of the letter that was signed. */
  complaintVersion: number;
  withdrawHash: string;
  expiresAt: Date;
};

export type PhotoDoc = { _id: ObjectId; complaintId: ObjectId; jpeg: Binary; expiresAt: Date };

export type RateDoc = { _id: string; count: number; expiresAt: Date };

/** A signed-in organiser. The id is a hash, so the database alone does not let anyone in. */
export type SessionDoc = { _id: string; expiresAt: Date };

type Db = {
  complaints: Collection<ComplaintDoc>;
  signatures: Collection<SignatureDoc>;
  photos: Collection<PhotoDoc>;
  rates: Collection<RateDoc>;
  sessions: Collection<SessionDoc>;
  close: () => Promise<void>;
};

const holder = globalThis as { __jointComplaintDb?: Promise<Db> };

async function connect(): Promise<Db> {
  const client = new MongoClient(env().MONGODB_URI, {
    serverSelectionTimeoutMS: 8000,
    maxPoolSize: 10,
    ignoreUndefined: true,
  });
  try {
    await client.connect();
    const db = client.db(env().MONGODB_DB);
    const complaints = db.collection<ComplaintDoc>('complaints');
    const signatures = db.collection<SignatureDoc>('signatures');
    const photos = db.collection<PhotoDoc>('photos');
    const rates = db.collection<RateDoc>('rate_limits');
    const sessions = db.collection<SessionDoc>('sessions');
    // MongoDB deletes documents by itself once expiresAt has passed.
    await Promise.all([
      complaints.createIndexes([
        { key: { slug: 1 }, unique: true },
        { key: { 'basedOn.id': 1 } },
        { key: { expiresAt: 1 }, expireAfterSeconds: 0 },
      ]),
      signatures.createIndexes([
        { key: { complaintId: 1, signedAt: 1 } },
        { key: { withdrawHash: 1 }, unique: true },
        { key: { expiresAt: 1 }, expireAfterSeconds: 0 },
      ]),
      photos.createIndexes([{ key: { complaintId: 1 } }, { key: { expiresAt: 1 }, expireAfterSeconds: 0 }]),
      rates.createIndexes([{ key: { expiresAt: 1 }, expireAfterSeconds: 0 }]),
      sessions.createIndexes([{ key: { expiresAt: 1 }, expireAfterSeconds: 0 }]),
    ]);
    return { complaints, signatures, photos, rates, sessions, close: () => client.close() };
  } catch (error) {
    await client.close().catch(() => {});
    throw error;
  }
}

/** One shared connection. A failed attempt is forgotten, so the next request tries again. */
export function db(): Promise<Db> {
  if (!holder.__jointComplaintDb) {
    const attempt = connect();
    holder.__jointComplaintDb = attempt;
    attempt.catch(() => {
      if (holder.__jointComplaintDb === attempt) holder.__jointComplaintDb = undefined;
    });
  }
  return holder.__jointComplaintDb;
}
