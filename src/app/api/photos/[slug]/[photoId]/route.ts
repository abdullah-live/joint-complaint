import { ApiError, route } from '@/lib/http';
import { getPublicComplaint } from '@/lib/public-complaint';
import { getPhoto } from '@/lib/store';

type Context = { params: Promise<{ slug: string; photoId: string }> };

/** Visible to everyone who can see the complaint itself; for drafts, only to the organiser. */
export const GET = route<Context>({ organiser: false }, async (_request, { params }) => {
  const { slug, photoId } = await params;
  const complaint = await getPublicComplaint(slug);
  const jpeg = complaint && (await getPhoto(complaint, photoId));
  if (!jpeg) throw new ApiError(404, 'missing');
  // Drafts are private: the browser must not keep their photos after the organiser signs out.
  const cache = complaint.status === 'draft' ? 'no-store' : 'private, max-age=300';
  return new Response(new Uint8Array(jpeg), {
    headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': cache, 'X-Content-Type-Options': 'nosniff' },
  });
});
