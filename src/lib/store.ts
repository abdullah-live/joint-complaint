import 'server-only';
import { Binary, ObjectId } from 'mongodb';
import { randomToken, sha256 } from './crypto';
import { DAY, dayIn, formatDay } from './dates';
import { db, type ComplaintDoc, type SignatureDoc } from './db';
import { env } from './env';
import { followUpText } from './follow-up';
import type { Photo } from './jpeg';
import { CONSENT_VERSION, hasPlaceholders, MAX_PHOTOS, sameText, type ComplaintInput, type ProgressInput, type SignInput } from './schemas';

/** Without a deadline, a complaint counts as finished after this many days. */
export const MAX_OPEN_DAYS = 365;

const retention = () => env().RETENTION_DAYS * DAY;
const toId = (id: string) => (/^[a-f\d]{24}$/.test(id) ? new ObjectId(id) : null);

export function expiryFor(deadline: string | null, createdAt: Date): Date {
  // One extra day, because the deadline day itself still counts.
  const end = deadline ? Date.parse(`${deadline}T00:00:00Z`) + DAY : createdAt.getTime() + MAX_OPEN_DAYS * DAY;
  return new Date(end + retention());
}

export function deadlineAllowed(deadline: string | null, now = new Date()): boolean {
  if (deadline === null) return true;
  const zone = env().TIME_ZONE;
  return deadline >= dayIn(zone, now) && deadline <= dayIn(zone, new Date(now.getTime() + MAX_OPEN_DAYS * DAY));
}

export function acceptsSignatures(c: Pick<ComplaintDoc, 'status' | 'deadline'>, now = new Date()): boolean {
  return c.status === 'open' && (c.deadline === null || c.deadline >= dayIn(env().TIME_ZONE, now));
}

export type Stage = 'draft' | 'open' | 'expired' | 'closed' | 'waiting' | 'resolved' | 'unresolved';

export function stageOf(c: ComplaintDoc, now = new Date()): Stage {
  if (c.outcome) return c.outcome;
  if (c.sentOn) return 'waiting';
  if (c.status === 'draft') return 'draft';
  return acceptsSignatures(c, now) ? 'open' : c.status === 'closed' ? 'closed' : 'expired';
}

/** Fills in fields that complaints from earlier versions of the app do not have. */
function complete<T extends ComplaintDoc>(c: T): T {
  return { ...c, goal: c.goal ?? null, translations: c.translations ?? [], photos: c.photos ?? [], sentOn: c.sentOn ?? null, outcome: c.outcome ?? null, basedOn: c.basedOn ?? null };
}

/** Signatures and photos are deleted together with their complaint. */
async function syncExpiry(complaintId: ObjectId, expiresAt: Date) {
  const { signatures, photos } = await db();
  await Promise.all([signatures, photos].map((c) => c.updateMany({ complaintId } as object, { $set: { expiresAt } })));
}

export async function createComplaint(input: ComplaintInput, basedOn: ComplaintDoc['basedOn'] = null): Promise<string> {
  const { complaints } = await db();
  const createdAt = new Date();
  const _id = new ObjectId();
  await complaints.insertOne({
    _id,
    ...input,
    slug: randomToken(16),
    status: 'draft',
    locked: false,
    version: 1,
    photos: [],
    sentOn: null,
    outcome: null,
    basedOn,
    createdAt,
    expiresAt: expiryFor(input.deadline, createdAt),
  });
  return _id.toHexString();
}

export async function getComplaint(id: string): Promise<ComplaintDoc | null> {
  const _id = toId(id);
  const found = _id && (await (await db()).complaints.findOne({ _id }));
  return found && complete(found);
}

export async function getComplaintBySlug(slug: string): Promise<ComplaintDoc | null> {
  if (!/^[\w-]{22}$/.test(slug)) return null;
  const found = await (await db()).complaints.findOne({ slug });
  return found && complete(found);
}

export async function countSignatures(complaintId: ObjectId): Promise<number> {
  return (await db()).signatures.countDocuments({ complaintId });
}

