import { ApiError, ok, readBody, route } from '@/lib/http';
import { cleanJpeg } from '@/lib/jpeg';
import { photoSchema } from '@/lib/schemas';
import { addPhoto } from '@/lib/store';

type Context = { params: Promise<{ id: string }> };

export const POST = route<Context>({ organiser: true }, async (request, { params }) => {
  const { photo, caption } = await readBody(request, photoSchema, 1_200_000);
  const clean = cleanJpeg(photo);
  if (!clean) throw new ApiError(400, 'photo');
  const result = await addPhoto((await params).id, clean, caption);
  if (result !== 'ok') throw new ApiError(result === 'missing' ? 404 : 409, result);
  return ok({}, 201);
});
