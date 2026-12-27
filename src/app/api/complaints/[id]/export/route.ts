import { formatDate } from '@/lib/dates';
import { env } from '@/lib/env';
import { ApiError, ok, route } from '@/lib/http';
import type { ExportData } from '@/lib/pdf-download';
import { getComplaint, listSignatures } from '@/lib/store';

type Context = { params: Promise<{ id: string }> };

/** What the browser needs to build the PDF. It loads photos and drawings separately. */
export const GET = route<Context>({ organiser: true }, async (_request, { params }) => {
  const complaint = await getComplaint((await params).id);
  if (!complaint) throw new ApiError(404, 'missing');
  const day = (date: Date) => formatDate(date, complaint.lang, env().TIME_ZONE);
  const signatures = await listSignatures(complaint._id);
  const { lang, subject, recipient, place, letter, organiser, contact } = complaint;
  const pdf: ExportData = {
    lang, subject, recipient, place, letter, organiser, contact,
    date: day(new Date()),
    photos: complaint.photos.map(({ id, caption, width, height }) => ({
      src: `/api/photos/${complaint.slug}/${id.toHexString()}`, caption, width, height,
    })),
    signatures: signatures.map((s) => ({
      id: s._id.toHexString(),
      name: s.name,
      unit: s.unit,
      date: day(s.signedAt),
    })),
  };
  return ok({ pdf });
});