export async function listComplaints() {
  const { complaints } = await db();
  const found = await complaints
    .aggregate<ComplaintDoc & { signatureCount: number }>([
      { $sort: { createdAt: -1 } },
      {
        $lookup: {
          from: 'signatures',
          localField: '_id',
          foreignField: 'complaintId',
          pipeline: [{ $count: 'n' }],
          as: 'counts',
        },
      },
      { $set: { signatureCount: { $ifNull: [{ $first: '$counts.n' }, 0] } } },
      { $unset: 'counts' },
    ])
    .toArray();
  return found.map(complete);
}

/** Only works before the first signature. */
export async function updateComplaint(
  id: string,
  input: ComplaintInput,
): Promise<'ok' | 'locked' | 'missing' | 'placeholders' | 'changed'> {
  const current = await getComplaint(id);
  if (!current) return 'missing';
  if (current.status !== 'draft' && hasPlaceholders(input)) return 'placeholders';
  const { complaints } = await db();
  const expiresAt = expiryFor(input.deadline, current.createdAt);
  const result = await complaints.updateOne(
    { _id: current._id, locked: false, status: current.status },
    { $set: { ...input, expiresAt }, $inc: { version: 1 } },
  );
  if (result.matchedCount) {
    await syncExpiry(current._id, expiresAt);
    return 'ok';
  }
  return (await getComplaint(id))?.locked ? 'locked' : 'changed';
}

export type StatusResult = 'ok' | 'missing' | 'placeholders' | 'deadline' | 'changed';

/** Publishes a draft, stops collecting, or collects again. Nothing becomes a draft again. */
export async function setStatus(id: string, status: 'open' | 'closed'): Promise<StatusResult> {
  const current = await getComplaint(id);
  if (!current) return 'missing';
  const { complaints } = await db();

  if (current.status === 'draft') {
    if (status === 'closed') return 'changed';
    if (hasPlaceholders(current)) return 'placeholders';
    if (!deadlineAllowed(current.deadline)) return 'deadline';
    // The version makes sure that exactly the checked text is published.
    const result = await complaints.updateOne(
      { _id: current._id, status: 'draft', version: current.version },
      { $set: { status: 'open' } },
    );
    return result.matchedCount ? 'ok' : 'changed';
  }

  if (current.status === status) return 'ok';
  // Once the letter is out, its list of signatures is final.
  if (current.sentOn) return 'changed';
  const planned = expiryFor(current.deadline, current.createdAt);
  const afterClosing = new Date(Date.now() + retention());
  // Closing early brings deletion forward; it never delays it.
  const expiresAt = status === 'closed' && afterClosing < planned ? afterClosing : planned;
  const result = await complaints.updateOne(
    // Also matches complaints from earlier versions, which have no such field.
    { _id: current._id, status: current.status, sentOn: null },
    { $set: { status, expiresAt } },
  );
  if (!result.matchedCount) return 'changed';
  await syncExpiry(current._id, expiresAt);
  return 'ok';
}

/** Records what happens after collecting: sent, then the result. Each step can be taken back. */
export async function recordProgress(id: string, input: ProgressInput): Promise<'ok' | 'missing' | 'changed' | 'dates'> {
  const current = await getComplaint(id);
  if (!current) return 'missing';
  const { complaints } = await db();
  // Applies only if nothing has changed since the complaint was read.
  const guard = { _id: current._id, status: current.status, deadline: current.deadline, sentOn: current.sentOn, outcome: current.outcome };
  let change: Partial<ComplaintDoc>;

  if (input.action === 'sent') {
    if (current.sentOn || current.status === 'draft' || acceptsSignatures(current)) return 'changed';
    const zone = env().TIME_ZONE;
    if (input.day < dayIn(zone, current.createdAt) || input.day > dayIn(zone)) return 'dates';
    change = { status: 'closed', sentOn: input.day };
  } else if (!current.sentOn) {
    return 'changed';
  } else if (input.action === 'undo') {
    change = current.outcome ? { outcome: null } : { sentOn: null };
  } else {
    change = { outcome: input.action };
  }
  return (await complaints.updateOne(guard, { $set: change })).matchedCount ? 'ok' : 'changed';
}

/**
 * Starts a new draft from an existing complaint. The original and its signatures stay as they are;
 * nobody's signature is carried over, because nobody has agreed to the new text.
 */
