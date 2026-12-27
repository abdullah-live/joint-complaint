import { ApiError, ok, route } from '@/lib/http';
import { SIGNATURE_BATCH } from '@/lib/schemas';
import { getSignatureImages } from '@/lib/store';

type Context = { params: Promise<{ id: string }> };

/** Drawings for the PDF, a few at a time, so that no answer becomes too large. */
export const GET = route<Context>({ organiser: true }, async (request, { params }) => {
  const ids = new URL(request.url).searchParams.get('ids')?.split(',') ?? [];
  if (ids.length > SIGNATURE_BATCH) throw new ApiError(400, 'invalid');
  const found = await getSignatureImages((await params).id, ids);
  return ok({ images: Object.fromEntries([...found].map(([id, png]) => [id, `data:image/png;base64,${png.toString('base64')}`])) });
});
