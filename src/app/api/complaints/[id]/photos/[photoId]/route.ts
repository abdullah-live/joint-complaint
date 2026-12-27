import { ApiError, ok, route } from '@/lib/http';
import { deletePhoto } from '@/lib/store';

type Context = { params: Promise<{ id: string; photoId: string }> };

export const DELETE = route<Context>({ organiser: true }, async (_request, { params }) => {
  const { id, photoId } = await params;
  const result = await deletePhoto(id, photoId);
  if (result !== 'ok') throw new ApiError(result === 'missing' ? 404 : 409, result);
  return ok();
});