export async function copyComplaint(id: string, kind: 'revision' | 'followup'): Promise<{ id: string } | 'missing' | 'changed'> {
  const current = await getComplaint(id);
  if (!current) return 'missing';
  if (kind === 'followup' ? !current.sentOn : current.status === 'draft') return 'changed';
  const { lang, subject, recipient, place, letter, organiser, contact, goal, translations } = current;
  const input: ComplaintInput = { lang, subject, recipient, place, letter, organiser, contact, goal, translations, deadline: null };
  if (current.sentOn && kind === 'followup') {
    const facts = {
      subject,
      sentOn: formatDay(current.sentOn, lang),
      signatures: await countSignatures(current._id),
      unresolved: current.outcome === 'unresolved',
    };
    Object.assign(input, followUpText(lang, facts), { translations: [] });
  }
  const copy = await createComplaint(input, { id: current._id, kind });
  if (kind === 'revision') {
    for (const { id: photoId, caption, width, height } of current.photos) {
      const jpeg = await getPhoto(current, photoId.toHexString());
      if (jpeg) await addPhoto(copy, { jpeg, width, height }, caption);
    }
  }
  return { id: copy };
}

/** The complaint this one is based on, and the newer ones that are based on it. */
export async function relatedComplaints(c: ComplaintDoc) {
  const { complaints } = await db();
  const fields = { projection: { subject: 1, basedOn: 1 } };
  const [origin, newer] = await Promise.all([
    c.basedOn && complaints.findOne({ _id: c.basedOn.id }, fields),
    complaints.find({ 'basedOn.id': c._id }, fields).sort({ createdAt: 1 }).toArray(),
  ]);
  return { origin, newer };
}

/** Photos belong to the signed text: they lock with it and count as a new version until then. */
export async function addPhoto(id: string, photo: Photo, caption: string): Promise<'ok' | 'missing' | 'locked' | 'photoLimit'> {
  const current = await getComplaint(id);
  if (!current) return 'missing';
  const { complaints, photos } = await db();
  const _id = new ObjectId();
  await photos.insertOne({ _id, complaintId: current._id, jpeg: new Binary(photo.jpeg), expiresAt: current.expiresAt });
  const latest = await complaints.findOneAndUpdate(
    { _id: current._id, locked: false, [`photos.${MAX_PHOTOS - 1}`]: { $exists: false } },
    { $push: { photos: { id: _id, caption, width: photo.width, height: photo.height } }, $inc: { version: 1 } },
  );
  if (!latest) {
    await photos.deleteOne({ _id });
    const now = await getComplaint(id);
    return !now ? 'missing' : now.locked ? 'locked' : 'photoLimit';
  }
  if (latest.expiresAt.getTime() !== current.expiresAt.getTime()) {
    await photos.updateOne({ _id }, { $set: { expiresAt: latest.expiresAt } });
  }
  return 'ok';
}

export async function deletePhoto(id: string, photoId: string): Promise<'ok' | 'missing' | 'locked'> {
  const [_id, photo] = [toId(id), toId(photoId)];
  if (!_id || !photo) return 'missing';
  const { complaints, photos } = await db();
  const result = await complaints.updateOne(
    { _id, locked: false, 'photos.id': photo },
    { $pull: { photos: { id: photo } }, $inc: { version: 1 } },
  );
  if (!result.matchedCount) return (await getComplaint(id))?.locked ? 'locked' : 'missing';
  await photos.deleteOne({ _id: photo });
  return 'ok';
}

export async function getPhoto(c: ComplaintDoc, photoId: string): Promise<Buffer | null> {
  const _id = toId(photoId);
  if (!_id || !c.photos.some((p) => p.id.equals(_id))) return null;
  const found = await (await db()).photos.findOne({ _id, complaintId: c._id });
  return found && Buffer.from(found.jpeg.buffer);
}

/** The subject must be repeated, so that one wrong click cannot delete all signatures. */
export async function deleteComplaint(id: string, typedSubject: string): Promise<'ok' | 'missing' | 'confirm'> {
  const current = await getComplaint(id);
  if (!current) return 'missing';
  if (!sameText(typedSubject, current.subject)) return 'confirm';
  const { complaints, signatures, photos } = await db();
  // The complaint goes first, so no new signature can slip in after the clean-up.
  await complaints.deleteOne({ _id: current._id });
  await Promise.all([signatures.deleteMany({ complaintId: current._id }), photos.deleteMany({ complaintId: current._id })]);
  return 'ok';
}

