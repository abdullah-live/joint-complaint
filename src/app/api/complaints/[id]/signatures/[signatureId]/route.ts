import { ApiError, ok, route } from '@/lib/http';
import { deleteSignature, getSignatureImages } from '@/lib/store';

type Context = { params: Promise<{ id: string; signatureId: string }> };

export const GET = route<Context>({ organiser: true }, async (_request, { params }) => {
  const { id, signatureId } = await params;
  const png = (await getSignatureImages(id, [signatureId])).get(signatureId);
  if (!png) throw new ApiError(404, 'missing');
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' } });
});

export const DELETE = route<Context>({ organiser: true }, async (_request, { params }) => {
  const { id, signatureId } = await params;
  if (!(await deleteSignature(id, signatureId))) throw new ApiError(404, 'missing');
  return ok();
});