type Refusal = 'missing' | 'closed' | 'full' | 'changed';
export type SignResult = { ok: true; token: string } | { ok: false; reason: Refusal };

/** Why this version of a complaint cannot be signed, or null if it can. Changes nothing. */
export async function signRefusal(slug: string, version: number): Promise<Refusal | null> {
  const found = await getComplaintBySlug(slug);
  if (!found || found.status === 'draft') return 'missing';
  if (!acceptsSignatures(found)) return 'closed';
  if ((await countSignatures(found._id)) >= env().MAX_SIGNATURES) return 'full';
  return found.version === version ? null : 'changed';
}

export async function addSignature(slug: string, input: SignInput, png: Buffer): Promise<SignResult> {
  const { complaints, signatures } = await db();
  const found = await getComplaintBySlug(slug);
  if (!found || found.status === 'draft') return { ok: false, reason: 'missing' };
  if (!acceptsSignatures(found)) return { ok: false, reason: 'closed' };

  // Locks the text and checks in the same step that it is still the version the signer read.
  const complaint = await complaints.findOneAndUpdate(
    { _id: found._id, status: 'open', version: input.version },
    { $set: { locked: true } },
  );
  if (!complaint) return { ok: false, reason: 'changed' };

  const token = randomToken();
  const _id = new ObjectId();
  await signatures.insertOne({
    _id,
    complaintId: complaint._id,
    name: input.name,
    unit: input.unit,
    png: new Binary(png),
    signedAt: new Date(),
    consentVersion: CONSENT_VERSION,
    complaintVersion: complaint.version,
    withdrawHash: sha256(token),
    expiresAt: complaint.expiresAt,
  });

  // The complaint may have been deleted or closed while we were saving.
  const latest = await complaints.findOne({ _id: complaint._id }, { projection: { expiresAt: 1 } });
  if (!latest) {
    await signatures.deleteOne({ _id });
    return { ok: false, reason: 'missing' };
  }
  // Counted after saving, so that people who sign at the same moment can never exceed the limit.
  if ((await countSignatures(complaint._id)) > env().MAX_SIGNATURES) {
    await signatures.deleteOne({ _id });
    return { ok: false, reason: 'full' };
  }
  if (latest.expiresAt.getTime() !== complaint.expiresAt.getTime()) {
    await signatures.updateOne({ _id }, { $set: { expiresAt: latest.expiresAt } });
  }
  return { ok: true, token };
}

/** Without the drawings, which are loaded separately because together they could be very large. */
export async function listSignatures(complaintId: ObjectId): Promise<Omit<SignatureDoc, 'png'>[]> {
  const { signatures } = await db();
  return signatures.find({ complaintId }).project<Omit<SignatureDoc, 'png'>>({ png: 0 }).sort({ signedAt: 1, _id: 1 }).toArray();
}

/** Drawings by signature id. Signatures that no longer exist are left out. */
export async function getSignatureImages(complaintId: string, signatureIds: string[]): Promise<Map<string, Buffer>> {
  const complaint = toId(complaintId);
  const ids = signatureIds.map(toId).filter((id) => id !== null);
  if (!complaint || !ids.length) return new Map();
  const found = await (await db()).signatures.find({ complaintId: complaint, _id: { $in: ids } }).toArray();
  return new Map(found.map((s) => [s._id.toHexString(), Buffer.from(s.png.buffer)]));
}

export async function deleteSignature(complaintId: string, signatureId: string): Promise<boolean> {
  const [complaint, _id] = [toId(complaintId), toId(signatureId)];
  if (!complaint || !_id) return false;
  const result = await (await db()).signatures.deleteOne({ _id, complaintId: complaint });
  return result.deletedCount === 1;
}

export async function withdrawSignature(token: string): Promise<boolean> {
  const result = await (await db()).signatures.deleteOne({ withdrawHash: sha256(token) });
  return result.deletedCount === 1;
}
